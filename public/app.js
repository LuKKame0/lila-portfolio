// LILA — sitio público. Enrutador por hash, vistas como plantillas, sin dependencias.

export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const roman = (n) => ROMAN[n] || String(n);
const pad = (n) => String(n).padStart(2, '0');
const KIND = { poema: 'Poema', prosa: 'Prosa', cuaderno: 'Cuaderno' };
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const longDate = (d) => { if (!d) return ''; const [y, m, day] = d.split('-').map(Number); return `${day} de ${MONTHS[m - 1]} de ${y}`; };
// Marco colgado de un clavo: trazo fino, mismo peso que los filetes del sitio.
const ICON_FRAME = `<svg class="ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" aria-hidden="true">
  <circle cx="12" cy="2.8" r=".95" fill="currentColor" stroke="none"/><path d="M12 2.8 5.5 8.5M12 2.8l6.5 5.7"/>
  <rect x="4" y="8.5" width="16" height="13"/><path d="M8.5 12.6h7M9.6 15.1h4.8M8.5 17.6h7"/></svg>`;
const shortDate =(d) => (d ? d.split('-').reverse().join('.') : '');

// ---------- Sesión del atelier ----------

export const session = {
  get token() { try { return sessionStorage.getItem('lila-token') || ''; } catch { return ''; } },
  set token(v) { try { v ? sessionStorage.setItem('lila-token', v) : sessionStorage.removeItem('lila-token'); } catch {} },
};

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const h = { ...headers };
  if (session.token) h['x-atelier-token'] = session.token;
  if (body !== undefined && !(body instanceof Blob)) { h['content-type'] = 'application/json'; body = JSON.stringify(body); }
  const res = await fetch(`/api/${path}`, { method, headers: h, body });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.gate) { location.reload(); return new Promise(() => {}); }
  if (!res.ok) throw Object.assign(new Error(data.error || `Error ${res.status}`), { status: res.status });
  return data;
}

// ---------- Datos ----------

let cache = null;
export function invalidate() { cache = null; }
async function load() {
  if (!cache) {
    const [profile, series, photos, writings] = await Promise.all([api('profile'), api('series'), api('photos'), api('writings')]);
    cache = { profile, series, photos, writings };
  }
  return cache;
}
const photosOf = (db, s) => db.photos.filter((p) => p.series === s.id);
const coverOf = (db, s) => db.photos.find((p) => p.id === s.cover) || photosOf(db, s)[0];
const draft = (x) => (x.status === 'draft' ? '<span class="draft-tag">Borrador</span>' : '');

// ---------- Piezas ----------

function stanzas(body) {
  return body.trim().split(/\n\s*\n/).map((st) => `<p>${st.split('\n').map(esc).join('<br>')}</p>`).join('');
}
function prose(body) {
  return body.trim().split(/\n\s*\n/).map((p) => `<p>${esc(p).replace(/\n/g, ' ')}</p>`).join('');
}
const img = (p, sizes = '') => p ? `<img src="${esc(p.src)}" alt="${esc(p.alt || p.title)}" width="${p.width || ''}" height="${p.height || ''}" loading="lazy" decoding="async" ${sizes}>` : '';

function seriesCard(db, s, i) {
  return `<a class="series-card reveal" href="#/obra/${esc(s.slug)}" data-accent="${esc(s.accent || 'cobalto')}">
    <figure>${img(coverOf(db, s))}</figure>
    <div class="meta"><span class="num">${roman(i + 1)}.</span><h3>${esc(s.title)}${draft(s)}</h3><span class="label year">${esc(s.year || '')}</span></div>
  </a>`;
}

// Campo de narcisos (Big Fish): se pinta solo al entrar al DOM (public/flores.js).
const campo = (seed, h = 120, count = 100, cls = '') => `<div class="flores ${cls}" data-flores data-seed="${seed}" data-h="${h}" data-count="${count}"></div>`;

function folio(n, title, more) {
  return `<div class="folio"><span class="num">N.º ${pad(n)}</span><h2>${esc(title)}</h2>${more ? `<a class="more" href="${more[0]}">${esc(more[1])}</a>` : ''}</div>`;
}

// ---------- Vistas ----------

