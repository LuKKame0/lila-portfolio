# Modelo de datos

Almacén: `data/db.json` (escritura serializada + atómica). Campos fuera del esquema se descartan; `id`, `createdAt`, `updatedAt` los asigna el servidor.

**profile** (singular): `name, tagline, statement, epigraph, epigraphAuthor, location, email, instagram, notice`

**series**: `title*, slug, year, statement, cover → photos.id, accent, order, status`

**photos**: `title*, src*, catalog, series → series.id, year, width, height, technique, dimensions, edition, caption, alt, order, status`

**writings**: `title*, body*, slug, kind (poema|prosa|cuaderno), date (AAAA-MM-DD), epigraph, epigraphAuthor, excerpt, tags[], accent, catalog, featured, status`

`*` requerido · `status`: `draft | published` (por defecto `draft`) · `accent`: `cobalto | rosa | cempasuchil | jade | granada | lila | tinta`

## Invariantes
- `slug` único por colección, derivado del título sin tildes.
- `catalog` se asigna una sola vez (`LL-F-AAAA-NNN` / `LL-E-AAAA-NNN`, correlativo por año) y no cambia al editar.
- Borrar una serie desvincula sus fotos; borrar una foto quita la portada que la usaba. Nunca se borra obra en cascada.
- Los archivos de `media/` no se eliminan al borrar un registro (recuperables a mano).
