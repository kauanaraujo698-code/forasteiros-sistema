import { createClient } from "npm:@supabase/supabase-js@2.45.4";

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
async function waSend(to: string, body: Record<string, unknown>) {
  const r = await fetch(`${GRAPH}/${env("WHATSAPP_PHONE_ID")}/messages`, {
    method: "POST", headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: waNum(to), ...body }),
  });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j?.error?.message || "erro WhatsApp"), { code: j?.error?.code });
  return j;
}
const waText = (to: string, text: string) => waSend(to, { type: "text", text: { body: text } });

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

// Cliente da iFood Merchant API (módulos Order + Events)
const API = "https://merchant-api.ifood.com.br";

async function token(): Promise<string> {
  const c = await getCfg();
  if (c.ifoodToken && c.ifoodExp > Date.now() + 60000) return c.ifoodToken;
  const r = await fetch(`${API}/authentication/v1.0/oauth/token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grantType: "client_credentials", clientId: env("IFOOD_CLIENT_ID"), clientSecret: env("IFOOD_CLIENT_SECRET") }),
  });
  const j = await r.json(); if (!j.accessToken) throw new Error("iFood: falha no token");
  await setCfg({ ifoodToken: j.accessToken, ifoodExp: Date.now() + (j.expiresIn ?? 3600) * 1000 });
  return j.accessToken;
}
async function ifood(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (r.status === 204) return null; const t = await r.text(); if (!r.ok) throw new Error(`iFood ${r.status}: ${t}`); return t ? JSON.parse(t) : null;
}

// envia ao iFood a ação equivalente ao status do sistema
async function acaoIfood(p: { ifood_id: string; status: string; aceito: boolean }) {
  const id = p.ifood_id; if (!id) return;
  const log = async (t: string) => { const c = await getCfg(); await setCfg({ iflog: [{ h: Date.now(), t }, ...(c.iflog || [])].slice(0, 50) }); };
  if (p.status === "novo" && p.aceito) { await ifood(`/order/v1.0/orders/${id}/confirm`, { method: "POST" }); return log(`iFood ${id} → confirmado`); }
  if (p.status === "preparo") { await ifood(`/order/v1.0/orders/${id}/startPreparation`, { method: "POST" }); return log(`iFood ${id} → em preparo`); }
  if (p.status === "saiu") { await ifood(`/order/v1.0/orders/${id}/dispatch`, { method: "POST" }); return log(`iFood ${id} → despachado`); }
  if (p.status === "cancelado") {
    const motivos = await ifood(`/order/v1.0/orders/${id}/cancellationReasons`);
    const m = (motivos || [])[0]; if (!m) return;
    await ifood(`/order/v1.0/orders/${id}/requestCancellation`, { method: "POST", body: JSON.stringify({ reason: m.description, cancellationCode: m.cancelCodeId }) });
    return log(`iFood ${id} → cancelamento solicitado (${m.description})`);
  }
  // "entregue": com entrega própria o iFood conclui sozinho após o despacho
}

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
    case "mudar_status": { const p = await pedido(a.num); if (!p) return `Pedido #${a.num} não encontrado.`; await status(p, a.status); return `✅ Pedido #${a.num}: ${STATUS[a.status]}.`; }
    case "atribuir_entregador": { const p = await pedido(a.num), e = await achar("entregadores", a.entregador); if (!p || !e) return "Não achei o pedido ou o entregador."; await db.from("pedidos").update({ ent_id: e.id }).eq("id", p.id); return `✅ #${a.num} enviado para ${e.nome}.`; }
    case "marcar_pago": { const p = await pedido(a.num); if (!p) return "Pedido não encontrado."; await db.from("pedidos").update({ pago: true }).eq("id", p.id); await avisarCliente(p, "pago"); return `✅ #${a.num} marcado como pago.`; }
    case "cancelar_pedido": { const p = await pedido(a.num); if (!p) return "Pedido não encontrado."; await status(p, "cancelado"); return `✅ Pedido #${a.num} cancelado.`; }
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
      for (const c of cl) if (c.tel) { await waText(c.tel, txt).then(() => ok++).catch(() => {}); }
      return `✅ Disparo enviado para ${ok} clientes. (Fora da janela de 24h a Meta exige modelo aprovado.)`;
    }
    case "follow_up": {
      const lim = Date.now() - 3 * 864e5; const ps = (await db.from("pedidos").select("cliente,tel,data").neq("status", "cancelado")).data ?? [];
      const ult: Record<string, any> = {}; ps.forEach((p: any) => { if (p.tel && (!ult[p.tel] || ult[p.tel].data < p.data)) ult[p.tel] = p; });
      const alvo = Object.values(ult).filter((p: any) => p.data < lim); for (const p of alvo) await waText(p.tel, `Oi, ${p.cliente.split(" ")[0]}! Sentimos sua falta na Forasteiros 🍔 Bora pedir hoje?`).catch(() => {});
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

async function assistente(texto: string, telDono: string) {
  const responder = async (t: string, acoes: unknown = null) => {
    await db.rpc("add_msg", { p_tel: telDono, p_nome: "Dono · Assistente", p_dono: true, p_msg: { de: "e", t, h: Date.now(), sent: true } });
    await waText(telDono, t).catch(() => {}); await db.from("assistente_log").insert({ comando: texto, resposta: t, acoes });
  };
  const cfg = await getCfg(); const pend = cfg.agPend;
  if (pend && /^\s*(sim|confirmo|pode|ok)\b/i.test(texto)) { await setCfg({ agPend: null }); return responder(await executar(pend.nome, pend.args), pend); }
  if (pend && /^\s*(n[aã]o|cancela)\b/i.test(texto)) { await setCfg({ agPend: null }); return responder("Ok, não fiz nada."); }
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
