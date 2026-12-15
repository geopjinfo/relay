#!/bin/sh
# Starts the VPS monitoring's Alertmanager (REQ-800, D-3333): fills alertmanager.yml's
# placeholders from the env into a config under /tmp, and puts the SMTP password in a file of its
# own there, so the password is never in a config Alertmanager prints or reloads from disk.
set -eu

out=/tmp/alertmanager
mkdir -p "$out"
umask 077

# Only plain address and host characters reach sed, so a value can't break out of the template.
check() {
  case "$2" in
    *[!A-Za-z0-9@.:_+-]*) echo "alertmanager-start: $1 has a character it can't use" >&2; exit 1 ;;
  esac
}

if [ -n "${ALERT_EMAIL_TO:-}" ]; then
  [ -n "${ALERT_SMTP_SMARTHOST:-}" ] && [ -n "${ALERT_EMAIL_FROM:-}" ] && [ -n "${ALERT_SMTP_PASSWORD:-}" ] || {
    echo "alertmanager-start: ALERT_EMAIL_TO is set, so ALERT_SMTP_SMARTHOST, ALERT_EMAIL_FROM and ALERT_SMTP_PASSWORD must be too" >&2
    exit 1
  }
  check ALERT_EMAIL_TO "$ALERT_EMAIL_TO"
  check ALERT_EMAIL_FROM "$ALERT_EMAIL_FROM"
  check ALERT_SMTP_SMARTHOST "$ALERT_SMTP_SMARTHOST"
  check ALERT_SMTP_USERNAME "${ALERT_SMTP_USERNAME:-}"
  case "${ALERT_SMTP_REQUIRE_TLS:-true}" in true | false) ;; *) echo "alertmanager-start: ALERT_SMTP_REQUIRE_TLS is true or false" >&2; exit 1 ;; esac
  printf '%s' "$ALERT_SMTP_PASSWORD" >"$out/smtp-password"
  sed -e "s|@@ALERT_EMAIL_TO@@|$ALERT_EMAIL_TO|g" \
    -e "s|@@ALERT_EMAIL_FROM@@|$ALERT_EMAIL_FROM|g" \
    -e "s|@@ALERT_SMTP_SMARTHOST@@|$ALERT_SMTP_SMARTHOST|g" \
    -e "s|@@ALERT_SMTP_USERNAME@@|${ALERT_SMTP_USERNAME:-}|g" \
    -e "s|@@ALERT_SMTP_REQUIRE_TLS@@|${ALERT_SMTP_REQUIRE_TLS:-true}|g" \
    /etc/alertmanager/alertmanager.yml >"$out/alertmanager.yml"
  echo "alertmanager-start: alerts are mailed to $ALERT_EMAIL_TO"
else
  sed -e '/# email-start/,/# email-end/d' /etc/alertmanager/alertmanager.yml >"$out/alertmanager.yml"
  echo "alertmanager-start: ALERT_EMAIL_TO is empty, so alerts show in the UI only"
fi
unset ALERT_SMTP_PASSWORD

exec /bin/alertmanager --config.file="$out/alertmanager.yml" "$@"
