#!/usr/bin/env bash
set -euo pipefail

# Provision an Ubuntu 22.04/24.04 VM running Phoenix OS + Combat Engine via Docker Compose + systemd.
APP_DIR="${APP_DIR:-/opt/phoenix-os}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root (e.g. sudo bash deploy/vm/provision.sh)" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends ca-certificates curl gnupg ufw

if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y --no-install-recommends docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi

mkdir -p "$APP_DIR"
if [ ! -f "$APP_DIR/.env.local" ] && [ -f "$APP_DIR/.env.example" ]; then
  cp "$APP_DIR/.env.example" "$APP_DIR/.env.local"
  chmod 600 "$APP_DIR/.env.local"
fi

cat <<'EOF' > /etc/systemd/system/phoenix-os.service
[Unit]
Description=Phoenix OS Stack (Next.js + Combat Engine)
Requires=docker.service
After=docker.service network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/phoenix-os
ExecStart=/usr/bin/docker compose --env-file .env.local up -d --build --remove-orphans
ExecStop=/usr/bin/docker compose down

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable phoenix-os.service

ufw allow OpenSSH
ufw allow 3000/tcp
echo "Phoenix OS VM provisioning complete. Configure $APP_DIR/.env.local and run: systemctl start phoenix-os"
