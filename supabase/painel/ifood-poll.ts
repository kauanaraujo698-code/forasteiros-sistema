import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const digits = (t = "") => t.replace(/\D/g, "");
const brl = (n: number) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const total = (p: any) => (p.itens || []).reduce((s: number, i: any) => s + i.qtd * i.preco, 0) + +(p.manual || 0) + +(p.taxa || 0);
// número BR no formato do WhatsApp: 55 + DDD + número
const waNum = (tel: string) => { const d = digits(tel); return d.startsWith("55") ? d : "55" + d; };
const fmtTel = (wa: string) => { const d = wa.replace(/^55/, ""); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : wa; };

const GRAPH = "https://graph.facebook.com/v21.0";
async function waSend(to: string, body: Record<string, unknown>) {
  const r = await fetch(`${GRAPH}/${env("WHATSAPP_PHONE_ID")}/messages`, {
    method: "POST", headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: waNum(to), ...body }),
  });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j?.error?.message || "erro WhatsApp"), { code: j?.error?.code });
  return j;
}
const waText = (to: string, text: string) => waSend(to, { type: "text", text: { body: text } });

// baixa mídia recebida (áudio) do WhatsApp
async function waMedia(id: string): Promise<Blob> {
  const h = { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` };
  const meta = await (await fetch(`${GRAPH}/${id}`, { headers: h })).json();
  return await (await fetch(meta.url, { headers: h })).blob();
}

// transcrição de áudio (OpenAI Whisper)
async function transcrever(b: Blob): Promise<string> {
  const f = new FormData(); f.append("file", new File([b], "audio.ogg", { type: b.type || "audio/ogg" })); f.append("model", "whisper-1"); f.append("language", "pt");
  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}` }, body: f });
  return (await r.json()).text ?? "";
}

async function getCfg() { const { data } = await db.from("config").select("dados").eq("id", 1).single(); return data?.dados ?? {}; }
async function setCfg(patch: Record<string, unknown>) { const d = await getCfg(); await db.from("config").upsert({ id: 1, dados: { ...d, ...patch } }); }
async function proximoNum() { const { data } = await db.from("pedidos").select("num").order("num", { ascending: false }).limit(1); return (data?.[0]?.num ?? 1000) + 1; }

// Cliente da iFood Merchant API (módulos Order + Events)
const API = "https://merchant-api.ifood.com.br";

async function token(): Promise<string> {
  const c = await getCfg();
  if (c.ifoodToken && c.ifoodExp > Date.now() + 60000) return c.ifoodToken;
  const r = await fetch(`${API}/authentication/v1.0/oauth/token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grantType: "client_credentials", clientId: env("IFOOD_CLIENT_ID"), clientSecret: env("IFOOD_CLIENT_SECRET") }),
  });
  const j = await r.json(); if (!j.accessToken) throw new Error("iFood: falha no token");
  await setCfg({ ifoodToken: j.accessToken, ifoodExp: Date.now() + (j.expiresIn ?? 3600) * 1000 });
  return j.accessToken;
}
async function ifood(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (r.status === 204) return null; const t = await r.text(); if (!r.ok) throw new Error(`iFood ${r.status}: ${t}`); return t ? JSON.parse(t) : null;
}

// envia ao iFood a ação equivalente ao status do sistema
async function acaoIfood(p: { ifood_id: string; status: string; aceito: boolean }) {
  const id = p.ifood_id; if (!id) return;
  const log = async (t: string) => { const c = await getCfg(); await setCfg({ iflog: [{ h: Date.now(), t }, ...(c.iflog || [])].slice(0, 50) }); };
  if (p.status === "novo" && p.aceito) { await ifood(`/order/v1.0/orders/${id}/confirm`, { method: "POST" }); return log(`iFood ${id} → confirmado`); }
  if (p.status === "preparo") { await ifood(`/order/v1.0/orders/${id}/startPreparation`, { method: "POST" }); return log(`iFood ${id} → em preparo`); }
  if (p.status === "saiu") { await ifood(`/order/v1.0/orders/${id}/dispatch`, { method: "POST" }); return log(`iFood ${id} → despachado`); }
  if (p.status === "cancelado") {
    const motivos = await ifood(`/order/v1.0/orders/${id}/cancellationReasons`);
    const m = (motivos || [])[0]; if (!m) return;
    await ifood(`/order/v1.0/orders/${id}/requestCancellation`, { method: "POST", body: JSON.stringify({ reason: m.description, cancellationCode: m.cancelCodeId }) });
    return log(`iFood ${id} → cancelamento solicitado (${m.description})`);
  }
  // "entregue": com entrega própria o iFood conclui sozinho após o despacho
}

// Executado a cada 30 s (pg_cron): busca eventos do iFood, grava pedidos e confirma o recebimento (acknowledgment).

Deno.serve(async () => {
  const eventos = (await ifood("/events/v1.0/events:polling")) ?? [];
  const ack: { id: string }[] = [];
  for (const ev of eventos) {
    ack.push({ id: ev.id });
    const { error: dup } = await db.from("ifood_eventos").insert({ id: ev.id, code: ev.code ?? ev.fullCode, order_id: ev.orderId, payload: ev });
    if (dup) continue; // evento repetido: só confirma de novo
    const code = ev.code ?? ev.fullCode;
    if (code === "PLC" || code === "PLACED") {
      const o = await ifood(`/order/v1.0/orders/${ev.orderId}`);
      await db.from("pedidos").upsert({
        num: await proximoNum(), data: Date.now(), origem: "ifood", tipo: "marmita",
        cliente: o.customer?.name ?? "Cliente iFood", tel: o.customer?.phone?.number ? fmtTel(o.customer.phone.number) : "",
        endereco: o.delivery?.deliveryAddress?.formattedAddress ?? "",
        itens: (o.items ?? []).map((i: any) => ({ nome: i.name, qtd: i.quantity, preco: i.unitPrice, obs: i.observations })),
        taxa: o.total?.deliveryFee ?? 0, forma: "credito", pago: !!o.payments?.prepaid || (o.payments?.pending ?? 0) === 0,
        status: "novo", aceito: false, ifood_id: o.id, obs: `iFood ${o.displayId ?? ""} · ${o.delivery?.mode ?? ""}`, anuncio: "ifood", hist: { novo: Date.now() },
      }, { onConflict: "ifood_id" });
    }
    if (["CAN", "CANCELLED", "CAR"].includes(code)) await db.from("pedidos").update({ status: "cancelado" }).eq("ifood_id", ev.orderId);
    if (["CON", "CONCLUDED"].includes(code)) await db.from("pedidos").update({ status: "entregue" }).eq("ifood_id", ev.orderId);
  }
  if (ack.length) await ifood("/events/v1.0/events/acknowledgment", { method: "POST", body: JSON.stringify(ack) });
  return json({ eventos: eventos.length });
});
