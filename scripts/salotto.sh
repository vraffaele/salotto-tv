#!/usr/bin/env bash
# Pacchetto e installazione di Salotto da Linux/macOS (equivalente di salotto.ps1).
#
# Uso:
#   scripts/salotto.sh build                 # crea dist/Salotto-<versione>.wgt
#   scripts/salotto.sh install <IP_DEL_TV>   # build + installazione sul TV
#
# Variabili: SALOTTO_CERT_PROFILE (predefinito: Salotto), TIZEN_STUDIO (predefinito: ~/tizen-studio)
set -euo pipefail

CMD="${1:-}"
TV_IP="${2:-${SALOTTO_TV_IP:-}}"
PROFILE="${SALOTTO_CERT_PROFILE:-Salotto}"
TIZEN_STUDIO="${TIZEN_STUDIO:-$HOME/tizen-studio}"
PORT=26101

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$ROOT/build/stage"
DIST="$ROOT/dist"
export PATH="$TIZEN_STUDIO/tools/ide/bin:$TIZEN_STUDIO/tools:$PATH"

die() { echo "[X] $*" >&2; exit 1; }
step() { printf '\n==> %s\n' "$*"; }

command -v tizen >/dev/null || die "tizen non trovato: imposta TIZEN_STUDIO (ora: $TIZEN_STUDIO)"
VERSION="$(sed -n 's/.*<widget[^>]* version="\([^"]*\)".*/\1/p' "$ROOT/src/config.xml")"

build() {
  step "Preparo Salotto $VERSION"
  rm -rf "$STAGE" && mkdir -p "$STAGE" "$DIST"
  cp -R "$ROOT/src/." "$STAGE/"
  step "Pacchetto firmato col profilo '$PROFILE'"
  tizen package -t wgt -s "$PROFILE" -- "$STAGE"
  [ -f "$STAGE/Salotto.wgt" ] || die "pacchetto non creato: esiste il profilo certificato '$PROFILE'?"
  cp "$STAGE/Salotto.wgt" "$DIST/Salotto-$VERSION.wgt"
  echo "    pacchetto: $DIST/Salotto-$VERSION.wgt"
}

install() {
  [ -n "$TV_IP" ] || die "uso: $0 install <IP_DEL_TV>"
  step "Collegamento al TV $TV_IP:$PORT"
  sdb connect "$TV_IP:$PORT"
  DEVICE="$(sdb devices | awk -v ip="$TV_IP:$PORT" '$1 == ip {print $3; exit}')"
  [ -n "$DEVICE" ] || die "il TV non risponde (Developer mode attivo con l'IP di questo PC?)"
  build
  step "Installo su $DEVICE"
  tizen install -n Salotto.wgt -t "$DEVICE" -- "$STAGE"
}

case "$CMD" in
  build) build ;;
  install) install ;;
  *) die "uso: $0 build | install <IP_DEL_TV>" ;;
esac
