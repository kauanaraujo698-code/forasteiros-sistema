-- Detalhes do pedido iFood (pagamento, cupons, documento, retirada, negociação)
alter table public.pedidos add column if not exists ifood jsonb;
update public.pedidos set tipo = 'entrega' where origem = 'ifood' and tipo = 'marmita';
