#!/usr/bin/env bash
# Habilita «Guardar en el servidor» desde la página (api.php) y administra usuarios.
#
# Datos: ~/notas-datos/usuarios/<id>/ (fuera de public_www: Apache no lo sirve), una carpeta
# por usuario; <id> es una huella del nombre que calcula la propia API.
# Permisos, según lo que permita el servidor:
#   - ACL (setfacl): solo www-data puede escribir. Preferido.
#   - Sin ACL: carpetas compartidas con sticky bit (1777), previa confirmación.
#
# Uso:
#   ./scripts/configurar-escritura.sh                       # usuario por defecto: habilita y abre la ventana
#   ./scripts/configurar-escritura.sh --nuevo-usuario seba  # crea «seba» y abre su ventana de 30 min
#   ./scripts/configurar-escritura.sh --reset [usuario]     # olvida su contraseña de escritura y abre la ventana
#   ./scripts/configurar-escritura.sh --desactivar          # deja todo en solo lectura
#   ./scripts/configurar-escritura.sh --estado              # muestra permisos y estado
#
# Requiere haber hecho antes ./scripts/deploy-dcc.sh (sube api.php).
# Riesgo conocido: en el DCC, PHP corre como www-data para TODAS las cuentas, así que otro
# usuario con su propio PHP podría borrar o dañar estos archivos (no leer ni falsificar los
# cursos: están cifrados). Ver README → «Guardar desde la página».
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib-dcc.sh"

requerir ssh curl
MODO="${1:-}"
USUARIO=""
case "${MODO}" in
  "") ;;
  --nuevo-usuario) USUARIO="${2:-}"; [[ -n "${USUARIO}" ]] || { echo "Uso: $0 --nuevo-usuario NOMBRE" >&2; exit 1; } ;;
  --reset) USUARIO="${2:-}" ;;
  --desactivar|--estado) ;;
  *) echo "Uso: $0 [--nuevo-usuario NOMBRE | --reset [NOMBRE] | --desactivar | --estado]" >&2; exit 1 ;;
esac

API="${URL}api.php"
estado_api() { curl -sG --max-time 15 --data-urlencode "usuario=${1:-}" --data "accion=estado" "${API}" || true; }

