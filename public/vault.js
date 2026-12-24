// Bóveda de acceso. Un casillero por carácter de la contraseña; cada carácter traba un cerrojo.
// vault(root, { length, theme: 'kahlo' | 'pizarnik', label, verse, onSubmit(value) → Promise<bool>, onOpen() })

const THEMES = {
  kahlo: { glyph: '✿', veil: '#1F4E9C', petals: ['#D98C1F', '#C8006E', '#E8A33D', '#9E1B32', '#2E7D5B', '#F2B556'] },
  pizarnik: { glyph: '✶', veil: '#0F0D14' },
};

const NS = 'http://www.w3.org/2000/svg';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduced() ? Math.min(ms, 120) : ms));

function door(theme, n) {
  const p = [];
  const polar = (r, deg) => [r * Math.sin(deg * Math.PI / 180), -r * Math.cos(deg * Math.PI / 180)];
  // Aro exterior y cerrojos: tantos como caracteres.
  p.push(`<circle r="97" fill="var(--rim)" stroke="var(--rim-ink)" stroke-opacity=".35" stroke-width=".6"/>`);
  for (let i = 0; i < n; i++) {
    p.push(`<g class="bolt" data-i="${i}" style="--i:${i}" transform="rotate(${(360 / n) * i})"><rect x="-3.6" y="-99" width="7.2" height="15" rx="1.2"/></g>`);
  }
  p.push(`<circle r="83" fill="var(--door)"/><circle r="83" fill="url(#vg)" opacity=".55"/>`);
  p.push(`<circle r="79" fill="none" stroke="var(--rim)" stroke-opacity=".35" stroke-width=".5"/>`);

  // Ornamento: corona de flores (Kahlo) o constelación (Pizarnik).
  const orn = [];
  if (theme === 'kahlo') {
    const cols = ['var(--a1)', 'var(--a2)', 'var(--a1)', 'var(--a4)'];
    for (let i = 0; i < 20; i++) {
      const a = i * 18;
      const [x, y] = polar(70, a);
      orn.push(`<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${a})">
        <ellipse ry="7" rx="3.3" fill="${cols[i % 4]}"/><ellipse cy="-1.5" ry="3.2" rx="1.4" fill="#FFF3D6" opacity=".55"/></g>`);
      const [lx, ly] = polar(70, a + 9);
      orn.push(`<ellipse transform="translate(${lx.toFixed(2)} ${ly.toFixed(2)}) rotate(${a + 9 + 50})" rx="1.7" ry="4.6" fill="var(--a3)"/>`);
    }
  } else {
    for (let i = 0; i < 28; i++) {
      const [x, y] = polar(66 + (i % 3) * 4.5, i * (360 / 28) + (i % 2) * 4);
      const s = i % 5 === 0 ? 1.6 : .8;
      orn.push(`<circle class="star" style="--i:${i}" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${s}" fill="var(--a1)"/>`);
    }
  }
  p.push(`<g class="orn">${orn.join('')}</g>`);
  p.push(`<circle r="56" fill="var(--door-2)" stroke="var(--rim)" stroke-opacity=".3" stroke-width=".6"/>`);

  // Dial con rueda de bóveda: gira con cada carácter.
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const long = i % 4 === 0;
    const [x1, y1] = polar(long ? 43 : 46, i * 7.5);
    const [x2, y2] = polar(50, i * 7.5);
    return `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="var(--rim)" stroke-opacity="${long ? .8 : .4}" stroke-width="${long ? .9 : .5}"/>`;
  }).join('');
  const spokes = [0, 120, 240].map((a) => {
    const [x, y] = polar(40, a);
    const [cx, cy] = polar(41, a);
    return `<line x1="0" y1="0" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" stroke="var(--rim)" stroke-width="2.2" stroke-linecap="round" opacity=".85"/><circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="3.4" fill="var(--rim)"/>`;
  }).join('');
  const [mx, my] = polar(50, 0);
  p.push(`<g class="dial">${ticks}${spokes}<path d="M ${mx - 2.6} ${my - 6} L ${mx + 2.6} ${my - 6} L ${mx} ${my - 1} Z" fill="var(--glyph)"/></g>`);

  // Centro: flor (Kahlo) o luna creciente (Pizarnik).
  if (theme === 'kahlo') {
    const petals = Array.from({ length: 8 }, (_, i) => `<ellipse transform="rotate(${i * 45}) translate(0 -10)" rx="5.2" ry="9" fill="${i % 2 ? 'var(--a2)' : 'var(--a1)'}"/>`).join('');
    p.push(`<g>${petals}<circle r="6" fill="var(--a4)"/><circle r="2.4" fill="#FFF3D6"/></g>`);
  } else {
    p.push(`<circle r="17" fill="#F4F0FA"/><circle r="15.5" cx="7" cy="-4" fill="var(--door-2)"/>`);
  }

  return `<svg class="door" viewBox="-100 -100 200 200" aria-hidden="true">
    <defs><radialGradient id="vg" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient></defs>
    ${p.join('')}</svg>`;
}

