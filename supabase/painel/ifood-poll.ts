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

// ---- ifood-poll/index.ts ----
// Executado a cada 30 s (pg_cron): busca eventos do iFood, grava/atualiza pedidos e confirma o recebimento (acknowledgment).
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
