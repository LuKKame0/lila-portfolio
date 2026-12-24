// Capturas para la guía de Lila: cada vista que la guía explica, con la interfaz actual.
// Salida: shots/guide/*.png (la guía las convierte a JPEG livianos al compilarse).
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_PATH || 'E:/DESIGNAI/package.json')('playwright');
const OUT = path.join(ROOT, 'shots', 'guide');
await mkdir(OUT, { recursive: true });
const dir = await mkdtemp(path.join(tmpdir(), 'lila-guide-'));
const { server } = await createApp({ dataDir: dir, sitePassword: 'KAHLO', token: 'PIZARNIK' });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const shot = (p, name, opts = {}) => p.screenshot({ path: path.join(OUT, `${name}.png`), ...opts });
const settle = async (p, ms = 900) => { await p.waitForLoadState('networkidle'); await p.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager'))); await p.waitForTimeout(ms); };

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.goto(base);
  await p.waitForSelector('.vault .cell');
  await p.waitForTimeout(700);
  await shot(p, '01-puerta');
  await p.keyboard.type('KAH', { delay: 80 });
  await p.waitForTimeout(500);
  await shot(p, '02-puerta-escribiendo');
  await p.keyboard.type('LO', { delay: 60 });
  await p.waitForSelector('.hero-name', { timeout: 15000 });
  await settle(p);
  await shot(p, '03-inicio');
  await p.goto(base + '#/obra/casa-de-los-espejos'); await settle(p);
  await shot(p, '04-serie');
  await p.locator('[data-plate="0"]').click(); await p.waitForTimeout(800);
  await shot(p, '05-lamina-ficha');
  await p.keyboard.press('Escape');
  await p.goto(base + '#/escritos'); await settle(p);
  await shot(p, '06-escritos');
  await p.goto(base + '#/escritos/arte-poetica'); await settle(p);
  await shot(p, '07-poema');
  await p.locator('.print-btn').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await shot(p, '08-boton-lamina');
  const pr = await ctx.newPage();
  await pr.goto(base + 'print.html?slug=arte-poetica&size=A4');
  await pr.waitForSelector('body[data-ready="1"]'); await pr.waitForTimeout(500);
  await shot(pr, '09-lamina-imprimir');
  await pr.close();
  await p.goto(base + '#/atelier'); await p.waitForSelector('#at-vault .cell'); await p.waitForTimeout(700);
  await shot(p, '10-atelier-boveda');
  await p.keyboard.type('PIZARNIK', { delay: 60 });
  await p.waitForSelector('.at-list', { timeout: 15000 }); await settle(p, 600);
  await shot(p, '11-atelier-escritos');
  await p.locator('[data-tab="photos"]').click(); await settle(p, 500);
  await shot(p, '12-atelier-fotos');
  await p.locator('.at-main').first().click(); await settle(p, 500);
  await shot(p, '13-editor-foto', { fullPage: true });
  await p.locator('[data-act="back"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-tab="series"]').click(); await settle(p, 500);
  await shot(p, '14-atelier-series');
  await p.locator('[data-tab="writings"]').click(); await settle(p, 500);
  await p.locator('.at-main', { hasText: 'Arte poética' }).click(); await settle(p, 600);
  await shot(p, '15-editor-escrito', { fullPage: true });
  await p.locator('[data-act="back"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-tab="profile"]').click(); await settle(p, 500);
  await p.locator('#at-keys').scrollIntoViewIfNeeded();
  await p.locator('#at-keys').screenshot({ path: path.join(OUT, '16-llaves.png') });
  await p.locator('.keys.backup').screenshot({ path: path.join(OUT, '17-copia.png') });
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
  await shot(p, '18-perfil');
  await ctx.close();

  const m = await (await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  await m.goto(base); await m.waitForSelector('.vault .cell'); await m.waitForTimeout(700);
  await shot(m, '19-movil-puerta');
  await m.keyboard.type('KAHLO', { delay: 60 });
  await m.waitForSelector('.hero-name', { timeout: 15000 }); await settle(m);
  await shot(m, '20-movil-inicio');
  await m.goto(base + '#/atelier?token=PIZARNIK'); await m.waitForSelector('.at-list'); await settle(m, 600);
  await shot(m, '21-movil-atelier');
} finally {
  await browser.close();
  server.close();
  await rm(dir, { recursive: true, force: true });
}
console.log('capturas en shots/guide/');
