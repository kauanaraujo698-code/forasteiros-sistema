import { createClient } from "npm:@supabase/supabase-js@2.45.4";

export const env = (k: string) => Deno.env.get(k) ?? "";
export const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
export const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
export const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
export const digits = (t = "") => t.replace(/\D/g, "");
export const brl = (n: number) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const total = (p: any) => (p.itens || []).reduce((s: number, i: any) => s + i.qtd * i.preco, 0) + +(p.manual || 0) + +(p.taxa || 0);
// número BR no formato do WhatsApp: 55 + DDD + número
export const waNum = (tel: string) => { const d = digits(tel); return d.startsWith("55") ? d : "55" + d; };
export const fmtTel = (wa: string) => { const d = wa.replace(/^55/, ""); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : wa; };

const GRAPH = "https://graph.facebook.com/v21.0";
// Sem token da Meta = modo QR code: a mensagem vai para a fila wa_saida e a ponte (ponte-whatsapp) envia,
// respeitando a trava antibloqueio. cat: "dono" (mensagens ao dono) ou "marketing" (promoções/disparos).
export async function waSend(to: string, body: Record<string, unknown>, cat = "") {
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
export const waText = (to: string, text: string, cat = "") => waSend(to, { type: "text", text: { body: text } }, cat);

// baixa mídia recebida (áudio) do WhatsApp
export async function waMedia(id: string): Promise<Blob> {
  const h = { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` };
  const meta = await (await fetch(`${GRAPH}/${id}`, { headers: h })).json();
  return await (await fetch(meta.url, { headers: h })).blob();
}

// transcrição de áudio (OpenAI Whisper)
export async function transcrever(b: Blob): Promise<string> {
  const f = new FormData(); f.append("file", new File([b], "audio.ogg", { type: b.type || "audio/ogg" })); f.append("model", "whisper-1"); f.append("language", "pt");
  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}` }, body: f });
  return (await r.json()).text ?? "";
}

export async function getCfg() { const { data } = await db.from("config").select("dados").eq("id", 1).single(); return data?.dados ?? {}; }
export async function setCfg(patch: Record<string, unknown>) { const d = await getCfg(); await db.from("config").upsert({ id: 1, dados: { ...d, ...patch } }); }
export async function proximoNum() { const { data } = await db.from("pedidos").select("num").order("num", { ascending: false }).limit(1); return (data?.[0]?.num ?? 1000) + 1; }
