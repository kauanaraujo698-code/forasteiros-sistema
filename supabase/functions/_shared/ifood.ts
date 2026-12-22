// Cliente da iFood Merchant API (módulos Order + Events) e regras de homologação
import { db, env, getCfg, setCfg } from "./util.ts";
const API = "https://merchant-api.ifood.com.br";

// token: só renova quando expirar (critério do iFood); 401 força renovação uma vez.
// App distribuído: a loja vincula pelo código (userCode) e o sistema guarda o refreshToken em ifood_conta.
// Sem vínculo e com IFOOD_MODO=centralizado, usa client_credentials.
const conta = async () => (await db.from("ifood_conta").select("*").eq("id", 1).maybeSingle()).data ?? {};
const salvaConta = (p: Record<string, unknown>) => db.from("ifood_conta").upsert({ id: 1, ...p, atualizado: new Date().toISOString() });
async function pedeToken(campos: Record<string, string>) {
  const r = await fetch(`${API}/authentication/v1.0/oauth/token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ clientId: env("IFOOD_CLIENT_ID"), clientSecret: env("IFOOD_CLIENT_SECRET"), ...campos }),
  });
  const j = await r.json().catch(() => ({})); if (!j.accessToken) throw new Error("iFood: falha no token " + (j.error?.message ?? r.status));
  await salvaConta({ access: j.accessToken, exp: Date.now() + (j.expiresIn ?? 21600) * 1000, ...(j.refreshToken ? { refresh: j.refreshToken } : {}) });
  return j.accessToken as string;
}
export async function token(forcar = false): Promise<string> {
  const c: any = await conta();
  if (!forcar && c.access && Date.now() < c.exp) return c.access;
  if (c.refresh) return pedeToken({ grantType: "refresh_token", refreshToken: c.refresh });
  if (env("IFOOD_MODO") === "centralizado") return pedeToken({ grantType: "client_credentials" });
  throw new Error("Loja iFood não vinculada: use 'Conectar loja iFood' no sistema");
}
// 1) gera o código para a loja autorizar no Portal do Parceiro
export async function vincularInicio() {
  const r = await fetch(`${API}/authentication/v1.0/oauth/userCode`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ clientId: env("IFOOD_CLIENT_ID") }) });
  const j = await r.json(); if (!j.userCode) throw new Error("iFood: não gerou o código de vínculo");
  await salvaConta({ verifier: j.authorizationCodeVerifier });
  return { userCode: j.userCode, url: j.verificationUrlComplete, expira: j.expiresIn };
}
// 2) troca o código de autorização que a loja recebeu por tokens
export async function vincularCodigo(codigo: string) {
  const c: any = await conta(); if (!c.verifier) throw new Error("Gere o código de vínculo primeiro");
  await pedeToken({ grantType: "authorization_code", authorizationCode: codigo.trim(), authorizationCodeVerifier: c.verifier });
  await salvaConta({ verifier: null });
  return atualizaLoja();
}
// status da loja (Merchant): aparece no sistema para o usuário
export async function atualizaLoja() {
  const ls = (await ifood(`/merchant/v1.0/merchants`)) ?? [];
  const m = ls[0]; if (!m) throw new Error("Nenhuma loja autorizada para este app");
  const st = (await ifood(`/merchant/v1.0/merchants/${m.id}/status`)) ?? [];
  const status = (Array.isArray(st) ? st : [st]).map((x: any) => ({ op: x.operation, estado: x.state, disponivel: x.available, msg: x.message?.title ?? "", sub: x.message?.subtitle ?? "", validacoes: (x.validations ?? []).map((v: any) => ({ id: v.id, estado: v.state, msg: v.message?.title ?? "" })) }));
  await salvaConta({ merchant_id: m.id, merchant_nome: m.name, status });
  return { merchant: m.name, status };
}
export async function ifood(path: string, init: RequestInit = {}, tentativa = 0): Promise<any> {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${await token(tentativa > 0)}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (r.status === 401 && tentativa === 0) return ifood(path, init, 1);
  if (r.status === 204 || r.status === 202) return null;
  const t = await r.text(); if (!r.ok) throw new Error(`iFood ${r.status}: ${t}`); return t ? JSON.parse(t) : null;
}

export async function logIf(t: string) { const c = await getCfg(); await setCfg({ iflog: [{ h: Date.now(), t }, ...(c.iflog || [])].slice(0, 50) }); }

// ---------- conversão do pedido do iFood para o sistema ----------
const FORMA: Record<string, string> = { CREDIT: "credito", DEBIT: "debito", CASH: "dinheiro", PIX: "pix" };
const TIPO: Record<string, string> = { DELIVERY: "entrega", TAKEOUT: "retirada", INDOOR: "local" };
export function detalhes(o: any) {
  const pg = (o.payments?.methods ?? []).map((m: any) => ({ metodo: m.method, tipo: m.type, valor: m.value, bandeira: m.card?.brand ?? null, trocoPara: m.cash?.changeFor ?? null, voucher: m.wallet?.name ?? null }));
  const cupons = (o.benefits ?? []).map((b: any) => ({ valor: b.value, alvo: b.target, quem: (b.sponsorshipValues ?? []).filter((s: any) => +s.value > 0).map((s: any) => ({ nome: s.name, valor: s.value, desc: s.description ?? "" })) }));
  return {
    display: o.displayId ?? "", modo: o.orderType ?? "DELIVERY", entregaPor: o.delivery?.deliveredBy ?? null,
    agendado: o.orderTiming === "SCHEDULED" ? (o.schedule?.deliveryDateTimeStart ?? o.takeout?.takeoutDateTime ?? null) : null,
    obsEntrega: o.delivery?.observations ?? "", codRetirada: o.delivery?.pickupCode ?? o.pickupCode ?? "",
    referencia: o.delivery?.deliveryAddress?.reference ?? "", doc: o.customer?.documentNumber ?? "",
    pagamentos: pg, prepago: o.payments?.prepaid ?? 0, pendente: o.payments?.pending ?? 0, cupons,
    total: o.total ?? {}, extra: o.extraInfo ?? "", mesa: o.indoor?.table ?? "",
  };
}
export function paraPedido(o: any) {
  const d = detalhes(o); const m0 = d.pagamentos[0] ?? {};
  const t = o.total ?? {};
  return {
    origem: "ifood", tipo: TIPO[d.modo] ?? "entrega", ifood_id: o.id, ifood: d,
    cliente: o.customer?.name ?? "Cliente iFood",
    endereco: d.modo === "DELIVERY" ? (o.delivery?.deliveryAddress?.formattedAddress ?? "") : "",
    itens: (o.items ?? []).map((i: any) => ({
      nome: i.name, qtd: i.quantity, preco: i.totalPrice != null ? Math.round(i.totalPrice / (i.quantity || 1) * 100) / 100 : i.unitPrice,
      obs: [(i.options ?? []).map((x: any) => `${x.quantity}× ${x.name}`).join(", "), i.observations].filter(Boolean).join(" · "),
    })),
    taxa: t.deliveryFee ?? 0, manual: +(t.additionalFees ?? 0) - +(t.benefits ?? 0),
    forma: FORMA[m0.metodo] ?? "credito", pago: m0.tipo === "ONLINE" || (d.pendente ?? 0) === 0,
    obs: `iFood ${d.display}${d.obsEntrega ? " · Entrega: " + d.obsEntrega : ""}`, anuncio: "ifood",
  };
}

// ---------- ações enviadas ao iFood ----------
async function marca(p: any, patch: Record<string, unknown>) {
  const ifd = { ...(p.ifood || {}), ...patch }; p.ifood = ifd;
  await db.from("pedidos").update({ ifood: ifd }).eq("id", p.id);
}
async function pronto(p: any) {
  if (p.ifood?.prontoEnv) return;
  await ifood(`/order/v1.0/orders/${p.ifood_id}/readyToPickup`, { method: "POST" });
  await marca(p, { pronto: p.ifood?.pronto ?? Date.now(), prontoEnv: Date.now() }); await logIf(`#${p.num} → pedido pronto (readyToPickup)`);
}
export async function motivos(p: any) { return (await ifood(`/order/v1.0/orders/${p.ifood_id}/cancellationReasons`)) ?? []; }

export async function acaoIfood(p: any) {
  const id = p.ifood_id; if (!id) return; const f = p.ifood || {};
  // resposta a negociação (plataforma de negociação / cancelamento pedido pelo cliente)
  if (f.disputa?.resp && !f.disputa.enviada) {
    const r = f.disputa.resp;
    if (r.tipo === "accept") await ifood(`/order/v1.0/disputes/${f.disputa.id}/accept`, { method: "POST", body: JSON.stringify(r.motivo ? { reason: r.motivo } : {}) });
    else if (r.tipo === "alternative") await ifood(`/order/v1.0/disputes/${f.disputa.id}/alternatives/${r.alternativa}`, { method: "POST", body: JSON.stringify(r.corpo ?? {}) });
    else await ifood(`/order/v1.0/disputes/${f.disputa.id}/reject`, { method: "POST", body: JSON.stringify({ reason: r.motivo || "Pedido já em preparo" }) });
    await marca(p, { disputa: { ...f.disputa, enviada: Date.now() } }); await logIf(`#${p.num} → negociação respondida (${r.tipo})`);
    return;
  }
  if (p.status === "cancelado") { /* tratado abaixo */ }
  else {
    if (p.aceito && !f.confirmado) { await ifood(`/order/v1.0/orders/${id}/confirm`, { method: "POST" }); await marca(p, { confirmado: Date.now() }); await logIf(`#${p.num} → confirmado`); }
    if (["preparo", "saiu", "entregue"].includes(p.status) && !p.ifood?.preparo) { await ifood(`/order/v1.0/orders/${id}/startPreparation`, { method: "POST" }); await marca(p, { preparo: Date.now() }); await logIf(`#${p.num} → em preparo`); }
  }
  if (p.ifood?.pronto && !p.ifood?.prontoEnv && p.status !== "cancelado") await pronto(p);
  if (p.status === "saiu" && !p.ifood?.despachado && f.modo === "DELIVERY" && f.entregaPor !== "IFOOD") {
    await pronto(p); // obrigatório avisar "pronto" antes do despacho
    await ifood(`/order/v1.0/orders/${id}/dispatch`, { method: "POST" }); await marca(p, { despachado: Date.now() }); return logIf(`#${p.num} → saiu para entrega (dispatch)`);
  }
  if (p.status === "entregue" && f.modo !== "DELIVERY") await pronto(p); // retirada / no local: cliente é avisado que está pronto
  if (p.status === "cancelado" && !f.cancelEnv && !f.canceladoIfood) {
    if (!f.cancel?.codigo) throw new Error("Escolha o motivo do cancelamento");
    await ifood(`/order/v1.0/orders/${id}/requestCancellation`, { method: "POST", body: JSON.stringify({ reason: f.cancel.desc, cancellationCode: f.cancel.codigo }) });
    await marca(p, { cancelEnv: Date.now() }); return logIf(`#${p.num} → cancelamento solicitado (${f.cancel.desc})`);
  }
}
