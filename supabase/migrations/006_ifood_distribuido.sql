-- Vínculo da loja com o app distribuído do iFood (tokens ficam só no servidor)
create table if not exists public.ifood_conta (
  id int primary key default 1 check (id = 1),
  access text, refresh text, exp bigint, verifier text,
  merchant_id text, merchant_nome text, status jsonb, atualizado timestamptz default now()
);
insert into public.ifood_conta (id) values (1) on conflict do nothing;
alter table public.ifood_conta enable row level security; -- sem políticas: só a chave de serviço

-- o sistema lê apenas o resumo (sem tokens)
create or replace function public.ifood_status() returns json language sql stable security definer set search_path = public as
$$ select json_build_object('vinculado', refresh is not null, 'merchant', merchant_nome, 'merchant_id', merchant_id, 'status', status, 'atualizado', atualizado)
   from public.ifood_conta where id = 1 and meu_papel() in ('admin','funcionario') $$;
grant execute on function public.ifood_status() to authenticated;
