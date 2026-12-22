// Executado a cada 30 s (pg_cron): busca eventos do iFood, grava pedidos e confirma o recebimento (acknowledgment).
import { db, json, proximoNum, fmtTel } from "../_shared/util.ts";
import { ifood } from "../_shared/ifood.ts";

Deno.serve(async () => {
  const eventos = (await ifood("/events/v1.0/events:polling")) ?? [];
  const ack: { id: string }[] = [];
  for (const ev of eventos) {
    ack.push({ id: ev.id });
    const { error: dup } = await db.from("ifood_eventos").insert({ id: ev.id, code: ev.code ?? ev.fullCode, order_id: ev.orderId, payload: ev });
    if (dup) continue; // evento repetido: só confirma de novo
    const code = ev.code ?? ev.fullCode;
    if (code === "PLC" || code === "PLACED") {
      const o = await ifood(`/order/v1.0/orders/${ev.orderId}`);
      await db.from("pedidos").upsert({
        num: await proximoNum(), data: Date.now(), origem: "ifood", tipo: "marmita",
        cliente: o.customer?.name ?? "Cliente iFood", tel: o.customer?.phone?.number ? fmtTel(o.customer.phone.number) : "",
        endereco: o.delivery?.deliveryAddress?.formattedAddress ?? "",
        itens: (o.items ?? []).map((i: any) => ({ nome: i.name, qtd: i.quantity, preco: i.unitPrice, obs: i.observations })),
        taxa: o.total?.deliveryFee ?? 0, forma: "credito", pago: !!o.payments?.prepaid || (o.payments?.pending ?? 0) === 0,
        status: "novo", aceito: false, ifood_id: o.id, obs: `iFood ${o.displayId ?? ""} · ${o.delivery?.mode ?? ""}`, anuncio: "ifood", hist: { novo: Date.now() },
      }, { onConflict: "ifood_id" });
    }
    if (["CAN", "CANCELLED", "CAR"].includes(code)) await db.from("pedidos").update({ status: "cancelado" }).eq("ifood_id", ev.orderId);
    if (["CON", "CONCLUDED"].includes(code)) await db.from("pedidos").update({ status: "entregue" }).eq("ifood_id", ev.orderId);
  }
  if (ack.length) await ifood("/events/v1.0/events/acknowledgment", { method: "POST", body: JSON.stringify(ack) });
  return json({ eventos: eventos.length });
});
