// LILA — Atelier: CRUD de escritos, fotografías, series y perfil.

import { api, esc, session, invalidate, route } from '/app.js';

const TABS = {
  writings: { label: 'Escritos', short: 'Escritos', singular: 'escrito' },
  photos: { label: 'Fotografías', short: 'Fotos', singular: 'fotografía' },
  series: { label: 'Series', short: 'Series', singular: 'serie' },
  profile: { label: 'Perfil', short: 'Perfil' },
};
const KIND = { poema: 'Poema', prosa: 'Prosa', cuaderno: 'Cuaderno' };
const shortDate = (d) => (d ? d.split('-').reverse().join('.') : '');
const PALETTE = ['cobalto', 'rosa', 'cempasuchil', 'jade', 'granada', 'lila', 'tinta'];
const st = { tab: 'writings', editing: null, items: [], series: [], photos: [] };
const main = () => document.getElementById('main');

export async function render() {
  if (!session.token) return loginView();
  try { await api('session'); } catch { session.token = ''; return loginView(); }
  return { html: shell(await body()), mount: bind };
}

function shell(inner) {
  return `<section class="atelier">
    <header class="at-head">
      <div class="at-id"><p class="label">Atelier</p><h1>Taller de obra</h1></div>
      <button type="button" class="at-link at-logout" data-act="logout">Salir</button>
      <nav class="at-tabs" role="tablist" aria-label="Secciones del atelier">${Object.entries(TABS).map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${st.tab === k}"><span class="lg">${t.label}</span><span class="sm" aria-hidden="true">${t.short}</span></button>`).join('')}</nav>
    </header>
    <div class="flores f-atelier" data-flores data-seed="77" data-h="80" data-count="80" data-min="5" data-max="12"></div>
    <div id="at-body">${inner}</div>
    <div class="toast" id="toast" role="status" aria-live="polite"></div>
  </section>`;
}

// Bóveda nocturna (Pizarnik): un casillero por carácter de la contraseña del atelier.
async function loginView() {
  const [{ vault }, { length }] = await Promise.all([import('/vault.js'), api('session/shape')]);
  const mount = () => vault(document.getElementById('at-vault'), {
    length,
    theme: 'pizarnik',
    label: 'Combinación del taller',
    verse: 'El lila no es un color:<br>es la hora exacta.',
    autocomplete: 'off',
    async onSubmit(value) {
      session.token = value;
      try { await api('session'); return true; } catch (e) { session.token = ''; if (e.status !== 401) throw e; return false; }
    },
    async onOpen() { invalidate(); await route(); },
  });
  return { mount, html: `<section class="atelier at-login at-vault-wrap">
    <p class="label">Atelier</p><h1>Entrada al taller</h1>
    <div id="at-vault"></div>
  </section>` };
}

// ---------- Datos ----------

async function refresh() {
  if (st.tab === 'profile') { st.profile = await api('profile'); return; }
  [st.items, st.series, st.photos] = await Promise.all([api(st.tab), api('series'), api('photos')]);
}

async function body() {
  if (st.importing) return importPreview();
  await refresh();
  if (st.tab === 'profile') return profileForm();
  return st.editing ? editor() : list();
}

// ---------- Importar escritos desde archivos ----------

// Íconos de documento con el color de la paleta: Word cobalto, PDF granada, Drive jade, texto tinta.
const DOC_TYPES = [
  { ext: 'Word', color: 'var(--cobalto)', hint: '.docx · Google Docs' },
  { ext: 'PDF', color: 'var(--granada)', hint: '.pdf con texto' },
  { ext: 'Drive', color: 'var(--jade)', hint: 'la descarga .zip' },
  { ext: 'Texto', color: 'var(--ink-2)', hint: '.txt · .md' },
];
const docIcon = (label, color, size = 40) => `<svg class="doc-ico" width="${size}" height="${size * 1.2}" viewBox="0 0 40 48" aria-hidden="true">
  <path d="M6 2h20l10 10v32a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="1.3"/>
  <path d="M26 2v10h10" fill="none" stroke="currentColor" stroke-width="1.3"/>
  <rect x="0" y="27" width="${label.length > 4 ? 40 : 32}" height="13" fill="${color}"/>
  <text x="${label.length > 4 ? 20 : 16}" y="36.6" text-anchor="middle" font-family="Jost, sans-serif" font-size="${label.length > 4 ? 7.5 : 8.5}" font-weight="600" letter-spacing=".6" fill="#fff">${label.toUpperCase()}</text></svg>`;
const extIcon = (name) => {
  const e = name.toLowerCase().split('.').pop();
  return e === 'pdf' ? docIcon('PDF', 'var(--granada)', 26) : e === 'docx' ? docIcon('Word', 'var(--cobalto)', 26) : docIcon('Texto', 'var(--ink-2)', 26);
};
const ACCEPT = '.docx,.pdf,.txt,.md,.zip';

function importZone() {
  return `<div class="imp-zone" id="imp-zone" tabindex="0" role="button" aria-label="Traer escritos desde archivos de Word, PDF, Drive o texto">
    <div class="imp-icons">${DOC_TYPES.map((d) => `<span class="imp-type">${docIcon(d.ext, d.color)}<small>${d.hint}</small></span>`).join('')}</div>
    <div class="imp-copy">
      <p class="imp-title">Traer escritos desde archivos</p>
      <p>Arrastrá acá tus documentos, o tocá para elegirlos. Podés traer muchos juntos: cada uno entra como borrador y vos decidís cuándo publicarlo.</p>
    </div>
    <input type="file" id="imp-file" accept="${ACCEPT}" multiple hidden>
  </div>`;
}

async function startImport(files) {
  if (!files?.length) return;
  toast('Leyendo tus archivos…');
  try {
    const { readFiles } = await import('/importer.js');
    const { items, skipped } = await readFiles([...files]);
    st.importing = { items, skipped, perPage: new Set(), excluded: new Set(), titles: {}, kinds: {} };
    rerender();
  } catch (e) { toast(`No pude leer los archivos: ${e.message}`, true); }
}

async function importPreview() {
  const { build } = await import('/importer.js');
  const im = st.importing;
  im.list = build(im.items, im.perPage);
  const chosen = im.list.filter((_, i) => !im.excluded.has(i)).length;
  const pdfs = im.items.filter((it) => it.ext === 'pdf' && it.texts.length > 1);
  return `<section class="imp-preview">
    <div class="at-bar"><button type="button" class="at-link" data-act="imp-cancel"><span aria-hidden="true">←</span> Cancelar</button>
      <p class="label">Vista previa · ${im.list.length} escrito${im.list.length === 1 ? '' : 's'}</p></div>
    ${pdfs.map((it) => `<div class="imp-pdf">${extIcon(it.name)}<p><strong>${esc(it.name.split('/').pop())}</strong> tiene ${it.texts.length} páginas.</p>
      <div class="seg" role="group" aria-label="Cómo separar este PDF">
        <button type="button" data-perpage="${esc(it.name)}" data-v="0" aria-pressed="${!im.perPage.has(it.name)}">Un solo escrito</button>
        <button type="button" data-perpage="${esc(it.name)}" data-v="1" aria-pressed="${im.perPage.has(it.name)}">Uno por página</button>
      </div></div>`).join('')}
    ${im.skipped.length ? `<p class="imp-skipped">No pude leer: ${im.skipped.map(esc).join(', ')}. Si es un PDF escaneado (una foto del papel), no trae texto: conviene pasarlo a Word o copiarlo a mano.</p>` : ''}
    <ul class="imp-list">${im.list.map((w, i) => `<li class="imp-item${im.excluded.has(i) ? ' off' : ''}">
      <label class="imp-check"><input type="checkbox" data-imp-toggle="${i}" ${im.excluded.has(i) ? '' : 'checked'}><span class="sr">Importar</span></label>
      <div class="imp-main">
        <input class="imp-name" data-imp-title="${i}" value="${esc(im.titles[i] ?? w.title)}" aria-label="Título">
        <p class="imp-lines">${esc(w.body.split('\n').filter(Boolean).slice(0, 3).join(' / '))}</p>
        <p class="label imp-src">${extIcon(w.file)} ${esc(w.file.split('/').pop())}</p>
      </div>
      <select data-imp-kind="${i}" aria-label="Género">${['poema', 'prosa', 'cuaderno'].map((k) => `<option value="${k}" ${(im.kinds[i] ?? w.kind) === k ? 'selected' : ''}>${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select>
    </li>`).join('') || '<li class="empty">No encontré texto en esos archivos.</li>'}</ul>
    <div class="at-bar at-actionbar"><p class="label at-state">Entran como borradores</p>
      <div class="at-btns"><button type="button" class="at-btn" data-act="imp-cancel">Cancelar</button><button type="button" class="at-btn primary" data-act="imp-confirm" ${chosen ? '' : 'disabled'}>Importar ${chosen}</button></div></div>
  </section>`;
}

async function confirmImport() {
  const im = st.importing;
  const today = new Date().toISOString().slice(0, 10);
  const todo = im.list.map((w, i) => ({ w, i })).filter(({ i }) => !im.excluded.has(i));
  let done = 0;
  for (const { w, i } of todo) {
    toast(`Importando ${done + 1} de ${todo.length}…`);
    await api('writings', { method: 'POST', body: {
      title: (im.titles[i] ?? w.title).trim() || 'Sin título', body: w.body, kind: im.kinds[i] ?? w.kind,
      excerpt: w.excerpt, date: today, status: 'draft',
    } });
    done += 1;
  }
  st.importing = null;
  changed();
  toast(`Listo: ${done} escrito${done === 1 ? '' : 's'} en borrador`);
  rerender();
}

// Dentro del editor: completa el texto (y el título, si está vacío) desde un solo archivo.
async function fillFromFile(file) {
  if (!file) return;
  try {
    const { readFiles, build } = await import('/importer.js');
    const [w] = build((await readFiles([file])).items);
    if (!w) return toast('Ese archivo no trae texto.', true);
    const el = document.getElementById('at-form').elements;
    el.namedItem('body').value = w.body;
    if (!el.namedItem('title').value.trim()) el.namedItem('title').value = w.title;
    if (!el.namedItem('excerpt').value.trim()) el.namedItem('excerpt').value = w.excerpt;
    preview();
    toast('Texto cargado. Revisalo y guardá.');
  } catch (e) { toast(`No pude leerlo: ${e.message}`, true); }
}

async function rerender() {
  document.getElementById('at-body').innerHTML = await body();
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === st.tab));
  wireEditor();
}

