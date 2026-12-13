# notas-app · NotasDeNotas

Aplicación web para registrar cursos con sus ponderaciones y estimar las notas que necesitas para llegar a una nota final objetivo.

> **Rama `dcc-page`** — prototipo (MVP avanzado) publicado como página estática en el servidor del DCC:
> **https://users.dcc.uchile.cl/~posorio/notas/**

## Qué incluye este MVP

- **Cursos** con nombre, código y escala de notas (Chile 1,0–7,0 por defecto; también 0–20, 0–10, 0–100 o personalizada).
- **Componentes y ponderaciones**: cada componente pesa un % de la nota final y cada evaluación un % de su componente. Cambiar un porcentaje no modifica los demás. Si un nivel no suma 100 %, sus porcentajes se ven en azul (falta) o en rojo (sobra) y aparecen **Nivelar** —ajusta en proporción los porcentajes que no escribiste a mano en esa edición (p. ej. 33/33/33 → 60 y 30 → 60/30/10); si los escribiste todos, los escala todos— y **Repartir igual**. No se puede guardar el curso hasta que cada nivel sume 100 %. El editor muestra cuánto pesa cada evaluación en la nota final.
- **Grupos de ponderación (opcional)**: reúnen componentes en una nota parcial, p. ej. «Nota Controles» (Controles + Examen) = 60 % de la nota final y Tareas = 40 %. Se asignan con el selector «Grupo» de cada componente; al agrupar o desagrupar se conserva lo que pesa cada uno en la nota final. Plantillas disponibles: **Teórico 60 % + Práctico 40 %**, **(Controles + Examen) 60 % + Tareas 40 %** (la inicial) y **(Controles + Examen) 60 % + (Tareas + Ejercicios) 40 %**.
- **Registro de notas**: directamente al crear o editar el curso (columna «Nota», opcional) o en la pestaña «Registrar notas». Una evaluación sin nota queda pendiente. Acepta coma o punto decimal.
- **Mis cursos**: tarjetas simples. A la izquierda, destacada, la **nota mínima necesaria** (considera lo fijado en el simulador; si hay notas fijadas, muestra la versión «sin simular» y «N fijadas · M por calcular»). A la derecha, el promedio actual (aproximado), el % de cada componente en la nota final y el avance.
- **Vista del curso**: cada componente y grupo muestra cuánto vale en la nota final y su nota (proyectada en el simulador, promedio parcial en «Registrar notas»). En el simulador, la nota **necesaria** de cada evaluación se destaca con el color del estado.
- **Comprobar en una calculadora** (simulador): genera la expresión de la nota final con la estructura del curso y las notas de la simulación, p. ej. `(60*((60*((5,5+4,2+2,2)/3)+40*3,5)/100)+40*((6,3+6,3+2,2+2,2)/4))/100`, para copiarla y pegarla en la calculadora del celular (coma o punto decimal).
- **Análisis** (pestaña del curso): compara cuatro formas de llegar a la meta (*parejo*, *tu tendencia*, *priorizar las de mayor peso*, *priorizar las de menor peso*), cada una con su viabilidad respecto de tu promedio en cada componente, marca la más viable y permite «Usar en el simulador». Incluye la importancia de cada evaluación: su % de la final, cuánto suma cada décima y la nota mínima que basta ahí si lo demás sale con la máxima.
- **Redondeo**: las notas intermedias (promedio de cada componente o grupo, referencias del análisis) se muestran con 2 decimales, truncados y sin redondear. El redondeo a 1 decimal se aplica una sola vez, a la nota final: 3,95 → 4,0 · 3,90 → 3,9 · 3,946 (→ 3,94) → 3,9. No es acumulable. El promedio actual, el piso y el techo se muestran aproximados. La meta se escribe en la escala (p. ej. 4,0): la aproximación de la final (≥ 3,95 cuenta como 4,0) la aplica solo la casilla «Aproximar la nota final» del simulador; una meta con más decimales se aproxima al guardarla (3,95 → 4,0), para no aplicarla dos veces. Ver `shared/src/engine/redondeo.ts`.
- **Simulador con barras desplazables**: cada evaluación pendiente tiene una barra, y su nota (a la derecha) también se puede escribir: Enter o salir del campo la fija, Esc descarta y vaciarla la libera. La nota objetivo también se puede escribir.
  - Sin tocarla, muestra la nota **necesaria** para alcanzar el objetivo (la misma en todas las pendientes).
  - Al moverla, queda **fijada** y las demás se recalculan al instante. El candado la libera.
  - Muestra si el objetivo está asegurado, es alcanzable o es inalcanzable, la nota final proyectada y el rango posible (piso–techo).
  - Opción de considerar el redondeo de la nota final (un 3,95 se informa como 4,0).
