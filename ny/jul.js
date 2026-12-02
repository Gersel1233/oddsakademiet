/* Jul på spiis.dk – tænder selv 1. december og slukker selv efter 31. december.
   Diskret: lidt sne, en nissehue på logoet og dagens dato som en julekalenderlåge.
   Test uden for december: spiis.dk/?jul=1 */
(() => {
  const nu = new Date(), dag = nu.getDate();
  const tvang = /[?&]jul=1\b/.test(location.search);
  if (nu.getMonth() !== 11 && !tvang) return;
  document.documentElement.classList.add('jul');

  /* julekalenderlågen i toppen */
  const hero = document.querySelector('.hero-ind'), logo = hero && hero.querySelector('.logo');
  if (logo) {
    const d = nu.getMonth() === 11 ? dag : 1;
    const tekst = d < 24 ? `${24 - d} ${24 - d === 1 ? 'dag' : 'dage'} til juleaften` : d === 24 ? 'Glædelig juleaften' : d <= 26 ? 'Glædelig jul' : 'Godt nytår fra Spiis';
    const el = document.createElement('p');
    el.className = 'jul-laage';
    el.innerHTML = `<span class="jl-tal">${d}</span><span class="jl-tekst"><b>december</b>${tekst}</span>`;
    logo.before(el);
  }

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
  const tegn = (t) => {
    if (!koer) return;
    const dt = Math.min(3, sidst ? (t - sidst) / 16.7 : 1); sidst = t;
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff';
    for (const s of fnug) {
      s.y += s.v * dt; s.f += .012 * dt; s.x += Math.sin(s.f) * .35 * dt;
      if (s.y > H + 6) Object.assign(s, ny(true));
      ctx.globalAlpha = s.a; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
    }
    requestAnimationFrame(tegn);
  };
  str(); addEventListener('resize', str, { passive: true });
  document.addEventListener('visibilitychange', () => { koer = !document.hidden; if (koer) { sidst = 0; requestAnimationFrame(tegn); } });
  requestAnimationFrame(tegn);
})();
