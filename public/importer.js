// Importador de escritos: .docx (Google Docs / Word), .txt, .md y .zip (la descarga múltiple de Drive).
// Sin dependencias: el .zip y el .docx se leen con DecompressionStream, nativo del navegador.

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const utf8 = new TextDecoder('utf-8');
const GENERIC = /^(documento sin t[ií]tulo|untitled document|sin t[ií]tulo|documento\d*|doc\d*)$/i;

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Lector mínimo de .zip: directorio central → entradas guardadas (0) o comprimidas (8).
export async function unzip(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('El archivo .zip está dañado o no es un .zip');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = utf8.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + size);
    entries.push({ name, read: () => (method === 8 ? inflate(raw) : Promise.resolve(raw.slice())) });
  }
  return entries;
}

// Un párrafo de Word = un verso; los párrafos vacíos separan estrofas.
export function docxText(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const lines = [];
  for (const par of doc.getElementsByTagNameNS(W, 'p')) {
    let line = '';
    const walk = (node) => {
      for (const ch of node.childNodes) {
        if (ch.namespaceURI === W && ch.localName === 't') line += ch.textContent;
        else if (ch.namespaceURI === W && ch.localName === 'tab') line += ' ';
        else if (ch.namespaceURI === W && (ch.localName === 'br' || ch.localName === 'cr')) line += '\n';
        else if (ch.nodeType === 1 && ch.localName !== 'pPr' && ch.localName !== 'rPr') walk(ch);
      }
    };
    walk(par);
    lines.push(line.replace(/\s+$/g, ''));
  }
  return lines.join('\n');
}

const clean = (s) => s.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const baseName = (name) => name.split('/').pop().replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();

// Convierte el texto de un archivo en uno o varios escritos. Si un documento junta varios
// poemas, se separan con una línea que sea sólo *** o --- y la primera línea es el título.
export function toWritings(text, fileName) {
  const parts = clean(text).split(/\n\s*(?:\*\s*\*\s*\*|-{3,}|_{3,})\s*\n/).map(clean).filter(Boolean);
  return parts.map((part, i) => {
    let lines = part.split('\n');
    let title = parts.length === 1 ? baseName(fileName) : '';
    if (!title || GENERIC.test(title)) title = '';
    // Si el documento empieza con su propio título, no repetirlo en el cuerpo.
    if (!title || lines[0].trim().toLowerCase() === title.toLowerCase()) {
      title = title || lines[0].trim();
      lines = lines.slice(1);
      while (lines.length && !lines[0].trim()) lines.shift();
    }
    const body = lines.join('\n').trim();
    const verses = body.split('\n').filter((l) => l.trim());
    const avg = verses.reduce((a, l) => a + l.length, 0) / Math.max(1, verses.length);
    return {
      title: (title || `Sin título ${i + 1}`).slice(0, 140),
      body,
      kind: avg > 95 ? 'prosa' : 'poema',
      excerpt: verses.slice(0, 2).join(' / ').slice(0, 160),
      source: fileName,
    };
  }).filter((w) => w.body);
}

// ---------- Copia de la obra (.zip sin compresión, abre en cualquier sistema) ----------

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function makeZip(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  for (const { name, data } of files) {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    const n = enc.encode(name);
    const crc = crc32(bytes);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, bytes.length, true); lh.setUint32(22, bytes.length, true); lh.setUint16(26, n.length, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, bytes.length, true); ch.setUint32(24, bytes.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, offset, true);
    parts.push(new Uint8Array(lh.buffer), n, bytes);
    central.push(new Uint8Array(ch.buffer), n);
    offset += 30 + n.length + bytes.length;
  }
  const size = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

// PDF: pdf.js (Mozilla) se carga sólo cuando alguien sube un PDF.
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/';
let pdfjs;
async function pdfPages(bytes) {
  if (!pdfjs) {
    pdfjs = await import(`${PDFJS}pdf.min.mjs`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
  }
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    // Reconstruye versos por coordenada vertical; un salto mayor al interlineado es fin de estrofa.
    const lines = [];
    let cur = null;
    for (const it of items) {
      const y = it.transform[5];
      const h = Math.abs(it.transform[3]) || it.height || 10;
      if (!cur || Math.abs(cur.y - y) > h * 0.5) {
        if (cur) lines.push(cur);
        cur = { y, h, text: '' };
      }
      cur.text += it.str;
      if (it.hasEOL) { lines.push(cur); cur = null; }
    }
    if (cur) lines.push(cur);
    const solid = lines.filter((l) => l.text.trim());
    let text = '';
    solid.forEach((l, i) => {
      if (i) text += solid[i - 1].y - l.y > Math.max(l.h, solid[i - 1].h) * 1.9 ? '\n\n' : '\n';
      text += l.text.replace(/\s+$/, '');
    });
    // Descarta números de página sueltos.
    pages.push(text.replace(/\n\s*\d{1,3}\s*$/, '').trim());
  }
  return pages.filter(Boolean);
}

// Lee los archivos y devuelve los textos por archivo (un PDF puede traer varias páginas).
export async function readFiles(files) {
  const items = [];
  const skipped = [];
  const handle = async (name, getBytes) => {
    const ext = name.toLowerCase().split('.').pop();
    if (name.split('/').pop().startsWith('.') || name.includes('__MACOSX')) return;
    if (ext === 'docx') {
      const doc = (await unzip((await getBytes()).buffer)).find((e) => e.name === 'word/document.xml');
      if (!doc) return skipped.push(name);
      items.push({ name, ext, texts: [docxText(utf8.decode(await doc.read()))] });
    } else if (ext === 'pdf') {
      const pages = await pdfPages(await getBytes());
      if (!pages.length) return skipped.push(`${name} (sin texto: ¿es un escaneo?)`);
      items.push({ name, ext, texts: pages });
    } else if (ext === 'txt' || ext === 'md') {
      items.push({ name, ext, texts: [utf8.decode(await getBytes())] });
    } else if (ext === 'zip') {
      for (const e of await unzip((await getBytes()).buffer)) await handle(e.name, e.read);
    } else {
      skipped.push(name);
    }
  };
  for (const f of files) {
    try { await handle(f.name, async () => new Uint8Array(await f.arrayBuffer())); } catch { skipped.push(f.name); }
  }
  return { items, skipped };
}

// De textos a escritos. perPage: nombres de PDF que se separan en un escrito por página.
export function build(items, perPage = new Set()) {
  return items.flatMap((it, i) => {
    const groups = it.ext === 'pdf' && perPage.has(it.name) ? it.texts.map((t) => [t]) : [it.texts];
    return groups.flatMap((g) => toWritings(g.join('\n\n'), groups.length > 1 ? '' : it.name)).map((w) => ({ ...w, file: it.name, fileIndex: i }));
  });
}
