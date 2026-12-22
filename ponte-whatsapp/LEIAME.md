# Ponte WhatsApp (QR code) — Forasteiros

Liga o WhatsApp da loja ao sistema lendo um QR code, como no WhatsApp Web. Sem custo da Meta.

> Atenção: usa o WhatsApp Web de forma não oficial. O WhatsApp pode bloquear números que enviam mensagens em massa ou recebem muitas denúncias. Use só para atendimento e avisos de pedido; evite disparos para listas grandes.

## Precisa ficar ligada 24h
Num computador da loja (Windows) ou num servidor grátis. Não precisa abrir porta nem ter IP fixo.

## Instalar (Windows)
1. Instale o Node.js LTS: https://nodejs.org
2. Copie esta pasta para o computador (ex.: `C:\forasteiros-ponte`).
3. Copie `.env.exemplo` para `.env` e preencha:
   - `SUPABASE_SERVICE_KEY`: Supabase → Project Settings → API Keys → **secret key**.
   - `PONTE_CHAVE`: a mesma chave cadastrada no Supabase (segredo `PONTE_CHAVE`).
4. Dê dois cliques em `iniciar-windows.bat`.
5. No sistema, entre como admin → **WhatsApp** → **Conexão do WhatsApp** e escaneie o QR com o celular da loja
   (WhatsApp → Aparelhos conectados → Conectar um aparelho).

Para iniciar junto com o Windows: tecla Windows+R → `shell:startup` → cole um atalho de `iniciar-windows.bat`.

## Linux / servidor
```
npm install --omit=dev
cp .env.exemplo .env   # e preencha
npx pm2 start ponte.js --name ponte-whatsapp && npx pm2 save
```
A pasta `sessao/` guarda o login do WhatsApp: não apague (se apagar, é só escanear o QR de novo).
