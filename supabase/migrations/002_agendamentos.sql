-- Rodar DEPOIS de publicar as funções. Troque shsilurxicojnpvacmmx pelo ID do projeto.
-- iFood: polling a cada 30 segundos (exigência da homologação)
select cron.schedule('ifood-poll', '30 seconds',
  $$ select net.http_post(url := 'https://shsilurxicojnpvacmmx.supabase.co/functions/v1/ifood-poll', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb) $$);

-- Relatório diário do dono (a função confere o horário configurado)
select cron.schedule('relatorio-diario', '*/5 * * * *',
  $$ select net.http_post(url := 'https://shsilurxicojnpvacmmx.supabase.co/functions/v1/relatorio-diario', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb) $$);

-- Entregador sem posição há 5 min fica offline
select cron.schedule('entregador-offline', '* * * * *',
  $$ update public.entregadores set online = false where online and visto_em < now() - interval '5 minutes' $$);
