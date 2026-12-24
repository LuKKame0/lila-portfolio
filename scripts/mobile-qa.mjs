// QA móvil: recorre sitio y atelier en anchos de teléfono, captura cada vista y detecta
// desbordes horizontales, solapamientos de elementos interactivos y blancos táctiles chicos.
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_PATH || 'E:/DESIGNAI/package.json')('playwright');
const OUT = path.join(ROOT, 'shots', 'mobile');
await mkdir(OUT, { recursive: true });
const dir = await mkdtemp(path.join(tmpdir(), 'lila-mqa-'));
const { server } = await createApp({ dataDir: dir, token: 'PIZARNIK' });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const problems = [];
const errors = [];

// Heurísticas medidas en el DOM real.
async function audit(p, name) {
  const r = await p.evaluate(() => {
    const out = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`scroll horizontal (${document.documentElement.scrollWidth}px > ${vw}px)`);
    const visible = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && b.width > 0 && b.height > 0 && !el.closest('[hidden]'); };
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.name || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 28);
    // Contenido que se sale de la pantalla.
    for (const el of document.querySelectorAll('main *')) {
      if (!visible(el) || el.closest('.vault-stage, .vault-input, .skip, .flores, .ramito, [data-flores]')) continue;
      const b = el.getBoundingClientRect();
      if (b.right > vw + 1 || b.left < -1) { out.push(`fuera de pantalla: <${el.tagName.toLowerCase()} class="${el.className}"> ${Math.round(b.left)}→${Math.round(b.right)}`); break; }
    }
    const targets = [...document.querySelectorAll('main a, main button, main input:not(.vault-input), main select, main textarea, .masthead a, .masthead button')].filter(visible);
    // Si el control está dentro de su <label>, el blanco táctil real es la etiqueta entera.
    const area = (el) => (el.closest('label') || el).getBoundingClientRect();
    // Lo que vive en una barra fija/pegajosa flota sobre el contenido a propósito: no cuenta como solapamiento.
    const floating = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) { const p = getComputedStyle(n).position; if (p === 'sticky' || p === 'fixed') return true; } return false; };
    for (const t of targets) {
      const b = area(t);
      if (b.height < 40 && !t.closest('.toc, .index-list, .colophon, .at-table td:first-child')) out.push(`blanco táctil chico (${Math.round(b.width)}×${Math.round(b.height)}): ${label(t)}`);
    }
    for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
      const a = targets[i].getBoundingClientRect(), b = targets[j].getBoundingClientRect();
      if (targets[i].contains(targets[j]) || targets[j].contains(targets[i])) continue;
      if (floating(targets[i]) !== floating(targets[j])) continue;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 2 && oy > 2) out.push(`solapados: «${label(targets[i])}» y «${label(targets[j])}»`);
    }
    // Grupos que deben ocupar una sola línea.
    for (const sel of ['.at-tabs', '.filters', '.nav']) {
      const g = document.querySelector(sel);
      if (!g || !visible(g)) continue;
      const tops = new Set([...g.children].filter(visible).map((c) => Math.round(c.getBoundingClientRect().top)));
      if (tops.size > 1) out.push(`${sel} ocupa ${tops.size} líneas`);
    }
    return [...new Set(out)];
  });
  for (const x of r) problems.push(`${name}: ${x}`);
  await p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
}

try {
  for (const width of [390, 360]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const go = async (hash, name) => { await p.goto(base + hash); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700); await audit(p, `${width}-${name}`); };
    await go('#/', 'inicio');
    await go('#/obra/cempasuchil', 'serie');
    await go('#/escritos', 'escritos');
    await go('#/escritos/arte-poetica', 'poema');
    await go('#/sobre', 'sobre');
    await go('#/atelier', 'atelier-boveda');
    await go('#/atelier?token=PIZARNIK', 'atelier-escritos');
    for (const tab of ['photos', 'series', 'profile']) {
      await p.locator(`[data-tab="${tab}"]`).click();
      await p.waitForTimeout(500);
      await audit(p, `${width}-atelier-${tab}`);
    }
    await p.locator('[data-tab="writings"]').click();
    await p.waitForTimeout(400);
    await p.locator('.at-title').first().click();
    await p.waitForTimeout(500);
    await audit(p, `${width}-atelier-editor-escrito`);
    await p.locator('[data-tab="photos"]').click();
    await p.waitForTimeout(400);
    await p.locator('.at-title').first().click();
    await p.waitForTimeout(500);
    await audit(p, `${width}-atelier-editor-foto`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
  await rm(dir, { recursive: true, force: true });
}
console.log(problems.length ? problems.join('\n') : 'Sin problemas detectados.');
if (errors.length) console.log('Errores JS:\n' + errors.join('\n'));
console.log(`\n${problems.length} problemas · ${errors.length} errores · capturas en shots/mobile/`);
process.exit(problems.length || errors.length ? 1 : 0);
