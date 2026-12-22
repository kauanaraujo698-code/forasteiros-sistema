# Forasteiros – Sistema oficial

Sistema de gestão da hamburgueria Forasteiros: pedidos (WhatsApp, balcão, iFood), WhatsApp integrado, assistente no WhatsApp do dono, entregas com rotas e rastreamento, financeiro com precificação e marketing.

```
web/                  site (HTML + JS puro, hospedagem estática)
  index.html          telas
  app.js              lógica das telas
  db.js               ligação com o Supabase (login, dados, tempo real, áudio, mapas)
  config.js           ⚠️ preencher URL e chave do Supabase
supabase/
  migrations/001_forasteiros.sql   banco, permissões (RLS), tempo real, bucket de áudios
  migrations/002_agendamentos.sql  iFood a cada 30 s, relatório diário, entregador offline
  seed.sql            cardápio inicial, configuração e promoção
  config.toml         funções públicas (webhooks)
  functions/          Edge Functions (Deno)
```

Sem `config.js` preenchido o site abre em **modo demonstração** (dados só no navegador).

---

## 1. Subir no Supabase (fazemos juntos)

1. Criar o projeto no Supabase (região São Paulo). Anotar **Project ID**, **URL**, **anon key** e **service_role key**.
2. Em *Database → Extensions*, ligar **pg_cron** e **pg_net**.
3. *SQL Editor* → rodar `migrations/001_forasteiros.sql` e depois `seed.sql`.
4. Publicar as funções (Supabase CLI):
   ```bash
   supabase login
   supabase link --project-ref SEU-PROJETO
   supabase functions deploy whatsapp-webhook enviar-whatsapp traccar ifood-poll ifood-acao criar-usuario relatorio-diario
   ```
5. Cadastrar os segredos (*Edge Functions → Secrets* ou `supabase secrets set`):

   | Segredo | O que é |
   |---|---|
   | `SITE_URL` | endereço público do site (links de acompanhamento) |
   | `WHATSAPP_TOKEN` | token permanente da WhatsApp Cloud API |
   | `WHATSAPP_PHONE_ID` | Phone number ID do número da loja |
   | `WHATSAPP_VERIFY_TOKEN` | senha que você inventa para validar o webhook |
   | `WHATSAPP_TEMPLATE_AVISO` | (opcional) nome do modelo aprovado para avisos fora da janela de 24 h |
   | `DONO_WHATSAPP` | WhatsApp pessoal do dono, ex.: 5519999999999 |
   | `OPENAI_API_KEY` | transcrição de áudio e interpretação dos comandos do dono |
   | `OPENAI_MODEL` | (opcional) padrão `gpt-4o-mini` |
   | `IFOOD_CLIENT_ID` / `IFOOD_CLIENT_SECRET` | credenciais do aplicativo no Portal do Desenvolvedor iFood |

6. Editar `migrations/002_agendamentos.sql` (trocar `SEU-PROJETO`) e rodar no SQL Editor.
   Rode a parte do iFood só quando as credenciais do iFood estiverem cadastradas.
7. Criar o primeiro administrador:
   - *Authentication → Users → Add user*: e-mail `admin@forasteiros.app` + senha (marcar "auto confirm").
   - SQL: `insert into perfis (id, nome, login, role) select id, 'Administrador', 'admin', 'admin' from auth.users where email = 'admin@forasteiros.app';`
   - Os demais usuários (financeiro, atendentes, entregadores) são criados pela tela **Usuários** do sistema.
8. Preencher `web/config.js` com URL, anon key e `SITE_URL`.
9. Hospedar a pasta `web/` (Netlify, Vercel ou GitHub Pages; é só arrastar a pasta). Login: `admin` + senha (o sistema completa `@forasteiros.app`).
10. Em *Configurações* do sistema (cardápio / WhatsApp), ajustar taxa de entrega, número do dono, horário do relatório e **latitude/longitude da loja** (`lojaLat`/`lojaLon` na tabela `config`).

## 2. WhatsApp Cloud API

