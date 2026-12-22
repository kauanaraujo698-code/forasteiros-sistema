-- WhatsApp por QR code (ponte própria): fila de envio e estado da conexão
create table if not exists public.wa_saida (
  id bigserial primary key, para text not null, corpo jsonb not null,
  criado timestamptz default now(), enviado timestamptz, erro text
);
alter table public.wa_saida enable row level security; -- só a ponte e as funções (chave de serviço) acessam

create table if not exists public.wa_status (
  id int primary key default 1 check (id = 1),
  status text default 'desconectado', qr text, numero text, comando text, info jsonb, atualizado timestamptz default now()
);
insert into public.wa_status (id) values (1) on conflict do nothing;
alter table public.wa_status enable row level security;
create policy wa_status_ler on public.wa_status for select to authenticated using (meu_papel() in ('admin','funcionario'));
create policy wa_status_cmd on public.wa_status for update to authenticated using (meu_papel() = 'admin') with check (meu_papel() = 'admin');

alter publication supabase_realtime add table public.wa_saida, public.wa_status;
