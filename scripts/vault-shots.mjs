// Capturas de las bóvedas (puerta Kahlo del sitio y puerta Pizarnik del atelier) en cada estado.
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_PATH || 'E:/DESIGNAI/package.json')('playwright');
const OUT = path.join(ROOT, 'shots');
await mkdir(OUT, { recursive: true });
const dir = await mkdtemp(path.join(tmpdir(), 'lila-vault-'));
const { server } = await createApp({ dataDir: dir, sitePassword: 'KAHLO', token: 'PIZARNIK' });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const checks = [];
const errors = [];
const check = (n, ok) => checks.push([n, !!ok]);
const snap = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`) });

try {
  for (const [vp, tag] of [[{ width: 1280, height: 860 }, 'desk'], [{ width: 390, height: 844 }, 'movil']]) {
    const p = await (await browser.newContext({ viewport: vp })).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base);
    await p.waitForSelector('.vault .cell');
    await p.waitForTimeout(600);
    check(`${tag}: puerta del sitio con 5 casilleros`, (await p.locator('.vault .cell').count()) === 5);
    check(`${tag}: 5 cerrojos`, (await p.locator('.vault .bolt').count()) === 5);
    check(`${tag}: sin scroll horizontal`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await snap(p, `v-${tag}-01-kahlo`);
    if (tag === 'movil') continue;
    await p.keyboard.type('KAH', { delay: 90 });
    await p.waitForTimeout(500);
    await snap(p, `v-${tag}-02-kahlo-escribiendo`);
    await p.keyboard.type('XX');
    await p.waitForSelector('.vault.denied');
    await p.waitForTimeout(120);
    await snap(p, `v-${tag}-03-kahlo-negado`);
    await p.waitForTimeout(900);
    check('combinación incorrecta: limpia los casilleros', (await p.locator('.vault-input').inputValue()) === '');
    await p.keyboard.type('kahlo', { delay: 60 });
    await p.waitForTimeout(1250);
    await snap(p, `v-${tag}-04-kahlo-abriendo`);
    await p.waitForSelector('.hero-name', { timeout: 8000 });
    check('kahlo (en minúscula) abre y muestra el sitio', true);

    await p.goto(base + '#/atelier');
    await p.waitForSelector('#at-vault .cell');
    await p.waitForTimeout(600);
    check('atelier: 8 casilleros', (await p.locator('#at-vault .cell').count()) === 8);
    await snap(p, `v-${tag}-05-pizarnik`);
    await p.keyboard.type('PIZAR', { delay: 90 });
    await p.waitForTimeout(500);
    await snap(p, `v-${tag}-06-pizarnik-escribiendo`);
    await p.keyboard.type('NIK');
    await p.waitForTimeout(1300);
    await snap(p, `v-${tag}-07-pizarnik-abriendo`);
    await p.waitForTimeout(1100);
    await snap(p, `v-${tag}-08-pizarnik-verso`);
    await p.waitForSelector('.at-list', { timeout: 8000 });
    check('pizarnik abre el atelier', true);
  }
} finally {
  await browser.close();
  server.close();
  await rm(dir, { recursive: true, force: true });
}
for (const [n, ok] of checks) console.log(`${ok ? '✔' : '✖'} ${n}`);
if (errors.length) console.log('Errores:\n' + errors.join('\n'));
console.log(`${checks.filter(([, o]) => o).length}/${checks.length} · ${errors.length} errores`);
process.exit(checks.some(([, o]) => !o) || errors.length ? 1 : 0);
