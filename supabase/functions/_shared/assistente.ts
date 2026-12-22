// Assistente do dono: entende texto/áudio com IA (function calling) e executa ações reais no banco.
import { db, env, waText, brl, total, getCfg, setCfg, proximoNum } from "./util.ts";
import { acaoIfood } from "./ifood.ts";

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

export async function avisarCliente(p: any, key: string) {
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

export async function relatorio(periodo = "hoje") {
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

export async function assistente(texto: string, telDono: string) {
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
