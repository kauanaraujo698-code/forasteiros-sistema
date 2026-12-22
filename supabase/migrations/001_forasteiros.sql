-- Forasteiros – esquema oficial
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Perfis de acesso (ligados ao Supabase Auth)
create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  login text unique not null,
  role text not null check (role in ('admin','financeiro','funcionario','entregador')),
  ent_id text,
  criado_em timestamptz default now()
);

create table public.cardapio (
  id text primary key default gen_random_uuid()::text,
  nome text not null, cat text not null,
  preco numeric(10,2) not null default 0, custo numeric(10,2) not null default 0,
  pausado boolean not null default false
);

create table public.entregadores (
  id text primary key default gen_random_uuid()::text,
  nome text not null, tel text, por numeric(10,2) not null default 4,
  trk text unique not null,             -- código usado no app Traccar Client
  online boolean not null default false,
  lat double precision, lon double precision, visto_em timestamptz
);

create table public.pedidos (
  id text primary key default gen_random_uuid()::text,
  num integer unique not null,
  data bigint not null default (extract(epoch from now())*1000)::bigint,
  origem text not null check (origem in ('whatsapp','casa','ifood')),
  tipo text not null default 'marmita',
  cliente text not null, tel text, endereco text,
  itens jsonb not null default '[]',
  manual numeric(10,2) default 0, taxa numeric(10,2) default 0,
  ent_id text references public.entregadores(id) on delete set null,
  forma text default 'pix', pago boolean default false,
  status text not null default 'novo' check (status in ('novo','preparo','saiu','entregue','cancelado')),
  obs text, anuncio text, prio boolean default false, aceito boolean default true,
  ifood_id text unique, hist jsonb default '{}',
  criado_em timestamptz default now()
);
create index on public.pedidos (data desc);
create index on public.pedidos (ent_id, status);
create sequence if not exists public.pedido_num start 1001;

create table public.lancamentos (
  id text primary key default gen_random_uuid()::text,
  data bigint not null, tipo text not null check (tipo in ('entrada','saida')),
  descr text not null, cat text, valor numeric(10,2) not null,
  ent_id text references public.entregadores(id) on delete set null
);

create table public.promocoes (
  id text primary key default gen_random_uuid()::text,
  nome text not null, descr text, ativo boolean default true
);

create table public.conversas (
  id text primary key default gen_random_uuid()::text,
  nome text not null, tel text unique, nao integer default 0, ped integer default 0,
  dono boolean default false,
  msgs jsonb not null default '[]'      -- [{de:'c'|'e', t, h, audio?, voz?, auto?, sent?}]
);

create table public.config (id integer primary key default 1 check (id = 1), dados jsonb not null default '{}');

create table public.posicoes (
  id bigserial primary key, ent_id text references public.entregadores(id) on delete cascade,
  lat double precision not null, lon double precision not null, velocidade double precision, bateria double precision,
  em timestamptz default now()
);
create index on public.posicoes (ent_id, em desc);

create table public.ifood_eventos (id text primary key, code text, order_id text, payload jsonb, recebido_em timestamptz default now());
create table public.assistente_log (id bigserial primary key, comando text, resposta text, acoes jsonb, em timestamptz default now());

-- ---------- funções auxiliares ----------
create or replace function public.meu_papel() returns text language sql stable security definer set search_path = public as
$$ select role from public.perfis where id = auth.uid() $$;
create or replace function public.meu_entregador() returns text language sql stable security definer set search_path = public as
$$ select ent_id from public.perfis where id = auth.uid() $$;

