// Recebe mensagens do WhatsApp Cloud API. Clientes -> conversas do sistema. Número do dono -> assistente.
import { db, env, json, digits, fmtTel, waMedia, transcrever } from "../_shared/util.ts";
import { assistente } from "../_shared/assistente.ts";

Deno.serve(async (req) => {
  const u = new URL(req.url);
  if (req.method === "GET") { // verificação do webhook na Meta
    return u.searchParams.get("hub.verify_token") === env("WHATSAPP_VERIFY_TOKEN")
      ? new Response(u.searchParams.get("hub.challenge") ?? "") : new Response("forbidden", { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const cfg = (await db.from("config").select("dados").eq("id", 1).single()).data?.dados?.cfg ?? {};
  const dono = digits(env("DONO_WHATSAPP") || cfg.dono || "");
  // mensagem vinda da ponte QR code (ponte-whatsapp)
  if (body.ponte) {
    if (!env("PONTE_CHAVE") || req.headers.get("x-ponte-chave") !== env("PONTE_CHAVE")) return json({ erro: "não autorizado" }, 401);
    const from = digits(body.de); const h = Number(body.h) || Date.now(); let texto = String(body.texto ?? ""); let audio: any = null;
    const ehDono = !!dono && from.endsWith(dono.slice(-11));
    if (body.audio_b64) {
      const bytes = Uint8Array.from(atob(body.audio_b64), (c) => c.charCodeAt(0)); const blob = new Blob([bytes], { type: body.mime || "audio/ogg" });
      const path = `recebidos/${from}/${body.id}.ogg`;
      await db.storage.from("audios").upload(path, blob, { contentType: blob.type, upsert: true });
      audio = { dur: body.dur || 0, url: db.storage.from("audios").getPublicUrl(path).data.publicUrl };
      if (ehDono && env("OPENAI_API_KEY")) texto = await transcrever(blob);
    }
    const tel = fmtTel(from);
    if (ehDono) {
      await db.rpc("add_msg", { p_tel: tel, p_nome: "Dono · Assistente", p_dono: true, p_msg: { de: "c", t: texto, h, voz: !!audio, sent: true } });
      if (texto) await assistente(texto, tel);
    } else await db.rpc("add_msg", { p_tel: tel, p_nome: body.nome || tel, p_msg: { de: "c", t: texto, h, ...(audio ? { audio } : {}), sent: true } });
    return json({ ok: true });
  }
  for (const ent of body.entry ?? []) for (const ch of ent.changes ?? []) {
    const v = ch.value ?? {}; const nomes = Object.fromEntries((v.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name]));
    for (const m of v.messages ?? []) {
      const from = m.from as string; const h = Number(m.timestamp) * 1000 || Date.now();
      let texto = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? "";
      let audio: any = null;
      if (m.type === "audio") {
        const blob = await waMedia(m.audio.id);
        const path = `recebidos/${from}/${m.id}.ogg`;
        await db.storage.from("audios").upload(path, blob, { contentType: blob.type || "audio/ogg", upsert: true });
        audio = { dur: 0, url: db.storage.from("audios").getPublicUrl(path).data.publicUrl };
        if (dono && from.endsWith(dono.slice(-11))) texto = await transcrever(blob);
      }
      const tel = fmtTel(from);
      if (dono && from.endsWith(dono.slice(-11))) { // dono: assistente com controle total
        await db.rpc("add_msg", { p_tel: tel, p_nome: "Dono · Assistente", p_dono: true, p_msg: { de: "c", t: texto, h, voz: !!audio, sent: true } });
        await assistente(texto, tel);
        continue;
      }
      await db.rpc("add_msg", { p_tel: tel, p_nome: nomes[from] || tel, p_msg: { de: "c", t: texto, h, ...(audio ? { audio } : {}), sent: true } });
    }
  }
  return json({ ok: true });
});
