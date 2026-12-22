import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// ---- _shared/util.ts ----
const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const digits = (t = "") => t.replace(/\D/g, "");
const brl = (n: number) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const total = (p: any) => (p.itens || []).reduce((s: number, i: any) => s + i.qtd * i.preco, 0) + +(p.manual || 0) + +(p.taxa || 0);
// número BR no formato do WhatsApp: 55 + DDD + número
const waNum = (tel: string) => { const d = digits(tel); return d.startsWith("55") ? d : "55" + d; };
const fmtTel = (wa: string) => { const d = wa.replace(/^55/, ""); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : wa; };

const GRAPH = "https://graph.facebook.com/v21.0";
// Sem token da Meta = modo QR code: a mensagem vai para a fila wa_saida e a ponte (ponte-whatsapp) envia,
// respeitando a trava antibloqueio. cat: "dono" (mensagens ao dono) ou "marketing" (promoções/disparos).
async function waSend(to: string, body: Record<string, unknown>, cat = "") {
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
const waText = (to: string, text: string, cat = "") => waSend(to, { type: "text", text: { body: text } }, cat);

// baixa mídia recebida (áudio) do WhatsApp
async function waMedia(id: string): Promise<Blob> {
  const h = { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` };
  const meta = await (await fetch(`${GRAPH}/${id}`, { headers: h })).json();
  return await (await fetch(meta.url, { headers: h })).blob();
}

// transcrição de áudio (OpenAI Whisper)
async function transcrever(b: Blob): Promise<string> {
  const f = new FormData(); f.append("file", new File([b], "audio.ogg", { type: b.type || "audio/ogg" })); f.append("model", "whisper-1"); f.append("language", "pt");
  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}` }, body: f });
  return (await r.json()).text ?? "";
}

async function getCfg() { const { data } = await db.from("config").select("dados").eq("id", 1).single(); return data?.dados ?? {}; }
async function setCfg(patch: Record<string, unknown>) { const d = await getCfg(); await db.from("config").upsert({ id: 1, dados: { ...d, ...patch } }); }
async function proximoNum() { const { data } = await db.from("pedidos").select("num").order("num", { ascending: false }).limit(1); return (data?.[0]?.num ?? 1000) + 1; }

// ---- _shared/ifood.ts ----
// Cliente da iFood Merchant API (módulos Order + Events) e regras de homologação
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
async function token(forcar = false): Promise<string> {
  const c: any = await conta();
  if (!forcar && c.access && Date.now() < c.exp) return c.access;
  if (c.refresh) return pedeToken({ grantType: "refresh_token", refreshToken: c.refresh });
  if (env("IFOOD_MODO") === "centralizado") return pedeToken({ grantType: "client_credentials" });
  throw new Error("Loja iFood não vinculada: use 'Conectar loja iFood' no sistema");
}
// 1) gera o código para a loja autorizar no Portal do Parceiro
async function vincularInicio() {
  const r = await fetch(`${API}/authentication/v1.0/oauth/userCode`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ clientId: env("IFOOD_CLIENT_ID") }) });
  const j = await r.json(); if (!j.userCode) throw new Error("iFood: não gerou o código de vínculo");
  await salvaConta({ verifier: j.authorizationCodeVerifier });
  return { userCode: j.userCode, url: j.verificationUrlComplete, expira: j.expiresIn };
}
// 2) troca o código de autorização que a loja recebeu por tokens
async function vincularCodigo(codigo: string) {
  const c: any = await conta(); if (!c.verifier) throw new Error("Gere o código de vínculo primeiro");
  await pedeToken({ grantType: "authorization_code", authorizationCode: codigo.trim(), authorizationCodeVerifier: c.verifier });
  await salvaConta({ verifier: null });
  return atualizaLoja();
}
// status da loja (Merchant): aparece no sistema para o usuário
async function atualizaLoja() {
  const ls = (await ifood(`/merchant/v1.0/merchants`)) ?? [];
  const m = ls[0]; if (!m) throw new Error("Nenhuma loja autorizada para este app");
  const st = (await ifood(`/merchant/v1.0/merchants/${m.id}/status`)) ?? [];
  const status = (Array.isArray(st) ? st : [st]).map((x: any) => ({ op: x.operation, estado: x.state, disponivel: x.available, msg: x.message?.title ?? "", sub: x.message?.subtitle ?? "", validacoes: (x.validations ?? []).map((v: any) => ({ id: v.id, estado: v.state, msg: v.message?.title ?? "" })) }));
  await salvaConta({ merchant_id: m.id, merchant_nome: m.name, status });
  return { merchant: m.name, status };
}
async function ifood(path: string, init: RequestInit = {}, tentativa = 0): Promise<any> {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${await token(tentativa > 0)}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (r.status === 401 && tentativa === 0) return ifood(path, init, 1);
  if (r.status === 204 || r.status === 202) return null;
  const t = await r.text(); if (!r.ok) throw new Error(`iFood ${r.status}: ${t}`); return t ? JSON.parse(t) : null;
}

