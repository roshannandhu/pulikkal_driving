# Pulikkal Motor Driving School — VPS provisioning & gateway ops (`P4-T12`, `docs/15` §7)
# Ubuntu 24.04 LTS, 1 GB RAM. Run on the VPS with sudo/root only.

After cloning to `/opt/pulikkal`:

1. **Provision system user, SSH hardening, UFW firewall (SSH only), Node 22, and backups:**
   ```bash
   sudo bash ops/vps/setup.sh <REPO_URL>
   ```
2. **Create `/etc/wa-gateway.env` (never commit):**
   ```bash
   sudo cp ops/vps/wa-gateway.env.example /etc/wa-gateway.env
   sudo nano /etc/wa-gateway.env          # fill API_BASE_URL and GATEWAY_SECRET
   sudo chown root:root /etc/wa-gateway.env && sudo chmod 600 /etc/wa-gateway.env
   ```
3. **Install & start systemd service:**
   ```bash
   sudo cp ops/vps/wa-gateway.service /etc/systemd/system/wa-gateway.service
   sudo systemctl daemon-reload
   sudo systemctl enable --now wa-gateway
   systemctl status wa-gateway
   ```
4. **Verify firewall (`T-OPS-09`, no inbound port open except SSH):**
   ```bash
   sudo ufw status verbose
   sudo ss -tulpn | grep -v ':22 '
   ```
5. **Update later (`docs/15` §7.7):**
   ```bash
   bash ops/vps/update.sh
   ```
