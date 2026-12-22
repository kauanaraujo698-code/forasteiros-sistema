// Chamado pelo sistema quando um pedido do iFood muda (aceite, status, pronto, cancelamento, negociação).
import { db, json, cors } from "../_shared/util.ts";
import { acaoIfood, motivos } from "../_shared/ifood.ts";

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