async function logIf(t: string) { const c = await getCfg(); await setCfg({ iflog: [{ h: Date.now(), t }, ...(c.iflog || [])].slice(0, 50) }); }

// ---------- conversão do pedido do iFood para o sistema ----------
const FORMA: Record<string, string> = { CREDIT: "credito", DEBIT: "debito", CASH: "dinheiro", PIX: "pix" };
const TIPO: Record<string, string> = { DELIVERY: "entrega", TAKEOUT: "retirada", INDOOR: "local" };
function detalhes(o: any) {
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
function paraPedido(o: any) {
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
async function motivos(p: any) { return (await ifood(`/order/v1.0/orders/${p.ifood_id}/cancellationReasons`)) ?? []; }

async function acaoIfood(p: any) {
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

// ---- _shared/assistente.ts ----
// Assistente do dono: entende texto/áudio com IA (function calling) e executa ações reais no banco.
const STATUS: Record<string, string> = { novo: "Novo", preparo: "Em preparo", saiu: "Saiu p/ entrega", entregue: "Entregue", cancelado: "Cancelado" };
const CONFIRMAR = new Set(["cancelar_pedido", "pagar_entregador", "disparo_opcoes_do_dia"]);
const fn = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []) =>
  ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });
const S = { type: "string" }, N = { type: "number" }, B = { type: "boolean" };
const TOOLS = [
  fn("criar_pedido", "Cria um pedido", { cliente: S, itens: { type: "array", items: { type: "object", properties: { produto: S, qtd: N } } }, endereco: S, forma: { type: "string", enum: ["pix", "credito", "debito", "dinheiro"] } }, ["cliente", "itens"]),
  fn("mudar_status", "Muda o status de um pedido", { num: N, status: { type: "string", enum: Object.keys(STATUS) } }, ["num", "status"]),
  fn("atribuir_entregador", "Envia um pedido para um entregador", { num: N, entregador: S }, ["num", "entregador"]),
  fn("marcar_pago", "Marca pedido como pago", { num: N }, ["num"]),
  fn("cancelar_pedido", "Cancela um pedido", { num: N }, ["num"]),
  fn("consultar_pedido", "Mostra um pedido", { num: N }, ["num"]),
  fn("pausar_produto", "Pausa ou reativa um produto do cardápio", { produto: S, pausado: B }, ["produto", "pausado"]),
  fn("mudar_preco", "Muda o preço de um produto", { produto: S, preco: N }, ["produto", "preco"]),
  fn("lancar_despesa", "Lança uma despesa no financeiro", { valor: N, descricao: S, categoria: S }, ["valor", "descricao"]),
  fn("pagar_entregador", "Paga o que o entregador tem a receber hoje", { entregador: S }, ["entregador"]),
  fn("loja_ifood", "Abre ou fecha a loja no iFood", { aberta: B }, ["aberta"]),
  fn("promocao", "Cria, ativa ou pausa uma promoção", { nome: S, descricao: S, ativa: B }, ["nome", "ativa"]),
  fn("disparo_opcoes_do_dia", "Envia as opções do dia e promoções ativas para todos os clientes"),
  fn("follow_up", "Manda mensagem para clientes que não pedem há 3+ dias"),
  fn("relatorio", "Relatório de vendas", { periodo: { type: "string", enum: ["hoje", "ontem", "semana", "mes"] } }, ["periodo"]),
  fn("quem_nao_pagou", "Lista pedidos não pagos"),
];

const inicio = (p: string) => { const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })); d.setHours(0, 0, 0, 0); if (p === "ontem") d.setDate(d.getDate() - 1); if (p === "semana") d.setDate(d.getDate() - 6); if (p === "mes") d.setDate(1); return d.getTime() + 3 * 3600e3; };
const achar = async (tab: string, nome: string) => { const { data } = await db.from(tab).select("*").ilike("nome", `%${nome}%`).limit(1); return data?.[0]; };
const pedido = async (num: number) => (await db.from("pedidos").select("*").eq("num", num).maybeSingle()).data;

