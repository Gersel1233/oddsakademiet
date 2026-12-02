/* Jul på spiis.dk – tænder selv 1. december og slukker selv efter 31. december.
   Diskret: lidt sne og en nissehue på kokkehuen i logoet.
   Test uden for december: spiis.dk/?jul=1 */
(() => {
  const nu = new Date(), dag = nu.getDate();
  const tvang = /[?&]jul=1\b/.test(location.search);
  if (nu.getMonth() !== 11 && !tvang) return;
  document.documentElement.classList.add('juletid'); // ikke 'jul' – det navn bruger juleplatte-arket

  /* nissehue oven på kokkehuen i logoet – kvasten svinger stille */
  const HUE = `<svg class="jul-hue" viewBox="0 0 100 70" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="jhR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E0474E"/><stop offset=".55" stop-color="#B8262E"/><stop offset="1" stop-color="#7E141A"/></linearGradient>
      <linearGradient id="jhH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E6DED4"/></linearGradient>
      <radialGradient id="jhK" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#DCD3C8"/></radialGradient>
    </defs>
    <g class="jh-svaj">
      <path d="M58 14 C74 12 88 20 94 40 C90 37 85 37 82 41 C80 33 74 26 64 24 Z" fill="url(#jhR)"/>
      <circle class="jh-kvast" cx="93" cy="44" r="7.5" fill="url(#jhK)"/>
    </g>
    <path d="M10 52 C12 30 30 12 56 11 C66 11 70 16 68 26 C66 36 70 44 74 50 Z" fill="url(#jhR)"/>
    <path d="M22 40 C26 28 38 19 52 16" stroke="#F2747A" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".55"/>
    <g fill="url(#jhH)">
      ${Array.from({ length: 21 }, (_, i) => { const t = i / 20, x = (1 - t) ** 2 * 5 + 2 * (1 - t) * t * 42 + t * t * 80, y = (1 - t) ** 2 * 57 + 2 * (1 - t) * t * 47 + t * t * 53; return `<circle cx="${x.toFixed(1)}" cy="${(y + (i % 2 ? -1.6 : 1.4)).toFixed(1)}" r="${(6.6 + (i % 3) * .5).toFixed(1)}"/>`; }).join('')}
    </g>
    <path d="M6 61 Q42 51 80 57" stroke="#d9cfc3" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>
  </svg>`;
  document.querySelectorAll('.ord').forEach((ord) => {
    if (ord.querySelector('.jul-hue')) return;
    const h = ord.querySelector('.hue'); if (!h) return;
    const id = Math.random().toString(36).slice(2, 7);
    h.insertAdjacentHTML('afterend', HUE.replace(/jh([RHK])\b/g, (m, k) => `jh${k}${id}`));
  });

  /* sne – få, langsomme fnug; slukket ved "reducer bevægelse" og når fanen er skjult */
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'jul-sne'; c.setAttribute('aria-hidden', 'true');
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  let W = 0, H = 0, fnug = [], sidst = 0, koer = true;
  const dpr = Math.min(1.5, devicePixelRatio || 1);
  const ny = (top) => ({ x: Math.random() * W, y: top ? -10 : Math.random() * H, r: .8 + Math.random() * 2.2, v: .25 + Math.random() * .6, f: Math.random() * 6.28, a: .35 + Math.random() * .45 });
  const str = () => {
    W = innerWidth; H = innerHeight;
    c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(70, W / 22));
    while (fnug.length < n) fnug.push(ny(false));
    fnug.length = n;
  };
  /* lyse og mørke flader: på lyse flader er fnuggene lysegrå, ellers kan de ikke ses */
  const RAEKKE = 24; let lys = [];
  const erLys = (el) => {
    for (let e = el; e && e !== document; e = e.parentElement) {
      if (/^(IMG|PICTURE|VIDEO|CANVAS)$/.test(e.tagName) && !e.classList.contains('jul-sne')) return false;
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && /url\(/.test(cs.backgroundImage)) return false;
      const m = cs.backgroundColor.match(/[\d.]+/g);
      if (m && (m[3] === undefined || +m[3] > .5)) return (.299 * m[0] + .587 * m[1] + .114 * m[2]) / 255 > .62;
    }
    return true;
  };
  const maal = () => {
    const ud = [];
    for (let y = RAEKKE / 2; y < H + RAEKKE; y += RAEKKE) {
      const el = document.elementsFromPoint(W / 2, Math.min(H - 1, y)).find((x) => !x.closest('.jul-sne,.topbar,.top,.tlf-bestil,#tlfbestil,.jul-hue'));
      ud.push(el ? erLys(el) : true);
    }
    lys = ud;
  };
  let maaltid = 0, rulTid = -1e9;
  const tegn = (t) => {
    if (!koer) return;
    const dt = Math.min(3, sidst ? (t - sidst) / 16.7 : 1); sidst = t;
    if (t - maaltid > (t - rulTid < 500 ? 90 : 400)) { maaltid = t; maal(); }
    ctx.clearRect(0, 0, W, H);
    for (const graa of [false, true]) {
      ctx.fillStyle = graa ? '#9c8f84' : '#fff';
      for (const s of fnug) {
        const l = !!lys[Math.max(0, Math.floor(s.y / RAEKKE))];
        if (l !== graa) continue;
        ctx.globalAlpha = graa ? Math.min(.75, s.a + .2) : s.a; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
      }
    }
    for (const s of fnug) {
      s.y += s.v * dt; s.f += .012 * dt; s.x += Math.sin(s.f) * .35 * dt;
      if (s.y > H + 6) Object.assign(s, ny(true));
    }
    requestAnimationFrame(tegn);
  };
  addEventListener('scroll', () => { rulTid = performance.now(); }, { passive: true });
  str(); addEventListener('resize', str, { passive: true });
  document.addEventListener('visibilitychange', () => { koer = !document.hidden; if (koer) { sidst = 0; requestAnimationFrame(tegn); } });
  requestAnimationFrame(tegn);
})();
