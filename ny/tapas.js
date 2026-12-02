/* Tapas-siden: tapas bestilles ved at ringe. Alt på siden følger admin:
   pris, cava-pris, "Det får I", hvor mange dage før, hvilke ugedage og tidsrummet. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const S = window.SpiisStore || (typeof SpiisStore !== 'undefined' ? SpiisStore : null);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* topbar (samme som bestil-siden) */
  const bar = $('#topbar'), knap = $('#menuknap');
  if (bar) {
    bar.classList.add('fast');
    const saet = (a) => { bar.classList.toggle('aaben', a); knap.setAttribute('aria-expanded', a); knap.textContent = a ? 'Luk' : 'Menu'; document.documentElement.style.overflow = a ? 'hidden' : ''; };
    if (knap) knap.addEventListener('click', () => saet(!bar.classList.contains('aaben')));
    document.querySelectorAll('#links a').forEach((a) => a.addEventListener('click', () => saet(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('aaben')) saet(false); });
  }
  const y = $('#year'); if (y) y.textContent = new Date().getFullYear();

  const DAGE = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
  const dageTekst = (d) => {
    if (!d || !d.length || d.length === 7) return 'Alle ugens dage';
    const s = [...d].sort((a, b) => a - b);
    const sammen = s.every((x, i) => i === 0 || x === s[i - 1] + 1);
    const t = sammen && s.length > 2 ? `${DAGE[s[0]]}–${DAGE[s[s.length - 1]]}` : s.map((x) => DAGE[x]).join(', ').replace(/, ([^,]*)$/, ' og $1');
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const kl = (t) => String(t || '').replace(':', '.');

  const tegn = () => {
    if (!S) return;
    const st = S.getSettings() || {};
    const pris = Number(st.tapasPrice) || 199, cava = Number(st.tapasCavaPrice) || 150;
    $('#tpPris').textContent = `${pris} kr.`;
    $('#tpDuo').textContent = `${2 * pris + cava} kr.`;
    const items = (Array.isArray(st.tapasItems) && st.tapasItems.length) ? st.tapasItems : (S.DEFAULT_TAPAS_ITEMS || []);
    $('#tpListe').innerHTML = items.map((t) => `<li>${esc(t)}</li>`).join('');
    const r = S.tapasRegler ? S.tapasRegler() : { forud: 1 };
    const forud = r.forud <= 1 ? 'dagen før' : `${r.forud} dage før`;
    document.querySelectorAll('[data-tapas-forud]').forEach((el) => { el.textContent = forud; });
    $('#tpDage').textContent = r.dage ? dageTekst(r.dage) : 'Når vi har åbent';
    $('#tpTid').textContent = r.fra && r.til ? `Kl. ${kl(r.fra)}–${kl(r.til)}` : 'I åbningstiden';
    // telefonnummeret fra admin
    const tlf = String(st.phone || '93 99 58 58').trim();
    document.querySelectorAll('[data-tlf]').forEach((a) => { a.href = 'tel:+45' + tlf.replace(/\s/g, ''); });
    document.querySelectorAll('[data-tlf-tekst]').forEach((el) => { el.textContent = tlf; });
  };
  if (S) { S.subscribe(tegn); tegn(); }
})();
