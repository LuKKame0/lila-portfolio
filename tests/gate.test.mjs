import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';

let base, server, dir;

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'lila-gate-'));
  ({ server } = await createApp({ dataDir: dir, token: 'atelier-pw', sitePassword: 'sitio-pw' }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await rm(dir, { recursive: true, force: true }); });

const login = async (password) => fetch(`${base}/api/gate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });

test('sin contraseña del sitio: página de entrada, API, medios y estáticos cerrados', async () => {
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 401);
  assert.match(await home.text(), /data-length="8"/, 'casilleros justos: largo de la contraseña, nunca la contraseña');
  const deep = await fetch(`${base}/print.html?slug=sal`);
  assert.match(await deep.text(), /id="vault"/, 'los enlaces profundos también muestran la puerta');
  assert.equal((await fetch(`${base}/api/writings`)).status, 401);
  assert.equal((await fetch(`${base}/media/sal.jpg`)).status, 401);
  assert.equal((await fetch(`${base}/app.js`)).status, 401);
  assert.equal((await fetch(`${base}/robots.txt`)).status, 200);
  assert.equal((await fetch(`${base}/vault.js`)).status, 200, 'la bóveda se sirve sin contraseña');
  assert.equal((await fetch(`${base}/api/session/shape`)).status, 401, 'el largo del atelier sólo tras la puerta');
});

test('la contraseña incorrecta no abre; la correcta deja una cookie firmada', async () => {
  assert.equal((await login('nope')).status, 401);
  assert.equal((await login('SITIO-PW')).status, 200, 'sin distinción de mayúsculas');
  const ok = await login('sitio-pw');
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie');
  assert.match(cookie, /lila_gate=.+HttpOnly/);
  const jar = cookie.split(';')[0];
  assert.equal((await fetch(`${base}/`, { headers: { cookie: jar } })).status, 200);
  assert.equal((await fetch(`${base}/api/writings`, { headers: { cookie: jar } })).status, 200);
  assert.equal((await fetch(`${base}/api/writings`, { headers: { cookie: 'lila_gate=falsa' } })).status, 401);
});

test('la contraseña del sitio no alcanza para editar: el atelier pide la suya', async () => {
  const jar = (await login('sitio-pw')).headers.get('set-cookie').split(';')[0];
  const post = (pw) => fetch(`${base}/api/writings`, { method: 'POST', headers: { cookie: jar, 'content-type': 'application/json', ...(pw ? { 'x-atelier-token': pw } : {}) }, body: JSON.stringify({ title: 't', body: 'b' }) });
  assert.equal((await post()).status, 401);
  assert.equal((await post('sitio-pw')).status, 401);
  assert.equal((await post('atelier-pw')).status, 201);
  assert.equal((await post('  ATELIER-PW ')).status, 201, 'sin distinción de mayúsculas ni espacios');
  const noGate = await fetch(`${base}/api/writings`, { method: 'POST', headers: { 'x-atelier-token': 'atelier-pw', 'content-type': 'application/json' }, body: '{"title":"t","body":"b"}' });
  assert.equal(noGate.status, 401, 'la llave del atelier sola no atraviesa la puerta');
});
