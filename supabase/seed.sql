-- Dados iniciais da Forasteiros (cardápio da demo; ajuste preços e custos reais)
insert into public.cardapio (nome, cat, preco, custo) values
 ('Forasteiro Clássico','Burgers',32,12.16),('Cheddar Bacon','Burgers',38,14.44),('Smash Duplo','Burgers',36,13.68),('Forasteiro Monstro','Burgers',46,17.48),
 ('Combo Casal','Combos',89,33.82),('Combo Clássico','Combos',45,17.10),
 ('Batata frita','Porções',18,6.84),('Onion rings','Porções',22,8.36),
 ('Milkshake','Bebidas',19,8.55),('Refrigerante lata','Bebidas',6,2.70),('Refrigerante 2L','Bebidas',14,6.30),('Suco natural','Bebidas',9,4.05);

insert into public.config (id, dados) values (1, jsonb_build_object('cfg', jsonb_build_object(
  'taxa',5,'cidade','Campinas - SP','premio',500,'pts',1,'auto',true,'lojaAberta',true,
  'dono','(19) 00000-0000','relh','23:30','lojaLat',-22.8858,'lojaLon',-47.0700,
  'trkUrl','https://shsilurxicojnpvacmmx.supabase.co/functions/v1/traccar'
), 'seq', 1000)) on conflict (id) do nothing;

insert into public.promocoes (nome, descr, ativo) values ('Terça do Smash','Smash Duplo por R$ 29 às terças', true);
-- A conversa do assistente do dono é criada automaticamente na primeira mensagem do número autorizado.
