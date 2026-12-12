# notas-app · NotasDeNotas

Aplicación web para registrar cursos con sus ponderaciones y estimar las notas que necesitas para llegar a una nota final objetivo.

> **Rama `dcc-page`** — prototipo (MVP avanzado) publicado como página estática en el servidor del DCC:
> **https://users.dcc.uchile.cl/~posorio/notas/**

## Qué incluye este MVP

- **Cursos** con nombre, código y escala de notas (Chile 1,0–7,0 por defecto; también 0–20, 0–10, 0–100 o personalizada).
- **Componentes y ponderaciones**: cada componente pesa un % de la nota final (p. ej. Controles 30 %, Solemnes 40 %, Examen 30 %) y cada evaluación pesa un % de su componente (por defecto, partes iguales; se reajustan al agregar o quitar). El editor muestra cuánto pesa cada evaluación en la nota final, avisa si algo no suma 100 % y ofrece «Repartir igual».
- **Registro de notas**: directamente al crear o editar el curso (columna «Nota», opcional) o en la pestaña «Registrar notas». Una evaluación sin nota queda pendiente. Acepta coma o punto decimal.
- **Simulador con barras desplazables**: cada evaluación pendiente tiene una barra.
  - Sin tocarla, muestra la nota **necesaria** para alcanzar el objetivo (la misma en todas las pendientes).
  - Al moverla, queda **fijada** y las demás se recalculan al instante. El candado la libera.
  - Muestra si el objetivo está asegurado, es alcanzable o es inalcanzable, la nota final proyectada y el rango posible (piso–techo).
  - Opción de considerar el redondeo de la nota final (un 3,95 se informa como 4,0).
- **Acceso desde otros equipos (seed cifrada)**: tus cursos actuales se publican cifrados junto a la página; en cualquier navegador, «Cargar mis cursos» + tu contraseña los descarga, descifra y guarda. Ver [Seed cifrada](#seed-cifrada-tus-cursos-en-cualquier-equipo).
- **Respaldo**: exportar e importar todos los cursos en JSON (sin cifrar, solo para ti) y botón para borrar los datos de un navegador compartido.

### Limitaciones conocidas

- El servidor del DCC solo sirve archivos estáticos, así que **no hay backend**: los datos se guardan en el `localStorage` de cada navegador. La seed cifrada va en un solo sentido: lo que editas en otro equipo no vuelve solo al servidor; para actualizarla, genera y publica una nueva seed desde el equipo con la versión al día.
- Todas las páginas de `users.dcc.uchile.cl` comparten origen, así que el `localStorage` lo puede leer cualquier página de ese dominio. Para notas personales el riesgo es bajo, pero no guardes ahí nada sensible.
- No hay cuentas de usuario, periodos ni escenarios guardados (ver `docs/development/arch.md`, fases 2–4).

## Estructura relevante

```text
notas-app/
├── shared/src/              # @notas/shared: motor de cálculo puro (sin dependencias)
│   ├── engine/              # types, arbol (pesos efectivos), redondeo, calculo (resumir/simular/estimar)
│   └── index.ts
├── frontend/                # React 19 + Vite 8 + Tailwind 4 + Zustand
│   ├── vite.config.ts       # base relativa './' y alias @notas/shared → ../shared/src
│   └── src/
│       ├── app/             # router (HashRouter) y layout
│       ├── features/        # cursos/, estructura/ (editor), simulador/, respaldo/ (seed y JSON)
│       ├── components/ui/   # NotaInput, SliderNota, CampoNumero
│       ├── lib/cifrado.ts   # seed cifrada (PBKDF2 + AES-GCM, Web Crypto)
│       ├── store/cursos.ts  # estado persistido en localStorage (con migración de versiones)
│       └── types/curso.ts   # schemas Zod del modelo y del respaldo
└── scripts/
    ├── lib-dcc.sh           # conexión ssh (contraseña una vez) y rutas del servidor
    ├── deploy-dcc.sh        # build + subida a ~/public_www/notas en anakena
    └── publicar-seed.sh     # sube la seed cifrada a ~/public_www/notas/data/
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

## Seed cifrada: tus cursos en cualquier equipo

Permite abrir la página en cualquier computador, pulsar **Cargar mis cursos**, escribir una contraseña y tener tus cursos actuales, sin servidor propio ni cuentas.

**Cómo funciona.** La app cifra tus cursos en el navegador (AES-256-GCM con una clave derivada de tu contraseña mediante PBKDF2-SHA-256, 600.000 iteraciones y sal aleatoria) y descarga `seed.enc.json`. Ese archivo se publica en `~/public_www/notas/data/`. Cualquiera puede descargarlo, pero sin la contraseña no revela nada (ni nombres de cursos ni notas). La contraseña nunca sale del navegador ni se guarda.

**Publicar o actualizar la seed** (cada vez que quieras dejar tus cursos al día en el servidor):

1. En la app: *Mis cursos → Respaldo y acceso desde otros equipos → Seed cifrada*. Escribe la contraseña dos veces (mínimo 12 caracteres) y pulsa **Generar seed cifrada**. Se descarga `seed.enc.json`.
2. Desde la raíz del repo (pide tu contraseña del DCC una vez):
   ```fish
   ./scripts/publicar-seed.sh ~/Descargas/seed.enc.json
   ```
   El script se niega a subir un respaldo sin cifrar, deja el archivo legible para Apache y muestra el código HTTP (200 = publicada).
3. Borra el archivo descargado si no lo necesitas (`rm ~/Descargas/seed.enc.json`); `.gitignore` evita que entre al repo.

**Cargar en otro equipo:** abre https://users.dcc.uchile.cl/~posorio/notas/ → **Cargar mis cursos** → contraseña de la seed. Si un curso ya existía en ese navegador, se conserva la versión editada más recientemente. En un computador compartido, al terminar usa **Borrar datos de este navegador**.

**Quitar la seed del servidor:** `./scripts/publicar-seed.sh --borrar`. Los deploys (`deploy-dcc.sh`) nunca la borran.

**Recomendaciones de seguridad**

- Usa una frase larga y **distinta de tu clave del DCC** (p. ej. 4–5 palabras al azar). Como el archivo es público, su protección depende de que la contraseña no se pueda adivinar.
- La seed no protege los datos *después* de cargarlos: quedan en el `localStorage` de ese navegador, legible por otras páginas de `users.dcc.uchile.cl`. Borra los datos al terminar en equipos ajenos.
- Si crees que alguien conoce la contraseña, genera una seed nueva con otra contraseña y publícala (reemplaza a la anterior).
