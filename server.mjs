// LILA — servidor del ecosistema. node:http + almacenamiento JSON (disco en local, Vercel Blob privado en producción).
// API CRUD por colección, medios, contraseña del sitio (cookie firmada) y contraseña del atelier (cabecera).

import http from 'node:http';
import { readFile, writeFile, rename, mkdir, readdir, copyFile, stat } from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { randomBytes, randomUUID, timingSafeEqual, createHash, createHmac, scryptSync } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const SEED_DIR = path.join(ROOT, 'seed');
const MAX_UPLOAD = 25 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const IMAGE_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif', 'image/gif': '.gif' };

export const PALETTE = ['cobalto', 'rosa', 'cempasuchil', 'jade', 'granada', 'lila', 'tinta'];
const STATUS = ['draft', 'published'];

// Esquemas mínimos: tipo de cada campo editable + requeridos. Todo lo demás se descarta.
export const SCHEMAS = {
  series: {
    required: ['title'],
    fields: { title: 'string', slug: 'string', year: 'number', statement: 'string', cover: 'string',
      accent: 'palette', order: 'number', status: 'status' },
  },
  photos: {
    required: ['title', 'src'],
    fields: { title: 'string', catalog: 'string', series: 'string', year: 'number', src: 'string',
      width: 'number', height: 'number', technique: 'string', dimensions: 'string', edition: 'string',
      caption: 'string', alt: 'string', order: 'number', status: 'status' },
  },
  writings: {
    required: ['title', 'body'],
    fields: { title: 'string', slug: 'string', kind: ['poema', 'prosa', 'cuaderno'], date: 'date',
      epigraph: 'string', epigraphAuthor: 'string', body: 'string', excerpt: 'string', tags: 'tags',
      accent: 'palette', catalog: 'string', featured: 'boolean', status: 'status' },
  },
};
const PROFILE_FIELDS = { name: 'string', tagline: 'string', statement: 'string', epigraph: 'string',
  epigraphAuthor: 'string', location: 'string', email: 'string', instagram: 'string', notice: 'string' };

export class ValidationError extends Error {}

export function slugify(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'sin-titulo';
}

function coerce(type, value, key) {
  if (value === null || value === undefined || value === '') return undefined;
  const fail = () => { throw new ValidationError(`Campo inválido: ${key}`); };
  if (Array.isArray(type)) return type.includes(value) ? value : fail();
  switch (type) {
    case 'string': return typeof value === 'string' ? value : fail();
    case 'number': { const n = Number(value); return Number.isFinite(n) ? n : fail(); }
    case 'boolean': return typeof value === 'boolean' ? value : fail();
    case 'status': return STATUS.includes(value) ? value : fail();
    case 'palette': return PALETTE.includes(value) ? value : fail();
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fail();
    case 'tags': {
      const arr = Array.isArray(value) ? value : String(value).split(',');
      return arr.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
    }
    default: return fail();
  }
}

export function clean(fields, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ValidationError('Se esperaba un objeto');
  const out = {};
  for (const [key, type] of Object.entries(fields)) {
    if (key in input) out[key] = coerce(type, input[key], key);
  }
  return out;
}

// ---------- Persistencia ----------
// Dos implementaciones con la misma interfaz: archivos (local) y Vercel Blob (producción).

async function seedDb() {
  const seedFile = path.join(SEED_DIR, 'db.seed.json');
  return existsSync(seedFile) ? JSON.parse(await readFile(seedFile, 'utf8')) : { profile: {}, series: [], photos: [], writings: [] };
}

