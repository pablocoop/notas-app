#!/usr/bin/env bash
# Publica la seed cifrada (tus cursos actuales) junto a la página del DCC:
#
#   https://users.dcc.uchile.cl/~<usuario>/<carpeta>/data/seed.enc.json
#
# La seed es una copia protegida con contraseña generada en la app
# (Tus datos → Descargar una copia → «Proteger con contraseña»), cifrada en el
# navegador con AES-256-GCM y una clave derivada de la contraseña.
# El archivo publicado es legible por cualquiera, pero sin la contraseña no revela nada.
#
# Uso:
#   ./scripts/publicar-seed.sh ~/Descargas/notasdenotas-2026-12-12.enc.json
#   DCC_DIR=notas-beta ./scripts/publicar-seed.sh seed.enc.json
#   ./scripts/publicar-seed.sh --borrar        # quita la seed del servidor
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib-dcc.sh"

requerir ssh rsync

uso() { echo "Uso: $0 <ruta/a/seed.enc.json> | --borrar" >&2; exit 1; }
[[ $# -eq 1 ]] || uso

if [[ "$1" == "--borrar" ]]; then
  conectar
  paso "Borrando ${DESTINO}/data/seed.enc.json"
  remoto "rm -f '${DESTINO}/data/seed.enc.json'"
  echo "Listo. «Cargar datos guardados» deja de aparecer en la página."
  exit 0
fi

ARCHIVO="$1"
[[ -f "${ARCHIVO}" ]] || { echo "No existe el archivo: ${ARCHIVO}" >&2; exit 1; }

# Salvaguardas: nunca publicar un respaldo en texto plano.
if ! grep -q '"tipo"[[:space:]]*:[[:space:]]*"seed-cifrada"' "${ARCHIVO}"; then
  echo "El archivo no es una copia protegida con contraseña de NotasDeNotas." >&2
  echo "Genérala en la app: Tus datos → Descargar una copia → «Proteger con contraseña»." >&2
  exit 1
fi
if grep -q '"cursos"' "${ARCHIVO}"; then
  echo "El archivo contiene datos sin cifrar («cursos»): no se publica." >&2
  exit 1
fi

conectar

paso "Subiendo seed → ${DESTINO}/data/seed.enc.json"
remoto "mkdir -p '${DESTINO}/data' && chmod 755 '${DESTINO}/data'"
rsync -pvz --chmod=F644 -e "ssh ${SSH_OPTS[*]}" "${ARCHIVO}" "${REMOTE}:${DESTINO}/data/seed.enc.json"

paso "Listo"
verificar_url "${URL}data/seed.enc.json"
echo "En cualquier equipo: abre ${URL}#/sincronizar e ingresa la contraseña de la copia."
echo "Los dispositivos recordados la cargarán solos la próxima vez que abran la página."
