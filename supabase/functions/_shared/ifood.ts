// Cliente da iFood Merchant API (módulos Order + Events)
import { db, env, getCfg, setCfg } from "./util.ts";
const API = "https://merchant-api.ifood.com.br";

export async function token(): Promise<string> {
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
export async function ifood(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (r.status === 204) return null; const t = await r.text(); if (!r.ok) throw new Error(`iFood ${r.status}: ${t}`); return t ? JSON.parse(t) : null;
}

// envia ao iFood a ação equivalente ao status do sistema
export async function acaoIfood(p: { ifood_id: string; status: string; aceito: boolean }) {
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
