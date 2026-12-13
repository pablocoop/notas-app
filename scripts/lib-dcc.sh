# shellcheck shell=bash
# Funciones comunes para los scripts de publicación en el DCC.
# Se carga con: source "$(dirname "${BASH_SOURCE[0]}")/lib-dcc.sh"
#
# Variables (todas opcionales):
#   DCC_USER  usuario del DCC                  (por defecto: posorio)
#   DCC_HOST  servidor ssh                     (por defecto: anakena.dcc.uchile.cl)
#   DCC_DIR   subcarpeta dentro de public_www  (por defecto: notas)
#   SSH_KEY   llave privada a usar (opcional, p. ej. ~/.ssh/llave-dcc)
#   DCC_URL   URL pública de la página (solo para pruebas; por defecto se calcula)

DCC_USER="${DCC_USER:-posorio}"
DCC_HOST="${DCC_HOST:-anakena.dcc.uchile.cl}"
DCC_DIR="${DCC_DIR:-notas}"
REMOTE="${DCC_USER}@${DCC_HOST}"
WEB_DIR="public_www/${DCC_DIR}"
URL="${DCC_URL:-https://users.dcc.uchile.cl/~${DCC_USER}/${DCC_DIR}/}"

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND="${RAIZ}/frontend"

# Conexión compartida (ControlMaster): con contraseña, se pide una sola vez
# y la reutilizan ssh y rsync durante todo el script.
SSH_SOCKET="${XDG_RUNTIME_DIR:-/tmp}/dcc-ssh-%C"
SSH_OPTS=(-o ControlMaster=auto -o "ControlPath=${SSH_SOCKET}" -o ControlPersist=120)
if [[ -n "${SSH_KEY:-}" ]]; then SSH_OPTS+=(-i "${SSH_KEY}"); fi

paso() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
remoto() { ssh "${SSH_OPTS[@]}" "${REMOTE}" "$@"; }
cerrar_ssh() { ssh "${SSH_OPTS[@]}" -O exit "${REMOTE}" >/dev/null 2>&1 || true; }

requerir() {
  for cmd in "$@"; do
    command -v "${cmd}" >/dev/null || {
      echo "Falta ${cmd} (Arch/CachyOS: sudo pacman -S --needed ${cmd} · Debian/Ubuntu: sudo apt install ${cmd})." >&2
      exit 1
    }
  done
}

# Abre la conexión (pide la contraseña si no hay llave) y define REMOTE_HOME y DESTINO.
# Se usa la ruta absoluta del home (en el DCC es p. ej. /u/a/2025/posorio) porque el
# directorio inicial de la sesión no siempre es el home.
conectar() {
  trap cerrar_ssh EXIT
  paso "Conectando a ${REMOTE} (si no usas llave ssh, aquí se pide tu contraseña del DCC)"
  ssh "${SSH_OPTS[@]}" -fN "${REMOTE}"
  REMOTE_HOME="$(remoto 'cd ~ && pwd')"
  [[ "${REMOTE_HOME}" == /* ]] || { echo "No se pudo obtener el home remoto (recibido: '${REMOTE_HOME}')." >&2; exit 1; }
  DESTINO="${REMOTE_HOME}/${WEB_DIR}"
  echo "Home remoto: ${REMOTE_HOME}"
}

# Apache necesita cruzar el home y public_www (o+x), según la guía de cuentas del DCC.
preparar_destino() {
  remoto "mkdir -p '${DESTINO}' && chmod o+x '${REMOTE_HOME}' '${REMOTE_HOME}/public_www' && chmod 755 '${DESTINO}'"
}

verificar_url() {
  local url="$1"
  if command -v curl >/dev/null; then
    local codigo
    codigo="$(curl -s -o /dev/null -w '%{http_code}' "${url}" || true)"
    echo "Respuesta HTTP de ${url}: ${codigo}  (200 = ok; 403 = revisa permisos, ver README)"
  fi
}
