#!/usr/bin/env bash
# Deploy del frontend estático a la página personal del DCC (Apache userdir).
#
#   https://users.dcc.uchile.cl/~<usuario>/<carpeta>/
#
# Uso (desde la raíz del repo, en la rama dcc-page):
#   ./scripts/deploy-dcc.sh                 # usuario posorio, carpeta "notas"
#   DCC_DIR=notas-beta ./scripts/deploy-dcc.sh
#   SKIP_BUILD=1 ./scripts/deploy-dcc.sh    # sube el dist/ existente
#   DRY_RUN=1 ./scripts/deploy-dcc.sh       # muestra qué subiría, sin cambiar nada
#
# Variables:
#   DCC_USER  usuario del DCC                  (por defecto: posorio)
#   DCC_HOST  servidor ssh                     (por defecto: anakena.dcc.uchile.cl)
#   DCC_DIR   subcarpeta dentro de public_www  (por defecto: notas)
#   SSH_KEY   llave privada a usar (opcional, p. ej. ~/.ssh/llave-dcc)
set -euo pipefail

DCC_USER="${DCC_USER:-posorio}"
DCC_HOST="${DCC_HOST:-anakena.dcc.uchile.cl}"
DCC_DIR="${DCC_DIR:-notas}"
REMOTE="${DCC_USER}@${DCC_HOST}"
WEB_DIR="public_www/${DCC_DIR}"
URL="https://users.dcc.uchile.cl/~${DCC_USER}/${DCC_DIR}/"

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND="${RAIZ}/frontend"

SSH_OPTS=()
if [[ -n "${SSH_KEY:-}" ]]; then SSH_OPTS+=(-i "${SSH_KEY}"); fi

paso() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

command -v ssh >/dev/null || { echo "Falta ssh." >&2; exit 1; }
command -v rsync >/dev/null || { echo "Falta rsync (sudo apt install rsync). Ver README para la alternativa con scp." >&2; exit 1; }

if [[ "${SKIP_BUILD:-0}" != "1" ]]; then
  paso "Instalando dependencias y verificando (tests + typecheck + build)"
  cd "${FRONTEND}"
  npm ci --no-audit --no-fund
  npm test
  npm run build
fi

[[ -f "${FRONTEND}/dist/index.html" ]] || { echo "No existe frontend/dist/index.html: ejecuta el build primero." >&2; exit 1; }

paso "Preparando ${REMOTE}:~/${WEB_DIR}"
# Apache necesita cruzar el home y public_www (o+x), según la guía de cuentas del DCC.
if [[ "${DRY_RUN:-0}" != "1" ]]; then
  ssh "${SSH_OPTS[@]}" "${REMOTE}" "mkdir -p ~/${WEB_DIR} && chmod o+x ~ ~/public_www ~/${WEB_DIR}"
fi

paso "Subiendo frontend/dist/ → ~/${WEB_DIR}/"
RSYNC_FLAGS=(-rlvz --delete --chmod=D755,F644)
[[ "${DRY_RUN:-0}" == "1" ]] && RSYNC_FLAGS+=(--dry-run)
rsync "${RSYNC_FLAGS[@]}" -e "ssh ${SSH_OPTS[*]}" "${FRONTEND}/dist/" "${REMOTE}:${WEB_DIR}/"

paso "Listo"
echo "Abre: ${URL}"
if command -v curl >/dev/null && [[ "${DRY_RUN:-0}" != "1" ]]; then
  codigo="$(curl -s -o /dev/null -w '%{http_code}' "${URL}" || true)"
  echo "Respuesta HTTP: ${codigo}  (200 = ok; 403 = revisa permisos, ver README)"
fi
