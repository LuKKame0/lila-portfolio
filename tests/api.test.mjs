import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp, slugify } from '../server.mjs';

let base, server, dir;
const TOKEN = 'test-token-123';

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'lila-'));
  ({ server } = await createApp({ dataDir: dir, token: TOKEN }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await rm(dir, { recursive: true, force: true }); });

const call = async (p, { method = 'GET', body, auth = true, headers = {} } = {}) => {
  const h = { ...headers };
  if (auth) h['x-atelier-token'] = TOKEN;
  if (body !== undefined && !Buffer.isBuffer(body)) { h['content-type'] = 'application/json'; body = JSON.stringify(body); }
  const res = await fetch(base + p, { method, headers: h, body });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
};

test('slugify quita tildes y signos', () => {
  assert.equal(slugify('Lección de lila, ¿sí?'), 'leccion-de-lila-si');
  assert.equal(slugify('Cempasúchil'), 'cempasuchil');
});

test('siembra el contenido de demostración y oculta borradores al público', async () => {
  const pub = await call('/api/writings', { auth: false });
  const all = await call('/api/writings');
  assert.equal(pub.status, 200);
  assert.ok(all.data.length > pub.data.length, 'el atelier ve más que el público');
  assert.ok(pub.data.every((w) => w.status === 'published'));
  assert.equal((await call('/api/writings/lo-que-no-se-dice', { auth: false })).status, 404);
  assert.equal((await call('/api/writings/lo-que-no-se-dice')).status, 200);
});

test('las escrituras requieren el token del atelier', async () => {
  assert.equal((await call('/api/writings', { method: 'POST', body: { title: 'x', body: 'y' }, auth: false })).status, 401);
  assert.equal((await call('/api/profile', { method: 'PUT', body: { name: 'x' }, auth: false })).status, 401);
  const wrong = await fetch(base + '/api/series', { method: 'POST', headers: { 'x-atelier-token': 'nope', 'content-type': 'application/json' }, body: '{"title":"x"}' });
  assert.equal(wrong.status, 401);
});

test('CRUD completo de un escrito', async () => {
  const c = await call('/api/writings', { method: 'POST', body: { title: 'Poema de prueba', body: 'uno\ndos\n\ntres', kind: 'poema', date: '2026-10-06', tags: 'a, B ,' } });
  assert.equal(c.status, 201);
  assert.equal(c.data.slug, 'poema-de-prueba');
  assert.equal(c.data.status, 'draft');
  assert.deepEqual(c.data.tags, ['a', 'b']);
  assert.match(c.data.catalog, /^LL-E-2026-\d{3}$/);
  assert.equal(c.data.catalog, 'LL-E-2026-011', 'continúa la numeración del catálogo semilla');

  const u = await call(`/api/writings/${c.data.id}`, { method: 'PATCH', body: { status: 'published' } });
  assert.equal(u.data.status, 'published');
  assert.equal(u.data.catalog, c.data.catalog, 'el número de catálogo es estable');
  assert.equal((await call(`/api/writings/${c.data.slug}`, { auth: false })).status, 200);

  const dup = await call('/api/writings', { method: 'POST', body: { title: 'Poema de prueba', body: 'z' } });
  assert.notEqual(dup.data.slug, c.data.slug, 'slugs únicos');

  assert.equal((await call(`/api/writings/${c.data.id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await call(`/api/writings/${c.data.id}`)).status, 404);
});

test('validación: requeridos, enumerados y campos desconocidos', async () => {
  assert.equal((await call('/api/writings', { method: 'POST', body: { title: 'sin cuerpo' } })).status, 400);
  assert.equal((await call('/api/writings', { method: 'POST', body: { title: 't', body: 'b', kind: 'novela' } })).status, 400);
  assert.equal((await call('/api/series', { method: 'POST', body: { title: 't', accent: 'fucsia' } })).status, 400);
  assert.equal((await call('/api/photos', { method: 'POST', body: { title: 't', src: '/media/x.jpg', series: 'no-existe' } })).status, 400);
  assert.equal((await call('/api/writings', { method: 'POST', body: '{roto', headers: { 'content-type': 'application/json' } })).status, 400);
  const s = await call('/api/series', { method: 'POST', body: { title: 'Serie', hack: 'x', id: 'forzado' } });
  assert.equal(s.data.hack, undefined);
  assert.notEqual(s.data.id, 'forzado');
});

test('borrar una serie desvincula sus fotos sin borrarlas', async () => {
  const s = await call('/api/series', { method: 'POST', body: { title: 'Efímera' } });
  const p = await call('/api/photos', { method: 'POST', body: { title: 'Foto', src: '/media/x.jpg', series: s.data.id, year: 2026 } });
  assert.match(p.data.catalog, /^LL-F-2026-\d{3}$/);
  await call(`/api/series/${s.data.id}`, { method: 'DELETE' });
  const after = await call(`/api/photos/${p.data.id}`);
  assert.equal(after.status, 200);
  assert.equal(after.data.series, undefined);
});

test('subida de imágenes: acepta imágenes y rechaza otros tipos', async () => {
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const ok = await call('/api/media', { method: 'POST', body: png, headers: { 'content-type': 'image/png', 'x-filename': encodeURIComponent('Mi foto.png') } });
  assert.equal(ok.status, 201);
  assert.match(ok.data.src, /^\/media\/.+-mi-foto\.png$/);
  assert.equal((await fetch(base + ok.data.src)).status, 200);
  const bad = await call('/api/media', { method: 'POST', body: Buffer.from('hola'), headers: { 'content-type': 'text/html' } });
  assert.equal(bad.status, 400);
  const anon = await call('/api/media', { method: 'POST', body: png, auth: false, headers: { 'content-type': 'image/png' } });
  assert.equal(anon.status, 401);
});

test('perfil: actualización parcial y sin campos ajenos', async () => {
  const r = await call('/api/profile', { method: 'PATCH', body: { tagline: 'Nueva línea', admin: true } });
  assert.equal(r.data.tagline, 'Nueva línea');
  assert.equal(r.data.admin, undefined);
  assert.ok(r.data.name, 'conserva el resto');
});

test('estáticos: sirve el sitio y bloquea path traversal', async () => {
  const home = await fetch(base + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /<main id="main"/);
  const trav = await fetch(base + '/media/..%2f..%2fserver.mjs');
  assert.ok([403, 404].includes(trav.status));
});
