#!/usr/bin/env bash
# Publica una copia protegida con contraseña (cursos cifrados) para un usuario de la página.
#
# La copia se genera en la app (Tus datos → Sesión → «Copia cifrada»): va cifrada con
# AES-256-GCM y una clave derivada de la contraseña. Sin la contraseña no revela nada.
#
# Uso:
#   ./scripts/publicar-seed.sh ~/Descargas/notasdenotas-2026-12-12.enc.json          # usuario por defecto
#   ./scripts/publicar-seed.sh --usuario seba seba.enc.json
#   ./scripts/publicar-seed.sh --borrar [--usuario seba]                              # quita sus datos
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib-dcc.sh"

requerir ssh rsync curl

uso() { echo "Uso: $0 [--usuario NOMBRE] <ruta/a/copia.enc.json> | --borrar [--usuario NOMBRE]" >&2; exit 1; }
USUARIO=""
BORRAR=0
ARCHIVO=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --usuario) USUARIO="${2:-}"; [[ -n "${USUARIO}" ]] || uso; shift 2 ;;
    --borrar) BORRAR=1; shift ;;
    -*) uso ;;
    *) [[ -z "${ARCHIVO}" ]] || uso; ARCHIVO="$1"; shift ;;
  esac
done
[[ "${BORRAR}" == 1 || -n "${ARCHIVO}" ]] || uso

API="${URL}api.php"
# Identificador de carpeta y si es el usuario por defecto, según la API (si está publicada).
ID=""
POR_DEFECTO=1
r="$(curl -sG --max-time 15 --data-urlencode "usuario=${USUARIO}" --data "accion=id" "${API}" || true)"
[[ "${r}" =~ \"id\":\"([0-9a-f]{24})\" ]] && ID="${BASH_REMATCH[1]}"
if [[ -n "${USUARIO}" ]]; then
  e="$(curl -sG --max-time 15 --data-urlencode "usuario=${USUARIO}" --data "accion=estado" "${API}" || true)"
  [[ "${e}" == *'"porDefecto":true'* ]] || POR_DEFECTO=0
  [[ -n "${ID}" ]] || { echo "La API no responde: sin ella solo existe el usuario por defecto. ¿Hiciste ./scripts/deploy-dcc.sh?" >&2; exit 1; }
fi

if [[ "${BORRAR}" == 1 ]]; then
  conectar
  paso "Borrando los datos de ${USUARIO:-usuario por defecto} (se conserva su historial)"
  archivos=()
  [[ -n "${ID}" ]] && archivos+=("'${REMOTE_HOME}/notas-datos/usuarios/${ID}/seed.enc.json'" "'${REMOTE_HOME}/notas-datos/usuarios/${ID}/seed.base.enc.json'")
  [[ "${POR_DEFECTO}" == 1 ]] && archivos+=("'${REMOTE_HOME}/notas-datos/seed.enc.json'" "'${DESTINO}/data/seed.enc.json'")
  remoto "rm -f ${archivos[*]}"
  echo "Listo."
  exit 0
fi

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

# Dónde publicar:
#   - Carpeta del usuario con ACL (solo www-data escribe): seed.enc.json, donde la API lee y guarda.
#   - Carpetas compartidas (sticky bit): PHP no puede reemplazar archivos subidos por ti, así
#     que se sube como seed.base.enc.json, que la API lee mientras el usuario no haya guardado
#     desde la página. Si ya guardó, esa versión manda: la copia se carga desde la página.
#   - Sin ~/notas-datos: archivo estático, solo para el usuario por defecto.
modo="$(remoto "D='${REMOTE_HOME}/notas-datos'; U=\"\$D/usuarios/${ID:-ninguno}\"
  if [ -z '${ID}' ] || [ ! -d \"\$U\" ]; then if [ -f \"\$D/seed.enc.json\" ]; then echo CON_DATOS; else echo ESTATICO; fi
  elif [ -k \"\$U\" ]; then if [ -f \"\$U/seed.enc.json\" ]; then echo CON_DATOS; else echo BASE; fi
  else echo ACL; fi")"

DIR_DATOS=""
NOMBRE_ARCHIVO="seed.enc.json"
case "${modo}" in
  ACL) DIR_DATOS="${REMOTE_HOME}/notas-datos/usuarios/${ID}" ;;
  BASE) DIR_DATOS="${REMOTE_HOME}/notas-datos/usuarios/${ID}"; NOMBRE_ARCHIVO="seed.base.enc.json" ;;
  ESTATICO) [[ "${POR_DEFECTO}" == 1 ]] && DIR_DATOS="${DESTINO}/data" ;;
esac
if [[ -z "${DIR_DATOS}" ]]; then
  cat >&2 <<EOF
No se puede subir esta copia por ssh para ${USUARIO:-el usuario por defecto} (ya guardó desde la
página con carpetas compartidas, o el usuario aún no existe). Para cargarla en el servidor:
  - Si el usuario no existe: ./scripts/configurar-escritura.sh --nuevo-usuario ${USUARIO:-NOMBRE}
  - Luego, en la página: Importar → elige el archivo → su contraseña;
    Tus datos → inicia sesión con ese usuario → «Guardar en el servidor».
EOF
  exit 1
fi

paso "Subiendo copia → ${DIR_DATOS}/${NOMBRE_ARCHIVO}"
if [[ "${DIR_DATOS}" == "${DESTINO}/data" ]]; then
  remoto "mkdir -p '${DIR_DATOS}' && chmod 755 '${DIR_DATOS}'"
else
  # Conserva la versión anterior en el historial, igual que la API.
  remoto "if [ -f '${DIR_DATOS}/${NOMBRE_ARCHIVO}' ]; then cp '${DIR_DATOS}/${NOMBRE_ARCHIVO}' '${DIR_DATOS}/historial/'\$(date -u +%Y%m%dT%H%M%SZ)'-script.enc.json'; fi"
fi
rsync -pvz --chmod=F644 -e "ssh ${SSH_OPTS[*]}" "${ARCHIVO}" "${REMOTE}:${DIR_DATOS}/${NOMBRE_ARCHIVO}"

paso "Listo"
[[ "${DIR_DATOS}" == "${DESTINO}/data" ]] && verificar_url "${URL}data/seed.enc.json"
echo "En cualquier equipo: abre ${URL}#/sincronizar e inicia sesión${USUARIO:+ como «${USUARIO}»} con la contraseña de la copia."