- **Exportar / Importar** (al inicio de la página): descarga una copia JSON de tus cursos o carga una copia (normal o cifrada; si es cifrada, pide su contraseña). Las copias (y lo que se guarda en el servidor) incluyen el estado del simulador: notas fijadas y la casilla «Aproximar», que se combinan por fecha de edición igual que los cursos.
- **Tus datos** (botón en la esquina superior; página `#/datos`, visible para cualquier visitante, sin textos personales): aviso de uso, **sesión** (iniciar, mantener en el dispositivo, guardar en el servidor, copia cifrada, cerrar) y borrar los datos del navegador.
- **Datos guardados en el servidor**: si hay una copia cifrada publicada, en **Tus datos → Sesión** se inicia sesión con su contraseña y los cursos se cargan en el navegador. Con «Mantener la sesión en este dispositivo», la página carga sola las versiones nuevas al abrirse (ideal en el celular) y, si está habilitado, **Guardar en el servidor** sube los cambios. Ver [Datos en el servidor](#datos-en-el-servidor-tus-cursos-en-cualquier-equipo).

### Limitaciones conocidas

- El servidor del DCC solo sirve archivos estáticos, así que **no hay backend**: los datos se guardan en el `localStorage` de cada navegador. No hay sincronización automática al editar: los cambios suben al servidor cuando pulsas «Guardar en el servidor» (o publicas con el script).
- Todas las páginas de `users.dcc.uchile.cl` comparten origen, así que el `localStorage` lo puede leer cualquier página de ese dominio. Para notas personales el riesgo es bajo, pero no guardes ahí nada sensible.
- No hay cuentas de usuario, periodos ni escenarios guardados (ver `docs/development/arch.md`, fases 2–4).

## Estructura relevante

```text
notas-app/
├── shared/src/              # @notas/shared: motor de cálculo puro (sin dependencias)
│   ├── engine/              # types, arbol (pesos efectivos), redondeo, calculo (resumir/simular/estimar), analisis (escenarios)
│   └── index.ts
├── frontend/                # React 19 + Vite 8 + Tailwind 4 + Zustand
│   ├── vite.config.ts       # base relativa './' y alias @notas/shared → ../shared/src
│   ├── public/api.php       # API mínima: leer y guardar la copia protegida (datos en ~/notas-datos)
│   └── src/
│       ├── app/             # router (HashRouter) y layout
│       ├── features/        # cursos/, estructura/ (editor), simulador/, analisis/, respaldo/ (Tus datos)
│       ├── components/ui/   # NotaInput, SliderNota, CampoNumero
│       ├── lib/grupos.ts    # grupos de ponderación (agrupar conservando pesos)
│       ├── lib/reequilibrio.ts # porcentajes por nivel: fijar, «Nivelar» y estado de la suma
│       ├── lib/cifrado.ts   # copias protegidas (PBKDF2 + AES-GCM, Web Crypto)
│       ├── lib/sincronizacion.ts # carga desde el servidor, recordar dispositivo, autocarga
│       ├── store/cursos.ts  # estado persistido en localStorage (con migración de versiones)
│       └── types/curso.ts   # schemas Zod del modelo y del respaldo
└── scripts/
    ├── lib-dcc.sh           # conexión ssh (contraseña una vez) y rutas del servidor
    ├── deploy-dcc.sh        # build + subida a ~/public_www/notas en anakena
    ├── publicar-seed.sh     # publica una copia protegida desde tu computador
    └── configurar-escritura.sh # habilita «Guardar en el servidor» desde la página
```

El motor de cálculo implementa la sección 7 de `docs/development/arch.md` y se importa con el alias `@notas/shared`; cuando el repo pase a npm workspaces (fase 0) el alias se reemplaza por la dependencia del paquete sin cambiar los `import`.

## Desarrollo local

Requiere Node.js 22 o superior.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm test           # tests del motor (incluye el ejemplo resuelto de arch.md y la invariante estimar → simular ≥ objetivo)
npm run build      # typecheck + build en frontend/dist
npm run preview    # sirve el build localmente
```

## Deploy en el servidor del DCC

La página se publica como archivos estáticos en `~/public_www/notas/` de la cuenta `posorio`, que Apache sirve en `https://users.dcc.uchile.cl/~posorio/notas/`.

El build usa rutas relativas (`base: './'`) y el enrutamiento va después del `#` (`HashRouter`), así que funciona en cualquier subcarpeta sin `.htaccess` ni reglas de reescritura.

### Requisitos (una sola vez)

1. Cuenta del DCC activa y acceso por ssh a `anakena.dcc.uchile.cl`:
   ```bash
   ssh posorio@anakena.dcc.uchile.cl
   ```
2. *(Opcional)* Llave ssh instalada en la cuenta. **No es obligatoria**: sin llave, el script pide tu contraseña del DCC **una sola vez** por deploy (reutiliza la conexión con `ControlMaster`). Para no escribirla nunca:
   ```bash
   ssh-keygen -f ~/.ssh/llave-dcc -t ed25519
   ssh-copy-id -i ~/.ssh/llave-dcc.pub posorio@anakena.dcc.uchile.cl
   ```
   Opcional, en `~/.ssh/config`:
   ```text
   Host anakena
       HostName anakena.dcc.uchile.cl
       User posorio
       IdentityFile ~/.ssh/llave-dcc
   ```
3. `rsync`, `openssh` y Node.js ≥ 22 en tu computador:
   - Arch / CachyOS: `sudo pacman -S --needed rsync openssh nodejs npm`
   - Debian / Ubuntu: `sudo apt install rsync openssh-client` (Node 22 desde nodesource o nvm)

> **fish shell**: el script es bash (`#!/usr/bin/env bash`), así que se ejecuta igual desde fish con `./scripts/deploy-dcc.sh`. Para pasar variables usa `env`, p. ej. `env DCC_DIR=notas-beta ./scripts/deploy-dcc.sh` (fish ≥ 3.1 también acepta `DCC_DIR=notas-beta ./scripts/deploy-dcc.sh`).

### Deploy con el script (Linux / macOS / WSL)

Desde la raíz del repo, en la rama `dcc-page`:

```bash
git checkout dcc-page
./scripts/deploy-dcc.sh
# o, desde frontend/:  npm run deploy:dcc
```

El script:

1. Instala dependencias, corre los tests y construye `frontend/dist`.
2. Obtiene la ruta absoluta de tu home en anakena (p. ej. `/u/a/2025/posorio`), crea `public_www/notas` dentro y da a Apache permiso para cruzar el home y `public_www` (`chmod o+x`).
3. Sincroniza `frontend/dist/` con `rsync --delete` y deja directorios en `755` y archivos en `644` (lectura para Apache).
4. Muestra la URL y el código HTTP de respuesta.

Variables útiles:

| Variable | Por defecto | Uso |
|----------|-------------|-----|
| `DCC_USER` | `posorio` | Usuario del DCC |
| `DCC_HOST` | `anakena.dcc.uchile.cl` | Servidor ssh |
| `DCC_DIR` | `notas` | Subcarpeta en `public_www` (p. ej. `DCC_DIR=notas-beta` para una versión de prueba) |
| `SSH_KEY` | — | Llave privada a usar (`SSH_KEY=~/.ssh/llave-dcc`) |
| `SKIP_BUILD=1` | — | Sube el `dist/` existente sin reconstruir |
| `DRY_RUN=1` | — | Muestra qué se subiría, sin cambiar nada en el servidor |

### Deploy manual (Windows o sin rsync)

```bash
cd frontend
npm ci && npm test && npm run build

ssh posorio@anakena.dcc.uchile.cl "mkdir -p ~/public_www/notas && rm -rf ~/public_www/notas/assets"
scp -r dist/* posorio@anakena.dcc.uchile.cl:/u/a/2025/posorio/public_www/notas/
ssh posorio@anakena.dcc.uchile.cl "chmod o+x ~ ~/public_www && find ~/public_www/notas -type d -exec chmod 755 {} + && find ~/public_www/notas -type f -exec chmod 644 {} +"
```

En Windows también puedes usar WinSCP: construye con `npm run build`, copia el contenido de `frontend\dist` a `public_www/notas` y luego ejecuta el último comando `chmod` desde PuTTY.

### Verificar

- Abre https://users.dcc.uchile.cl/~posorio/notas/ y pulsa **Cargar ejemplo**: el simulador debe pedir **3,8** en cada pendiente para un objetivo de 4,0.
- **403 Forbidden**: faltan permisos. Diagnóstico en anakena: `namei -l ~/public_www/notas/index.html` (cada carpeta necesita `x` para otros y el archivo `r`). En anakena (el home es del estilo `/u/a/2025/posorio`; `cd ~` siempre lleva ahí): `chmod o+x ~ ~/public_www ~/public_www/notas` y `chmod -R go+r ~/public_www/notas`. Revisa con `ls -ld ~ ~/public_www ~/public_www/notas`.
- **Página en blanco**: revisa la consola del navegador; normalmente es un `assets/*.js` que no se subió o quedó sin permiso de lectura.
- **Se ve una versión antigua**: recarga sin caché (Ctrl+Shift+R). Los archivos de `assets/` llevan hash, así que basta con que `index.html` sea el nuevo.

### Volver atrás

Cada deploy reemplaza la carpeta completa. Para publicar una versión anterior: `git checkout <commit>` y vuelve a ejecutar `./scripts/deploy-dcc.sh`.

## Datos en el servidor: tus cursos en cualquier equipo

La página es pública, así que no muestra instrucciones personales. Esta sección es para quien mantiene el sitio.

**Cómo funciona.** Una *copia protegida* se cifra en el navegador (AES-256-GCM con una clave derivada de la contraseña mediante PBKDF2-SHA-256, 600.000 iteraciones y sal aleatoria). Publicada en `~/public_www/notas/data/seed.enc.json` (o en `~/notas-datos` si habilitaste [Guardar desde la página](#guardar-desde-la-página-y-usuarios-opcional)), cualquiera puede descargarla, pero sin la contraseña no revela nada (ni nombres de cursos ni notas). La contraseña nunca sale del navegador.

**Publicar o actualizar tus cursos** (cada vez que quieras dejarlos al día en el servidor):

1. En la app, con la sesión iniciada: **Tus datos → Sesión → Copia cifrada**. Se descarga `notasdenotas-AAAA-MM-DD.enc.json`, cifrada con la contraseña de la sesión. (También sirve cualquier copia cifrada con el mismo formato.)
2. Desde la raíz del repo (pide tu contraseña del DCC una vez):
   ```fish
   ./scripts/publicar-seed.sh ~/Descargas/notasdenotas-2026-12-12.enc.json   # el nombre lleva la fecha de descarga
   ```
   El script se niega a subir una copia sin cifrar, la deja legible para Apache y muestra el código HTTP (200 = publicada).
3. Borra el archivo descargado si no lo necesitas. `.gitignore` evita que entre al repo.

Usa siempre la misma contraseña: así los dispositivos recordados siguen cargando solos. Si la cambias, la próxima vez te la pedirán de nuevo.

**En el celular (u otro equipo):**

1. Abre **https://users.dcc.uchile.cl/~posorio/notas/#/sincronizar**. Esa ruta abre **Tus datos** con el campo de contraseña listo y sirve como acceso directo en la pantalla de inicio.
2. Ingresa el usuario (vacío para el usuario por defecto) y la contraseña, marca **Mantener la sesión en este dispositivo** y pulsa **Iniciar sesión**.
3. Desde entonces, al abrir la página se cargan solas las versiones nuevas (aviso «Datos actualizados desde el servidor»). Si un curso se editó más recientemente en el dispositivo, se conserva esa versión.

«Mantener la sesión» guarda en el navegador una llave **no exportable** (Web Crypto + IndexedDB): permite abrir versiones futuras, pero ni esta página ni otras del dominio pueden leer la contraseña ni la llave. Cualquiera con acceso a ese navegador sí podría ver los cursos, así que no lo uses en equipos compartidos. Ahí usa **Cerrar sesión** y **Borrar datos de este navegador** al terminar.

**Quitar los datos del servidor:** `./scripts/publicar-seed.sh --borrar` (usuario por defecto; `--usuario NOMBRE` para otro). Los deploys (`deploy-dcc.sh`) nunca los borran.

**Recomendaciones de seguridad**

- Usa una frase larga y **distinta de tu clave del DCC** (p. ej. 4–5 palabras al azar). Como el archivo es público, su protección depende de que la contraseña no se pueda adivinar.
- Una vez cargados, los cursos quedan en el `localStorage` del navegador, legible por otras páginas de `users.dcc.uchile.cl`.
- Si crees que alguien conoce la contraseña, publica una copia nueva con otra contraseña (reemplaza a la anterior).

## Guardar desde la página y usuarios (opcional)

Permite que cualquier dispositivo con la sesión iniciada (p. ej. el celular) suba sus cambios con **Guardar en el servidor**, sin usar scripts, y que otras personas que tú habilites tengan su propio espacio.

**Cómo funciona**

- `api.php` (se sube con el deploy) lee y guarda copias protegidas en `~/notas-datos/usuarios/<id>/`, **fuera de `public_www`**: Apache no las sirve directamente y nadie puede usar esas carpetas para publicar archivos bajo tu URL. `<id>` es una huella del nombre de usuario (la carpeta no revela el nombre; `--estado` y la API `?accion=id&usuario=…` lo calculan).
- **Usuario por defecto:** quien inicia sesión **sin escribir usuario** entra como `feña` (`USUARIO_POR_DEFECTO` en `api.php`), con la contraseña de la copia ya publicada. Este usuario también lee los datos de versiones anteriores (`~/notas-datos/seed.enc.json` y `data/seed.enc.json`), así que no hay que migrar nada. Escribir `feña` en el campo de usuario es lo mismo que dejarlo vacío.
- **Otros usuarios** deben escribir su nombre (no distingue mayúsculas ni espacios a los lados; letras, números, `.`, `_`, `-`). Solo tú los creas con el script; nadie puede registrarse solo.
- Los datos llegan **ya cifrados** desde el navegador; el servidor nunca ve los cursos ni las contraseñas.
- Para guardar se exige un *token* derivado de la contraseña y del usuario (PBKDF2, distinto de la clave de cifrado); el servidor solo guarda su hash. Cada usuario solo puede escribir en su carpeta.
- Si otro dispositivo guardó antes, el servidor rechaza el guardado (versión desactualizada); la app descarga esa versión, combina (gana lo editado más recientemente) y vuelve a guardar.
- Se conservan las últimas 20 versiones de cada usuario en su carpeta `historial/`.

**Habilitar** (después de `./scripts/deploy-dcc.sh`):

```fish
./scripts/configurar-escritura.sh
```

Crea `~/notas-datos/usuarios/` y deja que PHP escriba ahí, de una de dos formas:

- **Con ACL** (si el servidor tiene `setfacl`): solo `www-data` puede escribir.
- **Sin ACL** (caso de anakena): pide escribir «acepto» y deja las carpetas compartidas con *sticky bit* (`1777`). Otros usuarios podrían crear archivos ahí, pero **no borrar ni reemplazar** los que crea PHP (probado). Siguen fuera de `public_www`, así que nada de ahí se publica bajo tu URL.

Luego abre una ventana de 30 minutos para el usuario por defecto. Dentro de ella, en tu computador → **Tus datos → Sesión**: deja el usuario vacío, escribe la contraseña de la copia publicada, **Iniciar sesión** y luego **Guardar en el servidor**. Esa contraseña queda fijada también para guardar.

**Agregar un usuario** (p. ej. `seba`):

```fish
./scripts/configurar-escritura.sh --nuevo-usuario seba
```

Crea su carpeta y abre una ventana de 30 minutos. En ese plazo, la persona abre `…/notas/#/datos`, escribe `seba` y una contraseña (mín. 12 caracteres) y pulsa **Iniciar sesión**: la página le pide repetirla y **Crear y guardar** (sube los cursos que tenga en ese navegador, aunque sean cero). Pasada la ventana sin crearla, vuelve a ejecutar el comando.

Otros comandos: `--estado` (permisos y estado de la API), `--reset [usuario]` (olvidar la contraseña de escritura de ese usuario —sin nombre, el por defecto— y abrir su ventana; los datos quedan y se siguen abriendo con la contraseña anterior). Si alguien **olvidó su contraseña**, sus datos del servidor no se pueden abrir: ejecuta `./scripts/publicar-seed.sh --borrar --usuario NOMBRE` y `./scripts/configurar-escritura.sh --reset NOMBRE`, y que cree una contraseña nueva desde un navegador que tenga sus cursos (las versiones anteriores quedan en `historial/`), `--desactivar` (solo lectura para todos: la página ya no puede guardar; ejecutar el script de nuevo la vuelve a habilitar).

**Publicar una copia por ssh para otro usuario:** `./scripts/publicar-seed.sh --usuario seba copia.enc.json` (y `--borrar --usuario seba`). Con carpetas compartidas, PHP no puede reemplazar archivos subidos por ti, así que la copia queda como `seed.base.enc.json` y solo se usa mientras el usuario no haya guardado desde la página; si ya guardó, el script lo indica y la copia se carga desde la página (Importar → Guardar en el servidor).

**Antes de alojar datos de otras personas** revisa las normas de uso de tu cuenta del DCC: el espacio y la responsabilidad son tuyos.

**Riesgo que debes aceptar.** En el DCC, PHP se ejecuta como `www-data` para *todas* las cuentas (`prueba.php` mostró `proceso=www-data`). Otro usuario del servidor, con un script PHP propio, podría **borrar o dañar** `~/notas-datos`. **No podría leer tus cursos** (están cifrados) ni **falsificarlos** (AES-GCM detecta alteraciones). Si pasara, tus cursos siguen en los navegadores donde los usas, en el historial y en las copias que descargues; vuelve a guardar o publica con el script. Si no quieres aceptar este riesgo, no ejecutes `configurar-escritura.sh` (o usa `--desactivar`) y publica solo con `publicar-seed.sh`.