function toast(msg, bad = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast show${bad ? ' bad' : ''}`;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.className = 'toast'), 2600);
}

function changed() {
  invalidate();
  window.dispatchEvent(new Event('lila:changed'));
}

// ---------- Listado ----------

function list() {
  const t = TABS[st.tab];
  const seriesName = (id) => st.series.find((s) => s.id === id)?.title || '—';
  // Tarjetas, no tabla: en móvil el título respira a todo el ancho y las acciones van en su propia fila.
  const rows = st.items.map((x) => {
    const thumb = st.tab === 'photos' ? x.src : st.tab === 'series' ? st.photos.find((p) => p.id === x.cover)?.src : '';
    const meta = st.tab === 'writings' ? [KIND[x.kind] || x.kind, shortDate(x.date)]
      : st.tab === 'photos' ? [seriesName(x.series), x.year]
        : [x.year, `${st.photos.filter((p) => p.series === x.id).length} láminas`];
    const pub = x.status === 'published';
    return `<li class="at-item">
      <span class="at-thumb">${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy">` : `<span class="sw" data-accent="${esc(x.accent || 'cobalto')}"></span>`}</span>
      <button type="button" class="at-main" data-edit="${esc(x.id)}" aria-label="Editar «${esc(x.title)}»">
        <span class="at-title">${esc(x.title)}</span>
        <span class="at-meta label">${meta.filter(Boolean).map(esc).join(' · ')}${x.catalog ? ` · <span class="cat">${esc(x.catalog)}</span>` : ''}</span>
        <span class="pill ${x.status}">${pub ? 'Publicado' : 'Borrador'}</span>
      </button>
      <div class="acts">
        <button type="button" class="at-act" data-toggle="${esc(x.id)}">${pub ? 'Despublicar' : 'Publicar'}</button>
        <button type="button" class="at-act danger" data-del="${esc(x.id)}">Eliminar</button>
      </div></li>`;
  }).join('');
  return `${st.tab === 'writings' ? importZone() : ''}<div class="at-bar at-listbar"><p class="label">${st.items.length} ${esc(t.label.toLowerCase())}</p><button type="button" class="at-btn primary" data-act="new"><span aria-hidden="true">+</span> Nuevo ${esc(t.singular)}</button></div>
    <ul class="at-list">${rows || `<li class="empty">Sin ${esc(t.label.toLowerCase())} todavía.</li>`}</ul>`;
}

// ---------- Editor ----------

const field = (name, label, value = '', { type = 'text', wide = false, hint = '', attrs = '' } = {}) =>
  `<label class="f${wide ? ' wide' : ''}"><span class="label">${esc(label)}</span>
    ${type === 'textarea' ? `<textarea name="${name}" ${attrs}>${esc(value)}</textarea>` : `<input name="${name}" type="${type}" value="${esc(value ?? '')}" ${attrs}>`}
    ${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
const select = (name, label, value, options) =>
  `<label class="f"><span class="label">${esc(label)}</span><select name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === (value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const statusSel = (v) => select('status', 'Estado', v || 'draft', [['draft', 'Borrador'], ['published', 'Publicado']]);
const accentSel = (v) => `<fieldset class="f wide swatches"><legend class="label">Acento</legend>${PALETTE.map((c) => `<label data-accent="${c}" title="${c}"><input type="radio" name="accent" value="${c}" ${c === (v || 'cobalto') ? 'checked' : ''}><span class="chip"></span><span class="sw-name">${c}</span></label>`).join('')}</fieldset>`;

function editor() {
  const x = st.editing === 'new' ? {} : st.items.find((i) => i.id === st.editing) || {};
  const isNew = !x.id;
  let fields = '';
  if (st.tab === 'writings') {
    fields = `
      ${field('title', 'Título', x.title, { wide: true, attrs: 'required' })}
      ${select('kind', 'Género', x.kind || 'poema', [['poema', 'Poema'], ['prosa', 'Prosa'], ['cuaderno', 'Cuaderno de taller']])}
      ${field('date', 'Fecha', x.date || new Date().toISOString().slice(0, 10), { type: 'date' })}
      ${statusSel(x.status)}
      <div class="f wide fill-row">
        <button type="button" class="fill-btn" data-act="fill-file">${docIcon('Word', 'var(--cobalto)', 22)}${docIcon('PDF', 'var(--granada)', 22)}<span><strong>Cargar el texto desde un archivo</strong><small>Word, PDF o texto: completa el poema sin copiar y pegar</small></span></button>
        <input type="file" id="fill-file" accept=".docx,.pdf,.txt,.md" hidden>
      </div>
      ${field('epigraph', 'Epígrafe', x.epigraph)}
      ${field('epigraphAuthor', 'Autor del epígrafe', x.epigraphAuthor)}
      ${field('body', 'Texto', x.body, { type: 'textarea', wide: true, hint: 'Poemas: un salto de línea por verso; una línea en blanco entre estrofas. Prosa: una línea en blanco entre párrafos.', attrs: 'required rows="14" class="mono"' })}
      ${field('excerpt', 'Extracto', x.excerpt, { wide: true })}
      ${field('tags', 'Etiquetas', (x.tags || []).join(', '), { hint: 'Separadas por coma' })}
      ${field('slug', 'Slug', x.slug, { hint: 'Se genera solo a partir del título' })}
      <label class="f check wide"><input type="checkbox" name="featured" ${x.featured ? 'checked' : ''}><span>Destacado en el inicio</span></label>
      ${accentSel(x.accent)}`;
  } else if (st.tab === 'photos') {
    fields = `
      <div class="f wide drop" id="drop" tabindex="0">
        ${x.src ? `<img src="${esc(x.src)}" alt="" id="drop-img">` : '<img alt="" id="drop-img" hidden>'}
        <p><strong>Arrastrá una imagen</strong> o hacé clic para elegirla · JPG, PNG, WebP o AVIF, hasta 25 MB</p>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" id="file" hidden>
        <input type="hidden" name="src" value="${esc(x.src || '')}"><input type="hidden" name="width" value="${esc(x.width || '')}"><input type="hidden" name="height" value="${esc(x.height || '')}">
      </div>
      ${field('title', 'Título', x.title, { wide: true, attrs: 'required' })}
      ${select('series', 'Serie', x.series || '', [['', 'Sin serie'], ...st.series.map((s) => [s.id, s.title])])}
      ${field('year', 'Año', x.year || new Date().getFullYear(), { type: 'number' })}
      ${field('order', 'Orden en la serie', x.order, { type: 'number' })}
      ${statusSel(x.status)}
      ${field('caption', 'Leyenda', x.caption, { wide: true })}
      ${field('alt', 'Descripción para lectores de pantalla', x.alt, { wide: true, hint: 'Qué se ve, en una frase. Es parte de la obra publicada.' })}
      ${field('technique', 'Técnica', x.technique || 'Impresión de pigmentos minerales sobre papel de algodón', { wide: true })}
      ${field('dimensions', 'Medidas', x.dimensions)}
      ${field('edition', 'Edición', x.edition || 'Edición de 5 + 2 P. A.')}
      ${field('catalog', 'Nº de catálogo', x.catalog, { hint: 'Se asigna automáticamente si se deja vacío' })}`;
  } else {
    fields = `
      ${field('title', 'Título', x.title, { wide: true, attrs: 'required' })}
      ${field('year', 'Año', x.year || new Date().getFullYear(), { type: 'number' })}
      ${field('order', 'Orden', x.order, { type: 'number' })}
      ${statusSel(x.status)}
      ${field('statement', 'Texto curatorial', x.statement, { type: 'textarea', wide: true, attrs: 'rows="5"' })}
      ${select('cover', 'Portada', x.cover || '', [['', 'Primera lámina'], ...st.photos.filter((p) => !x.id || p.series === x.id).map((p) => [p.id, p.title])])}
      ${field('slug', 'Slug', x.slug, { hint: 'Se genera solo a partir del título' })}
      ${accentSel(x.accent)}`;
  }
  return `<form class="at-form" id="at-form" data-id="${esc(x.id || '')}">
    <div class="at-bar at-actionbar"><button type="button" class="at-link at-back" data-act="back"><span aria-hidden="true">←</span> Volver</button>
      <p class="label at-state">${isNew ? 'Nuevo' : 'Editando'} ${esc(TABS[st.tab].singular)}</p>
      <div class="at-btns"><button type="button" class="at-btn" data-act="preview" ${isNew ? 'disabled' : ''}><span class="lg">Ver en el sitio</span><span class="sm">Ver</span></button><button class="at-btn primary">Guardar</button></div></div>
    <div class="at-split ${st.tab === 'writings' ? 'with-preview' : ''}">
      <div class="at-fields">${fields}</div>
      ${st.tab === 'writings' ? '<aside class="at-preview" id="preview" aria-label="Vista previa"></aside>' : ''}
    </div>
  </form>`;
}

function profileForm() {
  const p = st.profile || {};
  return `<form class="at-form" id="at-profile">
    <div class="at-bar at-actionbar"><p class="label at-state">Perfil público</p><div class="at-btns"><button class="at-btn primary">Guardar</button></div></div>
    <div class="at-fields">
      ${field('name', 'Nombre', p.name)}${field('tagline', 'Línea de presentación', p.tagline)}
      ${field('epigraph', 'Epígrafe de portada', p.epigraph, { type: 'textarea', wide: true, attrs: 'rows="3"' })}
      ${field('epigraphAuthor', 'Fuente del epígrafe', p.epigraphAuthor)}${field('location', 'Taller / ciudad', p.location)}
      ${field('statement', 'Declaración de artista', p.statement, { type: 'textarea', wide: true, attrs: 'rows="10"' })}
      ${field('email', 'Correo', p.email, { type: 'email' })}${field('instagram', 'Instagram', p.instagram)}
      ${field('notice', 'Aviso superior', p.notice, { wide: true, hint: 'Dejar vacío para ocultarlo' })}
    </div></form>
    <form class="keys" id="at-keys" autocomplete="off">
      <div class="keys-head">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg>
        <div><p class="imp-title">Llaves de acceso</p>
        <p>Elegí tus propias contraseñas. Desde que las cambies, sólo vos las vas a saber: nadie más, tampoco quien armó el sitio. Sin distinción de mayúsculas, de 4 a 24 letras o números.</p></div>
      </div>
      <div class="at-fields">
        ${field('site', 'Nueva contraseña para ver el sitio', '', { hint: 'La que se escribe en la puerta de entrada (hoy: la de Kahlo)', attrs: 'maxlength="24" autocomplete="new-password"' })}
        ${field('atelier', 'Nueva contraseña del Atelier', '', { hint: 'La que te deja editar (hoy: la de Pizarnik)', attrs: 'maxlength="24" autocomplete="new-password"' })}
      </div>
      <div class="at-bar"><p class="label">Podés cambiar una sola o las dos</p><button class="at-btn primary">Cambiar llaves</button></div>
    </form>
    <section class="keys backup">
      <div class="keys-head">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M12 3v11m0 0-4-4m4 4 4-4"/><path d="M4 15v4.5h16V15"/></svg>
        <div><p class="imp-title">Una copia de tu obra, para vos</p>
        <p>Descargá todo en un archivo .zip: tus fotos y cada escrito como un documento de texto. Se abre en cualquier computadora, sin este sitio. Guardalo en tu Drive cada tanto.</p></div>
      </div>
      <div class="at-bar"><p class="label">Fotos, escritos, series y perfil</p><button type="button" class="at-btn primary" data-act="backup">Descargar copia</button></div>
    </section>`;
}

// Copia descargable: fotos + un .txt por escrito (reimportables con «Traer escritos») + obra.json.
async function downloadBackup() {
  const { makeZip } = await import('/importer.js');
  const safe = (s) => String(s || 'sin titulo').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  toast('Juntando tu obra…');
  const [profile, writings, series, photos] = await Promise.all([api('profile'), api('writings'), api('series'), api('photos')]);
  const files = [];
  const used = new Set();
  const unique = (name) => { let n = name, i = 2; while (used.has(n.toLowerCase())) n = name.replace(/(\.[^.]+)$/, ` (${i++})$1`); used.add(n.toLowerCase()); return n; };
  for (const w of writings) files.push({ name: unique(`escritos/${safe(w.title)}.txt`), data: `${w.title}\n\n${w.body}\n` });
  let i = 0;
  for (const p of photos) {
    i += 1;
    toast(`Copiando fotos ${i} de ${photos.length}…`);
    try {
      const r = await fetch(p.src);
      if (!r.ok) continue;
      const ext = (p.src.split('.').pop() || 'jpg').slice(0, 4);
      files.push({ name: unique(`fotos/${safe(`${p.catalog || ''} ${p.title}`)}.${ext}`), data: new Uint8Array(await r.arrayBuffer()) });
    } catch { /* una foto que no baja no frena la copia */ }
  }
  files.push({ name: 'obra.json', data: JSON.stringify({ exportado: new Date().toISOString(), profile, series, photos, writings }, null, 2) });
  files.push({ name: 'LEEME.txt', data: [
    `Copia de la obra de ${profile.name || 'Lila'} — ${new Date().toLocaleDateString('es-AR')}`,
    '',
    'escritos/  Cada poema, prosa o nota como documento de texto. Se abre con cualquier editor.',
    '           Para volver a cargarlos en un sitio: Atelier > Escritos > «Traer escritos desde archivos».',
    'fotos/     Tus fotografías, con su número de catálogo en el nombre.',
    'obra.json  Toda la información (fichas técnicas, series, fechas, estados) en formato de datos.',
  ].join('\n') });
  const url = URL.createObjectURL(makeZip(files));
  const a = Object.assign(document.createElement('a'), { href: url, download: `copia-de-mi-obra-${new Date().toISOString().slice(0, 10)}.zip` });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(`Copia lista: ${writings.length} escritos y ${photos.length} fotos`);
}

function collect(form) {
  const fd = new FormData(form);
  const out = {};
  for (const [k, v] of fd.entries()) if (typeof v === 'string') out[k] = v.trim();
  for (const k of ['year', 'order', 'width', 'height']) if (k in out) out[k] = out[k] === '' ? null : Number(out[k]);
  if (form.querySelector('[name=featured]')) out.featured = form.querySelector('[name=featured]').checked;
  for (const k of Object.keys(out)) if (out[k] === '') out[k] = null;
  return out;
}

// ---------- Vista previa del escrito ----------

function preview() {
  const box = document.getElementById('preview');
  const form = document.getElementById('at-form');
  if (!box || !form) return;
  const d = collect(form);
  const blocks = (d.body || '').split(/\n\s*\n/).filter(Boolean);
  const inner = d.kind === 'poema'
    ? `<div class="stanzas">${blocks.map((b) => `<p>${b.split('\n').map(esc).join('<br>')}</p>`).join('')}</div>`
    : `<div class="prose">${blocks.map((b) => `<p>${esc(b)}</p>`).join('')}</div>`;
  box.dataset.accent = d.accent || 'cobalto';
  box.innerHTML = `<div class="reading"><header><p class="label kind">${esc(d.kind || '')}</p><h1>${esc(d.title || 'Sin título')}</h1></header>
    ${d.epigraph ? `<blockquote class="epigraph">${esc(d.epigraph)}<cite>${esc(d.epigraphAuthor || '')}</cite></blockquote>` : ''}
    <span class="ornament">✶</span>${inner}</div>`;
}

// ---------- Subida de imágenes ----------

// Derivado de publicación: lado mayor ≤ 3000 px, JPEG de alta calidad. Mantiene el envío por
// debajo del límite de 4,5 MB de las funciones y es más que suficiente para pantalla.
async function prepare(file) {
  if (file.type === 'image/gif' || file.size < 2.5 * 1024 * 1024) return file;
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.9, 0.84, 0.76]) {
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (blob.size < 4.2 * 1024 * 1024) return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
  }
  throw new Error('La imagen es demasiado pesada incluso reducida.');
}

async function upload(file) {
  if (!file || !file.type.startsWith('image/')) return toast('Eso no es una imagen.', true);
  toast('Preparando y subiendo…');
  try {
    file = await prepare(file);
    const { src } = await api('media', { method: 'POST', body: file, headers: { 'content-type': file.type, 'x-filename': encodeURIComponent(file.name) } });
    const im = document.getElementById('drop-img');
    im.src = src; im.hidden = false;
    await im.decode().catch(() => {});
    const el = document.getElementById('at-form').elements;
    el.namedItem('src').value = src; el.namedItem('width').value = im.naturalWidth; el.namedItem('height').value = im.naturalHeight;
    const title = el.namedItem('title');
    if (!title.value) title.value = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    toast('Imagen cargada. Falta guardar.');
  } catch (e) { toast(e.message, true); }
}

function wireEditor() {
  const form = document.getElementById('at-form');
  if (form && st.tab === 'writings') { form.addEventListener('input', preview); preview(); }
  const zone = document.getElementById('imp-zone');
  if (zone) {
    const input = document.getElementById('imp-file');
    zone.addEventListener('click', () => input.click());
    zone.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.click()));
    input.addEventListener('change', () => startImport(input.files));
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('over'));
    zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); startImport(e.dataTransfer.files); });
  }
  const fill = document.getElementById('fill-file');
  if (fill) fill.addEventListener('change', () => fillFromFile(fill.files[0]));
  // Vista previa de importación: casillas, títulos y género editables sin rehacer todo.
  const prev = document.querySelector('.imp-preview');
  if (prev) {
    prev.addEventListener('change', (e) => {
      const im = st.importing;
      const t = e.target;
      if (t.dataset.impToggle !== undefined) { const i = Number(t.dataset.impToggle); t.checked ? im.excluded.delete(i) : im.excluded.add(i); return rerender(); }
      if (t.dataset.impKind !== undefined) im.kinds[Number(t.dataset.impKind)] = t.value;
    });
    prev.addEventListener('input', (e) => { if (e.target.dataset.impTitle !== undefined) st.importing.titles[Number(e.target.dataset.impTitle)] = e.target.value; });
  }
  const drop = document.getElementById('drop');
  if (drop) {
    const file = document.getElementById('file');
    drop.addEventListener('click', () => file.click());
    drop.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && file.click());
    file.addEventListener('change', () => upload(file.files[0]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); upload(e.dataTransfer.files[0]); });
  }
}

// ---------- Eventos ----------

function bind() {
  const root = main().querySelector('.atelier');
  if (!root || root.dataset.bound) return;
  root.dataset.bound = '1';
  wireEditor();

  root.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    try {
      if (t.dataset.tab) { st.tab = t.dataset.tab; st.editing = null; st.importing = null; return rerender(); }
      if (t.dataset.act === 'fill-file') return document.getElementById('fill-file').click();
      if (t.dataset.act === 'backup') { t.disabled = true; try { await downloadBackup(); } finally { t.disabled = false; } return; }
      if (t.dataset.act === 'imp-cancel') { st.importing = null; return rerender(); }
      if (t.dataset.act === 'imp-confirm') { t.disabled = true; return await confirmImport(); }
      if (t.dataset.perpage) {
        const pp = st.importing.perPage;
        t.dataset.v === '1' ? pp.add(t.dataset.perpage) : pp.delete(t.dataset.perpage);
        st.importing.excluded.clear(); st.importing.titles = {}; st.importing.kinds = {};
        return rerender();
      }
      if (t.dataset.edit) { st.editing = t.dataset.edit; return rerender(); }
      if (t.dataset.act === 'new') { st.editing = 'new'; return rerender(); }
      if (t.dataset.act === 'back') { st.editing = null; return rerender(); }
      if (t.dataset.act === 'logout') { session.token = ''; changed(); location.hash = '#/'; return; }
      if (t.dataset.act === 'preview') {
        const x = st.items.find((i) => i.id === st.editing);
        const s = st.tab === 'photos' ? st.series.find((y) => y.id === x?.series) : x;
        location.hash = st.tab === 'writings' ? `#/escritos/${x.slug}` : s ? `#/obra/${s.slug}` : '#/obra';
        return;
      }
      if (t.dataset.toggle) {
        const x = st.items.find((i) => i.id === t.dataset.toggle);
        await api(`${st.tab}/${x.id}`, { method: 'PATCH', body: { status: x.status === 'published' ? 'draft' : 'published' } });
        changed(); toast(x.status === 'published' ? 'Pasó a borrador.' : 'Publicado.'); return rerender();
      }
      if (t.dataset.del) {
        const x = st.items.find((i) => i.id === t.dataset.del);
        if (!confirm(`¿Eliminar «${x.title}»? Esta acción no se puede deshacer.`)) return;
        await api(`${st.tab}/${x.id}`, { method: 'DELETE' });
        changed(); toast('Eliminado.'); return rerender();
      }
    } catch (err) { toast(err.message, true); }
  });

  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      if (form.id === 'at-profile') {
        await api('profile', { method: 'PUT', body: collect(form) });
        changed(); return toast('Perfil guardado.');
      }
      if (form.id === 'at-keys') {
        const d = collect(form);
        if (!d.site && !d.atelier) return toast('Escribí al menos una contraseña nueva.', true);
        const msg = [d.site && `sitio: «${d.site.toUpperCase()}»`, d.atelier && `Atelier: «${d.atelier.toUpperCase()}»`].filter(Boolean).join(' y ');
        if (!confirm(`¿Guardar tus nuevas llaves (${msg})? Anotalas en un lugar seguro: las viejas dejan de funcionar.`)) return;
        await api('security', { method: 'POST', body: d });
        if (d.atelier) session.token = d.atelier;
        form.reset();
        return toast('Llaves cambiadas. Desde ahora sólo vos las sabés.');
      }
      const data = collect(form);
      if (st.tab === 'photos' && !data.src) return toast('Falta la imagen.', true);
      const id = form.dataset.id;
      const saved = await api(id ? `${st.tab}/${id}` : st.tab, { method: id ? 'PUT' : 'POST', body: data });
      changed();
      st.editing = saved.id;
      toast(id ? 'Cambios guardados.' : `Creado · ${saved.catalog || saved.slug}`);
      rerender();
    } catch (err) { toast(err.message, true); }
  });
}
