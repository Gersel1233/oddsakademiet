/* Bestil-siden på det nye Spiis.
   Selve bestillingen klarer js/main.js – den samme som altid, så alt lander i admin som før.
   Her lægges kun det nye lag ovenpå:
   - dage og tidspunkter som knapper (de styrer motorens egne lister, som står skjult)
   - kommer man fra forsiden med en ret, vælges dagen, og retten lægges i kurven med det samme
   - topbarens menuknap */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const S = window.SpiisStore || (typeof SpiisStore !== 'undefined' ? SpiisStore : null);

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

  /* ---------- dage som kort (bruges af både mad og tapas) ---------- */
  const idag = S && S.todayISO ? S.todayISO() : '';
  const dagKnapper = (sel, boks) => {
    if (!sel || !boks) return;
    const tegn = () => {
      const opt = [...sel.options];
      if (!opt.length || !opt[0].value) { boks.innerHTML = `<p class="valg-tom">${esc(opt[0] ? opt[0].textContent : 'Henter dagene …')}</p>`; return; }
      boks.innerHTML = opt.map((o) => {
        const iso = o.value, [aa, mm, dd] = iso.split('-').map(Number), d = new Date(aa, mm - 1, dd);
        const ret = (o.textContent.split(' · ')[1] || '').replace(/\.$/, '');
        const navn = iso === idag ? 'I dag' : UGEDAG[d.getDay()];
        const valgt = sel.value === iso;
        return `<button type="button" class="dag-knap${valgt ? ' valgt' : ''}${ret ? '' : ' uden-ret'}" role="radio" aria-checked="${valgt}" data-iso="${iso}"${o.disabled ? ' disabled' : ''}>`
          + `<span class="dk-dag">${navn}</span><b>${dd}. ${MD[mm - 1]}</b>${ret ? `<span class="dk-ret">${esc(ret === 'menukort' ? 'Menukortet' : ret)}</span>` : ''}</button>`;
      }).join('');
      // hold den valgte dag synlig i rækken (uden at flytte siden op eller ned)
      const v = boks.querySelector('.valgt');
      if (v && boks.scrollWidth > boks.clientWidth) {
        const r = v.getBoundingClientRect(), c = boks.getBoundingClientRect();
        if (r.left < c.left || r.right > c.right) boks.scrollLeft += r.left - c.left - 20;
      }
    };
    boks.addEventListener('click', (e) => { const k = e.target.closest('.dag-knap'); if (k && !k.disabled) vaelg(sel, k.dataset.iso); });
    new MutationObserver(tegn).observe(sel, { childList: true, subtree: true, characterData: true });
    sel.addEventListener('change', tegn); tegn();
  };

  /* ---------- tidspunkter som knapper ---------- */
  const tidKnapper = (sel, boks) => {
    if (!sel || !boks) return;
    const tegn = () => {
      const opt = [...sel.options].filter((o) => o.value);
      if (!opt.length) { const o = sel.options[0]; boks.innerHTML = `<p class="valg-tom">${esc(o && o.textContent !== '–' ? o.textContent : 'Vælg først en dag.')}</p>`; return; }
      boks.innerHTML = opt.map((o) => `<button type="button" class="tid-knap${sel.value === o.value ? ' valgt' : ''}" role="radio" aria-checked="${sel.value === o.value}" data-v="${esc(o.value)}"${o.disabled ? ' disabled' : ''}>${esc(o.value)}</button>`).join('');
    };
    boks.addEventListener('click', (e) => { const k = e.target.closest('.tid-knap'); if (k && !k.disabled) { vaelg(sel, k.dataset.v); tegn(); } });
    new MutationObserver(tegn).observe(sel, { childList: true, subtree: true });
    sel.addEventListener('change', tegn); tegn();
  };

  /* ---------- med hjem / spis her som to kort (tapas har en liste i motoren) ---------- */
  const FOTO = { togo: 'ny/assets/v2/togo-boks.webp', spise: 'ny/assets/v2/sal-kvadrat.webp' };
  const IKON = { togo: `<img class="valg-foto" src="${FOTO.togo}" alt="" decoding="async">`, spise: `<img class="valg-foto" src="${FOTO.spise}" alt="" decoding="async">` };
  const FLUEBEN = '<span class="valg-mark" aria-hidden="true"></span>';
  const typeKort = (sel, boks) => {
    if (!sel || !boks) return;
    const tegn = () => {
      boks.innerHTML = [...sel.options].map((o) => {
        const togo = o.value === 'togo', valgt = sel.value === o.value;
        return `<button type="button" class="type-kort${valgt ? ' valgt' : ''}" role="radio" aria-checked="${valgt}" data-v="${o.value}"${o.disabled ? ' disabled' : ''}>${IKON[o.value] || ''}<b>${togo ? 'Med hjem' : 'Spis her'}</b><i>${o.disabled ? 'Ikke muligt denne dag' : (togo ? 'Hent ved disken i Kiffen' : 'Ved bordene i Kiffen')}</i>${FLUEBEN}</button>`;
      }).join('');
    };
    boks.addEventListener('click', (e) => { const k = e.target.closest('.type-kort'); if (k && !k.disabled) { vaelg(sel, k.dataset.v); tegn(); } });
    new MutationObserver(tegn).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true });
    sel.addEventListener('change', tegn); tegn();
  };

  /* ---------- "Bestil fra vores opslag": kun opslag, der faktisk kan bestilles ----------
     Motoren viser alle aktuelle opslag; her på bestil-siden står kun dem med en Bestil-knap,
     og er der ingen, er hele afsnittet væk. */
  const nyGrid = $('#newsGrid'), nySek = $('#nyheder');
  if (nyGrid && nySek) {
    const ryd = () => {
      const alle = [...nyGrid.querySelectorAll('.news')];
      let n = 0;
      alle.forEach((a) => { const kan = !!a.querySelector('[data-news-order]'); a.hidden = !kan; a.classList.remove('news--big'); if (kan && !n++) a.classList.add('news--big'); });
      nySek.classList.toggle('ingen-bestilbare', n === 0);
    };
    new MutationObserver(ryd).observe(nyGrid, { childList: true }); ryd();
  }

  /* toppen: næste dag man kan bestille til, og hvad der er på tavlen */
  const naeste = $('#btnaeste'), dSel = $('#orderDate');
  if (naeste && dSel) {
    const tegnNaeste = () => {
      const o = [...dSel.options].find((x) => x.value && !x.disabled);
      if (!o) { naeste.hidden = true; return; }
      const [dag, ret] = o.textContent.split(' · ');
      const dagTxt = esc(dag.replace(/^I dag – /, '').replace(' d. ', ' '));
      naeste.innerHTML = `<span>${o.value === idag ? 'I dag · ' + dagTxt : 'Næste dag · ' + dagTxt}</span><b>${ret && ret !== 'menukort' ? esc(ret.replace(/\.$/, '')) : 'Vælg frit fra menukortet'}</b>`;
      naeste.hidden = false;
    };
    new MutationObserver(tegnNaeste).observe(dSel, { childList: true }); tegnNaeste();
  }

  /* kurven: motorens sorte boks vises ikke; antal og pris i alt står i stedet på Send-knappen */
  const kurv = $('#basketBar'), sendKnap = $('#orderForm .form__submit');
  if (kurv && sendKnap) {
    const grund = sendKnap.textContent.trim();
    const opd = () => {
      const t = (kurv.querySelector('.basketbar__total') || {}).textContent || '';
      const m = t.match(/(\d+)\s*ret.*?i alt\s*([\d.]+)\s*kr/);
      sendKnap.textContent = (!kurv.hidden && m) ? `${grund} · ${m[2]} kr.` : grund;
    };
    new MutationObserver(opd).observe(kurv, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); opd();
  }

  /* ---------- tak-skærmen: en rigtig kvittering i stedet for én lang sætning ----------
     Lige før motoren sender, gemmes det, kunden har valgt (fra tjek-vinduet og formularen);
     når motoren viser "Tak for din bestilling", tegnes kvitteringen ud fra det. */
  const succ = $('#orderSuccess');
  if (succ && $('#confirmSend')) {
    let gemt = null;
    $('#confirmSend').addEventListener('click', () => {
      const iso = ($('#orderDate') || {}).value, type = (document.querySelector('input[name="orderType"]:checked') || {}).value;
      gemt = {
        iso, tid: ($('#orderTime') || {}).value, type, personer: +(($('#orderPersons') || {}).value || 0),
        navn: (($('#orderName') || {}).value || '').trim(), linjer: ($('#confirmLines') || {}).innerHTML || '',
      };
    }, true);
    const tegnKvit = () => {
      if (succ.hidden || !gemt) return;
      const dag = S && S.formatDate ? S.formatDate(gemt.iso) : gemt.iso;
      const fornavn = gemt.navn.split(/\s+/)[0] || '';
      const hvordan = gemt.type === 'spise' ? `Bord til ${gemt.personer || ''} ${gemt.personer === 1 ? 'person' : 'personer'}`.replace('  ', ' ') : 'Afhentning ved disken';
      let k = succ.querySelector('.kvittering');
      if (!k) { k = document.createElement('div'); k.className = 'kvittering'; succ.prepend(k); }
      const prikker = Array.from({ length: 12 }, (_, i) => `<span style="--v:${i * 30 + (i % 2 ? 12 : 0)}deg;--a:${46 + (i % 3) * 14}px;--s:${i % 3 === 0 ? 9 : 6}px;--d:${(i % 4) * 25}ms"></span>`).join('');
      k.innerHTML = `<div class="kv-maerke" aria-hidden="true"><div class="kv-prikker">${prikker}</div><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29"/><path d="M19 33.5l9 9 17-19"/></svg></div>
        <span class="kv-kicker">Bestilling modtaget</span>
        <h3 class="kv-tak">Tak${fornavn ? ', ' + esc(fornavn) : ''}.</h3>
        <p class="kv-lede">Køkkenet har fået din bestilling, og den står klar til dig.</p>
        <div class="kv-hvornaar"><span>${esc(hvordan)}</span><b>${esc(dag)}</b><b class="kv-kl">kl. ${esc(gemt.tid || '')}</b></div>
        <div class="kv-linjer">${gemt.linjer}</div>
        <div class="kv-info"><p><b>Spiis i Kiffen</b><br>Kongens Enge 42, 2690 Karlslunde</p><a class="kv-rute" href="https://www.google.com/maps/dir/?api=1&amp;destination=Kongens+Enge+42,+2690+Karlslunde" target="_blank" rel="noopener">Rute →</a></div>
        <p class="kv-note">Kan du ikke komme? Ring på <a href="tel:+4593995858">93 99 58 58</a> senest 1 time før.</p>`;
      succ.classList.add('har-kvittering');
      // start animationen forfra hver gang (også ved "Lav en ny bestilling" og en bestilling mere)
      succ.classList.remove('kv-spil'); void succ.offsetWidth; succ.classList.add('kv-spil');
      try { if (navigator.vibrate) navigator.vibrate([18, 40, 26]); } catch (e) { /* ikke alle telefoner */ }
    };
    new MutationObserver(tegnKvit).observe(succ, { attributes: true, attributeFilter: ['hidden'] });
    const igen = $('#orderAgainBtn'); if (igen && !succ.querySelector('.kv-forside')) igen.insertAdjacentHTML('afterend', '<a class="knap kv-forside" href="./">Til forsiden</a>');
  }

  /* ---------- tjek-vinduet før afsendelse: samme rolige stil som kvitteringen ----------
     Motoren skriver dag, måde, navn og besked med emojis; her stilles det op i stedet. */
  const meta = $('#confirmMeta'), pol = $('#confirmPolicy');
  const ren = (t) => String(t || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  if (meta) {
    const omskriv = () => {
      if (meta.dataset.omskrevet === '1') { meta.dataset.omskrevet = ''; return; }
      const d = [...meta.children].map((x) => x.textContent);
      if (!d.length) return;
      const [dag, kl] = ren(d[0]).split(' · kl. ');
      const maade = /takeaway/i.test(d[1] || '') ? 'Afhentning ved disken' : ('Bord til ' + (((d[1] || '').match(/(\d+)\s*person/) || [])[1] || '') + ' ' + (/\b1 person\b/.test(d[1] || '') ? 'person' : 'personer')).replace('  ', ' ');
      const [navn, tlf] = String(d[2] || '').split(' · ').map(ren);
      const besked = d[3] ? ren(d[3]) : '';
      meta.dataset.omskrevet = '1';
      meta.innerHTML = `<div class="cm-hvornaar"><span>${esc(maade)}</span><b>${esc((dag || '').replace(' d. ', ' '))}</b><b class="cm-kl">kl. ${esc(kl || '')}</b></div>
        <dl class="cm-hvem"><div><dt>Navn</dt><dd>${esc(navn || '')}</dd></div><div><dt>Telefon</dt><dd>${esc(tlf || '')}</dd></div>${besked ? `<div class="cm-besked"><dt>Besked</dt><dd>${esc(besked)}</dd></div>` : ''}</dl>`;
    };
    new MutationObserver(omskriv).observe(meta, { childList: true });
  }
  if (pol) {
    const rydPol = () => { const f = pol.firstChild; if (f && f.nodeType === 3 && /^[^\p{L}]/u.test(f.textContent)) f.textContent = f.textContent.replace(/^[^\p{L}]+/u, ''); };
    new MutationObserver(rydPol).observe(pol, { childList: true });
  }
  const tilbage = $('#confirmBack'); if (tilbage) tilbage.textContent = 'Ret noget';
  const sendOk = $('#confirmSend'); if (sendOk) sendOk.textContent = 'Bekræft og send';

  const dato = $('#orderDate');
  dagKnapper(dato, $('#dagvalg'));
  tidKnapper($('#orderTime'), $('#tidvalg'));
  dagKnapper($('#tapasDate'), $('#tapasdagvalg'));
  tidKnapper($('#tapasTime'), $('#tapastidvalg'));
  typeKort($('#tapasType'), $('#tapastypevalg'));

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
