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
# Variables: DCC_USER, DCC_HOST, DCC_DIR, SSH_KEY (ver scripts/lib-dcc.sh).
# La seed cifrada (data/seed.enc.json) se publica aparte con publicar-seed.sh
# y este script nunca la borra.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib-dcc.sh"

requerir ssh rsync

if [[ "${SKIP_BUILD:-0}" != "1" ]]; then
  paso "Instalando dependencias y verificando (tests + typecheck + build)"
  cd "${FRONTEND}"
  npm ci --no-audit --no-fund
  npm test
  npm run build
fi

[[ -f "${FRONTEND}/dist/index.html" ]] || { echo "No existe frontend/dist/index.html: ejecuta el build primero." >&2; exit 1; }

conectar

if [[ "${DRY_RUN:-0}" == "1" ]]; then
  paso "Revisando ${DESTINO} (simulación: no se cambia nada)"
  remoto "ls -ld '${REMOTE_HOME}' '${REMOTE_HOME}/public_www' '${DESTINO}' '${DESTINO}/data/seed.enc.json' 2>&1" || true
  echo "Apache necesita 'x' para otros (último carácter de los permisos) en el home y en public_www; el deploy real lo ajusta."
else
  paso "Preparando ${DESTINO}"
  preparar_destino
fi

paso "Subiendo frontend/dist/ → ${DESTINO}/"
# -p es necesario: sin él, --chmod no se aplica y los archivos quedan con el umask
# del servidor (en el DCC suele ser privado → Apache responde 403).
# --exclude=/data/ protege la seed cifrada de --delete.
RSYNC_FLAGS=(-rlpvz --delete --exclude=/data/ --chmod=D755,F644)
[[ "${DRY_RUN:-0}" == "1" ]] && RSYNC_FLAGS+=(--dry-run)
rsync "${RSYNC_FLAGS[@]}" -e "ssh ${SSH_OPTS[*]}" "${FRONTEND}/dist/" "${REMOTE}:${DESTINO}/"

if [[ "${DRY_RUN:-0}" == "1" ]]; then
  paso "Simulación terminada: no se subió nada"
  echo "Para publicar de verdad: ./scripts/deploy-dcc.sh"
  exit 0
fi

paso "Listo"
echo "Abre: ${URL}"
verificar_url "${URL}"
