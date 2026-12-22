// Recebe posições do app Traccar Client (protocolo OsmAnd: ?id=&lat=&lon=&speed=&batt=)
import { db, json } from "../_shared/util.ts";

Deno.serve(async (req) => {
  const u = new URL(req.url);
  let q: Record<string, string> = Object.fromEntries(u.searchParams);
  if (req.method === "POST") {
    const t = await req.text();
    try { const j = JSON.parse(t); const l = j.location ?? j; q = { id: j.device_id ?? q.id, lat: l.coords?.latitude ?? l.lat, lon: l.coords?.longitude ?? l.lon, speed: l.coords?.speed ?? l.speed, batt: l.battery?.level ?? l.batt, ...q }; }
    catch { Object.assign(q, Object.fromEntries(new URLSearchParams(t))); }
  }
  const lat = +q.lat, lon = +q.lon;
  if (!q.id || !isFinite(lat) || !isFinite(lon)) return json({ erro: "parâmetros" }, 400);
  const { data: e } = await db.from("entregadores").select("id").eq("trk", q.id).maybeSingle();
  if (!e) return json({ erro: "código desconhecido" }, 404);
  await db.from("entregadores").update({ lat, lon, online: true, visto_em: new Date().toISOString() }).eq("id", e.id);
  await db.from("posicoes").insert({ ent_id: e.id, lat, lon, velocidade: +q.speed || null, bateria: +q.batt || null });
  return json({ ok: true });
});
