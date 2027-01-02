#!/usr/bin/env bash
# Render CHAT-Pay FreeSWITCH config templates with env values, then start FS.
set -euo pipefail

TPL="${FREESWITCH_TEMPLATES:-/opt/chatpay/templates}"
CONF="${FREESWITCH_CONF:-/etc/freeswitch}"
: "${SIP_DOMAIN:?SIP_DOMAIN is required}"
: "${SIP_CARRIER_HOST:?SIP_CARRIER_HOST is required}"
: "${FREESWITCH_EXTENSION_PASSWORD:?FREESWITCH_EXTENSION_PASSWORD is required}"
: "${ESL_PASSWORD:?ESL_PASSWORD is required}"

render() { # render <template-relative-path> <dest-path>
  local src="$TPL/$1" dst="$2"
  mkdir -p "$(dirname "$dst")"
  sed \
    -e "s|__SIP_DOMAIN__|${SIP_DOMAIN}|g" \
    -e "s|__CARRIER_HOST__|${SIP_CARRIER_HOST}|g" \
    -e "s|__CARRIER_USERNAME__|${SIP_CARRIER_USERNAME:-}|g" \
    -e "s|__CARRIER_PASSWORD__|${SIP_CARRIER_PASSWORD:-}|g" \
    -e "s|__FROM_USER__|${FROM_USER:-${SIP_CARRIER_USERNAME:-}}|g" \
    -e "s|__EXT_PASSWORD__|${FREESWITCH_EXTENSION_PASSWORD}|g" \
    -e "s|__ESL_PASSWORD__|${ESL_PASSWORD}|g" \
    "$src" > "$dst"
  echo "[chatpay] rendered $dst"
}

render "sofia.conf.xml"                                     "$CONF/sofia.conf.xml"
render "sip_profiles/internal/internal.xml"                "$CONF/sip_profiles/internal/internal.xml"
render "sip_profiles/external/external.xml"                "$CONF/sip_profiles/external/external.xml"
render "sip_profiles/external/gateways/chatpay-carrier.xml" "$CONF/sip_profiles/external/gateways/chatpay-carrier.xml"
render "dialplan/default/10_chatpay.xml"                   "$CONF/dialplan/default/10_chatpay.xml"
render "autoload_configs/event_socket.conf.xml"            "$CONF/autoload_configs/event_socket.conf.xml"

# TLS certs for WSS (SIP.js over wss://): use the certs shipped in the image.
mkdir -p "$CONF/certs"
if [ -z "$(ls -A "$CONF/certs" 2>/dev/null)" ] && [ -d /usr/share/freeswitch/certs ]; then
  cp -n /usr/share/freeswitch/certs/*.pem "$CONF/certs/" 2>/dev/null || true
fi

# Browser extension directory: pool EXT_MIN..EXT_MAX + 2000 support desk.
# Passwords come from env at render time; nothing secret lives in git.
EXT_MIN="${EXT_MIN:-1001}"; EXT_MAX="${EXT_MAX:-1010}"
DIR_FILE="$CONF/directory/default/default.xml"
mkdir -p "$(dirname "$DIR_FILE")"
{
  # Fragment included by stock directory/default.xml inside <section name="directory">:
  # a single <domain> root (no extra <section> wrapper).
  echo "  <domain name=\"${SIP_DOMAIN}\">"
  echo '    <groups><group name="default"><users>'
  user_block() {
    cat <<EOF
      <user id="$1" cache-able="false">
        <params><param name="password" value="${FREESWITCH_EXTENSION_PASSWORD}"/></params>
        <variables>
          <variable name="toll_allow" value="domestic,international,local"/>
          <variable name="user_context" value="default"/>
          <variable name="chatpay_extension" value="$1"/>
        </variables>
      </user>
EOF
  }
  for ((n = EXT_MIN; n <= EXT_MAX; n++)); do user_block "$n"; done
  user_block 2000   # support desk (121 calls land here)
  echo '    </users></group></groups>'
  echo '  </domain>'
} > "$DIR_FILE"
echo "[chatpay] generated directory $DIR_FILE (${EXT_MIN}..${EXT_MAX}, 2000)"

exec freeswitch "$@"