function burst(theme, origin) {
  const parts = [];
  const { x, y } = origin;
  const count = theme === 'kahlo' ? 46 : 36;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    const a = Math.random() * Math.PI * 2;
    const dist = (theme === 'kahlo' ? 260 : 180) + Math.random() * Math.max(innerWidth, innerHeight) * .55;
    el.className = theme === 'kahlo' ? 'petal' : 'mote';
    el.style.cssText = [
      `--x:${x}px`, `--y:${y}px`, `--dx:${Math.cos(a) * dist}px`, `--dy:${Math.sin(a) * dist + (theme === 'kahlo' ? 120 : -60)}px`,
      `--r:${(Math.random() - .5) * 900}deg`, `--s:${theme === 'kahlo' ? 9 + Math.random() * 14 : 2 + Math.random() * 4}px`,
      `--d:${1.3 + Math.random() * 1.1}s`, `--delay:${Math.random() * .25}s`,
      `--c:${THEMES.kahlo.petals[i % THEMES.kahlo.petals.length]}`,
    ].join(';');
    document.body.appendChild(el);
    parts.push(el);
  }
  setTimeout(() => parts.forEach((p) => p.remove()), 3200);
}

export function vault(root, { length, theme = 'kahlo', label = 'Contraseña', verse = '', autocomplete = 'current-password', onSubmit, onOpen }) {
  const n = Math.max(1, Math.min(24, Number(length) || 1));
  const T = THEMES[theme] || THEMES.kahlo;
  root.innerHTML = `
    <div class="vault" data-theme="${theme}">
      <div class="vault-stage"><div class="vault-light"></div><div class="door-wrap">${door(theme, n)}</div></div>
      <label class="vault-label" for="vault-in">${label}</label>
      <div class="cells" style="--n:${n}">
        ${Array.from({ length: n }, (_, i) => `<span class="cell" style="--i:${i}"><span class="g">${T.glyph}</span></span>`).join('')}
        <input class="vault-input" id="vault-in" type="password" maxlength="${n}" autocomplete="${autocomplete}" autocapitalize="characters" spellcheck="false" aria-describedby="vault-msg">
      </div>
      <p class="vault-msg" id="vault-msg" role="alert"></p>
    </div>`;
  const v = root.querySelector('.vault');
  const input = v.querySelector('input');
  const cells = [...v.querySelectorAll('.cell')];
  const bolts = [...v.querySelectorAll('.bolt')];
  const dial = v.querySelector('.dial');
  const msg = v.querySelector('.vault-msg');
  let busy = false;
  let turns = 0;

  function paint() {
    const len = input.value.length;
    cells.forEach((c, i) => {
      c.classList.toggle('filled', i < len);
      c.classList.toggle('is-active', document.activeElement === input && i === Math.min(len, n - 1) && len < n);
    });
    bolts.forEach((b, i) => b.classList.toggle('on', i < len));
  }

  input.addEventListener('input', () => {
    input.value = input.value.replace(/\s+/g, '').slice(0, n);
    turns += 1;
    // La rueda alterna de sentido como un dial de combinación.
    dial.style.transform = `rotate(${(turns % 2 ? 1 : -1) * (input.value.length * (360 / n)) + turns * 7}deg)`;
    msg.textContent = '';
    paint();
    if (input.value.length === n) submit();
  });
  input.addEventListener('focus', paint);
  input.addEventListener('blur', paint);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  v.querySelector('.cells').addEventListener('click', () => input.focus());

  async function submit() {
    if (busy || !input.value) return;
    busy = true;
    input.blur();
    let ok = false;
    try { ok = await onSubmit(input.value); } catch { msg.textContent = 'No se pudo conectar.'; }
    if (!ok) {
      if (!msg.textContent) msg.textContent = 'La combinación no abre esta puerta.';
      v.classList.add('denied');
      await wait(650);
      v.classList.remove('denied');
      input.value = '';
      paint();
      busy = false;
      input.focus();
      return;
    }
    await open();
  }

  async function open() {
    const veil = document.createElement('div');
    veil.className = 'vault-veil';
    const paper = getComputedStyle(document.body).backgroundColor || '#F2EDE4';
    veil.style.setProperty('--veil-c', T.veil);
    veil.style.setProperty('--paper-c', paper);
    if (verse) veil.innerHTML = `<p class="verse">${verse}</p>`;

    v.classList.add('unlocking');
    dial.style.transform = `rotate(${720 + turns * 7}deg)`;
    await wait(700);
    v.classList.add('open');
    const r = v.querySelector('.vault-stage').getBoundingClientRect();
    if (!reduced()) burst(theme, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    await wait(900);
    document.body.appendChild(veil);
    requestAnimationFrame(() => veil.classList.add('on'));
    await wait(verse ? 1500 : 800);
    veil.classList.add('to-paper');
    await wait(650);
    await onOpen?.();
    // Retira el velo: la página nueva aparece desde el papel.
    veil.style.transition = 'opacity .8s ease';
    veil.classList.remove('on');
    setTimeout(() => veil.remove(), 900);
  }

  paint();
  setTimeout(() => input.focus(), 50);
  return { input, open };
}