export class FileBackend {
  dynamic = false;
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'db.json');
    this.mediaDir = path.join(dir, 'media');
  }
  async load() {
    await mkdir(this.mediaDir, { recursive: true });
    if (!existsSync(this.file)) {
      const seedMedia = path.join(SEED_DIR, 'media');
      if (existsSync(seedMedia)) for (const f of await readdir(seedMedia)) await copyFile(path.join(seedMedia, f), path.join(this.mediaDir, f));
      await writeFile(this.file, JSON.stringify(await seedDb(), null, 2));
    }
    return JSON.parse(await readFile(this.file, 'utf8'));
  }
  // Escritura atómica (tmp + rename) para no corromper el JSON.
  async save(db) {
    const tmp = `${this.file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(db, null, 2));
    await rename(tmp, this.file);
  }
  async putMedia(file, buffer) {
    await writeFile(path.join(this.mediaDir, file), buffer);
    return `/media/${file}`;
  }
}

// Vercel Blob: cada guardado es un archivo nuevo e inmutable (lila/db/<ms>.json), así la CDN
// nunca sirve una versión vieja; se lee siempre el más reciente y se conservan los últimos 10.
export class BlobBackend {
  dynamic = true;
  mediaDir = path.join(SEED_DIR, 'media');
  async sdk() { return (this._sdk ??= await import('@vercel/blob')); }
  async versions() {
    const { list } = await this.sdk();
    const { blobs } = await list({ prefix: 'lila/db/', limit: 1000 });
    return blobs.sort((a, b) => b.pathname.localeCompare(a.pathname));
  }
  async load() {
    const [latest] = await this.versions();
    if (!latest) return seedDb();
    // Las versiones son inmutables: si la más reciente no cambió, se reusa la copia en memoria.
    if (this.cached?.pathname === latest.pathname) return structuredClone(this.cached.db);
    const { get } = await this.sdk();
    const got = await get(latest.pathname, { access: 'private', useCache: false });
    if (!got) throw new Error('No se pudo leer la base');
    const db = await new Response(got.stream).json();
    this.cached = { pathname: latest.pathname, db: structuredClone(db) };
    return db;
  }
  async save(db) {
    const { put, del } = await this.sdk();
    const name = `lila/db/${String(Date.now()).padStart(15, '0')}.json`;
    await put(name, JSON.stringify(db), { access: 'private', contentType: 'application/json', addRandomSuffix: false });
    this.cached = { pathname: name, db: structuredClone(db) };
    const old = (await this.versions()).slice(10).map((b) => b.url);
    if (old.length) await del(old).catch(() => {});
  }
  // Store privado: los medios subidos se sirven a través de la función, detrás de la puerta.
  async putMedia(file, buffer, mime) {
    const { put } = await this.sdk();
    await put(`lila/media/${file}`, buffer, { access: 'private', contentType: mime, addRandomSuffix: false });
    return `/media/u/${file}`;
  }
  async streamMedia(res, file) {
    if (!/^[a-z0-9-]+\.(jpg|png|webp|avif|gif)$/.test(file)) return send(res, 404, 'No encontrado');
    const { get } = await this.sdk();
    const got = await get(`lila/media/${file}`, { access: 'private' });
    if (!got) return send(res, 404, 'No encontrado');
    res.writeHead(200, { 'content-type': MIME[path.extname(file)], 'cache-control': 'private, max-age=31536000, immutable' });
    Readable.fromWeb(got.stream).pipe(res);
  }
}

// ---------- Almacén ----------

export class Store {
  constructor(backend) {
    this.backend = typeof backend === 'string' ? new FileBackend(backend) : backend;
    this.mediaDir = this.backend.mediaDir;
    this.queue = Promise.resolve();
  }

  async init() { await this.refresh(); }

  // maxAge: con almacenamiento remoto, cada lectura cuesta una operación; se reusa la copia
  // reciente (el plan gratuito de Blob limita operaciones y suspende el store si se excede).
  async refresh({ maxAge = 0 } = {}) {
    if (maxAge && this.loadedAt && Date.now() - this.loadedAt < maxAge) return;
    this.db = await this.backend.load();
    this.loadedAt = Date.now();
    for (const c of Object.keys(SCHEMAS)) this.db[c] ??= [];
    this.db.profile ??= {};
  }

  // Escrituras serializadas dentro de la instancia.
  commit() {
    const run = () => this.backend.save(this.db);
    this.queue = this.queue.then(run, run);
    return this.queue;
  }

  list(col, { all = false } = {}) {
    const items = this.db[col].filter((x) => all || x.status === 'published');
    return [...items].sort(sorter(col));
  }

  get(col, idOrSlug, { all = false } = {}) {
    const item = this.db[col].find((x) => x.id === idOrSlug || x.slug === idOrSlug);
    return item && (all || item.status === 'published') ? item : undefined;
  }

  async create(col, input) {
    const schema = SCHEMAS[col];
    const data = clean(schema.fields, input);
    for (const r of schema.required) if (data[r] === undefined) throw new ValidationError(`Falta el campo: ${r}`);
    const now = new Date().toISOString();
    const item = { id: randomUUID(), status: 'draft', ...data, createdAt: now, updatedAt: now };
    this.finalize(col, item);
    this.db[col].push(item);
    await this.commit();
    return item;
  }

  async update(col, id, input) {
    const item = this.db[col].find((x) => x.id === id);
    if (!item) return undefined;
    const data = clean(SCHEMAS[col].fields, input);
    const next = { ...item, ...data, updatedAt: new Date().toISOString() };
    for (const r of SCHEMAS[col].required) if (next[r] === undefined) throw new ValidationError(`Falta el campo: ${r}`);
    this.finalize(col, next);
    Object.assign(item, next);
    await this.commit();
    return item;
  }

  async remove(col, id) {
    const i = this.db[col].findIndex((x) => x.id === id);
    if (i < 0) return false;
    const [gone] = this.db[col].splice(i, 1);
    // Integridad referencial suave: las fotos de una serie borrada quedan sueltas, no se borran.
    if (col === 'series') for (const p of this.db.photos) if (p.series === gone.id) delete p.series;
    if (col === 'photos') for (const s of this.db.series) if (s.cover === gone.id) delete s.cover;
    await this.commit();
    return true;
  }

  async setProfile(input) {
    this.db.profile = { ...this.db.profile, ...clean(PROFILE_FIELDS, input) };
    await this.commit();
    return this.db.profile;
  }

  finalize(col, item) {
    if (col !== 'photos') {
      item.slug = slugify(item.slug || item.title);
      const clash = this.db[col].some((x) => x.id !== item.id && x.slug === item.slug);
      if (clash) item.slug = `${item.slug}-${item.id.slice(0, 4)}`;
    }
    if (col === 'photos' && item.series && !this.db.series.some((s) => s.id === item.series)) {
      throw new ValidationError('La serie indicada no existe');
    }
    // Catálogo razonado: número de inventario estable, asignado una sola vez.
    if ((col === 'photos' || col === 'writings') && !item.catalog) {
      const prefix = col === 'photos' ? 'F' : 'E';
      const year = item.year || Number((item.date || new Date().toISOString()).slice(0, 4));
      const stem = `LL-${prefix}-${year}-`;
      const n = 1 + Math.max(0, ...this.db[col].filter((x) => x.catalog?.startsWith(stem)).map((x) => Number(x.catalog.slice(stem.length)) || 0));
      item.catalog = `LL-${prefix}-${year}-${String(n).padStart(3, '0')}`;
    }
  }

  async saveMedia(buffer, mime, name) {
    const ext = IMAGE_TYPES[mime];
    if (!ext) throw new ValidationError('Formato de imagen no admitido');
    const base = slugify(path.parse(name || 'imagen').name).slice(0, 40);
    const file = `${Date.now().toString(36)}-${base}${ext}`;
    return this.backend.putMedia(file, buffer, mime);
  }
}

function sorter(col) {
  if (col === 'writings') return (a, b) => (b.date || '').localeCompare(a.date || '');
  return (a, b) => (a.order ?? 999) - (b.order ?? 999) || (a.createdAt || '').localeCompare(b.createdAt || '');
}

// ---------- HTTP ----------

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'content-type': isJson ? MIME['.json'] : 'text/plain; charset=utf-8',
    'cache-control': 'no-store', ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new ValidationError('Archivo demasiado grande');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const buf = await readBody(req, 1024 * 1024);
  try { return JSON.parse(buf.toString('utf8') || '{}'); } catch { throw new ValidationError('JSON inválido'); }
}

async function serveFile(res, base, rel, status = 200) {
  const target = path.normalize(path.join(base, rel));
  if (!target.startsWith(base)) return send(res, 403, 'Prohibido');
  try {
    const s = await stat(target);
    if (!s.isFile()) throw new Error();
    res.writeHead(status, {
      'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'content-length': s.size,
      'cache-control': base === PUBLIC_DIR ? 'no-cache' : 'public, max-age=86400',
    });
    createReadStream(target).pipe(res);
  } catch {
    send(res, 404, 'No encontrado');
  }
}


// ---------- Accesos ----------
// Dos llaves: la del sitio (puerta de entrada, cookie firmada) y la del atelier (cabecera por pedido).

const digest = (s) => createHash('sha256').update(String(s)).digest();
const safeEqual = (a, b) => timingSafeEqual(digest(a), digest(b));
const GATE_COOKIE = 'lila_gate';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function cookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter(([k]) => k).map(([k, ...v]) => [k, v.join('=')]));
}

export async function createApp({ dataDir = path.join(ROOT, 'data'), token, sitePassword, backend } = {}) {
  const onBlob = !backend && !!process.env.BLOB_READ_WRITE_TOKEN;
  const store = new Store(backend || (onBlob ? new BlobBackend() : new FileBackend(dataDir)));
  await store.init();

  token ??= process.env.ATELIER_PASSWORD;
  if (!token) {
    const tokenFile = path.join(dataDir, '.atelier-token');
    token = existsSync(tokenFile) ? (await readFile(tokenFile, 'utf8')).trim() : randomBytes(18).toString('base64url');
    await writeFile(tokenFile, token);
  }
  // Contraseñas sin distinción de mayúsculas ni espacios sobrantes: «kahlo» = «KAHLO».
  const norm = (s) => String(s ?? '').trim().toUpperCase();
  const initial = { site: norm(sitePassword ?? process.env.SITE_PASSWORD), atelier: norm(token) };

  // Llaves vigentes: las que la dueña cambió desde el Atelier (guardadas como scrypt en la base)
  // o, si nunca las cambió, las iniciales del entorno.
  function key(name) {
    const saved = store.db.security?.[name];
    if (saved) {
      return {
        length: saved.length,
        check: (pw) => safeEqual(scryptSync(norm(pw), Buffer.from(saved.salt, 'base64'), 32).toString('base64'), saved.hash),
        seal: saved.hash,
      };
    }
    const plain = initial[name];
    return plain ? { length: plain.length, check: (pw) => safeEqual(norm(pw), plain), seal: plain } : null;
  }
  // La cookie deriva de la llave: cambiarla invalida todas las sesiones abiertas.
  const gateValue = () => { const k = key('site'); return k && createHmac('sha256', k.seal).update('lila-gate-v1').digest('base64url'); };
  const gateOpen = (req) => !key('site') || safeEqual(cookies(req)[GATE_COOKIE] || '', gateValue());
  const authorized = (req) => !!key('atelier')?.check(req.headers['x-atelier-token']);
  const maxUpload = onBlob ? 4.4 * 1024 * 1024 : MAX_UPLOAD; // límite de cuerpo de las funciones de Vercel
  const gateCookie = (req) => {
    const secure = String(req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
    return `${GATE_COOKIE}=${gateValue()}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax${secure}`;
  };

  async function gate(req, res, action) {
    if (action === 'logout') {
      return send(res, 200, { ok: true }, { 'set-cookie': `${GATE_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` });
    }
    const { password = '' } = await readJson(req);
    const k = key('site');
    if (!k || !k.check(password)) { await pause(700); return send(res, 401, { error: 'Contraseña incorrecta' }); }
    return send(res, 200, { ok: true }, { 'set-cookie': gateCookie(req) });
  }

  // Cambio de llaves desde el Atelier: sólo con la llave del atelier vigente.
  async function changeKeys(req, res) {
    const input = await readJson(req);
    const next = {};
    for (const name of ['site', 'atelier']) {
      if (input[name] === undefined || input[name] === null || input[name] === '') continue;
      const pw = norm(input[name]);
      if (pw.length < 4 || pw.length > 24) throw new ValidationError('Cada contraseña debe tener entre 4 y 24 caracteres');
      if (!/^[\p{L}\p{N} ]+$/u.test(pw)) throw new ValidationError('Usá sólo letras, números y espacios');
      const salt = randomBytes(16);
      next[name] = { hash: scryptSync(pw, salt, 32).toString('base64'), salt: salt.toString('base64'), length: pw.length, changedAt: new Date().toISOString() };
    }
    if (!Object.keys(next).length) throw new ValidationError('No hay contraseñas nuevas para guardar');
    await store.refresh();
    store.db.security = { ...store.db.security, ...next };
    await store.commit();
    // Quien cambia la llave del sitio sigue adentro: recibe la cookie nueva.
    return send(res, 200, { ok: true, changed: Object.keys(next) }, next.site ? { 'set-cookie': gateCookie(req) } : {});
  }

  async function api(req, res, parts) {
    const [col, id] = parts;
    const m = req.method;
    // Lecturas con copia reciente (30 s); toda escritura relee antes de modificar.
    if (store.backend.dynamic) await store.refresh({ maxAge: m === 'GET' ? 30_000 : 0 });
    if (col === 'gate' && m === 'POST') return gate(req, res, id);
    if (!gateOpen(req)) return send(res, 401, { error: 'Se requiere la contraseña del sitio', gate: true });
    const admin = authorized(req);
    // Sólo el largo, para dibujar los casilleros de la bóveda del atelier.
    if (col === 'session' && id === 'shape') return send(res, 200, { length: key('atelier')?.length || 0 });
    if (col === 'session') {
      if (!admin) await pause(500);
      return send(res, admin ? 200 : 401, { ok: admin });
    }
    if (col === 'security') {
      if (m !== 'POST') return send(res, 405, { error: 'Método no admitido' });
      if (!admin) { await pause(500); return send(res, 401, { error: 'Se requiere la contraseña del atelier' }); }
      return changeKeys(req, res);
    }

    if (col === 'profile') {
      if (m === 'GET') return send(res, 200, store.db.profile);
      if (m === 'PUT' || m === 'PATCH') {
        if (!admin) return send(res, 401, { error: 'Se requiere la contraseña del atelier' });
        return send(res, 200, await store.setProfile(await readJson(req)));
      }
      return send(res, 405, { error: 'Método no admitido' });
    }

    if (col === 'media' && m === 'POST') {
      if (!admin) return send(res, 401, { error: 'Se requiere la contraseña del atelier' });
      const mime = String(req.headers['content-type'] || '').split(';')[0];
      const buf = await readBody(req, maxUpload);
      const src = await store.saveMedia(buf, mime, decodeURIComponent(String(req.headers['x-filename'] || '')));
      return send(res, 201, { src });
    }

    if (!SCHEMAS[col]) return send(res, 404, { error: 'Colección desconocida' });

    if (m === 'GET') {
      if (!id) return send(res, 200, store.list(col, { all: admin }));
      const item = store.get(col, id, { all: admin });
      return item ? send(res, 200, item) : send(res, 404, { error: 'No encontrado' });
    }
    if (!admin) return send(res, 401, { error: 'Se requiere la contraseña del atelier' });
    if (m === 'POST' && !id) return send(res, 201, await store.create(col, await readJson(req)));
    if ((m === 'PUT' || m === 'PATCH') && id) {
      const item = await store.update(col, id, await readJson(req));
      return item ? send(res, 200, item) : send(res, 404, { error: 'No encontrado' });
    }
    if (m === 'DELETE' && id) {
      return (await store.remove(col, id)) ? send(res, 204, '') : send(res, 404, { error: 'No encontrado' });
    }
    return send(res, 405, { error: 'Método no admitido' });
  }

  async function handler(req, res) {
    try {
      const url = new URL(req.url, 'http://local');
      // En Vercel todo se reescribe a la función; la ruta original llega en ?__p=
      const pathname = decodeURIComponent(url.searchParams.get('__p') ?? url.pathname);
      if (pathname.startsWith('/api/')) return await api(req, res, pathname.slice(5).split('/').filter(Boolean));
      if (pathname === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /\n');
      // La bóveda de la puerta se sirve sin contraseña (no contiene obra ni datos).
      if (pathname === '/vault.js' || pathname === '/vault.css' || pathname === '/flores.js') return await serveFile(res, PUBLIC_DIR, pathname.slice(1));
      if (store.backend.dynamic) await store.refresh({ maxAge: 30_000 });
      if (!gateOpen(req)) {
        if (pathname.startsWith('/media/') || path.extname(pathname) && !pathname.endsWith('.html')) return send(res, 401, 'Se requiere la contraseña del sitio');
        const html = (await readFile(path.join(PUBLIC_DIR, 'gate.html'), 'utf8')).replace('__LEN__', String(key('site')?.length || 0));
        return send(res, 401, html, { 'content-type': MIME['.html'] });
      }
      if (pathname.startsWith('/media/u/') && store.backend.streamMedia) return await store.backend.streamMedia(res, pathname.slice(9));
      if (pathname.startsWith('/media/')) return await serveFile(res, store.mediaDir, pathname.slice(7));
      const rel = pathname === '/' ? 'index.html' : pathname === '/guia' ? 'guia.html' : pathname.slice(1);
      if (rel === 'gate.html') { res.writeHead(302, { location: '/' }); return res.end(); }
      return await serveFile(res, PUBLIC_DIR, rel);
    } catch (err) {
      if (err instanceof ValidationError) return send(res, 400, { error: err.message });
      console.error(err);
      return send(res, 500, { error: 'Error interno' });
    }
  }

  const server = http.createServer(handler);
  return { server, handler, store, token };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4999);
  const { server, token } = await createApp({ dataDir: process.env.LILA_DATA || undefined });
  server.listen(port, '127.0.0.1', () => {
    console.log(`\n  LILA  ·  http://127.0.0.1:${port}/`);
    console.log(`  Atelier  ·  http://127.0.0.1:${port}/#/atelier?token=${token}\n`);
  });
}
