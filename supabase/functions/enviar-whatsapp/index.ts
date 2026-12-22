// Chamado pelo sistema quando a loja manda mensagem (texto ou áudio) para um cliente.
import { db, env, json, cors, waSend } from "../_shared/util.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const tk = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: { user } } = await db.auth.getUser(tk);
  const { data: eu } = await db.from("perfis").select("role").eq("id", user?.id ?? "").maybeSingle();
  if (!eu || !["admin", "funcionario"].includes(eu.role)) return json({ erro: "não autorizado" }, 401);
  const { conversa_id, idx, tel, texto, audio_url } = await req.json();
  try {
    if (audio_url) await waSend(tel, { type: "audio", audio: { link: audio_url } });
    else await waSend(tel, { type: "text", text: { body: texto } });
    return json({ ok: true });
  } catch (e: any) {
    // fora da janela de 24h a Meta exige modelo (template) aprovado
    if (e.code === 131047 && env("WHATSAPP_TEMPLATE_AVISO") && texto) {
      await waSend(tel, { type: "template", template: { name: env("WHATSAPP_TEMPLATE_AVISO"), language: { code: "pt_BR" }, components: [{ type: "body", parameters: [{ type: "text", text: texto.slice(0, 1000) }] }] } });
      return json({ ok: true, template: true });
    }
    const { data } = await db.from("conversas").select("msgs").eq("id", conversa_id).single();
    if (data?.msgs?.[idx]) { data.msgs[idx].err = String(e.message); await db.from("conversas").update({ msgs: data.msgs }).eq("id", conversa_id); }
    return json({ ok: false, erro: String(e.message) }, 400);
  }
});
