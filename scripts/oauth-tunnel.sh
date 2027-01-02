#!/bin/sh
# Dedicated, locally managed Cloudflare tunnel for the developer callback relay.
set -eu
umask 077
cd "$(dirname "$0")/.."
dir="$HOME/.cloudflared/orcause"
units="$HOME/.config/systemd/user"
host=oauth.lexisync.work
name=orcause-oauth
config="$dir/config.yml"
credentials="$dir/tunnel.json"
mkdir -p "$dir" "$units"

install_relay() {
  install -m 600 scripts/oauth-relay.mjs "$dir/relay.mjs"
  cat >"$units/orcause-oauth-relay.service" <<UNIT
[Unit]
Description=orCause local OAuth callback relay

[Service]
ExecStart="$(command -v bun)" --no-env-file "%h/.cloudflared/orcause/relay.mjs"
NoNewPrivileges=yes
Restart=on-failure
RestartSec=5
UMask=0077

[Install]
WantedBy=default.target
UNIT
  systemctl --user daemon-reload
  systemctl --user enable orcause-oauth-relay.service
  systemctl --user restart orcause-oauth-relay.service
}

configure_ingress() {
  cat >"$config" <<YAML
tunnel: $1
credentials-file: "$credentials"
ingress:
  - hostname: $host
    path: ^/oauth/callback/(notion|slack|microsoft)$
    service: http://127.0.0.1:18742
  - service: http_status:404
YAML
  cloudflared tunnel --config "$config" ingress validate
}

case "${1:-setup}" in
  relay) install_relay; exit ;;
  setup) ;;
  *) echo "Usage: $0 [relay|setup]" >&2; exit 2 ;;
esac
if [ ! -s "$HOME/.cloudflared/cert.pem" ]; then
  echo "Run cloudflared tunnel login and authorize lexisync.work first." >&2
  exit 1
fi
if [ ! -s "$credentials" ]; then
  cloudflared tunnel create --credentials-file "$credentials" "$name"
fi
id=$(bun --no-env-file -e 'const id=(await Bun.file(process.argv[1]).json()).TunnelID; if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))process.exit(1);console.log(id)' "$credentials")
configure_ingress "$id"
install_relay
cat >"$units/orcause-oauth-tunnel.service" <<UNIT
[Unit]
Description=orCause Cloudflare OAuth tunnel
After=orcause-oauth-relay.service
Wants=orcause-oauth-relay.service

[Service]
ExecStart="$(command -v cloudflared)" tunnel --config "%h/.cloudflared/orcause/config.yml" --no-autoupdate run
NoNewPrivileges=yes
Restart=always
RestartSec=10
UMask=0077

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable orcause-oauth-tunnel.service
systemctl --user restart orcause-oauth-tunnel.service
# Never replace a pre-existing DNS record.
cloudflared tunnel route dns "$id" "$host"
