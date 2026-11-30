/* Bestil-siden på det nye Spiis.
   Selve bestillingen klarer js/main.js – den samme som altid, så alt lander i admin som før.
   Her lægges kun det nye lag ovenpå:
   - dage og tidspunkter som knapper (de styrer motorens egne lister, som står skjult)
   - kommer man fra forsiden med en ret, vælges dagen, og retten lægges i kurven med det samme
   - topbarens menuknap */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const S = window.SpiisStore;

  /* ---------- topbar ---------- */
  const bar = $('#topbar'), knap = $('#menuknap');
  if (bar) {
    bar.classList.add('fast');
    const saet = (a) => { bar.classList.toggle('aaben', a); knap.setAttribute('aria-expanded', a); knap.textContent = a ? 'Luk' : 'Menu'; document.documentElement.style.overflow = a ? 'hidden' : ''; };
    if (knap) knap.addEventListener('click', () => saet(!bar.classList.contains('aaben')));
    document.querySelectorAll('#links a').forEach((a) => a.addEventListener('click', () => saet(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('aaben')) saet(false); });
  }
  const y = $('#year'); if (y && !y.textContent) y.textContent = new Date().getFullYear();

  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const UGEDAG = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];
  const MD = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const vaelg = (sel, v) => { if (sel.value === v) return; sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); };

  /* ---------- 1. dagene som kort ---------- */
  const dato = $('#orderDate'), dagvalg = $('#dagvalg');
  if (dato && dagvalg) {
    const idag = S && S.todayISO ? S.todayISO() : '';
    const tegn = () => {
      const opt = [...dato.options];
      if (!opt.length || !opt[0].value) { dagvalg.innerHTML = `<p class="valg-tom">${esc(opt[0] ? opt[0].textContent : 'Henter dagene …')}</p>`; return; }
      dagvalg.innerHTML = opt.map((o) => {
        const iso = o.value, [aa, mm, dd] = iso.split('-').map(Number), d = new Date(aa, mm - 1, dd);
        const ret = (o.textContent.split(' · ')[1] || '').replace(/\.$/, '');
        const navn = iso === idag ? 'I dag' : UGEDAG[d.getDay()];
        const valgt = dato.value === iso;
        return `<button type="button" class="dag-knap${valgt ? ' valgt' : ''}" role="radio" aria-checked="${valgt}" data-iso="${iso}"${o.disabled ? ' disabled' : ''}>`
          + `<span class="dk-dag">${navn}</span><b>${dd}. ${MD[mm - 1]}</b><span class="dk-ret">${esc(ret === 'menukort' ? 'Menukortet' : ret)}</span></button>`;
      }).join('');
      // hold den valgte dag synlig i rækken (uden at flytte siden op eller ned)
      const v = dagvalg.querySelector('.valgt');
      if (v && dagvalg.scrollWidth > dagvalg.clientWidth) {
        const r = v.getBoundingClientRect(), c = dagvalg.getBoundingClientRect();
        if (r.left < c.left || r.right > c.right) dagvalg.scrollLeft += r.left - c.left - 20;
      }
    };
    dagvalg.addEventListener('click', (e) => { const b = e.target.closest('.dag-knap'); if (b && !b.disabled) vaelg(dato, b.dataset.iso); });
    new MutationObserver(tegn).observe(dato, { childList: true, subtree: true, characterData: true });
    dato.addEventListener('change', tegn); tegn();
  }

  /* ---------- 4. tidspunkterne som knapper ---------- */
  const tid = $('#orderTime'), tidvalg = $('#tidvalg');
  if (tid && tidvalg) {
    const tegn = () => {
      const opt = [...tid.options].filter((o) => o.value);
      if (!opt.length) { const o = tid.options[0]; tidvalg.innerHTML = `<p class="valg-tom">${esc(o && o.textContent !== '–' ? o.textContent : 'Vælg først en dag.')}</p>`; return; }
      tidvalg.innerHTML = opt.map((o) => `<button type="button" class="tid-knap${tid.value === o.value ? ' valgt' : ''}" role="radio" aria-checked="${tid.value === o.value}" data-v="${esc(o.value)}"${o.disabled ? ' disabled' : ''}>${esc(o.value)}</button>`).join('');
    };
    tidvalg.addEventListener('click', (e) => { const b = e.target.closest('.tid-knap'); if (b && !b.disabled) { vaelg(tid, b.dataset.v); tegn(); } });
    new MutationObserver(tegn).observe(tid, { childList: true, subtree: true });
    tid.addEventListener('change', tegn); tegn();
  }

  /* ---------- kommer fra forsiden: vælg dagen og læg retten i kurven ---------- */
  const q = new URLSearchParams(location.search);
  const dag = q.get('dag'), ret = q.get('ret'), kat = q.get('kat'), tilfoej = q.get('tilfoej') === '1';
  const builder = $('#builder');
  const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
  const samme = (a, b) => String(a || '').trim().toLowerCase().replace(/\.$/, '') === String(b || '').trim().toLowerCase().replace(/\.$/, '');
  const find = () => {
    if (!builder) return null;
    if (kat === 'dagens') {
      const alle = [...builder.querySelectorAll('.builder__dagens')];
      return alle.find((b) => { const s = $('.bitem__info strong', b); return s && (!ret || samme(own(s), ret)); }) || alle[0] || null;
    }
    const c = [...builder.querySelectorAll('details.bcat')].find((d) => samme(d.dataset.cat, kat));
    if (!c) return null;
    return [...c.querySelectorAll('.bitem')].find((b) => { const s = $('.bitem__info strong', b); return s && samme(own(s), ret); }) || null;
  };
  const besked = (t) => {
    let n = $('.kurv-besked');
    if (!n) { n = document.createElement('div'); n.className = 'kurv-besked'; n.setAttribute('role', 'status'); document.body.append(n); }
    n.innerHTML = t; n.classList.remove('vis'); void n.offsetWidth; n.classList.add('vis');
    clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('vis'), 3600);
  };

  if (dato && (dag || (tilfoej && (ret || kat)))) {
    let dagKlar = !dag, lagt = !tilfoej;
    const proev = () => {
      if (!dagKlar) {
        const o = [...dato.options].find((x) => x.value === dag && !x.disabled);
        if (!o) return;
        dagKlar = true; vaelg(dato, dag);
      }
      if (!lagt && dato.value && (!dag || dato.value === dag)) {
        const m = find(); if (!m) return;
        const plus = m.querySelector('[data-step="1"]');
        lagt = true;
        if (plus && !plus.disabled) {
          plus.click();
          const s = m.querySelector('.bitem__info strong');
          const navn = (s ? own(s) : ret || 'Retten').replace(/\.$/, '');
          besked(`<b>${esc(navn)}</b> ligger i kurven <span>Vælg flere retter, eller gå videre til tidspunkt</span>`);
        }
      }
      if (dagKlar && lagt) { mo1.disconnect(); mo2.disconnect(); clearInterval(tik); }
    };
    // motoren tegner både før og efter Spiis' data er hentet; prøv også med jævne mellemrum
    const tik = setInterval(proev, 250);
    const mo1 = new MutationObserver(proev); mo1.observe(dato, { childList: true });
    const mo2 = new MutationObserver(proev); if (builder) mo2.observe(builder, { childList: true });
    proev(); setTimeout(() => { mo1.disconnect(); mo2.disconnect(); clearInterval(tik); }, 12000);
  }
})();
