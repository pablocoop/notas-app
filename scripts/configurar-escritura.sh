#!/usr/bin/env bash
# Habilita «Guardar en el servidor» desde la página (api.php).
#
# Crea ~/notas-datos (fuera de public_www, no se sirve por web) y le da permiso
# SOLO al usuario www-data mediante ACL. Luego abre una ventana de 30 minutos
# para fijar la contraseña desde la página: Tus datos → Sesión.
#
# Uso:
#   ./scripts/configurar-escritura.sh               # habilita y abre la ventana
#   ./scripts/configurar-escritura.sh --reset       # olvida la contraseña del servidor y abre la ventana
#   ./scripts/configurar-escritura.sh --desactivar  # deja solo lectura (la página ya no puede guardar)
#   ./scripts/configurar-escritura.sh --estado      # muestra permisos y estado
#
# Requiere haber hecho antes ./scripts/deploy-dcc.sh (sube api.php).
# Riesgo conocido: en el DCC, PHP corre como www-data para TODAS las cuentas, así
# que otro usuario con su propio PHP podría borrar o dañar estos archivos (no leer
# los cursos: están cifrados). Ver README → «Guardar desde la página».
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib-dcc.sh"

requerir ssh curl
MODO="${1:-}"
case "${MODO}" in
  ""|--reset|--desactivar|--estado) ;;
  *) echo "Uso: $0 [--reset|--desactivar|--estado]" >&2; exit 1 ;;
esac

API="${URL}api.php?accion=estado"
estado_api() { curl -s --max-time 15 "${API}" || true; }

conectar

if [[ "${MODO}" == "--estado" ]]; then
  paso "Permisos de ${REMOTE_HOME}/notas-datos"
  remoto 'ls -la ~/notas-datos ~/notas-datos/historial 2>&1; command -v getfacl >/dev/null && getfacl -p ~/notas-datos 2>&1' || true
  paso "Estado de la API"
  echo "$(estado_api)"
  exit 0
fi

if [[ "${MODO}" == "--desactivar" ]]; then
  paso "Dejando ~/notas-datos en solo lectura para www-data"
  # Además, los archivos creados por www-data pasan a ser tuyos (así nadie más puede reescribirlos).
  remoto 'set -e; D="$HOME/notas-datos"
    setfacl -m u:www-data:r-x "$D"
    setfacl -x d:u:www-data "$D" 2>/dev/null || true
    for f in seed.enc.json escritura.hash; do
      if [ -f "$D/$f" ]; then
        cp "$D/$f" "$D/.$f.tmp" && mv -f "$D/.$f.tmp" "$D/$f"
        setfacl -b "$D/$f" && chmod 640 "$D/$f" && setfacl -m u:www-data:r-- "$D/$f"
      fi
    done
    rm -f "$D/CONFIGURAR"; echo ok'
  echo "API: $(estado_api)"
  echo "La página sigue pudiendo LEER los datos; para volver a guardar: $0"
  exit 0
fi

paso "Preparando ${REMOTE_HOME}/notas-datos (permiso solo para www-data)"
resultado="$(remoto bash -s -- "${MODO}" <<'EOS'
set -eu
D="$HOME/notas-datos"
YO="$(id -un)"
mkdir -p "$D/historial"
chmod 700 "$D" "$D/historial"
command -v setfacl >/dev/null || { echo "SIN_SETFACL"; exit 0; }
if ! setfacl -m "u:www-data:rwx,d:u:www-data:rwx,d:u:$YO:rwx" "$D" "$D/historial" 2>/dev/null; then
  echo "ACL_NO_SOPORTADA"; exit 0
fi
if [ "${1:-}" = "--reset" ]; then rm -f "$D/escritura.hash"; fi
if [ -f "$D/escritura.hash" ]; then echo "YA_CONFIGURADO"; else touch "$D/CONFIGURAR"; echo "VENTANA_ABIERTA"; fi
EOS
)"
echo "${resultado}"

case "${resultado}" in
  *SIN_SETFACL*|*ACL_NO_SOPORTADA*)
    cat >&2 <<EOF

El servidor no permite dar permisos solo a www-data (ACL) en tu home.
La alternativa sería abrir la carpeta a todos los usuarios del servidor, lo que no se
hace automáticamente. Puedes seguir publicando con ./scripts/publicar-seed.sh.
EOF
    exit 1 ;;
esac

paso "Verificando la API"
respuesta="$(estado_api)"
echo "${respuesta}"
if [[ "${respuesta}" != *'"app":"notasdenotas"'* ]]; then
  echo "La API no responde. ¿Ejecutaste ./scripts/deploy-dcc.sh? (debe existir ${URL}api.php)" >&2
  exit 1
fi
if [[ "${respuesta}" != *'"escritura":true'* ]]; then
  echo "PHP no puede escribir en ~/notas-datos (¿open_basedir?). Revisa con: $0 --estado" >&2
  exit 1
fi

case "${resultado}" in
  *VENTANA_ABIERTA*)
    paso "Listo: tienes 30 minutos para fijar la contraseña"
    echo "1. Abre ${URL} en este computador."
    echo "2. Tus datos → Sesión:"
    echo "   - si ya publicaste una copia cifrada: «Iniciar sesión» con su contraseña → «Guardar en el servidor»;"
    echo "   - si no: elige la contraseña (mín. 12 caracteres) → «Guardar en el servidor»."
    echo "3. En el celular: ${URL}#/sincronizar → contraseña → «Mantener la sesión en este dispositivo»."
    ;;
  *YA_CONFIGURADO*)
    paso "Ya estaba habilitado"
    echo "Si olvidaste la contraseña del servidor: $0 --reset"
    ;;
esac
