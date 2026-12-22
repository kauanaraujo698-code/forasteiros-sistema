// Chamado pelo sistema quando um pedido do iFood é aceito ou muda de status.
import { db, json, cors } from "../_shared/util.ts";
import { acaoIfood } from "../_shared/ifood.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { pedido_id } = await req.json();
  const { data: p } = await db.from("pedidos").select("*").eq("id", pedido_id).single();
  if (!p?.ifood_id) return json({ ok: false, erro: "não é pedido iFood" }, 400);
  try { await acaoIfood(p); return json({ ok: true }); } catch (e) { return json({ ok: false, erro: String(e) }, 502); }
});
