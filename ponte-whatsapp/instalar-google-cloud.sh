#!/usr/bin/env bash
# Instala a ponte WhatsApp da Forasteiros numa VM Debian/Ubuntu (ex.: Google Cloud e2-micro grátis).
# Uso (como root):  SUPABASE_SERVICE_KEY='sb_secret_...' PONTE_CHAVE='...' bash instalar-google-cloud.sh
# Pode rodar de novo para atualizar.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
: "${SUPABASE_SERVICE_KEY:?informe SUPABASE_SERVICE_KEY}"; : "${PONTE_CHAVE:?informe PONTE_CHAVE}"
SUPABASE_URL="${SUPABASE_URL:-https://shsilurxicojnpvacmmx.supabase.co}"

# memória extra (e2-micro tem 1 GB)
if [ ! -f /swapfile ]; then fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab; fi

# Node.js 20
if ! command -v node >/dev/null || [ "$(node -v | cut -c2- | cut -d. -f1)" -lt 20 ]; then
  apt-get update -y && apt-get install -y curl ca-certificates
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs
fi

# código da ponte (do GitHub)
D=/opt/forasteiros-ponte; mkdir -p "$D"
for f in ponte.js package.json; do curl -fsSL "https://raw.githubusercontent.com/kauanaraujo698-code/forasteiros-sistema/main/ponte-whatsapp/$f" -o "$D/$f"; done
cat > "$D/.env" <<EOF
SUPABASE_URL=$SUPABASE_URL
SUPABASE_SERVICE_KEY=$SUPABASE_SERVICE_KEY
PONTE_CHAVE=$PONTE_CHAVE
EOF
chmod 600 "$D/.env"
id ponte >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin -d "$D" ponte
cd "$D" && npm install --omit=dev --no-audit --no-fund && chown -R ponte:ponte "$D"

# serviço que liga sozinho e reinicia se cair
cat > /etc/systemd/system/forasteiros-ponte.service <<EOF
[Unit]
Description=Ponte WhatsApp Forasteiros
After=network-online.target
Wants=network-online.target
[Service]
User=ponte
WorkingDirectory=$D
ExecStart=/usr/bin/node $D/ponte.js
Restart=always
RestartSec=10
MemoryMax=400M
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable forasteiros-ponte && systemctl restart forasteiros-ponte
sleep 8; systemctl --no-pager status forasteiros-ponte | head -5; journalctl -u forasteiros-ponte -n 5 --no-pager
echo "Pronto. Abra o sistema > WhatsApp > Conexão do WhatsApp e escaneie o QR code."
