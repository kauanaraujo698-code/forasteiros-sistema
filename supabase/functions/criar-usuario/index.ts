// Cria login de funcionário/entregador. Só administradores podem chamar.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { db, env, json, cors } from "../_shared/util.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const quem = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await quem.auth.getUser();
  const { data: eu } = await db.from("perfis").select("role").eq("id", user?.id ?? "").maybeSingle();
  if (eu?.role !== "admin") return json({ erro: "apenas admin" }, 403);
  const { nome, login, senha, role, ent_id } = await req.json();
  const email = String(login).includes("@") ? login : `${login}@forasteiros.app`;
  const { data, error } = await db.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) return json({ erro: error.message }, 400);
  let ent = ent_id;
  if (role === "entregador" && !ent) {
    const { data: e } = await db.from("entregadores").insert({ nome, trk: `FOR-${nome.toUpperCase().normalize("NFD").replace(/[^A-Z]/g, "")}-${1000 + Math.floor(Math.random() * 8999)}` }).select("id").single();
    ent = e?.id;
  }
  await db.from("perfis").insert({ id: data.user.id, nome, login, role, ent_id: ent });
  return json({ ok: true });
});
