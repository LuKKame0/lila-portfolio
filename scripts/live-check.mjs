// Verificación de producción: node scripts/live-check.mjs <url>   (SITE_PASSWORD y ATELIER_PASSWORD por entorno)
import { createRequire } from 'node:module';
const require = createRequire(process.env.PLAYWRIGHT_PATH || 'E:/DESIGNAI/package.json');
const { chromium } = require('playwright');

const base = (process.argv[2] || '').replace(/\/$/, '');
const { SITE_PASSWORD: site, ATELIER_PASSWORD: atelier } = process.env;
if (!base || !site || !atelier) throw new Error('Uso: SITE_PASSWORD=… ATELIER_PASSWORD=… node scripts/live-check.mjs <url>');

const checks = [];
const errors = [];
const check = (n, ok) => checks.push([n, !!ok]);

// Sin cookie: todo cerrado.
for (const p of ['/api/writings', '/app.js', '/media/sal.jpg']) check(`sin acceso: ${p} → 401`, (await fetch(base + p)).status === 401);
check('puerta con 5 casilleros (KAHLO)', /data-length="5"/.test(await (await fetch(base + '/')).text()));
const hdr = (await fetch(base + '/')).headers;
check('noindex en cabeceras', /noindex/.test(hdr.get('x-robots-tag') || ''));

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/401|fonts\.g/.test(m.text()) && errors.push(m.text()));
try {
  await page.goto(base + '/#/escritos/arte-poetica');
  await page.waitForSelector('.vault-input');
  await page.locator('.vault-input').fill('xxxxx');
  await page.waitForSelector('.vault.denied');
  await page.waitForSelector('.vault:not(.denied)');
  check('contraseña incorrecta rechazada', true);
  await page.locator('.vault-input').fill(site);
  await page.waitForSelector('.reading h1', { timeout: 15000 });
  check('contraseña del sitio abre y conserva el enlace profundo', /Arte poética/.test(await page.locator('.reading h1').innerText()));
  check('botón de lámina presente', await page.locator('.print-btn').isVisible());
  await page.goto(base + '/#/obra/cempasuchil');
  await page.waitForSelector('.plate img');
  const loaded = await page.evaluate(async () => { const i = document.querySelector('.plate img'); await i.decode().catch(() => {}); return i.naturalWidth; });
  check('fotos servidas detrás de la puerta', loaded > 0);

  await page.goto(base + '/#/atelier');
  await page.waitForSelector('#at-vault .vault-input');
  check('atelier: 8 casilleros (PIZARNIK)', (await page.locator('#at-vault .cell').count()) === 8);
  await page.locator('.vault-input').fill(site);
  await page.locator('.vault-input').press('Enter');
  await page.waitForSelector('.vault.denied');
  await page.waitForSelector('.vault:not(.denied)');
  check('atelier rechaza la contraseña del sitio', true);
  await page.locator('.vault-input').fill(atelier);
  await page.waitForSelector('.at-list', { timeout: 15000 });
  check('atelier abre con su contraseña', true);

  await page.click('[data-act="new"]');
  await page.fill('input[name="title"]', 'Verificación de producción');
  await page.fill('textarea[name="body"]', 'Borrador de prueba,\nse elimina solo.');
  await page.click('#at-form button.primary');
  await page.waitForSelector('#toast.show');
  check('alta persistida en Blob', /LL-E-/.test(await page.locator('#toast').innerText()));
  await page.click('[data-act="back"]');
  await page.waitForSelector('.at-list');
  // Borra todas las copias de prueba (también restos de corridas interrumpidas).
  page.on('dialog', (d) => d.accept());
  const rows = page.locator('.at-item', { hasText: 'Verificación de producción' });
  while (await rows.count()) {
    const n = await rows.count();
    await rows.first().locator('[data-del]').click();
    await page.waitForFunction((k) => document.querySelectorAll('.at-item').length && [...document.querySelectorAll('.at-item')].filter((x) => x.innerText.includes('Verificación de producción')).length < k, n);
  }
  check('baja persistida (sin rastros de la prueba)', true);
  await page.screenshot({ path: 'shots/prod-atelier.png' });
} finally {
  await browser.close();
}
for (const [n, ok] of checks) console.log(`${ok ? '✔' : '✖'} ${n}`);
if (errors.length) console.log('Errores:\n' + errors.join('\n'));
console.log(`${checks.filter(([, o]) => o).length}/${checks.length} · ${errors.length} errores`);
process.exit(checks.some(([, o]) => !o) || errors.length ? 1 : 0);