async function avisarCliente(p: any, key: string) {
  const c = (await getCfg()).cfg ?? {}; const t = c.msgs?.[key]; if (!c.auto || !t || !p.tel || p.origem === "ifood") return;
  const ent = p.ent_id ? (await db.from("entregadores").select("nome").eq("id", p.ent_id).single()).data : null;
  const txt = t.replace(/\{nome\}/g, p.cliente.split(" ")[0]).replace(/\{num\}/g, p.num).replace(/\{total\}/g, brl(total(p))).replace(/\{entregador\}/g, ent?.nome ?? "nosso entregador").replace(/\{forma\}/g, p.forma).replace(/\{link\}/g, `${env("SITE_URL")}#pedido-${p.num}`);
  await db.rpc("add_msg", { p_tel: p.tel, p_nome: p.cliente, p_msg: { de: "e", t: txt, h: Date.now(), auto: 1, sent: true } });
  await waText(p.tel, txt).catch(() => {});
}
const IFCANC = "Pedido do iFood: o cancelamento precisa ser feito na tela iFood do sistema, onde você escolhe o motivo exigido pelo iFood.";
async function status(p: any, st: string) {
  const hist = { ...(p.hist || {}), [st]: Date.now() };
  await db.from("pedidos").update({ status: st, hist }).eq("id", p.id);
  if (p.origem === "ifood") await acaoIfood({ ...p, status: st }); else await avisarCliente({ ...p, status: st }, st);
}

