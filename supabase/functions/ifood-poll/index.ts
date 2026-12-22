// Executado a cada 30 s (pg_cron): busca eventos do iFood, grava/atualiza pedidos e confirma o recebimento (acknowledgment).
import { db, json, proximoNum, getCfg } from "../_shared/util.ts";
import { ifood, paraPedido, acaoIfood, logIf, atualizaLoja } from "../_shared/ifood.ts";

const pedidoDe = async (oid: string) => (await db.from("pedidos").select("*").eq("ifood_id", oid).maybeSingle()).data;
async function atualiza(oid: string, f: (p: any) => Record<string, unknown> | null) {
  const p = await pedidoDe(oid); if (!p) return; const u = f(p); if (u) await db.from("pedidos").update(u).eq("id", p.id);
}
const hist = (p: any, k: string) => ({ ...(p.hist || {}), [k]: Date.now() });
const fim = (p: any) => ["entregue", "cancelado"].includes(p.status);

Deno.serve(async () => {
  let eventos: any[] = [];
  try { eventos = (await ifood("/events/v1.0/events:polling")) ?? []; }
  catch (e) { return json({ ok: false, erro: String((e as Error).message ?? e) }); } // sem vínculo: não derruba o agendamento
  // status da loja a cada ~2 min (mostrado no sistema)
  if (new Date().getUTCMinutes() % 2 === 0 && new Date().getUTCSeconds() < 30) await atualizaLoja().catch(() => {});
  const ack: { id: string }[] = [];
  for (const ev of eventos) {
    ack.push({ id: ev.id });
    const code = ev.code ?? ev.fullCode; const oid = ev.orderId; const md = ev.metadata ?? {};
    // desduplicação: evento já processado só é confirmado de novo
    const { error: dup } = await db.from("ifood_eventos").insert({ id: ev.id, code, order_id: oid, payload: ev });
    if (dup) continue;
    try {
      switch (code) {
        case "PLC": case "PLACED": {
          if (await pedidoDe(oid)) break;
          const o = await ifood(`/order/v1.0/orders/${oid}`);
          await db.from("pedidos").insert({ ...paraPedido(o), num: await proximoNum(), data: Date.now(), tel: o.customer?.phone?.localizer ? `${o.customer.phone.number} (localizador ${o.customer.phone.localizer})` : (o.customer?.phone?.number ?? ""), status: "novo", aceito: false, hist: { novo: Date.now() } });
          break;
        }
        // sincronização: mudanças feitas em outro sistema (Gestor de Pedidos, outro PDV)
        case "CFM": case "CONFIRMED": await atualiza(oid, (p) => p.aceito ? null : { aceito: true, ifood: { ...p.ifood, confirmado: Date.now() } }); break;
        case "SPS": case "SEPARATION_STARTED": case "PRS": await atualiza(oid, (p) => p.status === "novo" ? { status: "preparo", aceito: true, hist: hist(p, "preparo"), ifood: { ...p.ifood, preparo: Date.now() } } : null); break;
        case "RTP": case "READY_TO_PICKUP": await atualiza(oid, (p) => ({ ifood: { ...p.ifood, pronto: p.ifood?.pronto ?? Date.now(), prontoEnv: Date.now() } })); break;
        case "DSP": case "DISPATCHED": await atualiza(oid, (p) => fim(p) || p.status === "saiu" ? null : { status: "saiu", hist: hist(p, "saiu"), ifood: { ...p.ifood, despachado: Date.now() } }); break;
        case "CON": case "CONCLUDED": await atualiza(oid, (p) => p.status === "entregue" ? null : { status: "entregue", hist: hist(p, "entregue") }); break;
        case "CAN": case "CANCELLED": await atualiza(oid, (p) => ({ status: "cancelado", hist: hist(p, "cancelado"), ifood: { ...p.ifood, canceladoIfood: Date.now(), motivoIfood: md.reasonCode ?? md.CANCEL_REASON ?? md.reason ?? "" } })); break;
        case "CAR": case "CANCELLATION_REQUESTED": await logIf(`iFood ${oid}: cancelamento em análise`); break;
        case "CARF": case "CANCELLATION_REQUEST_FAILED":
          await atualiza(oid, (p) => ({ status: p.hist?.saiu ? "saiu" : p.hist?.preparo ? "preparo" : "novo", ifood: { ...p.ifood, cancelEnv: null, cancelErro: md.CANCEL_REASON ?? md.reason ?? "iFood recusou o cancelamento" } }));
          await logIf(`iFood ${oid}: cancelamento recusado pelo iFood`); break;
        // plataforma de negociação (inclui cancelamento pedido pelo cliente)
        case "HSD": case "HANDSHAKE_DISPUTE":
          await atualiza(oid, (p) => ({ ifood: { ...p.ifood, disputa: { id: md.disputeId ?? md.id, acao: md.action, msg: md.message ?? "", expira: md.expiresAt, timeout: md.timeoutAction, alternativas: md.alternatives ?? [], itens: md.metadata?.items ?? md.items ?? [], evidencias: md.evidences ?? [] } } }));
          await logIf(`iFood ${oid}: cliente abriu negociação (${md.action ?? ""}) — responder até ${md.expiresAt ?? ""}`); break;
        case "HSS": case "HANDSHAKE_SETTLEMENT":
          await atualiza(oid, (p) => ({ ifood: { ...p.ifood, disputa: { ...(p.ifood?.disputa || {}), fim: md.status ?? md.type ?? "encerrada" } } }));
          await logIf(`iFood ${oid}: negociação encerrada (${md.status ?? ""})`); break;
      }
    } catch (e) { await logIf(`Erro no evento ${code} do pedido ${oid}: ${e}`); }
  }
  if (ack.length) await ifood("/events/v1.0/events/acknowledgment", { method: "POST", body: JSON.stringify(ack) });

  // garantia do prazo de 8 min: confirma sozinho pedidos sem aceite após X minutos (padrão 5)
  const cfg = (await getCfg()).cfg ?? {};
  if (cfg.ifAuto !== false) {
    const lim = Date.now() - (+cfg.ifAutoMin || 5) * 60000;
    const { data: pend } = await db.from("pedidos").select("*").eq("origem", "ifood").eq("status", "novo").eq("aceito", false).lt("data", lim);
    for (const p of pend ?? []) {
      try { await db.from("pedidos").update({ aceito: true }).eq("id", p.id); await acaoIfood({ ...p, aceito: true }); await logIf(`#${p.num} → confirmado automaticamente (prazo do iFood)`); }
      catch (e) { await logIf(`#${p.num}: falha na confirmação automática: ${e}`); }
    }
  }
  return json({ eventos: eventos.length });
});
