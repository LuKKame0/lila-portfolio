# LILA

> Para Lila: empezá por `LEEME.txt` y la «Guía de tu sitio». Para mudar el sitio a tu propia cuenta: `MUDANZA.md`.

Ecosistema de obra de Lila — poeta, artista plástica y fotógrafa. Portfolio fotográfico con catálogo razonado, cuaderno de escritos (poemas, prosas, notas de taller) y un **Atelier** CRUD para administrar todo sin tocar código.

> Estado: **PROTOTYPE** · contenido 100 % sintético (marcado en el sitio) hasta recibir obra real.

## Correr

```bash
npm start          # http://127.0.0.1:4999  · imprime también el enlace del Atelier con su token
npm test           # API: 9 pruebas (node:test)
npm run shots      # recorrido visual E2E + capturas en shots/ (usa el Playwright de E:/DESIGNAI)
npm run reset      # vuelve al contenido semilla en el próximo arranque
npm run seed:photos  # regenera las fotografías sintéticas (Python + Pillow)
```

Sin dependencias: Node ≥ 22, `node:http`, almacenamiento JSON con escritura atómica.

## Estructura

```
server.mjs          API CRUD + estáticos + medios + token del atelier
public/             sitio (index.html, styles.css, app.js) y atelier (atelier.js)
seed/               db.seed.json + media/ — contenido de demostración
data/               estado vivo (ignorado por git): db.json, media/, .atelier-token
scripts/            gen_photos.py, shots.mjs, reset.mjs
tests/              api.test.mjs
docs/               SCOPE, DESIGN, DATA-MODEL, NECESIDADES, DEVLOG
```

## API

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/{series,photos,writings}[/:id\|:slug]` | público (sólo publicados) · con token, también borradores |
| POST | `/api/{col}` | token |
| PUT/PATCH | `/api/{col}/:id` | token |
| DELETE | `/api/{col}/:id` | token |
| GET / PUT | `/api/profile` | público / token |
| POST | `/api/media` (cuerpo binario, `content-type: image/*`) | token |

Token: cabecera `x-atelier-token`. El servidor escucha sólo en `127.0.0.1`.

## Producción (Vercel)

- URL: https://lila-jade.vercel.app · · función única en `gru1` (São Paulo).
- **Contraseña del sitio** (`SITE_PASSWORD`): puerta de entrada; cookie `HttpOnly` firmada por 30 días. Cambiarla cierra todas las sesiones.
- **Contraseña del atelier** (`ATELIER_PASSWORD`): habilita escribir. Independiente de la del sitio.
- Datos e imágenes en **Vercel Blob privado** (`lila-store`, gru1): la base se guarda como versiones inmutables (`lila/db/*.json`, se conservan 10); los medios subidos se sirven sólo a través de la función.
- Todo el tráfico pasa por `api/index.mjs` (`vercel.json` reescribe `/(.*)`); `dist/` queda vacío a propósito para que nada salte la puerta.

```bash
vercel deploy --prod                                   # publicar
vercel env rm SITE_PASSWORD production && vercel env add SITE_PASSWORD production   # rotar contraseña (+ redeploy)
node --env-file=.env.local scripts/blob-smoke.mjs      # prueba contra el Blob real (deja el store intacto)
SITE_PASSWORD=… ATELIER_PASSWORD=… node scripts/live-check.mjs https://lila-jade.vercel.app
```
