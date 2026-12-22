// Chamado pelo sistema quando um pedido do iFood muda (aceite, status, pronto, cancelamento, negociação).
import { db, json, cors } from "../_shared/util.ts";
import { acaoIfood, motivos, vincularInicio, vincularCodigo, atualizaLoja } from "../_shared/ifood.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const tk = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: { user } } = await db.auth.getUser(tk);
  const { data: eu } = await db.from("perfis").select("role").eq("id", user?.id ?? "").maybeSingle();
  if (!eu || !["admin", "funcionario"].includes(eu.role)) return json({ erro: "não autorizado" }, 401);
  const { pedido_id, cmd, codigo } = await req.json();
  try {
    if (cmd === "vincular") { if (eu.role !== "admin") return json({ erro: "apenas admin" }, 403); return json({ ok: true, ...(await vincularInicio()) }); }
    if (cmd === "codigo") { if (eu.role !== "admin") return json({ erro: "apenas admin" }, 403); return json({ ok: true, ...(await vincularCodigo(String(codigo || ""))) }); }
    if (cmd === "loja") return json({ ok: true, ...(await atualizaLoja()) });
  } catch (e) { return json({ ok: false, erro: String((e as Error).message ?? e) }, 502); }
  const { data: p } = await db.from("pedidos").select("*").eq("id", pedido_id).single();
  if (!p?.ifood_id) return json({ ok: false, erro: "não é pedido iFood" }, 400);
  try {
    if (cmd === "motivos") return json({ ok: true, motivos: await motivos(p) });
    await acaoIfood(p); return json({ ok: true });
  } catch (e) { return json({ ok: false, erro: String(e) }, 502); }
});
