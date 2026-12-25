#!/usr/bin/env bash
set -euo pipefail

# Pulikkal Motor WhatsApp gateway VPS bootstrap (`docs/15` §7).
# Run once as root on Ubuntu 24.04.

REPO_URL="${1:-}"
if [ -z "$REPO_URL" ]; then
  echo "Usage: sudo bash ops/vps/setup.sh <git-repo-url>" >&2
  exit 1
fi

if ! id -u deploy >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" deploy
  usermod -aG sudo deploy
  mkdir -p /home/deploy/.ssh
  if [ -f /root/.ssh/authorized_keys ]; then
    cp /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
    chown -R deploy:deploy /home/deploy/.ssh
    chmod 700 /home/deploy/.ssh
    chmod 600 /home/deploy/.ssh/authorized_keys
  fi
fi

if ! id -u wagw >/dev/null 2>&1; then
  useradd --system --home /var/lib/wa-gateway --shell /usr/sbin/nologin wagw
fi

cat <<'EOF' > /etc/ssh/sshd_config.d/10-hardening.conf
PasswordAuthentication no
PermitRootLogin no
EOF
systemctl restart ssh

ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw --force enable

apt update && apt -y upgrade
apt -y install unattended-upgrades sqlite3 git curl

if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
npm install -g pnpm

mkdir -p /opt/pulikkal
chown deploy:deploy /opt/pulikkal
if [ ! -d /opt/pulikkal/.git ]; then
  su - deploy -c "git clone '$REPO_URL' /opt/pulikkal"
fi
su - deploy -c "cd /opt/pulikkal && pnpm install --frozen-lockfile --filter . --filter wa-gateway... && pnpm --filter @pulikkal/wa-gateway build"

mkdir -p /etc/systemd/journald.conf.d
cat <<'EOF' > /etc/systemd/journald.conf.d/size.conf
[Journal]
SystemMaxUse=200M
EOF
systemctl restart systemd-journald

mkdir -p /var/backups/wa-gateway
chown wagw:wagw /var/backups/wa-gateway
chmod 700 /var/backups/wa-gateway
install -m 755 /opt/pulikkal/ops/vps/wa-gateway-backup.sh /usr/local/bin/wa-gateway-backup.sh
echo '20 21 * * * wagw /usr/local/bin/wa-gateway-backup.sh' > /etc/cron.d/wa-gateway-backup
chmod 644 /etc/cron.d/wa-gateway-backup

echo "VPS base setup done. Create /etc/wa-gateway.env (mode 600), install wa-gateway.service, and enable wa-gateway."