async function executar(nome: string, a: any): Promise<string> {
  switch (nome) {
    case "criar_pedido": {
      const card = (await db.from("cardapio").select("*")).data ?? [];
      const itens = (a.itens || []).map((i: any) => { const c = card.find((c: any) => c.nome.toLowerCase().includes(String(i.produto).toLowerCase())); return c ? { nome: c.nome, qtd: i.qtd || 1, preco: +c.preco } : null; }).filter(Boolean);
      if (!itens.length) return "Não encontrei esses produtos no cardápio.";
      const p = { num: await proximoNum(), data: Date.now(), origem: "whatsapp", tipo: "marmita", cliente: a.cliente, endereco: a.endereco ?? "", itens, taxa: a.endereco ? 5 : 0, forma: a.forma ?? "pix", status: "novo", obs: "Criado pelo WhatsApp do dono", hist: { novo: Date.now() } };
      await db.from("pedidos").insert(p);
      return `✅ Pedido #${p.num} criado: ${itens.map((i: any) => `${i.qtd}× ${i.nome}`).join(", ")} · ${a.cliente} · ${brl(total(p))}`;
    }
    case "mudar_status": { const p = await pedido(a.num); if (!p) return `Pedido #${a.num} não encontrado.`; if (p.origem === "ifood" && a.status === "cancelado") return IFCANC; await status(p, a.status); return `✅ Pedido #${a.num}: ${STATUS[a.status]}.`; }
    case "atribuir_entregador": { const p = await pedido(a.num), e = await achar("entregadores", a.entregador); if (!p || !e) return "Não achei o pedido ou o entregador."; await db.from("pedidos").update({ ent_id: e.id }).eq("id", p.id); return `✅ #${a.num} enviado para ${e.nome}.`; }
    case "marcar_pago": { const p = await pedido(a.num); if (!p) return "Pedido não encontrado."; await db.from("pedidos").update({ pago: true }).eq("id", p.id); await avisarCliente(p, "pago"); return `✅ #${a.num} marcado como pago.`; }
    case "cancelar_pedido": { const p = await pedido(a.num); if (!p) return "Pedido não encontrado."; if (p.origem === "ifood") return IFCANC; await status(p, "cancelado"); return `✅ Pedido #${a.num} cancelado.`; }
    case "consultar_pedido": { const p = await pedido(a.num); if (!p) return "Pedido não encontrado."; return `📦 #${p.num} · ${p.cliente}\n${p.itens.map((i: any) => `${i.qtd}× ${i.nome}`).join("\n")}\n${brl(total(p))} · ${p.pago ? "pago" : "pendente"} · ${STATUS[p.status]}`; }
    case "pausar_produto": { const c = await achar("cardapio", a.produto); if (!c) return "Produto não encontrado."; await db.from("cardapio").update({ pausado: a.pausado }).eq("id", c.id); return `${a.pausado ? "⏸️ Pausado" : "▶️ Reativado"}: ${c.nome}.`; }
    case "mudar_preco": { const c = await achar("cardapio", a.produto); if (!c) return "Produto não encontrado."; await db.from("cardapio").update({ preco: a.preco }).eq("id", c.id); return `✅ ${c.nome} agora custa ${brl(a.preco)}.`; }
    case "lancar_despesa": await db.from("lancamentos").insert({ data: Date.now(), tipo: "saida", descr: a.descricao, cat: a.categoria ?? "Outros", valor: a.valor }); return `✅ Despesa de ${brl(a.valor)} (${a.descricao}) lançada.`;
    case "pagar_entregador": {
      const e = await achar("entregadores", a.entregador); if (!e) return "Entregador não encontrado."; const i = inicio("hoje");
      const n = (await db.from("pedidos").select("id", { count: "exact", head: true }).eq("ent_id", e.id).eq("status", "entregue").gte("data", i)).count ?? 0;
      const pg = ((await db.from("lancamentos").select("valor").eq("ent_id", e.id).gte("data", i)).data ?? []).reduce((s: number, l: any) => s + +l.valor, 0);
      const v = n * e.por - pg; if (v <= 0) return `${e.nome} não tem nada a receber hoje.`;
      await db.from("lancamentos").insert({ data: Date.now(), tipo: "saida", descr: `Pagamento entregador – ${e.nome}`, cat: "Entregadores", valor: v, ent_id: e.id }); return `✅ ${brl(v)} pagos a ${e.nome}.`;
    }
    case "loja_ifood": { const c = await getCfg(); await setCfg({ cfg: { ...(c.cfg ?? {}), lojaAberta: a.aberta } });
      // Se o módulo Merchant estiver habilitado, use a API de interrupções para fechar/abrir a loja no iFood.
      return a.aberta ? "🟢 Loja aberta." : "🔴 Loja fechada."; }
    case "promocao": { const p = await achar("promocoes", a.nome); if (p) await db.from("promocoes").update({ ativo: a.ativa }).eq("id", p.id); else await db.from("promocoes").insert({ nome: a.nome, descr: a.descricao ?? "", ativo: a.ativa }); return `✅ Promoção "${a.nome}" ${a.ativa ? "ativa" : "pausada"}.`; }
    case "disparo_opcoes_do_dia": {
      const pr = (await db.from("promocoes").select("*").eq("ativo", true)).data ?? [];
      const txt = `🍔 Hoje na Forasteiros!\n${pr.map((x: any) => `🔥 ${x.nome}: ${x.descr}`).join("\n")}\n\nPeça pelo WhatsApp 🛵`;
      const cl = (await db.from("conversas").select("tel,nome").eq("dono", false)).data ?? []; let ok = 0;
      for (const c of cl) if (c.tel) { await waText(c.tel, txt, "marketing").then(() => ok++).catch(() => {}); }
      return `✅ Disparo enviado para ${ok} clientes. (Fora da janela de 24h a Meta exige modelo aprovado.)`;
    }
    case "follow_up": {
      const lim = Date.now() - 3 * 864e5; const ps = (await db.from("pedidos").select("cliente,tel,data").neq("status", "cancelado")).data ?? [];
      const ult: Record<string, any> = {}; ps.forEach((p: any) => { if (p.tel && (!ult[p.tel] || ult[p.tel].data < p.data)) ult[p.tel] = p; });
      const alvo = Object.values(ult).filter((p: any) => p.data < lim); for (const p of alvo) await waText(p.tel, `Oi, ${p.cliente.split(" ")[0]}! Sentimos sua falta na Forasteiros 🍔 Bora pedir hoje?`, "marketing").catch(() => {});
      return `✅ Follow-up enviado para ${alvo.length} clientes.`;
    }
    case "relatorio": return await relatorio(a.periodo);
    case "quem_nao_pagou": { const ps = (await db.from("pedidos").select("*").eq("pago", false).neq("status", "cancelado")).data ?? []; return ps.length ? `💸 ${ps.length} em aberto (${brl(ps.reduce((s: number, p: any) => s + total(p), 0))}):\n` + ps.slice(0, 10).map((p: any) => `• #${p.num} ${p.cliente}: ${brl(total(p))}`).join("\n") : "Ninguém devendo 👏"; }
  }
  return "Não entendi.";
}