1. Em developers.facebook.com: criar app do tipo *Business* → produto **WhatsApp** → adicionar o número da loja e gerar **token permanente** (usuário do sistema).
2. Webhook: URL `https://SEU-PROJETO.supabase.co/functions/v1/whatsapp-webhook`, token = `WHATSAPP_VERIFY_TOKEN`, assinar o campo **messages**.
3. O número usado na Cloud API não fica mais no app WhatsApp Business comum do celular (a loja passa a atender pelo sistema).
4. Fora da janela de 24 h desde a última mensagem do cliente, a Meta só aceita **modelos aprovados**: crie um modelo "aviso de pedido" com uma variável `{{1}}` e coloque o nome em `WHATSAPP_TEMPLATE_AVISO`.
5. Ligações pelo número da loja (Calling API) podem ser ligadas depois no mesmo app da Meta.

## 3. Assistente no WhatsApp do dono

- Só responde ao número `DONO_WHATSAPP`. Texto ou áudio (áudio é transcrito).
- A IA transforma a frase em ações reais: criar pedido, mudar status, mandar para entregador, marcar pago, cancelar (pede **SIM**), pausar produto, preço, despesa, pagar entregador (pede **SIM**), abrir/fechar loja, promoções, disparo (pede **SIM**), follow-up, relatórios.
- Tudo fica registrado em `assistente_log`. Relatório diário no horário `relh` (padrão 23:30).

## 4. Rastreamento dos entregadores (Traccar Client, grátis)

1. O entregador instala **Traccar Client** (Android/iPhone).
2. *Identificador do dispositivo* = código do entregador no sistema (ex.: `FOR-MARCOS-5322`, botão "Enviar pelo WhatsApp" na aba Entregas → Ao vivo).
3. *URL do servidor* = `https://SEU-PROJETO.supabase.co/functions/v1/traccar` · frequência 30 s · ligar o serviço.
4. Sem posição por 5 min, o entregador aparece como offline.

## 5. iFood – checklist de homologação

- [ ] Conta no Portal do Desenvolvedor com CNPJ da Criar Araújo; app com módulos **Order** e **Events**.
- [ ] Credenciais de teste em `IFOOD_CLIENT_ID/SECRET`; loja de teste autorizada.
- [ ] Polling a cada 30 s (`002_agendamentos.sql`) e acknowledgment de todos os eventos (feito em `ifood-poll`).
- [ ] Eventos duplicados descartados (tabela `ifood_eventos`).
- [ ] Pedido aparece com alerta e é confirmado em menos de 8 min (botão Aceitar → `ifood-acao` → `/confirm`).
- [ ] Iniciar preparo → `/startPreparation`; Saiu → `/dispatch`; Cancelar → motivos + `/requestCancellation`.
- [ ] Cancelamento vindo do iFood muda o pedido para cancelado.
- [ ] Abrir ticket de homologação em "Meus apps"; após aprovação, criar o app de produção e autorizar a loja da Forasteiros (Merchant ID).

## 6. Custos mensais estimados

| Item | Custo |
|---|---|
| Supabase (plano grátis; Pro US$ 25 se passar dos limites) | R$ 0 a ~R$ 150 |
| Hospedagem do site (Netlify/Vercel/GitHub Pages) | R$ 0 |
| WhatsApp Cloud API: respostas a clientes dentro de 24 h | grátis |
| WhatsApp: modelos de aviso/marketing fora da janela | centavos por mensagem (tabela da Meta) |
| OpenAI (áudios + comandos do dono) | ~R$ 5 a R$ 20 |
| Traccar Client, OpenStreetMap, links do Google Maps | R$ 0 |
| iFood Merchant API | R$ 0 (homologação obrigatória) |

## 7. Observações

- Mapa ao vivo e acompanhamento usam OpenStreetMap com as posições reais do Traccar. Os pontos de entrega no mapa da rota ainda são ilustrativos (precisaria geocodificar endereços); o botão do Google Maps já abre a rota real com os endereços.
- O alerta sonoro de pedido iFood toca quando o pedido chega com a tela aberta. Deixe o sistema aberto num computador ou tablet no balcão.
