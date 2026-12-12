#!/usr/bin/env bash
# Habilita «Guardar en el servidor» desde la página (api.php).
#
# Crea ~/notas-datos (fuera de public_www: Apache no lo sirve) y deja que PHP
# (usuario www-data) escriba ahí. Luego abre una ventana de 30 minutos para fijar
# la contraseña desde la página: Tus datos → Sesión.
#
# Permisos, según lo que permita el servidor:
#   - ACL (setfacl): solo www-data puede escribir. Preferido.
#   - Sin ACL: carpeta compartida con sticky bit (1777), previa confirmación. Otros
#     usuarios podrían crear archivos ahí, pero no borrar ni renombrar los de www-data.
#
# Uso:
#   ./scripts/configurar-escritura.sh               # habilita y abre la ventana
#   ./scripts/configurar-escritura.sh --reset       # olvida la contraseña de escritura y abre la ventana
#   ./scripts/configurar-escritura.sh --desactivar  # deja solo lectura (la página ya no puede guardar)
#   ./scripts/configurar-escritura.sh --estado      # muestra permisos y estado
#
# Requiere haber hecho antes ./scripts/deploy-dcc.sh (sube api.php).
# Riesgo conocido: en el DCC, PHP corre como www-data para TODAS las cuentas, así que
# otro usuario con su propio PHP podría borrar o dañar estos archivos (no leer ni
# falsificar los cursos: están cifrados). Ver README → «Guardar desde la página».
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
  estado_api; echo
  exit 0
fi

if [[ "${MODO}" == "--desactivar" ]]; then
  paso "Dejando ~/notas-datos en solo lectura"
  # Los archivos creados por www-data pasan a ser tuyos (así nadie más puede reescribirlos)
  # y la carpeta deja de ser escribible para otros.
  remoto 'set -e; D="$HOME/notas-datos"; [ -d "$D" ] || { echo "No existe $D"; exit 0; }
    for f in seed.enc.json escritura.hash; do
      if [ -f "$D/$f" ]; then cp "$D/$f" "$D/.$f.tmp" && mv -f "$D/.$f.tmp" "$D/$f" && chmod 644 "$D/$f"; fi
    done
    rm -f "$D/CONFIGURAR"
    if command -v setfacl >/dev/null && getfacl -p "$D" 2>/dev/null | grep -q "user:www-data"; then
      setfacl -b "$D/seed.enc.json" "$D/escritura.hash" 2>/dev/null || true
      setfacl -m u:www-data:r-x "$D"; setfacl -x d:u:www-data "$D" 2>/dev/null || true
    fi
    chmod 755 "$D"; chmod 755 "$D/historial" 2>/dev/null || true
    echo ok'
  echo "API: $(estado_api)"
  echo "La página sigue pudiendo LEER los datos; para volver a guardar: $0"
  exit 0
fi

paso "Preparando ${REMOTE_HOME}/notas-datos"
resultado="$(remoto bash -s -- "${MODO}" <<'EOS'
set -eu
D="$HOME/notas-datos"
YO="$(id -un)"
mkdir -p "$D/historial"
if [ -k "$D" ]; then
  echo "MODO_COMPARTIDO"            # ya configurado antes sin ACL
elif command -v setfacl >/dev/null && setfacl -m "u:www-data:rwx,d:u:www-data:rwx,d:u:$YO:rwx" "$D" "$D/historial" 2>/dev/null; then
  chmod 770 "$D" "$D/historial"
  echo "MODO_ACL"
else
  echo "SIN_ACL"; exit 0
fi
if [ "${1:-}" = "--reset" ]; then rm -f "$D/escritura.hash"; fi
if [ -f "$D/escritura.hash" ]; then echo "YA_CONFIGURADO"; else touch "$D/CONFIGURAR"; chmod 644 "$D/CONFIGURAR"; echo "VENTANA_ABIERTA"; fi
EOS
)"

if [[ "${resultado}" == *SIN_ACL* ]]; then
  cat <<EOF

Este servidor no permite dar permisos solo a www-data (no hay ACL).
Alternativa: carpeta compartida con sticky bit (permisos 1777) en ${REMOTE_HOME}/notas-datos:
  - Queda fuera de public_www: nada de ahí se publica bajo tu URL.
  - Otros usuarios del servidor podrían CREAR archivos en ella, pero no borrar ni
    renombrar los que crea PHP (sticky bit).
  - Igual que con ACL, otro usuario con su propio PHP podría borrar o dañar los datos.
    No podría leer ni falsificar tus cursos: están cifrados.
Si no lo aceptas, la página igual puede LEER datos publicados con ./scripts/publicar-seed.sh.

EOF
  respuesta=""
  read -r -p "Para usar la carpeta compartida escribe «acepto»: " respuesta </dev/tty || true
  if [[ "${respuesta}" != "acepto" ]]; then
    echo "Cancelado. No se cambió nada más." >&2
    exit 1
  fi
  resultado="$(remoto bash -s -- "${MODO}" "${WEB_DIR}" <<'EOS'
set -eu
D="$HOME/notas-datos"
mkdir -p "$D/historial"
chmod 1777 "$D" "$D/historial"
echo "MODO_COMPARTIDO"
# Con sticky bit, PHP no puede reemplazar un archivo tuyo (p. ej. tras --desactivar):
# se mueve a la copia estática y el próximo «Guardar en el servidor» crea la de PHP.
if [ -f "$D/seed.enc.json" ] && [ -O "$D/seed.enc.json" ]; then
  E="$HOME/$2/data"; mkdir -p "$E"; chmod 755 "$E"
  mv -f "$D/seed.enc.json" "$E/seed.enc.json"; chmod 644 "$E/seed.enc.json"
  echo "COPIA_MOVIDA_A_ESTATICO"
fi
if [ "${1:-}" = "--reset" ]; then rm -f "$D/escritura.hash"; fi
if [ -f "$D/escritura.hash" ]; then echo "YA_CONFIGURADO"; else touch "$D/CONFIGURAR"; chmod 644 "$D/CONFIGURAR"; echo "VENTANA_ABIERTA"; fi
EOS
)"
fi
echo "${resultado}"

paso "Verificando la API"
respuesta_api="$(estado_api)"
echo "${respuesta_api}"
if [[ "${respuesta_api}" != *'"app":"notasdenotas"'* ]]; then
  echo "La API no responde. ¿Ejecutaste ./scripts/deploy-dcc.sh? (debe existir ${URL}api.php)" >&2
  exit 1
fi
if [[ "${resultado}" == *VENTANA_ABIERTA* && "${respuesta_api}" != *'"escritura":true'* ]]; then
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
    echo "Si olvidaste la contraseña de escritura: $0 --reset"
    ;;
esac
