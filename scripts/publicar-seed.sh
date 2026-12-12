#!/usr/bin/env bash
# Publica la seed cifrada (tus cursos actuales) junto a la página del DCC:
#
#   https://users.dcc.uchile.cl/~<usuario>/<carpeta>/data/seed.enc.json
#
# La seed se genera en la app (Mis cursos → Respaldo → «Generar seed cifrada»),
# cifrada en el navegador con AES-256-GCM y una clave derivada de tu contraseña.
# El archivo publicado es legible por cualquiera, pero sin la contraseña no revela nada.
#
# Uso:
#   ./scripts/publicar-seed.sh ~/Descargas/seed.enc.json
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
  echo "Listo. «Cargar mis cursos» dejará de encontrar la seed."
  exit 0
fi

ARCHIVO="$1"
[[ -f "${ARCHIVO}" ]] || { echo "No existe el archivo: ${ARCHIVO}" >&2; exit 1; }

# Salvaguardas: nunca publicar un respaldo en texto plano.
if ! grep -q '"tipo"[[:space:]]*:[[:space:]]*"seed-cifrada"' "${ARCHIVO}"; then
  echo "El archivo no es una seed cifrada de NotasDeNotas." >&2
  echo "Genérala en la app: Mis cursos → Respaldo → «Generar seed cifrada»." >&2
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
echo "En cualquier equipo: abre ${URL} → «Cargar mis cursos» → tu contraseña de la seed."
