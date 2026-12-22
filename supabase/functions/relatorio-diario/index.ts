// Chamado pelo pg_cron a cada 5 min: envia o relatório no horário configurado (uma vez por dia).
import { db, json, getCfg, setCfg, waText, env } from "../_shared/util.ts";
import { relatorio } from "../_shared/assistente.ts";

Deno.serve(async () => {
  const d = await getCfg(); const cfg = d.cfg ?? {};
  const agora = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD HH:MM:SS
  const [dia, hora] = agora.split(" ");
  if (d.relDia === dia || hora.slice(0, 5) < (cfg.relh || "23:30")) return json({ enviado: false });
  const dono = env("DONO_WHATSAPP") || cfg.dono; if (!dono) return json({ enviado: false, motivo: "sem número do dono" });
  const t = await relatorio("hoje");
  await waText(dono, t, "dono"); await db.rpc("add_msg", { p_tel: dono, p_nome: "Dono · Assistente", p_dono: true, p_msg: { de: "e", t, h: Date.now(), sent: true } });
  await setCfg({ relDia: dia });
  return json({ enviado: true });
});