-- acrescenta mensagem numa conversa (usado pelas Edge Functions)
create or replace function public.add_msg(p_tel text, p_nome text, p_msg jsonb, p_dono boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  insert into conversas (nome, tel, dono, msgs, nao) values (p_nome, p_tel, p_dono, jsonb_build_array(p_msg), case when p_msg->>'de'='c' then 1 else 0 end)
  on conflict (tel) do update set msgs = conversas.msgs || p_msg,
    nao = conversas.nao + case when p_msg->>'de'='c' then 1 else 0 end
  returning id into v_id;
  return v_id;
end $$;

-- página pública de acompanhamento: só dados mínimos do pedido
create or replace function public.rastrear(p_num integer) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'pedido', jsonb_build_object('id',p.id,'num',p.num,'data',p.data,'origem',p.origem,'tipo',p.tipo,'cliente',split_part(p.cliente,' ',1),'tel','',
      'endereco',p.endereco,'itens',p.itens,'manual',p.manual,'taxa',p.taxa,'ent_id',p.ent_id,'forma',p.forma,'pago',p.pago,'status',p.status,'hist',p.hist),
    'entregador', case when e.id is null then null else jsonb_build_object('id',e.id,'nome',e.nome,'por',0,'trk','','online',e.online,'lat',e.lat,'lon',e.lon) end)
  from pedidos p left join entregadores e on e.id = p.ent_id where p.num = p_num and p.criado_em > now() - interval '2 days'
$$;
grant execute on function public.rastrear(integer) to anon;

-- ---------- segurança (RLS) ----------
alter table public.perfis enable row level security;
alter table public.cardapio enable row level security;
alter table public.entregadores enable row level security;
alter table public.pedidos enable row level security;
alter table public.lancamentos enable row level security;
alter table public.promocoes enable row level security;
alter table public.conversas enable row level security;
alter table public.config enable row level security;
alter table public.posicoes enable row level security;
alter table public.ifood_eventos enable row level security;
alter table public.assistente_log enable row level security;

-- equipe interna (admin, financeiro, funcionário): acesso operacional completo
do $$ declare t text; begin
  foreach t in array array['cardapio','pedidos','lancamentos','promocoes','conversas','config','entregadores'] loop
    execute format('create policy equipe_all on public.%I for all to authenticated using (meu_papel() in (''admin'',''financeiro'',''funcionario'')) with check (meu_papel() in (''admin'',''financeiro'',''funcionario''))', t);
  end loop; end $$;
-- só admin e financeiro mexem no financeiro
drop policy equipe_all on public.lancamentos;
create policy fin_all on public.lancamentos for all to authenticated using (meu_papel() in ('admin','financeiro')) with check (meu_papel() in ('admin','financeiro'));
create policy func_le_lanc on public.lancamentos for select to authenticated using (meu_papel() = 'funcionario');

-- entregador: vê cardápio e config, só os próprios pedidos e o próprio cadastro
create policy ent_le_card on public.cardapio for select to authenticated using (meu_papel() = 'entregador');
create policy ent_le_cfg on public.config for select to authenticated using (meu_papel() = 'entregador');
create policy ent_ped_sel on public.pedidos for select to authenticated using (meu_papel() = 'entregador' and ent_id = meu_entregador());
create policy ent_ped_upd on public.pedidos for update to authenticated using (meu_papel() = 'entregador' and ent_id = meu_entregador()) with check (ent_id = meu_entregador());
create policy ent_eu on public.entregadores for select to authenticated using (meu_papel() = 'entregador');
create policy ent_eu_upd on public.entregadores for update to authenticated using (id = meu_entregador());
create policy ent_conv on public.conversas for all to authenticated using (meu_papel() = 'entregador') with check (meu_papel() = 'entregador');

-- perfis: cada um lê o seu; admin lê e gerencia todos
create policy perfil_eu on public.perfis for select to authenticated using (id = auth.uid() or meu_papel() in ('admin','financeiro','funcionario'));
create policy perfil_admin on public.perfis for all to authenticated using (meu_papel() = 'admin') with check (meu_papel() = 'admin');
create policy pos_equipe on public.posicoes for select to authenticated using (meu_papel() in ('admin','financeiro','funcionario'));
create policy log_admin on public.assistente_log for select to authenticated using (meu_papel() = 'admin');
create policy ifood_equipe on public.ifood_eventos for select to authenticated using (meu_papel() in ('admin','funcionario'));

-- ---------- tempo real ----------
alter publication supabase_realtime add table public.pedidos, public.entregadores, public.conversas, public.cardapio, public.lancamentos, public.promocoes, public.config, public.perfis;

-- ---------- áudios do WhatsApp ----------
insert into storage.buckets (id, name, public) values ('audios','audios', true) on conflict do nothing;
create policy audios_upload on storage.objects for insert to authenticated with check (bucket_id = 'audios');
create policy audios_ler on storage.objects for select using (bucket_id = 'audios');
