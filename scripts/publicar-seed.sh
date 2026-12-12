#!/usr/bin/env bash
# Publica la seed cifrada (tus cursos actuales) junto a la página del DCC:
#
#   https://users.dcc.uchile.cl/~<usuario>/<carpeta>/data/seed.enc.json
#
# La seed es una copia protegida con contraseña generada en la app
# (Tus datos → Sesión → «Copia cifrada»), cifrada en el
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

# Dónde publicar:
#   - ~/notas-datos con ACL (configurar-escritura.sh): ahí, junto a lo que guarda la API.
#   - ~/notas-datos compartida (sticky bit): PHP no podría reemplazar un archivo tuyo, así que
#     solo se publica como archivo estático (data/seed.enc.json) mientras la API no tenga datos;
#     el primer «Guardar en el servidor» desde la página crea la versión que administra PHP.
#   - Sin ~/notas-datos: archivo estático public_www/notas/data/seed.enc.json.
destino_datos() {
  local modo
  modo="$(remoto "D='${REMOTE_HOME}/notas-datos'; if [ ! -d \"\$D\" ]; then echo ESTATICO; elif [ -k \"\$D\" ]; then if [ -f \"\$D/seed.enc.json\" ]; then echo COMPARTIDO_CON_DATOS; else echo ESTATICO; fi; elif command -v getfacl >/dev/null && getfacl -p \"\$D\" 2>/dev/null | grep -q '^user:www-data:rwx'; then echo ACL; else echo ESTATICO; fi")"
  case "${modo}" in
    ACL) DIR_DATOS="${REMOTE_HOME}/notas-datos" ;;
    COMPARTIDO_CON_DATOS) DIR_DATOS="" ;;
    *) DIR_DATOS="${DESTINO}/data" ;;
  esac
}

if [[ "$1" == "--borrar" ]]; then
  conectar
  paso "Borrando los datos publicados (API y archivo estático)"
  remoto "rm -f '${REMOTE_HOME}/notas-datos/seed.enc.json' '${DESTINO}/data/seed.enc.json'"
  echo "Listo. La página ya no ofrecerá iniciar sesión con datos del servidor."
  exit 0
fi

ARCHIVO="$1"
[[ -f "${ARCHIVO}" ]] || { echo "No existe el archivo: ${ARCHIVO}" >&2; exit 1; }

# Salvaguardas: nunca publicar un respaldo en texto plano.
if ! grep -q '"tipo"[[:space:]]*:[[:space:]]*"seed-cifrada"' "${ARCHIVO}"; then
  echo "El archivo no es una copia protegida con contraseña de NotasDeNotas." >&2
  echo "Genérala en la app: Tus datos → Sesión → «Copia cifrada»." >&2
  exit 1
fi
if grep -q '"cursos"' "${ARCHIVO}"; then
  echo "El archivo contiene datos sin cifrar («cursos»): no se publica." >&2
  exit 1
fi

conectar
destino_datos
if [[ -z "${DIR_DATOS}" ]]; then
  cat >&2 <<EOF
Ya hay datos guardados desde la página y la carpeta es compartida (sin ACL): PHP no
podría reemplazar un archivo subido por ti. Para cargar esta copia en el servidor:
  1. En la página: Importar → elige el archivo → su contraseña.
  2. Tus datos → Iniciar sesión → «Guardar en el servidor».
EOF
  exit 1
fi

paso "Subiendo copia → ${DIR_DATOS}/seed.enc.json"
if [[ "${DIR_DATOS}" == "${DESTINO}/data" ]]; then
  remoto "mkdir -p '${DIR_DATOS}' && chmod 755 '${DIR_DATOS}'"
else
  # Conserva la versión anterior en el historial, igual que la API.
  remoto "if [ -f '${DIR_DATOS}/seed.enc.json' ]; then cp '${DIR_DATOS}/seed.enc.json' '${DIR_DATOS}/historial/'\$(date -u +%Y%m%dT%H%M%SZ)'-script.enc.json'; fi"
fi
rsync -pvz --chmod=F644 -e "ssh ${SSH_OPTS[*]}" "${ARCHIVO}" "${REMOTE}:${DIR_DATOS}/seed.enc.json"

paso "Listo"
verificar_url "${URL}data/seed.enc.json"
echo "En cualquier equipo: abre ${URL}#/sincronizar e inicia sesión con la contraseña de la copia."
echo "Los dispositivos recordados la cargarán solos la próxima vez que abran la página."
