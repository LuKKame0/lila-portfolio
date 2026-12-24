// Recorrido del importador de escritos con archivos reales: .docx (como los exporta Google Docs),
// un .zip comprimido como la descarga múltiple de Drive, .txt y un PDF de varias páginas.
// También prueba «Cargar el texto desde un archivo» y el cambio de llaves desde Perfil.
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_PATH || 'E:/DESIGNAI/package.json')('playwright');
const OUT = path.join(ROOT, 'shots', 'import');
await mkdir(OUT, { recursive: true });
const dir = await mkdtemp(path.join(tmpdir(), 'lila-imp-'));
const fx = path.join(dir, 'fixtures');
await mkdir(fx);

// --- Fábrica de .zip/.docx (deflate real, como Drive y Word) ---
function zip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const comp = zlib.deflateRawSync(data);
    const n = Buffer.from(name);
    const crc = zlib.crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, comp);
    centrals.push(ch, n);
    offset += lh.length + n.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function docx(paragraphs) {
  const body = paragraphs.map((p) => (p ? `<w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>` : '<w:p/>')).join('');
  return zip({
    '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  });
}

const umbral = docx(['Umbral', '', 'Me quedé en la puerta', 'como quien no sabe', 'si llega o se despide.', '', 'La casa tampoco supo.']);
const tres = docx(['Tres semillas', '', 'Una para la tierra,', 'otra para el pájaro.', '', '***', '', 'Agua quieta', '', 'El río también duda', 'antes de la curva.', '', '***', '', 'Final', '', 'Cerré el cuaderno', 'y siguió escribiendo.']);
await writeFile(path.join(fx, 'Umbral.docx'), umbral);
await writeFile(path.join(fx, 'drive-download-20261201.zip'), zip({
  'Tres semillas.docx': tres,
  'Documento sin título.docx': docx(['Sobremesa', '', 'Quedaron dos tazas', 'y una conversación tibia.']),
  'nota.txt': 'Nota de taller\n\nHoy probé el papel de algodón y el negro se volvió agua.',
}));

const browser = await chromium.launch();
// PDF de 3 páginas, un poema por hoja (como un poemario exportado).
{
  const p = await browser.newPage();
  const page = (t, v) => `<section style="page-break-after:always;font:18px Georgia;padding:60px"><h2>${t}</h2>${v.map((s) => `<p style="margin:0 0 14px">${s.join('<br>')}</p>`).join('')}</section>`;
  await p.setContent(page('Ceniza', [['Lo que ardió', 'también alumbra.'], ['Guardé la ceniza', 'en un frasco de miel.']])
    + page('Mapa', [['Dibujé tu barrio', 'con una sola línea.']]) + page('Sal de mesa', [['Todo lo que llora', 'termina en la cocina.']]));
  await p.pdf({ path: path.join(fx, 'poemario.pdf'), format: 'A5' });
  await p.close();
}

const { server } = await createApp({ dataDir: dir, token: 'PIZARNIK', sitePassword: 'KAHLO' });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const checks = [];
const errors = [];
const check = (n, ok) => checks.push([n, !!ok]);

try {
  // Móvil primero: la vuelta de escritorio termina cambiando las llaves.
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'movil'], [{ width: 1280, height: 900 }, 'desk']]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: tag === 'movil' ? 2 : 1 });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    if (process.env.DEBUG) p.on('response', (r) => r.url().includes('/api/') && console.log('  ·', r.status(), r.url()));
    await p.goto(base);
    await p.waitForSelector('.vault .cell');
    await p.waitForTimeout(600);
    await p.keyboard.type('kahlo', { delay: 50 });
    await p.waitForSelector('.hero-name', { timeout: 15000 });
    await p.goto(base + '#/atelier?token=PIZARNIK');
    await p.waitForSelector('#imp-zone');
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(OUT, `${tag}-01-zona.png`) });
    if (tag === 'movil') {
      check('móvil: sin scroll horizontal en la zona', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await ctx.close();
      continue;
    }
    const before = await p.locator('.at-item').count();
    await p.locator('#imp-file').setInputFiles([path.join(fx, 'Umbral.docx'), path.join(fx, 'drive-download-20261201.zip'), path.join(fx, 'poemario.pdf')]);
    await p.waitForSelector('.imp-preview', { timeout: 20000 });
    await p.waitForTimeout(300);
    const titles = await p.locator('.imp-name').evaluateAll((els) => els.map((e) => e.value));
    check('docx: título desde el nombre de archivo', titles.includes('Umbral'));
    check('zip de Drive: un docx con *** se separa en 3 poemas', ['Tres semillas', 'Agua quieta', 'Final'].every((t) => titles.includes(t)));
    check('«Documento sin título» toma el título de la primera línea', titles.includes('Sobremesa'));
    check('txt dentro del zip (título = nombre del archivo, como en Drive)', titles.includes('nota'));
    check('PDF de 3 páginas: por defecto un escrito', titles.filter((t) => /poemario|Ceniza/i.test(t)).length === 1);
    await p.screenshot({ path: path.join(OUT, 'desk-02-vista-previa.png'), fullPage: true });
    await p.locator('[data-perpage][data-v="1"]').click();
    await p.waitForTimeout(300);
    const t2 = await p.locator('.imp-name').evaluateAll((els) => els.map((e) => e.value));
    check('PDF «uno por página»: Ceniza, Mapa y Sal de mesa', ['Ceniza', 'Mapa', 'Sal de mesa'].every((t) => t2.includes(t)));
    await p.locator('.imp-name').first().fill('Umbral (versión final)');
    await p.locator('[data-imp-toggle]').last().uncheck();
    await p.waitForTimeout(200);
    const n = await p.locator('[data-imp-toggle]:checked').count();
    await p.screenshot({ path: path.join(OUT, 'desk-03-por-pagina.png'), fullPage: true });
    await p.locator('[data-act="imp-confirm"]').first().click();
    await p.waitForSelector('#imp-zone', { timeout: 20000 });
    await p.waitForTimeout(400);
    const after = await p.locator('.at-item').count();
    check(`se importaron ${n} borradores`, after - before === n);
    check('título editado en la vista previa se respeta', await p.locator('.at-title', { hasText: 'Umbral (versión final)' }).count() === 1);
    const ceniza = await p.evaluate(async () => {
      const r = await fetch('/api/writings', { headers: { 'x-atelier-token': 'pizarnik' } });
      return (await r.json()).find((w) => w.title === 'Ceniza');
    });
    check('estrofas del PDF preservadas', ceniza && /alumbra\.\n\nGuardé/.test(ceniza.body) && ceniza.status === 'draft');
    const tresW = await p.evaluate(async () => (await (await fetch('/api/writings', { headers: { 'x-atelier-token': 'pizarnik' } })).json()).find((w) => w.title === 'Tres semillas'));
    check('estrofas del Word preservadas', tresW && tresW.body === 'Una para la tierra,\notra para el pájaro.');

    // Cargar el texto desde un archivo dentro del editor
    await p.locator('[data-act="new"]').click();
    await p.waitForSelector('[data-act="fill-file"]');
    await p.locator('#fill-file').setInputFiles(path.join(fx, 'Umbral.docx'));
    await p.waitForFunction(() => document.querySelector('textarea[name="body"]').value.includes('puerta'));
    check('editor: el Word completa título y texto', (await p.locator('input[name="title"]').inputValue()) === 'Umbral');
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, 'desk-04-editor.png') });

    // Llaves: cambiar ambas desde Perfil
    await p.locator('[data-act="back"]').click();
    await p.locator('[data-tab="profile"]').click();
    await p.waitForSelector('#at-keys');
    // Copia de la obra: .zip legible por cualquier sistema (lo abre Python con zipfile estándar).
    const [download] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.locator('[data-act="backup"]').click()]);
    const zipPath = path.join(dir, 'copia.zip');
    await download.saveAs(zipPath);
    const { execFileSync } = await import('node:child_process');
    const listing = JSON.parse(execFileSync('python', ['-c', `import zipfile,json,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps(z.namelist()))`, zipPath], { encoding: 'utf8' }));
    check('copia: zip íntegro con escritos, fotos, obra.json y LEEME', listing.includes('obra.json') && listing.includes('LEEME.txt')
      && listing.filter((n) => n.startsWith('escritos/')).length >= 15 && listing.filter((n) => n.startsWith('fotos/')).length === 12);
    check('copia: cada escrito como .txt con su título', listing.includes('escritos/Umbral (versión final).txt'));
    await p.locator('#at-keys input[name="site"]').fill('girasol');
    await p.locator('#at-keys input[name="atelier"]').fill('marea alta');
    await p.locator('#at-keys').screenshot({ path: path.join(OUT, 'desk-05-llaves.png') });
    p.once('dialog', (d) => d.accept());
    await p.locator('#at-keys button.primary').click();
    await p.waitForSelector('#toast.show');
    check('llaves cambiadas', /sólo vos/.test(await p.locator('#toast').textContent()));
    check('sigue adentro del Atelier tras el cambio', await p.evaluate(async () => (await fetch('/api/session', { headers: { 'x-atelier-token': 'MAREA ALTA' } })).status === 200));
    check('la llave vieja del Atelier ya no sirve', await p.evaluate(async () => (await fetch('/api/session', { headers: { 'x-atelier-token': 'PIZARNIK' } })).status === 401));
    const fresh = await browser.newPage();
    await fresh.goto(base);
    check('la puerta ahora tiene 7 casilleros (GIRASOL)', (await fresh.locator('.vault .cell').count()) === 7);
    const oldKey = await fetch(base + 'api/gate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"kahlo"}' });
    const newKey = await fetch(base + 'api/gate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"Girasol"}' });
    check('KAHLO ya no abre; GIRASOL sí', oldKey.status === 401 && newKey.status === 200);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
  await rm(dir, { recursive: true, force: true });
}
for (const [n, ok] of checks) console.log(`${ok ? '✔' : '✖'} ${n}`);
if (errors.length) console.log('Errores:\n' + errors.join('\n'));
console.log(`${checks.filter(([, o]) => o).length}/${checks.length} · ${errors.length} errores · capturas en shots/import/`);
process.exit(checks.some(([, o]) => !o) || errors.length ? 1 : 0);
