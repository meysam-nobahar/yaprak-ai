#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 22.04/24.04 Abrak for YAPRAK.
#   curl/scp this file to the server, then:  sudo bash setup.sh
# Safe to run again: every step checks before it changes anything.
set -euo pipefail

APP_DIR=/opt/yaprak
DATA_DIR=/srv/yaprak
REPO=git@github.com:meysam-nobahar/yaprak-ai.git

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo."; exit 1; }
say() { printf '\n\033[1;32m▶ %s\033[0m\n' "$*"; }

say "System packages and automatic security updates"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl git ufw unattended-upgrades jq
dpkg-reconfigure -f noninteractive unattended-upgrades

say "Swap (2 GB) so a busy build never runs out of memory"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "Docker (with ArvanCloud's mirror: Docker Hub is not reachable from Iran)"
if ! command -v docker >/dev/null; then
  apt-get install -y docker.io docker-compose-v2 || apt-get install -y docker.io docker-compose-plugin
fi
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'JSON'
{
  "registry-mirrors": ["https://docker.arvancloud.ir"],
  "log-driver": "local",
  "log-opts": { "max-size": "20m", "max-file": "5" }
}
JSON
systemctl enable --now docker
systemctl restart docker

say "Firewall: SSH, HTTP, HTTPS only"
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw --force enable

say "Read-only deploy key for the private GitHub repository"
mkdir -p /root/.ssh && chmod 700 /root/.ssh
[ -f /root/.ssh/yaprak_deploy ] || ssh-keygen -t ed25519 -N '' -C "yaprak-abrak" -f /root/.ssh/yaprak_deploy >/dev/null
cat > /root/.ssh/config <<'CFG'
Host github.com
  IdentityFile /root/.ssh/yaprak_deploy
  IdentitiesOnly yes
  StrictHostKeyChecking accept-new
CFG
if ! GIT_SSH_COMMAND="ssh -o BatchMode=yes" git ls-remote "$REPO" >/dev/null 2>&1; then
  echo
  echo "Add this key in GitHub → repo → Settings → Deploy keys → Add deploy key (read access only):"
  echo
  cat /root/.ssh/yaprak_deploy.pub
  echo
  read -rp "Press Enter after adding it… " _
  git ls-remote "$REPO" >/dev/null || { echo "Still no access to the repository. Check the key and run this script again."; exit 1; }
fi

say "Code"
[ -d "$APP_DIR/.git" ] || git clone "$REPO" "$APP_DIR"
mkdir -p "$DATA_DIR/data" "$DATA_DIR/caddy" "$DATA_DIR/backups"

say "Settings (.env)"
ENV="$APP_DIR/deploy/abrak/.env"
if [ ! -f "$ENV" ]; then
  read -rp "Domain (without https, e.g. yaprak.ir): " DOMAIN
  read -rp "Admin email: " ADMIN_EMAIL
  read -rsp "Admin password (8+ characters): " ADMIN_PASSWORD; echo
  read -rp "JWT_SECRET from Runflare (Enter = new one; everyone will have to sign in again): " JWT_SECRET
  [ -n "$JWT_SECRET" ] || JWT_SECRET=$(openssl rand -hex 32)
  umask 077
  cat > "$ENV" <<EOF
DOMAIN=$DOMAIN
ADMIN_EMAIL=$ADMIN_EMAIL
ADMIN_PASSWORD=$ADMIN_PASSWORD
JWT_SECRET=$JWT_SECRET
# optional (can also be set in Admin > Settings):
# OPENROUTER_API_KEY=
# SMSIR_API_KEY=
# SMSIR_LINE_NUMBER=
# SMSIR_OTP_TEMPLATE_ID=
EOF
  echo "Saved to $ENV (only root can read it)."
fi

say "Helper commands: yaprak update | rollback | backup | status | logs"
install -m 755 "$APP_DIR/deploy/abrak/yaprak.sh" /usr/local/bin/yaprak
chmod +x "$APP_DIR"/deploy/abrak/*.sh

say "Automatic jobs"
cat > /etc/systemd/system/yaprak-update.service <<'UNIT'
[Unit]
Description=YAPRAK: deploy a new release when one is published
After=docker.service network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/bin/yaprak update --auto
UNIT
cat > /etc/systemd/system/yaprak-update.timer <<'UNIT'
[Unit]
Description=YAPRAK: look for a new release every 15 minutes
[Timer]
OnBootSec=5min
OnUnitActiveSec=15min
Persistent=true
[Install]
WantedBy=timers.target
UNIT
cat > /etc/systemd/system/yaprak-backup.service <<'UNIT'
[Unit]
Description=YAPRAK: back up the data folder
[Service]
Type=oneshot
ExecStart=/usr/local/bin/yaprak backup
UNIT
cat > /etc/systemd/system/yaprak-backup.timer <<'UNIT'
[Unit]
Description=YAPRAK: daily backup at 04:00
[Timer]
OnCalendar=*-*-* 04:00:00
Persistent=true
[Install]
WantedBy=timers.target
UNIT
cat > /etc/systemd/system/yaprak-prune.service <<'UNIT'
[Unit]
Description=YAPRAK: remove old Docker images and build cache
[Service]
Type=oneshot
ExecStart=/usr/bin/docker system prune -af --filter until=336h
UNIT
cat > /etc/systemd/system/yaprak-prune.timer <<'UNIT'
[Unit]
Description=YAPRAK: weekly Docker clean-up
[Timer]
OnCalendar=Sun 05:00
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now yaprak-update.timer yaprak-backup.timer yaprak-prune.timer

say "First deploy"
/usr/local/bin/yaprak update --force

cat <<DONE

✅ Done.
  • Point the domain's A record to this server's IP; HTTPS is issued automatically.
  • To bring the data over from Runflare, copy its /data folder into $DATA_DIR/data, then run: yaprak restart
  • New releases (git tags v*) are deployed automatically within 15 minutes.
  • Daily backups: $DATA_DIR/backups (last 14 kept).
DONE