# Identificador de carpeta del usuario, calculado por la API (misma normalización que la página).
id_usuario() {
  local r
  r="$(curl -sG --max-time 15 --data-urlencode "usuario=${1:-}" --data "accion=id" "${API}" || true)"
  [[ "${r}" =~ \"id\":\"([0-9a-f]{24})\" ]] || { echo "La API no respondió (${r:-sin respuesta}). ¿Hiciste ./scripts/deploy-dcc.sh?" >&2; exit 1; }
  echo "${BASH_REMATCH[1]}"
}

conectar

if [[ "${MODO}" == "--estado" ]]; then
  paso "Permisos de ${REMOTE_HOME}/notas-datos"
  remoto 'ls -la ~/notas-datos ~/notas-datos/usuarios 2>&1; command -v getfacl >/dev/null && getfacl -p ~/notas-datos 2>&1' || true
  paso "Estado de la API (usuario por defecto)"
  estado_api; echo
  exit 0
fi

if [[ "${MODO}" == "--desactivar" ]]; then
  paso "Dejando ~/notas-datos en solo lectura"
  # Los archivos creados por www-data pasan a ser tuyos (así nadie más puede reescribirlos)
  # y las carpetas dejan de ser escribibles para otros.
  remoto 'set -e; D="$HOME/notas-datos"; [ -d "$D" ] || { echo "No existe $D"; exit 0; }
    find "$D" -type f \( -name seed.enc.json -o -name escritura.hash \) | while read -r f; do
      cp "$f" "$f.tmp" && mv -f "$f.tmp" "$f" && chmod 644 "$f"
      command -v setfacl >/dev/null && setfacl -b "$f" 2>/dev/null || true
    done
    find "$D" -name CONFIGURAR -delete
    if command -v setfacl >/dev/null && getfacl -p "$D" 2>/dev/null | grep -q "user:www-data"; then
      find "$D" -type d -exec setfacl -m u:www-data:r-x {} + -exec setfacl -x d:u:www-data {} + 2>/dev/null || true
    fi
    find "$D" -type d -exec chmod 755 {} +
    echo ok'
  echo "API: $(estado_api)"
  echo "La página sigue pudiendo LEER los datos; para volver a guardar: $0"
  exit 0
fi

ID="$(id_usuario "${USUARIO}")"
NOMBRE="${USUARIO:-usuario por defecto}"
paso "Preparando ${REMOTE_HOME}/notas-datos/usuarios (${NOMBRE} → ${ID})"

# Parte remota común: crea las carpetas con los permisos del modo elegido y abre la ventana.
#   $1 = modo de permisos (auto | compartido) · $2 = id · $3 = --reset o vacío · $4 = ¿por defecto? (1/0)
PREPARAR='set -eu
D="$HOME/notas-datos"; U="$D/usuarios/$2"; YO="$(id -un)"
mkdir -p "$D" "$D/usuarios" "$U/historial"
# La escritura se habilita para todos los usuarios ya creados; la ventana, solo para este.
CARPETAS="$D $D/usuarios"
for u in "$D"/usuarios/*/; do CARPETAS="$CARPETAS ${u%/} ${u}historial"; mkdir -p "${u}historial"; done
if [ "$1" = compartido ] || [ -k "$D" ]; then
  # shellcheck disable=SC2086
  chmod 1777 $CARPETAS; echo MODO_COMPARTIDO
  # Con sticky bit PHP no puede reemplazar archivos tuyos (p. ej. tras --desactivar o
  # publicar-seed.sh): la copia pasa a ser la base, y PHP crea la suya al guardar.
  for u in "$D"/usuarios/*/; do
    if [ -f "${u}seed.enc.json" ] && [ -O "${u}seed.enc.json" ]; then mv -f "${u}seed.enc.json" "${u}seed.base.enc.json"; fi
  done
elif command -v setfacl >/dev/null && setfacl -m "u:www-data:rwx,d:u:www-data:rwx,d:u:$YO:rwx" $CARPETAS 2>/dev/null; then
  # shellcheck disable=SC2086
  chmod 770 $CARPETAS; echo MODO_ACL
else
  echo SIN_ACL; exit 0
fi
if [ "$3" = --reset ]; then rm -f "$U/escritura.hash"; [ "$4" = 1 ] && rm -f "$D/escritura.hash"; fi
if [ -f "$U/escritura.hash" ] || { [ "$4" = 1 ] && [ -f "$D/escritura.hash" ]; }; then echo YA_CONFIGURADO
else touch "$U/CONFIGURAR"; chmod 644 "$U/CONFIGURAR"; echo VENTANA_ABIERTA; fi'

POR_DEFECTO=0
[[ "$(estado_api "${USUARIO}")" == *'"porDefecto":true'* ]] && POR_DEFECTO=1
RESET=""
[[ "${MODO}" == "--reset" ]] && RESET="--reset"

preparar() { remoto "bash -s -- $(printf '%q ' "$1" "${ID}" "${RESET}" "${POR_DEFECTO}")" <<<"${PREPARAR}"; }
resultado="$(preparar auto)"

if [[ "${resultado}" == *SIN_ACL* ]]; then
  cat <<EOF

Este servidor no permite dar permisos solo a www-data (no hay ACL).
Alternativa: carpetas compartidas con sticky bit (permisos 1777) en ${REMOTE_HOME}/notas-datos:
  - Quedan fuera de public_www: nada de ahí se publica bajo tu URL.
  - Otros usuarios del servidor podrían CREAR archivos en ellas, pero no borrar ni
    renombrar los que crea PHP (sticky bit).
  - Igual que con ACL, otro usuario con su propio PHP podría borrar o dañar los datos.
    No podría leer ni falsificar los cursos: están cifrados.
Si no lo aceptas, la página igual puede LEER datos publicados con ./scripts/publicar-seed.sh.

EOF
  respuesta=""
  read -r -p "Para usar carpetas compartidas escribe «acepto»: " respuesta </dev/tty || true
  [[ "${respuesta}" == "acepto" ]] || { echo "Cancelado. No se cambió nada más." >&2; exit 1; }
  resultado="$(preparar compartido)"
fi
echo "${resultado}"

paso "Verificando la API"
respuesta_api="$(estado_api "${USUARIO}")"
echo "${respuesta_api}"
if [[ "${resultado}" == *VENTANA_ABIERTA* && "${respuesta_api}" != *'"escritura":true'* ]]; then
  echo "PHP no puede escribir en la carpeta del usuario (¿open_basedir?). Revisa con: $0 --estado" >&2
  exit 1
fi

campo_usuario="deja el usuario vacío"
[[ -n "${USUARIO}" && "${POR_DEFECTO}" == 0 ]] && campo_usuario="usuario «${USUARIO}»"
case "${resultado}" in
  *VENTANA_ABIERTA*)
    paso "Listo: hay 30 minutos para fijar la contraseña de ${NOMBRE}"
    echo "1. Abre ${URL}#/datos"
    echo "2. Sesión: ${campo_usuario}, escribe la contraseña y pulsa «Iniciar sesión»."
    echo "   - Si ya tenía datos publicados: pulsa luego «Guardar en el servidor» (fija la contraseña de escritura)."
    echo "   - Si es su primera vez: repite la contraseña y pulsa «Crear y guardar»."
    ;;
  *YA_CONFIGURADO*)
    paso "${NOMBRE} ya tenía contraseña"
    echo "Si la olvidó: $0 --reset${USUARIO:+ ${USUARIO}}"
    ;;
esac
