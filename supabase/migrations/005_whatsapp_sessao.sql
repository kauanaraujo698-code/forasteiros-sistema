-- Login do WhatsApp e memória da trava guardados no banco (a ponte pode rodar em servidor com disco temporário)
create table if not exists public.wa_sessao (id text primary key, dados text not null, atualizado timestamptz default now());
alter table public.wa_sessao enable row level security; -- sem políticas: só a chave de serviço acessa

-- "cutucão" a cada 10 min para o servidor grátis (Render) não dormir. Troque o endereço se mudar.
select cron.schedule('ponte-acordada', '*/10 * * * *',
  $$ select net.http_get(url := 'https://forasteiros-ponte.onrender.com/saude') $$);
