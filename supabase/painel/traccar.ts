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

// ---- traccar/index.ts ----
// Recebe posições do app Traccar Client (protocolo OsmAnd: ?id=&lat=&lon=&speed=&batt=)
Deno.serve(async (req) => {
  const u = new URL(req.url);
  let q: Record<string, string> = Object.fromEntries(u.searchParams);
  if (req.method === "POST") {
    const t = await req.text();
    try { const j = JSON.parse(t); const l = j.location ?? j; q = { id: j.device_id ?? q.id, lat: l.coords?.latitude ?? l.lat, lon: l.coords?.longitude ?? l.lon, speed: l.coords?.speed ?? l.speed, batt: l.battery?.level ?? l.batt, ...q }; }
    catch { Object.assign(q, Object.fromEntries(new URLSearchParams(t))); }
  }
  const lat = +q.lat, lon = +q.lon;
  if (!q.id || !isFinite(lat) || !isFinite(lon)) return json({ erro: "parâmetros" }, 400);
  const { data: e } = await db.from("entregadores").select("id").eq("trk", q.id).maybeSingle();
  if (!e) return json({ erro: "código desconhecido" }, 404);
  await db.from("entregadores").update({ lat, lon, online: true, visto_em: new Date().toISOString() }).eq("id", e.id);
  await db.from("posicoes").insert({ ent_id: e.id, lat, lon, velocidade: +q.speed || null, bateria: +q.batt || null });
  return json({ ok: true });
});