async function relatorio(periodo = "hoje") {
  const a = inicio(periodo), b = periodo === "ontem" ? inicio("hoje") : Date.now() + 1;
  const ps = ((await db.from("pedidos").select("*").gte("data", a).lt("data", b)).data ?? []).filter((p: any) => p.status !== "cancelado");
  const card = (await db.from("cardapio").select("nome,custo")).data ?? [];
  const custo = (p: any) => p.itens.reduce((s: number, i: any) => s + i.qtd * +(card.find((c: any) => c.nome === i.nome)?.custo ?? i.preco * 0.4), 0);
  const f = ps.filter((p: any) => p.pago).reduce((s: number, p: any) => s + total(p), 0), cmv = ps.filter((p: any) => p.pago).reduce((s: number, p: any) => s + custo(p), 0);
  const canal = (k: string) => { const l = ps.filter((p: any) => p.origem === k); return `• ${({ whatsapp: "WhatsApp", casa: "Balcão", ifood: "iFood" } as any)[k]}: ${l.length} · ${brl(l.reduce((s: number, p: any) => s + total(p), 0))}`; };
  const ab = ps.filter((p: any) => !p.pago);
  return `📊 Forasteiros · ${periodo}\n${ps.length} pedidos · ${brl(ps.reduce((s: number, p: any) => s + total(p), 0))}\n${["whatsapp", "casa", "ifood"].map(canal).join("\n")}\nRecebido ${brl(f)} · custo ${brl(cmv)} · lucro bruto ${brl(f - cmv)}\nEm aberto: ${ab.length} (${brl(ab.reduce((s: number, p: any) => s + total(p), 0))})`;
}

// comandos simples quando não há chave da OpenAI (texto; áudio precisa da IA para transcrever)
async function semIA(texto: string): Promise<string> {
  const t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (!t) return "Recebi um áudio, mas para entender áudios o assistente precisa da chave da OpenAI. Mande por texto, ex.: \"vendas de hoje\".";
  if (/vend|relat|resumo|faturamento|caixa/.test(t)) return relatorio(/semana|7 dias/.test(t) ? "semana" : /ontem/.test(t) ? "ontem" : /mes/.test(t) ? "mes" : "hoje");
  const m = t.match(/#?(\d{3,6})\s*(saiu|preparo|preparando|entregue|entregou|pronto|cancela)/) || t.match(/(saiu|preparo|entregue|pronto|cancela)\D*#?(\d{3,6})/);
  if (m) {
    const num = /\d/.test(m[1]) ? m[1] : m[2], acao = /\d/.test(m[1]) ? m[2] : m[1];
    const st = /saiu/.test(acao) ? "saiu" : /prep/.test(acao) ? "preparo" : /entreg/.test(acao) ? "entregue" : /cancel/.test(acao) ? "cancelado" : "preparo";
    return executar(st === "cancelado" ? "cancelar_pedido" : "mudar_status", { num: +num, status: st });
  }
  return "Comandos disponíveis sem IA: \"vendas de hoje\", \"vendas da semana\", \"1052 saiu\", \"1052 entregue\", \"1052 preparo\". Para conversar livremente e por áudio, cadastre a chave da OpenAI.";
}

async function assistente(texto: string, telDono: string) {
  const responder = async (t: string, acoes: unknown = null) => {
    await db.rpc("add_msg", { p_tel: telDono, p_nome: "Dono · Assistente", p_dono: true, p_msg: { de: "e", t, h: Date.now(), sent: true } });
    await waText(telDono, t, "dono").catch(() => {}); await db.from("assistente_log").insert({ comando: texto, resposta: t, acoes });
  };
  const cfg = await getCfg(); const pend = cfg.agPend;
  if (pend && /^\s*(sim|confirmo|pode|ok)\b/i.test(texto)) { await setCfg({ agPend: null }); return responder(await executar(pend.nome, pend.args), pend); }
  if (pend && /^\s*(n[aã]o|cancela)\b/i.test(texto)) { await setCfg({ agPend: null }); return responder("Ok, não fiz nada."); }
  if (!env("OPENAI_API_KEY")) return responder(await semIA(texto));
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: env("OPENAI_MODEL") || "gpt-4o-mini", tools: TOOLS, messages: [
      { role: "system", content: "Você é o assistente da hamburgueria Forasteiros no WhatsApp do dono. Converta cada pedido do dono em chamadas de função (pode chamar várias). Se não houver ação, responda curto em português." },
      { role: "user", content: texto }] }),
  });
  const msg = (await r.json()).choices?.[0]?.message;
  const calls = msg?.tool_calls ?? [];
  if (!calls.length) return responder(msg?.content || "Não entendi. Ex.: \"1052 saiu\", \"acabou o bacon\", \"vendas de hoje\".");
  const out: string[] = [];
  for (const c of calls) {
    const nome = c.function.name, args = JSON.parse(c.function.arguments || "{}");
    if (CONFIRMAR.has(nome)) { await setCfg({ agPend: { nome, args } }); out.push(`⚠️ Confirmar: ${nome.replace(/_/g, " ")} ${JSON.stringify(args)}? Responda SIM.`); break; }
    out.push(await executar(nome, args));
  }
  return responder(out.join("\n"), calls.map((c: any) => c.function));
}

// ---- whatsapp-webhook/index.ts ----
// Recebe mensagens do WhatsApp Cloud API. Clientes -> conversas do sistema. Número do dono -> assistente.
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