const views = {
  async home() {
    const db = await load();
    const p = db.profile;
    const name = esc(p.name || 'Lila');
    const lettered = name.length > 1 ? `${name[0]}<span>${name[1]}</span>${name.slice(2)}` : name;
    const featured = db.writings.find((w) => w.featured && w.kind === 'poema') || db.writings[0];
    const latest = db.writings.filter((w) => w !== featured).slice(0, 5);
    return `
      <section class="hero grid" data-accent="lila">
        <h1 class="hero-name reveal">${lettered}</h1>
        <p class="hero-tag label reveal">${esc(p.tagline || '')}</p>
        ${p.epigraph ? `<blockquote class="hero-epi reveal"><p>${esc(p.epigraph)}</p><cite>${esc(p.epigraphAuthor || '')}</cite></blockquote>` : ''}
        <span class="vertical">${esc(p.location || '')} · ${new Date().getFullYear()}</span>
      </section>
      ${campo(7, 230, 200, 'f-hero')}
      <section class="plate-strip">
        ${folio(1, 'Obra fotográfica', ['#/obra', 'Todas las series'])}
        <div class="grid">${db.series.map((s, i) => seriesCard(db, s, i)).join('')}</div>
      </section>
      ${campo(13, 110, 90)}
      ${featured ? `<section>
        ${folio(2, 'Escritos', ['#/escritos', 'Índice completo'])}
        <div class="grid featured" data-accent="${esc(featured.accent || 'cobalto')}">
          <div class="poem-box">
            <p class="label">${esc(KIND[featured.kind] || '')} · ${shortDate(featured.date)}</p>
            <h3><a href="#/escritos/${esc(featured.slug)}">${esc(featured.title)}</a></h3>
            <div class="${featured.kind === 'poema' ? 'stanzas' : 'prose'}" style="margin:0">${featured.kind === 'poema' ? stanzas(featured.body) : prose(featured.body)}</div>
          </div>
          <aside>
            <p class="label" style="margin:0 0 14px">Últimas entradas</p>
            <ul class="index-list">${latest.map((w) => `<li><a href="#/escritos/${esc(w.slug)}">
              <span class="label date">${shortDate(w.date)}</span><span class="title">${esc(w.title)}${draft(w)}</span><span class="label">${esc(KIND[w.kind] || '')}</span></a></li>`).join('')}</ul>
          </aside>
        </div>
      </section>` : ''}`;
  },

  async obra() {
    const db = await load();
    return `
      <section class="page-head grid">
        <div class="title"><p class="label">I. Obra</p><h1>Fotografía</h1></div>
        <p class="lede">${db.series.length} series · ${db.photos.length} láminas. Cada obra lleva su número de catálogo razonado, su técnica y su edición.</p>
      </section>
      ${campo(31, 120, 110)}
      <div class="grid plate-strip" style="margin-top:0">${db.series.map((s, i) => seriesCard(db, s, i)).join('') || '<p class="empty">Todavía no hay series publicadas.</p>'}</div>`;
  },

  async serie(slug) {
    const db = await load();
    const i = db.series.findIndex((s) => s.slug === slug);
    const s = db.series[i];
    if (!s) return notFound();
    const plates = photosOf(db, s);
    const prev = db.series[i - 1], next = db.series[i + 1];
    state.plates = plates;
    return `
      <div data-accent="${esc(s.accent || 'cobalto')}">
        <section class="series-head grid">
          <span class="num">${roman(i + 1)}.</span>
          <div class="title"><p class="label">Serie · ${esc(s.year || '')} · ${plates.length} láminas</p><h1>${esc(s.title)}${draft(s)}</h1></div>
          <p class="statement">${esc(s.statement || '')}</p>
        </section>
        ${campo(60 + i, 100, 80)}
        <div class="plates">${plates.map((p, j) => `
          <figure class="plate reveal ${(p.width || 1) > (p.height || 1) ? 'land' : 'port'}">
            <button type="button" data-plate="${j}" aria-label="Ampliar ${esc(p.title)}">${img(p)}</button>
            <figcaption><span class="lam">Lám. ${pad(j + 1)}</span><span class="t">${esc(p.title)}${draft(p)}</span><span class="label cat">${esc(p.catalog || '')} · ${esc(p.year || '')}</span></figcaption>
          </figure>`).join('') || '<p class="empty">Esta serie todavía no tiene láminas.</p>'}
        </div>
        <nav class="series-nav" aria-label="Series">
          ${prev ? `<a href="#/obra/${esc(prev.slug)}"><span class="label">← Serie anterior</span><span class="t">${esc(prev.title)}</span></a>` : '<span></span>'}
          ${next ? `<a href="#/obra/${esc(next.slug)}" style="text-align:right"><span class="label">Serie siguiente →</span><span class="t">${esc(next.title)}</span></a>` : ''}
        </nav>
      </div>`;
  },

  async escritos() {
    const db = await load();
    const kinds = ['todos', 'poema', 'prosa', 'cuaderno'];
    const f = state.filter || 'todos';
    const list = db.writings.filter((w) => f === 'todos' || w.kind === f);
    return `
      <section class="page-head grid">
        <div class="title"><p class="label">II. Escritos</p><h1>Cuaderno</h1></div>
        <p class="lede">Poemas, prosas y notas de taller. Ordenados como se escribieron: de lo más reciente a lo más antiguo.</p>
      </section>
      ${campo(41, 110, 100)}
      <div class="filters" role="group" aria-label="Filtrar por género">
        ${kinds.map((k) => `<button type="button" data-filter="${k}" aria-pressed="${k === f}">${k === 'todos' ? 'Todos' : KIND[k] + (k === 'cuaderno' ? '' : 's')}</button>`).join('')}
      </div>
      <ol class="toc">${list.map((w) => `<li data-accent="${esc(w.accent || 'cobalto')}"><a href="#/escritos/${esc(w.slug)}">
        <span class="label date">${shortDate(w.date)}</span>
        <span class="label kind">${esc(KIND[w.kind] || '')}</span>
        <span class="t-wrap"><span class="title">${esc(w.title)}</span>${draft(w)}<span class="excerpt">${esc(w.excerpt || '')}</span></span>
        <span class="label cat">${esc(w.catalog || '')}</span></a></li>`).join('') || '<li class="empty">Nada por aquí todavía.</li>'}
      </ol>`;
  },

  async escrito(slug) {
    const db = await load();
    const i = db.writings.findIndex((w) => w.slug === slug);
    const w = db.writings[i];
    if (!w) return notFound();
    const newer = db.writings[i - 1], older = db.writings[i + 1];
    document.title = `${w.title} — ${db.profile.name || 'Lila'}`;
    return `
      <article class="reading" data-accent="${esc(w.accent || 'cobalto')}">
        <header>
          <p class="label kind">${esc(KIND[w.kind] || '')} · ${longDate(w.date)}</p>
          <h1>${esc(w.title)}</h1>${draft(w)}
        </header>
        ${w.epigraph ? `<blockquote class="epigraph">${esc(w.epigraph)}<cite>${esc(w.epigraphAuthor || '')}</cite></blockquote>` : ''}
        <span class="ornament" aria-hidden="true">✶</span>
        <div class="${w.kind === 'poema' ? 'stanzas' : 'prose'}">${w.kind === 'poema' ? stanzas(w.body) : prose(w.body)}</div>
        <div class="ramito" data-flores="ramito" data-seed="${i + 5}" data-count="11"></div>
        <footer class="colofon-entry label">${esc(w.catalog || '')}${(w.tags || []).length ? `<span class="tags">${w.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</span>` : ''}</footer>
        ${w.kind === 'poema' ? `<div class="print-row"><a class="print-btn" href="/print.html?slug=${encodeURIComponent(w.slug)}" target="_blank" rel="noopener">${ICON_FRAME}<span>Lámina para imprimir</span><small>PDF · A3 / A4</small></a></div>` : ''}
        <nav class="prevnext" aria-label="Escritos">
          ${older ? `<a href="#/escritos/${esc(older.slug)}"><span class="label">← Anterior</span><span class="t">${esc(older.title)}</span></a>` : '<span></span>'}
          ${newer ? `<a class="next" href="#/escritos/${esc(newer.slug)}"><span class="label">Siguiente →</span><span class="t">${esc(newer.title)}</span></a>` : ''}
        </nav>
      </article>`;
  },

  async sobre() {
    const db = await load();
    const p = db.profile;
    return `
      <section class="page-head grid"><div class="title"><p class="label">III. Sobre</p><h1>${esc(p.name || 'Lila')}</h1></div></section>
      ${campo(51, 110, 100)}
      <section class="about grid" data-accent="granada">
        <div class="body">${prose(p.statement || '')}</div>
        <aside>
          ${p.location ? `<div><span class="label">Taller</span><p>${esc(p.location)}</p></div>` : ''}
          ${p.email ? `<div><span class="label">Correspondencia</span><p><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></p></div>` : ''}
          ${p.instagram ? `<div><span class="label">Instagram</span><p><a href="https://instagram.com/${esc(p.instagram.replace('@', ''))}" rel="noopener">${esc(p.instagram)}</a></p></div>` : ''}
          <div><span class="label">Obra</span><p>${db.series.length} series · ${db.photos.length} láminas · ${db.writings.length} escritos</p></div>
        </aside>
      </section>`;
  },

  async atelier() {
    const mod = await import('/atelier.js');
    return mod.render();
  },
};

function notFound() {
  return '<p class="empty">Esta página no existe, o todavía no fue escrita.</p>';
}

// ---------- Lightbox ----------

const state = { plates: [], filter: 'todos' };
const lb = document.getElementById('lightbox');

function openPlate(j) {
  const p = state.plates[j];
  if (!p) return;
  lb.dataset.index = j;
  lb.innerHTML = `
    <div class="stage"><img src="${esc(p.src)}" alt="${esc(p.alt || p.title)}"></div>
    <div class="card">
      <p class="label">Lám. ${pad(j + 1)} de ${pad(state.plates.length)}</p>
      <h2>${esc(p.title)}</h2>
      ${p.caption ? `<p class="caption">${esc(p.caption)}</p>` : ''}
      <dl>
        <dt>Catálogo</dt><dd>${esc(p.catalog || '—')}</dd>
        <dt>Año</dt><dd>${esc(p.year || '—')}</dd>
        <dt>Técnica</dt><dd>${esc(p.technique || '—')}</dd>
        <dt>Medidas</dt><dd>${esc(p.dimensions || '—')}</dd>
        <dt>Edición</dt><dd>${esc(p.edition || '—')}</dd>
      </dl>
      <div class="controls">
        <button class="lb-btn" data-lb="-1" type="button" aria-label="Lámina anterior">←</button>
        <button class="lb-btn" data-lb="1" type="button" aria-label="Lámina siguiente">→</button>
        <button class="lb-btn close" data-lb="close" type="button">Cerrar</button>
      </div>
    </div>`;
  if (!lb.open) lb.showModal();
}
lb.addEventListener('click', (e) => {
  const b = e.target.closest('[data-lb]');
  if (!b) return;
  if (b.dataset.lb === 'close') return lb.close();
  const n = state.plates.length;
  openPlate((Number(lb.dataset.index) + Number(b.dataset.lb) + n) % n);
});
document.addEventListener('keydown', (e) => {
  if (!lb.open) return;
  const n = state.plates.length;
  if (e.key === 'ArrowRight') openPlate((Number(lb.dataset.index) + 1) % n);
  if (e.key === 'ArrowLeft') openPlate((Number(lb.dataset.index) - 1 + n) % n);
});

// ---------- Enrutador ----------

const main = document.getElementById('main');

export async function route({ keepScroll = false } = {}) {
  const raw = location.hash.slice(1) || '/';
  const [pathPart, query = ''] = raw.split('?');
  const params = new URLSearchParams(query);
  if (params.get('token')) {
    session.token = params.get('token');
    invalidate();
    history.replaceState(null, '', `#${pathPart}`);
  }
  const parts = pathPart.split('/').filter(Boolean);
  const [section, slug] = parts;
  const name = !section ? 'home' : section === 'obra' ? (slug ? 'serie' : 'obra') : section === 'escritos' ? (slug ? 'escrito' : 'escritos') : section;

  document.querySelectorAll('[data-nav]').forEach((a) => (a.dataset.nav === section ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));

  const view = views[name];
  try {
    const db = name === 'atelier' ? null : await load();
    if (db) {
      document.title = `${db.profile.name || 'Lila'} — ${db.profile.tagline || ''}`;
      const n = document.getElementById('notice');
      n.hidden = !db.profile.notice && !session.token;
      n.textContent = [session.token ? 'Vista previa del atelier: se muestran borradores' : '', db.profile.notice || ''].filter(Boolean).join(' · ');
    }
    // Una vista devuelve HTML, o { html, mount } si necesita enganchar eventos tras insertarse.
    const out = view ? await view(decodeURIComponent(slug || '')) : notFound();
    main.innerHTML = typeof out === 'string' ? out : out.html;
    out.mount?.();
  } catch (err) {
    console.error(err);
    main.innerHTML = `<p class="empty">No se pudo cargar: ${esc(err.message)}</p>`;
  }
  if (lb.open) lb.close();
  if (!keepScroll) window.scrollTo({ top: 0 });
  main.focus({ preventScroll: true });
}

main.addEventListener('click', (e) => {
  const plate = e.target.closest('[data-plate]');
  if (plate) return openPlate(Number(plate.dataset.plate));
  const f = e.target.closest('[data-filter]');
  if (f) { state.filter = f.dataset.filter; route({ keepScroll: true }); }
});

document.getElementById('theme').addEventListener('click', () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('lila-theme', root.dataset.theme); } catch {}
});
document.getElementById('year').textContent = new Date().getFullYear();

window.addEventListener('hashchange', () => route());
window.addEventListener('lila:changed', () => invalidate());
route();
