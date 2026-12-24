// Recorrido visual E2E: levanta el servidor sobre datos temporales, navega cada vista
// en escritorio/móvil y día/noche, ejercita el atelier y falla si hay errores de consola.
// Playwright no es dependencia del repo: se toma de PLAYWRIGHT_PATH (por defecto, el de E:/DESIGNAI).

import { createRequire } from 'node:module';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(process.env.PLAYWRIGHT_PATH || 'E:/DESIGNAI/package.json');
const { chromium } = require('playwright');

const OUT = path.join(ROOT, 'shots');
await mkdir(OUT, { recursive: true });
const dir = await mkdtemp(path.join(tmpdir(), 'lila-shots-'));
const TOKEN = 'shots';
const { server } = await createApp({ dataDir: dir, token: TOKEN });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const errors = [];
const checks = [];
const check = (name, ok) => { checks.push([name, !!ok]); };

async function page(viewport, scheme) {
  const ctx = await browser.newContext({ viewport, colorScheme: scheme, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('console', (m) => m.type() === 'error' && !/fonts\.g/.test(m.text()) && errors.push(`${p.url()} · ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`${p.url()} · ${e.message}`));
  return p;
}
async function shot(p, hash, name, { full = true } = {}) {
  await p.goto(base + hash);
  await p.waitForLoadState('networkidle');
  // Forzar la carga de imágenes diferidas antes de la captura de página completa.
  await p.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(900);
  await p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: full });
}

try {
  const d = await page({ width: 1440, height: 900 }, 'light');
  await shot(d, '#/', '01-inicio');
  check('inicio: nombre en portada', await d.locator('.hero-name').isVisible());
  check('inicio: 3 series publicadas', (await d.locator('.series-card').count()) === 3);
  check('inicio: aviso de contenido sintético', /sintético/.test(await d.locator('#notice').textContent()));
  await shot(d, '#/obra/casa-de-los-espejos', '02-serie');
  check('serie: 4 láminas', (await d.locator('.plate').count()) === 4);
  await d.locator('[data-plate="0"]').click();
  await d.waitForTimeout(700);
  await d.screenshot({ path: path.join(OUT, '03-lamina.png') });
  check('lámina: ficha con catálogo', /LL-F-2025-001/.test(await d.locator('#lightbox').innerText()));
  await d.keyboard.press('ArrowRight');
  check('lámina: navegación con teclado', /Habitación azul/.test(await d.locator('#lightbox h2').innerText()));
  await d.keyboard.press('Escape');
  await shot(d, '#/obra/lo-que-dice-la-sal', '02b-serie-sal');
  check('borrador oculto al público (3 de 4 láminas)', (await d.locator('.plate').count()) === 3);
  await shot(d, '#/escritos', '04-escritos');
  check('escritos: borrador oculto', !(await d.locator('text=Lo que no se dice').count()));
  await d.locator('[data-filter="prosa"]').click();
  check('escritos: filtro por género', (await d.locator('.toc li').count()) === 2);
  await shot(d, '#/escritos/arte-poetica', '05-poema');
  check('poema: epígrafe de Darío', /Rubén Darío/.test(await d.locator('.epigraph').textContent()));
  await shot(d, '#/escritos/sobre-mirar-despacio', '06-prosa');
  await shot(d, '#/sobre', '07-sobre');

  // Atelier: entrar con token, crear un poema, publicarlo y verlo en el sitio.
  await shot(d, `#/atelier?token=${TOKEN}`, '08-atelier');
  check('atelier: token retirado de la URL', !d.url().includes('token='));
  check('atelier: lista de escritos con borrador', (await d.locator('.pill.draft').count()) >= 1);
  await d.locator('[data-act="new"]').click();
  await d.locator('input[name="title"]').fill('Poema escrito desde el atelier');
  await d.locator('textarea[name="body"]').fill('Esto lo escribió\nuna prueba automática.\n\nY sin embargo\nqueda.');
  await d.locator('select[name="status"]').selectOption('published');
  await d.locator('label[data-accent="rosa"]').click();
  await d.waitForTimeout(300);
  await d.screenshot({ path: path.join(OUT, '09-atelier-editor.png'), fullPage: true });
  check('atelier: vista previa en vivo', /sin embargo/.test(await d.locator('#preview').innerText()));
  await d.locator('#at-form button.primary').click();
  await d.waitForTimeout(600);
  check('atelier: guardado con nº de catálogo', /LL-E-\d{4}-\d{3}/.test(await d.locator('#toast').innerText()));
  await d.locator('[data-tab="photos"]').click();
  await d.waitForTimeout(500);
  await d.screenshot({ path: path.join(OUT, '10-atelier-fotos.png'), fullPage: true });
  await d.goto(base + '#/escritos/poema-escrito-desde-el-atelier');
  await d.waitForTimeout(700);
  check('sitio: el poema nuevo es público', /queda\./.test(await d.locator('.stanzas').innerText()));

  // Lámina para imprimir: botón sólo en poemas, PDF de una sola página en A3 y A4.
  await d.goto(base + '#/escritos/arte-poetica');
  await d.waitForTimeout(600);
  check('poema: botón «Lámina para imprimir»', await d.locator('.print-btn').isVisible());
  await d.locator('.print-btn').scrollIntoViewIfNeeded();
  await d.screenshot({ path: path.join(OUT, '17-boton-lamina.png') });
  await d.goto(base + '#/escritos/sobre-mirar-despacio');
  await d.waitForTimeout(500);
  check('prosa: sin botón de lámina', !(await d.locator('.print-btn').count()));
  for (const [slug, size] of [['arte-poetica', 'A3'], ['retrato-con-columna-rota', 'A4']]) {
    const pr = await page({ width: 1280, height: 1000 }, 'light');
    await pr.goto(`${base}print.html?slug=${slug}&size=${size}`);
    await pr.waitForSelector('body[data-ready="1"]');
    await pr.waitForTimeout(400);
    await pr.screenshot({ path: path.join(OUT, `18-lamina-${size}.png`), fullPage: true });
    const fits = await pr.evaluate(() => { const p = document.getElementById('poem'); const b = document.querySelector('.sheet .body'); return p.scrollHeight <= b.clientHeight; });
    check(`lámina ${size}: el poema entra en la hoja`, fits);
    await pr.emulateMedia({ media: 'print' });
    const pdf = await pr.pdf({ path: path.join(OUT, `lamina-${slug}-${size}.pdf`), preferCSSPageSize: true, printBackground: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    check(`lámina ${size}: PDF de una sola página`, pages === 1);
  }

  const n = await page({ width: 1440, height: 900 }, 'dark');
  await shot(n, '#/', '11-inicio-noche');
  await shot(n, '#/escritos/leccion-de-lila', '12-poema-noche');

  const m = await page({ width: 390, height: 844 }, 'light');
  await shot(m, '#/', '13-movil-inicio');
  check('móvil: sin scroll horizontal', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot(m, '#/escritos', '14-movil-escritos');
  await shot(m, '#/escritos/cempasuchil', '15-movil-poema');
  await shot(m, '#/obra/cempasuchil', '16-movil-serie');
  check('móvil (serie): sin scroll horizontal', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
} finally {
  await browser.close();
  server.close();
  await rm(dir, { recursive: true, force: true });
}

for (const [name, ok] of checks) console.log(`${ok ? '✔' : '✖'} ${name}`);
if (errors.length) console.log('\nErrores de consola:\n' + errors.join('\n'));
const failed = checks.filter(([, ok]) => !ok).length + errors.length;
console.log(`\n${checks.length - checks.filter(([, ok]) => !ok).length}/${checks.length} comprobaciones · ${errors.length} errores · capturas en shots/`);
process.exit(failed ? 1 : 0);
