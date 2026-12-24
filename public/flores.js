// Campos de narcisos amarillos, por Big Fish. Generador SVG determinista (misma semilla, mismo campo).
// Sirve en el navegador (auto-pinta los elementos [data-flores]) y en Node (la guía los incrusta).

const PETAL = ['#F6D04D', '#F9DC6A', '#F3C534', '#FBE38A'];
const CUP = ['#E9A21A', '#F0B429', '#E39614'];
const STEM = ['#5E8C3A', '#4F7A31', '#6A9A44'];

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Un narciso: tallo, hoja, seis pétalos y la corona (la «trompeta») con borde ondulado.
function daffodil(x, y, size, tilt, r) {
  const p = PETAL[Math.floor(r() * PETAL.length)];
  const c = CUP[Math.floor(r() * CUP.length)];
  const g = STEM[Math.floor(r() * STEM.length)];
  const stem = size * (2.2 + r() * 1.6);
  const lean = (r() - 0.5) * size * 0.9;
  const leaf = r() < 0.7 ? `<path d="M${x} ${y + stem}q${(r() - 0.5) * size * 2} ${-stem * 0.55} ${(r() < 0.5 ? -1 : 1) * size * 0.9} ${-stem * 0.95}" fill="none" stroke="${g}" stroke-width="${(size * 0.22).toFixed(1)}" stroke-linecap="round" opacity=".85"/>` : '';
  const petals = Array.from({ length: 6 }, (_, i) =>
    `<ellipse cx="0" cy="${(-size * 0.62).toFixed(1)}" rx="${(size * 0.34).toFixed(1)}" ry="${(size * 0.62).toFixed(1)}" transform="rotate(${i * 60})"/>`).join('');
  return `<g>${leaf}<path d="M${x} ${y + stem}Q${x + lean * 0.4} ${y + stem * 0.5} ${x + lean} ${y}" fill="none" stroke="${g}" stroke-width="${(size * 0.14).toFixed(1)}" stroke-linecap="round"/>`
    + `<g transform="translate(${(x + lean).toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(0)})"><g fill="${p}">${petals}</g>`
    + `<circle r="${(size * 0.36).toFixed(1)}" fill="${c}"/><circle r="${(size * 0.36).toFixed(1)}" fill="none" stroke="${p}" stroke-width="${(size * 0.09).toFixed(1)}" stroke-dasharray="${(size * 0.14).toFixed(1)} ${(size * 0.1).toFixed(1)}"/>`
    + `<circle r="${(size * 0.13).toFixed(1)}" fill="#C97A0C"/></g></g>`;
}

// Campo: más chicos y apretados arriba (lejos), más grandes abajo (cerca).
export function field({ width = 1200, height = 220, count = 120, seed = 7, min = 7, max = 20 } = {}) {
  const r = rng(seed);
  const items = Array.from({ length: count }, () => {
    const depth = Math.pow(r(), 0.8);
    return { x: r() * width, y: height * (0.18 + depth * 0.62), size: min + depth * (max - min) * (0.75 + r() * 0.5), tilt: (r() - 0.5) * 50 };
  }).sort((a, b) => a.y - b.y);
  const flowers = items.map((f) => daffodil(f.x, f.y, f.size, f.tilt, r)).join('');
  return `<svg class="flores-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${flowers}</svg>`;
}

// Ramito suelto para esquinas y finales.
export function sprig({ count = 9, seed = 3, size = 16 } = {}) {
  return field({ width: 180, height: 120, count, seed, min: size * 0.6, max: size });
}

if (typeof document !== 'undefined') {
  const paint = (root = document) => root.querySelectorAll('[data-flores]:not([data-pintado])').forEach((el) => {
    const d = el.dataset;
    el.innerHTML = d.flores === 'ramito'
      ? sprig({ count: +d.count || 9, seed: +d.seed || 3, size: +d.size || 16 })
      : field({ width: +d.w || 1200, height: +d.h || 220, count: +d.count || 120, seed: +d.seed || 7, min: +d.min || 7, max: +d.max || 20 });
    el.dataset.pintado = '1';
  });
  paint();
  new MutationObserver(() => paint()).observe(document.documentElement, { childList: true, subtree: true });
}
