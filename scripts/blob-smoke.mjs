// Prueba de humo contra el Vercel Blob real (requiere BLOB_READ_WRITE_TOKEN, p. ej. node --env-file=.env.local).
// Ejercita lectura semilla → alta → subida → lectura del medio → baja, y deja el store como estaba.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createApp, BlobBackend } from '../server.mjs';

assert.ok(process.env.BLOB_READ_WRITE_TOKEN, 'Falta BLOB_READ_WRITE_TOKEN');
const { list, del } = await import('@vercel/blob');
const before = new Set((await list({ prefix: 'lila/' })).blobs.map((b) => b.url));

const { server } = await createApp({ backend: new BlobBackend(), token: 'smoke', sitePassword: 'smoke-site', dataDir: process.env.TEMP || '/tmp' });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const jar = (await fetch(`${base}/api/gate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"smoke-site"}' })).headers.get('set-cookie').split(';')[0];
const h = { cookie: jar, 'x-atelier-token': 'smoke' };
const t0 = Date.now();

try {
  const seed = await (await fetch(`${base}/api/writings`, { headers: { cookie: jar } })).json();
  console.log(`✔ lectura (semilla o última versión): ${seed.length} escritos públicos`);
  const created = await (await fetch(`${base}/api/writings`, { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Prueba de humo', body: 'uno\ndos' }) })).json();
  const again = await fetch(`${base}/api/writings/${created.id}`, { headers: h });
  assert.equal(again.status, 200);
  console.log(`✔ alta persistida en Blob y releída: ${created.catalog}`);
  const img = await readFile(new URL('../seed/media/sal.jpg', import.meta.url));
  const up = await (await fetch(`${base}/api/media`, { method: 'POST', headers: { ...h, 'content-type': 'image/jpeg', 'x-filename': 'humo.jpg' }, body: img })).json();
  assert.match(up.src, /^\/media\/u\//);
  const got = await fetch(base + up.src, { headers: { cookie: jar } });
  assert.equal(got.status, 200);
  assert.equal(Buffer.from(await got.arrayBuffer()).length, img.length);
  assert.equal((await fetch(base + up.src)).status, 401, 'sin cookie, el medio privado no sale');
  console.log(`✔ subida privada servida por la función (${img.length} bytes) y cerrada sin cookie`);
  assert.equal((await fetch(`${base}/api/writings/${created.id}`, { method: 'DELETE', headers: h })).status, 204);
  console.log(`✔ baja · ${Date.now() - t0} ms en total`);
} finally {
  server.close();
  const added = (await list({ prefix: 'lila/' })).blobs.map((b) => b.url).filter((u) => !before.has(u));
  if (added.length) await del(added);
  console.log(`  store restaurado (${added.length} blobs de prueba eliminados)`);
}
