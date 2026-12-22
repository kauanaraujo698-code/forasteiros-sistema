import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// ---- _shared/util.ts ----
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
// Sem token da Meta = modo QR code: a mensagem vai para a fila wa_saida e a ponte (ponte-whatsapp) envia,
// respeitando a trava antibloqueio. cat: "dono" (mensagens ao dono) ou "marketing" (promoções/disparos).
async function waSend(to: string, body: Record<string, unknown>, cat = "") {
  if (!env("WHATSAPP_TOKEN")) {
    const { error } = await db.from("wa_saida").insert({ para: waNum(to), corpo: { ...body, ...(cat ? { cat } : {}) } });
    if (error) throw new Error(error.message); return { fila: true };
  }
  const r = await fetch(`${GRAPH}/${env("WHATSAPP_PHONE_ID")}/messages`, {
    method: "POST", headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: waNum(to), ...body }),
  });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j?.error?.message || "erro WhatsApp"), { code: j?.error?.code });
  return j;
}
const waText = (to: string, text: string, cat = "") => waSend(to, { type: "text", text: { body: text } }, cat);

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

// ---- _shared/ifood.ts ----
// Cliente da iFood Merchant API (módulos Order + Events) e regras de homologação
const API = "https://merchant-api.ifood.com.br";

// token: só renova quando expirar (critério do iFood); 401 força renovação uma vez
async function token(forcar = false): Promise<string> {
  const c = await getCfg();
  if (!forcar && c.ifoodToken && Date.now() < c.ifoodExp) return c.ifoodToken;
  const r = await fetch(`${API}/authentication/v1.0/oauth/token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grantType: "client_credentials", clientId: env("IFOOD_CLIENT_ID"), clientSecret: env("IFOOD_CLIENT_SECRET") }),
  });
  const j = await r.json(); if (!j.accessToken) throw new Error("iFood: falha no token");
  await setCfg({ ifoodToken: j.accessToken, ifoodExp: Date.now() + (j.expiresIn ?? 3600) * 1000 });
  return j.accessToken;
}
async function ifood(path: string, init: RequestInit = {}, tentativa = 0): Promise<any> {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${await token(tentativa > 0)}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (r.status === 401 && tentativa === 0) return ifood(path, init, 1);
  if (r.status === 204 || r.status === 202) return null;
  const t = await r.text(); if (!r.ok) throw new Error(`iFood ${r.status}: ${t}`); return t ? JSON.parse(t) : null;
}

async function logIf(t: string) { const c = await getCfg(); await setCfg({ iflog: [{ h: Date.now(), t }, ...(c.iflog || [])].slice(0, 50) }); }

// ---------- conversão do pedido do iFood para o sistema ----------
const FORMA: Record<string, string> = { CREDIT: "credito", DEBIT: "debito", CASH: "dinheiro", PIX: "pix" };
const TIPO: Record<string, string> = { DELIVERY: "entrega", TAKEOUT: "retirada", INDOOR: "local" };
function detalhes(o: any) {
  const pg = (o.payments?.methods ?? []).map((m: any) => ({ metodo: m.method, tipo: m.type, valor: m.value, bandeira: m.card?.brand ?? null, trocoPara: m.cash?.changeFor ?? null, voucher: m.wallet?.name ?? null }));
  const cupons = (o.benefits ?? []).map((b: any) => ({ valor: b.value, alvo: b.target, quem: (b.sponsorshipValues ?? []).filter((s: any) => +s.value > 0).map((s: any) => ({ nome: s.name, valor: s.value, desc: s.description ?? "" })) }));
  return {
    display: o.displayId ?? "", modo: o.orderType ?? "DELIVERY", entregaPor: o.delivery?.deliveredBy ?? null,
    agendado: o.orderTiming === "SCHEDULED" ? (o.schedule?.deliveryDateTimeStart ?? o.takeout?.takeoutDateTime ?? null) : null,
    obsEntrega: o.delivery?.observations ?? "", codRetirada: o.delivery?.pickupCode ?? o.pickupCode ?? "",
    referencia: o.delivery?.deliveryAddress?.reference ?? "", doc: o.customer?.documentNumber ?? "",
    pagamentos: pg, prepago: o.payments?.prepaid ?? 0, pendente: o.payments?.pending ?? 0, cupons,
    total: o.total ?? {}, extra: o.extraInfo ?? "", mesa: o.indoor?.table ?? "",
  };
}
function paraPedido(o: any) {
  const d = detalhes(o); const m0 = d.pagamentos[0] ?? {};
  const t = o.total ?? {};
  return {
    origem: "ifood", tipo: TIPO[d.modo] ?? "entrega", ifood_id: o.id, ifood: d,
    cliente: o.customer?.name ?? "Cliente iFood",
    endereco: d.modo === "DELIVERY" ? (o.delivery?.deliveryAddress?.formattedAddress ?? "") : "",
    itens: (o.items ?? []).map((i: any) => ({
      nome: i.name, qtd: i.quantity, preco: i.totalPrice != null ? Math.round(i.totalPrice / (i.quantity || 1) * 100) / 100 : i.unitPrice,
      obs: [(i.options ?? []).map((x: any) => `${x.quantity}× ${x.name}`).join(", "), i.observations].filter(Boolean).join(" · "),
    })),
    taxa: t.deliveryFee ?? 0, manual: +(t.additionalFees ?? 0) - +(t.benefits ?? 0),
    forma: FORMA[m0.metodo] ?? "credito", pago: m0.tipo === "ONLINE" || (d.pendente ?? 0) === 0,
    obs: `iFood ${d.display}${d.obsEntrega ? " · Entrega: " + d.obsEntrega : ""}`, anuncio: "ifood",
  };
}

// ---------- ações enviadas ao iFood ----------
async function marca(p: any, patch: Record<string, unknown>) {
  const ifd = { ...(p.ifood || {}), ...patch }; p.ifood = ifd;
  await db.from("pedidos").update({ ifood: ifd }).eq("id", p.id);
}
async function pronto(p: any) {
  if (p.ifood?.prontoEnv) return;
  await ifood(`/order/v1.0/orders/${p.ifood_id}/readyToPickup`, { method: "POST" });
  await marca(p, { pronto: p.ifood?.pronto ?? Date.now(), prontoEnv: Date.now() }); await logIf(`#${p.num} → pedido pronto (readyToPickup)`);
}
async function motivos(p: any) { return (await ifood(`/order/v1.0/orders/${p.ifood_id}/cancellationReasons`)) ?? []; }

async function acaoIfood(p: any) {
  const id = p.ifood_id; if (!id) return; const f = p.ifood || {};
  // resposta a negociação (plataforma de negociação / cancelamento pedido pelo cliente)
  if (f.disputa?.resp && !f.disputa.enviada) {
    const r = f.disputa.resp;
    if (r.tipo === "accept") await ifood(`/order/v1.0/disputes/${f.disputa.id}/accept`, { method: "POST", body: JSON.stringify(r.motivo ? { reason: r.motivo } : {}) });
    else if (r.tipo === "alternative") await ifood(`/order/v1.0/disputes/${f.disputa.id}/alternatives/${r.alternativa}`, { method: "POST", body: JSON.stringify(r.corpo ?? {}) });
    else await ifood(`/order/v1.0/disputes/${f.disputa.id}/reject`, { method: "POST", body: JSON.stringify({ reason: r.motivo || "Pedido já em preparo" }) });
    await marca(p, { disputa: { ...f.disputa, enviada: Date.now() } }); await logIf(`#${p.num} → negociação respondida (${r.tipo})`);
    return;
  }
  if (p.status === "cancelado") { /* tratado abaixo */ }
  else {
    if (p.aceito && !f.confirmado) { await ifood(`/order/v1.0/orders/${id}/confirm`, { method: "POST" }); await marca(p, { confirmado: Date.now() }); await logIf(`#${p.num} → confirmado`); }
    if (["preparo", "saiu", "entregue"].includes(p.status) && !p.ifood?.preparo) { await ifood(`/order/v1.0/orders/${id}/startPreparation`, { method: "POST" }); await marca(p, { preparo: Date.now() }); await logIf(`#${p.num} → em preparo`); }
  }
  if (p.ifood?.pronto && !p.ifood?.prontoEnv && p.status !== "cancelado") await pronto(p);
  if (p.status === "saiu" && !p.ifood?.despachado && f.modo === "DELIVERY" && f.entregaPor !== "IFOOD") {
    await pronto(p); // obrigatório avisar "pronto" antes do despacho
    await ifood(`/order/v1.0/orders/${id}/dispatch`, { method: "POST" }); await marca(p, { despachado: Date.now() }); return logIf(`#${p.num} → saiu para entrega (dispatch)`);
  }
  if (p.status === "entregue" && f.modo !== "DELIVERY") await pronto(p); // retirada / no local: cliente é avisado que está pronto
  if (p.status === "cancelado" && !f.cancelEnv && !f.canceladoIfood) {
    if (!f.cancel?.codigo) throw new Error("Escolha o motivo do cancelamento");
    await ifood(`/order/v1.0/orders/${id}/requestCancellation`, { method: "POST", body: JSON.stringify({ reason: f.cancel.desc, cancellationCode: f.cancel.codigo }) });
    await marca(p, { cancelEnv: Date.now() }); return logIf(`#${p.num} → cancelamento solicitado (${f.cancel.desc})`);
  }
}

// ---- ifood-acao/index.ts ----
// Chamado pelo sistema quando um pedido do iFood muda (aceite, status, pronto, cancelamento, negociação).
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const tk = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: { user } } = await db.auth.getUser(tk);
  const { data: eu } = await db.from("perfis").select("role").eq("id", user?.id ?? "").maybeSingle();
  if (!eu || !["admin", "funcionario"].includes(eu.role)) return json({ erro: "não autorizado" }, 401);
  const { pedido_id, cmd } = await req.json();
  const { data: p } = await db.from("pedidos").select("*").eq("id", pedido_id).single();
  if (!p?.ifood_id) return json({ ok: false, erro: "não é pedido iFood" }, 400);
  try {
    if (cmd === "motivos") return json({ ok: true, motivos: await motivos(p) });
    await acaoIfood(p); return json({ ok: true });
  } catch (e) { return json({ ok: false, erro: String(e) }, 502); }
});
