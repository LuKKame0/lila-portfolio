# Mudanza: el sitio de Lila a su propia cuenta

Para la persona que ayude a Lila. Lleva unos 30 minutos, todo desde el navegador, sin terminal. Es gratis en el plan Hobby de Vercel.

## Antes de empezar

1. En el sitio actual, Lila entra al Atelier → **Perfil** → **Descargar copia**. Ese `.zip` tiene todos sus escritos (un `.txt` por escrito), sus fotos y `obra.json` con las fichas.
2. Tener a mano esta carpeta (`lila-portfolio`).

## 1. Subir el código a GitHub

1. Crear una cuenta en https://github.com (con el correo de Lila).
2. **New repository** → nombre `lila-portfolio`, **Private** → *Create*.
3. En el repositorio vacío: **uploading an existing file** → arrastrar el contenido de esta carpeta, excepto `node_modules/` si existiera → *Commit changes*.

## 2. Publicarlo en Vercel

1. Crear una cuenta en https://vercel.com con **Continue with GitHub**.
2. **Add New… → Project** → importar `lila-portfolio`. No hace falta tocar nada: `vercel.json` ya define la compilación y las rutas. → **Deploy**.
3. **Storage → Create → Blob**: nombre `lila-store`, acceso **Private**, región **São Paulo (gru1)** → *Create* → **Connect Project** → `lila-portfolio`. Esto crea la variable `BLOB_READ_WRITE_TOKEN`.
4. **Settings → Environment Variables** → agregar, para *Production*:
   - `SITE_PASSWORD` = la llave de la puerta (por ejemplo `KAHLO`)
   - `ATELIER_PASSWORD` = la llave del Atelier (por ejemplo `PIZARNIK`)
5. **Deployments** → el último → **⋯ → Redeploy**.
6. Abrir la dirección `*.vercel.app` que da Vercel y entrar con la llave de la puerta. Lila después cambia ambas llaves desde Atelier → Perfil.

## 3. Volver a cargar su obra

- **Escritos:** Atelier → Escritos → **Traer escritos desde archivos** → arrastrar los `.txt` de la carpeta `escritos/` de la copia (o el `.zip` entero). Se importan como borradores.
- **Fotos:** Atelier → Fotografías → **Nueva fotografía**, una por una, con los datos de `obra.json` (técnica, medidas, edición). El número de catálogo se puede copiar en el campo *Nº de catálogo* para conservarlo.
- **Perfil:** copiar los textos de `obra.json` → `profile`.
- Borrar los escritos, fotos y series de ejemplo, y vaciar *Aviso superior* en Perfil.

## 4. Dominio propio (opcional)

**Settings → Domains → Add** → por ejemplo `lila.com.ar` (se compra en https://nic.ar). Vercel indica qué registro DNS cargar.

## 5. Sin puerta (sitio público, opcional)

Borrar la variable `SITE_PASSWORD` y hacer *Redeploy*. Sin esa variable, la puerta desaparece y el sitio queda abierto. El Atelier sigue protegido por su propia llave.

## Notas técnicas

- `npm test` corre las pruebas de la API. `node scripts/import-check.mjs`, `scripts/shots.mjs` y `scripts/mobile-qa.mjs` hacen recorridos de navegador; necesitan Playwright, que se puede indicar con `PLAYWRIGHT_PATH`.
- El plan gratuito de Blob limita las operaciones. El servidor reusa la base leída durante 30 segundos y sólo relee al escribir: no conviene quitar esa caché.
