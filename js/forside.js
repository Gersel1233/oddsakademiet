/* ============================================================
   Spiis – den nye forside (index.html)
   Al indhold hentes LIVE gennem SpiisStore (js/store.js) – det samme
   datalag som admin skriver i: dagens ret, menukort, udsolgt,
   åbningstider, nyheder, "Styr dagen"-beskeder og ferie.
   Selve bestillingen sker på bestil.html (den gamle, gennemprøvede
   forside), så ingen regler eller ordrer går tabt.
   ============================================================ */
(() => {
  const S = window.SpiisStore || (typeof SpiisStore !== 'undefined' ? SpiisStore : null);
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MDR = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const DAGE = ['Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag', 'Søndag'];
  const t = (s) => String(s || '').replace(':00', '').replace(':', '.');
  const kr = (n) => Number(n).toLocaleString('da-DK') + ' kr.';
  const roligt = false;
  const BESTIL = document.documentElement.dataset.bestil || 'bestil.html';
  // dag: forudbestilling – bestil-siden vælger selv den dag i datolisten
  const bestilLink = (ret, kat, dag) => {
    const q = [];
    if (dag) q.push('dag=' + encodeURIComponent(dag));
    if (ret || kat) q.push('ret=' + encodeURIComponent(ret || ''), 'kat=' + encodeURIComponent(kat || ''), 'tilfoej=1');
    return `${BESTIL}${q.length ? '?' + q.join('&') : ''}#bestil`;
  };

  /* ---------- intro: bogstaverne falder på plads, når skrifterne er klar ---------- */
  document.querySelectorAll('.hero-ind .lille').forEach((p) => {
    let n = 0;
    [...p.childNodes].forEach((nd) => {
      if (nd.nodeType !== 3) return;
      const f = document.createDocumentFragment();
      nd.textContent.split(/(\s+)/).forEach((w) => {
        if (!w) return;
        if (/^\s+$/.test(w)) { f.append(w); return; }
        const sp = document.createElement('span'); sp.className = 'ordet'; sp.style.setProperty('--n', n++); sp.textContent = w; f.append(sp);
      });
      nd.replaceWith(f);
    });
  });
  document.querySelectorAll('.hero-ind .ord>span').forEach((sp, i) => sp.style.setProperty('--n', i));
  {
    let startet = false;
    const start = () => { if (startet) return; startet = true; requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('klar'))); };
    if (document.fonts && document.fonts.load) {
      Promise.all([document.fonts.load('800 100px "Bricolage Grotesque"', 'spıs'), document.fonts.load('500 20px "Host Grotesk"'), document.fonts.load('400 15px "Tenor Sans"')]).then(start, start);
    } else start();
    setTimeout(start, 2000);
  }

  /* ---------- data fra admin ---------- */
  const idagISO = () => S.todayISO();
  const ugedag = (iso) => S.weekdayIndex(iso);
  const retter = (iso) => S.getSiteDishes(iso).filter((d) => d && d.title);
  const timer = () => S.getHours();
  const menu = () => ((S.getMenu() || {}).categories || []).filter((k) => k && (k.items || []).length);
  const findRet = (navn) => {
    for (const k of menu()) for (const r of k.items) if (String(r.name).trim().toLowerCase() === String(navn).trim().toLowerCase()) return { ...r, kat: k.name };
    return null;
  };
  const dagensPris = (iso) => {
    const l = retter(iso); const p = l.find((d) => d.price != null && d.price !== '');
    if (p) return Number(p.price);
    for (let i = 0; i < 14; i++) { const d = retter(S.addDays(iso, i)).find((x) => x.price != null && x.price !== ''); if (d) return Number(d.price); }
    return null;
  };
  const kanBestilleDag = (iso) => !S.isOrderingClosed(iso) && !(S.getSettings() || {}).ordersPaused;
  const restFor = (iso, titel) => S.getRemainingFor(iso, titel);

  /* ---------- "Åbner i dag kl. 16" i toppen ---------- */
  const tegnStatus = () => {
    const el = $('#aabentnu'); if (!el) return;
    const iso = idagISO(), h = S.hoursFor(iso), nu = new Date();
    const min = (x) => { const [a, b] = String(x || '0:0').split(':').map(Number); return a * 60 + b; };
    const nuMin = nu.getHours() * 60 + nu.getMinutes();
    const naeste = () => {
      for (let i = 1; i <= 14; i++) {
        const d = S.addDays(iso, i), x = S.hoursFor(d);
        if (!x.closed && !S.isInClosure?.(d)) return (i === 1 ? 'i morgen' : DAGE[ugedag(d)].toLowerCase()) + ' kl. ' + t(x.open);
      }
      return '';
    };
    let tekst;
    if (S.isClosureNow()) { const c = S.getClosure(); tekst = `<b>Lukket</b><span class="lang">${c.reopen ? '<i class="skil"> · </i>åbner ' + esc(S.formatDate(c.reopen, true).toLowerCase()) : ''}</span>`; }
    else if (h.closed) tekst = `<b>Lukket i dag</b><span class="lang"><i class="skil"> · </i>åbner ${naeste()}</span>`;
    else if (nuMin < min(h.open)) tekst = `<b>Åbner i dag kl. ${t(h.open)}</b><span class="lang"><i class="skil"> · </i>til ${t(h.close)}</span>`;
    else if (nuMin < min(h.close)) tekst = `<b>Åbent nu</b><span class="lang"><i class="skil"> · </i>til ${t(h.close)}</span>`;
    else tekst = `<b>Lukket for i dag</b><span class="lang"><i class="skil"> · </i>åbner ${naeste()}</span>`;
    el.innerHTML = tekst; el.hidden = false;
  };

  /* ---------- toppen af forsiden: dagens ret + besked fra køkkenet ---------- */
  const tegnIdag = () => {
    const el = $('#idaglinje'), besked = $('#dagbesked'); const iso = idagISO();
    const msg = S.getDayMsg(iso), c = S.getClosure();
    const ferie = S.isClosureNow() ? (c.message || 'Vi holder lukket i en periode.') : '';
    if (besked) {
      const tekst = ferie || msg;
      besked.hidden = !tekst; besked.textContent = tekst || '';
    }
    if (!el) return;
    const l = retter(iso);
    if (!l.length || S.hoursFor(iso).closed || S.isClosureNow()) { el.hidden = true; return; }
    const pris = dagensPris(iso);
    const alleUde = l.every((d) => d.soldout || restFor(iso, d.title) === 0);
    el.href = bestilLink(l.length === 1 ? l[0].title : '', 'dagens');
    el.innerHTML = `<span>I dag</span><b>${l.map((d) => esc(d.title)).join(' eller ')}</b>${alleUde ? '<em>Udsolgt</em>' : pris ? `<em>${kr(pris)}</em>` : ''}`;
    el.hidden = false;
  };

  /* ---------- kortene "Det, folk kommer tilbage efter" ---------- */
  const IMG = document.documentElement.dataset.img || 'ny/assets/v2/';
  const tegnKort = () => {
    const el = $('#kort'); if (!el) return;
    const iso = idagISO(), l = retter(iso), nu = new Date();
    const bestilIdag = l.length && kanBestilleDag(iso) && !S.hoursFor(iso).closed;
    const pris = dagensPris(iso);
    const r = (n) => findRet(n);
    const sb = r('Smash-burger som menu');
    /* bowls er en hel kategori med hver sit navn – kortet viser dem samlet */
    const bk = menu().find((k) => /bowl/i.test(k.name || '') && k.items.length > 1), bi = bk ? bk.items.filter((x) => x && x.name) : [];
    const bpris = bi.map((x) => Number(x.price)).filter((x) => x > 0);
    const L = [
      { navn: l.length ? l.map((d) => String(d.title).replace(/\.+$/, '')).join(' eller ') : 'Dagens ret', kicker: l.length ? 'Dagens ret' : '', dagens: true, tal: `<div class="tal tekst or"><div><span>${DAGE[ugedag(iso)]}</span><b>${nu.getDate()}/${nu.getMonth() + 1}</b><small>${l.length ? 'Ny ret i dag' : 'Se ugens tavle'}</small></div></div>`,
        tekst: l.length ? esc(String(l[0].desc || l[0].description || 'Hjemmelavet fra bunden i dag.').replace(/\.+$/, '') + '.') : 'Ny hjemmelavet ret hver dag. Se ugens tavle.',
        prisTekst: pris ? kr(pris) : '',
        knap: bestilIdag ? `<a class="plus" href="${bestilLink(l.length === 1 ? l[0].title : '', 'dagens')}" aria-label="Bestil dagens ret">+</a>` : '<a class="plus" href="#tavle" aria-label="Se ugens retter">→</a>' },
      { navn: 'Smash-burger', img: 'smash-burger.webp', alt: 'Smash-burger med pommes og dip', tekst: sb ? esc(`Som menu med pommes, dip og sodavand: ${sb.price} kr.`) : '', menu: 'Smash-burger' },
      bi.length && { navn: bk.name, img: 'bowls.webp', alt: 'Bowls fra Spiis', tekst: esc(bi.slice(0, 3).map((x) => x.name).join(', ') + (bi.length > 3 ? ` og ${bi.length - 3} andre` : '')) + '.',
        m: { name: '', kat: bk.name, price: bpris.length ? Math.min(...bpris) : null, soldout: bi.every((x) => x.soldout) } },
      { navn: 'Nachos', img: 'nachos.webp', alt: 'Nachos med kylling, ost, salsa og creme fraiche', tekst: esc((r('Nachos') || {}).desc || ''), menu: 'Nachos' },
      { navn: 'Spiis-brød', img: 'brod.webp', alt: 'Hjemmebagt Spiis-brød', tekst: 'Hjemmebagt.', menu: 'Spiis-brød' },
      { navn: 'Tapas', img: 'tapas-1.webp', alt: 'Tapasplatte', tekst: 'Tapasplatter. Ring eller skriv senest dagen før.', link: 'tapas.html', etiket: 'Se tapas' },
      { navn: 'Sliders', img: 'selskab-2.webp', alt: 'Sliders til et selskab', tekst: 'Til buffet og fest.', link: '#selskab', etiket: 'Til selskaber' },
      { navn: 'Fest i Kiffen', img: 'kiffen-fest.webp', alt: 'Festsalen i Kiffen dækket op til en 60-års fødselsdag', tekst: 'Vi dækker op og laver maden. I holder festen.', link: '#selskab', etiket: 'Book jeres fest' },
    ].filter((k) => k && (!k.menu || r(k.menu)));
    const foer = el._loopW ? (((el.scrollLeft - el._loopW) % el._loopW) + el._loopW) % el._loopW : 0;
    el.innerHTML = L.map((k, i) => {
      const m = k.m || (k.menu ? r(k.menu) : null), ud = m && m.soldout;
      const tal = k.tal || `<div class="tal"><img src="${IMG + k.img}" alt="${esc(k.alt)}" loading="lazy" decoding="async"></div>`;
      let bund;
      if (k.knap) bund = `<b>${k.prisTekst}</b>${k.knap}`;
      else if (k.link) bund = `<span class="ude">${esc(k.etiket)}</span><a class="plus" href="${k.link}" aria-label="${esc(k.etiket)}">→</a>`;
      else if (ud) bund = `<b>${m.price != null ? kr(m.price) : ''}</b><span class="ude">Udsolgt</span>`;
      else bund = `<b>${m.price != null ? kr(m.price) : ''}</b><a class="plus" href="${bestilLink(m.name, m.kat)}" aria-label="Bestil ${esc(k.navn)}">+</a>`;
      return `<article class="${ud ? 'ud' : ''}${k.dagens ? ' dagens-kort' : ''}" data-rev style="--i:${i}">${ud ? '<span class="maerke">Udsolgt i dag</span>' : ''}${tal}${k.kicker ? `<span class="kort-kicker">${esc(k.kicker)}</span>` : ''}<h3>${esc(k.navn)}</h3><p>${k.tekst}</p><div class="bund">${bund}</div></article>`;
    }).join('');
    loopKort(el, foer);
  };

  /* uendelig række: kortene ligger tre gange efter hinanden; når man har swipet forbi den
     sidste, flyttes man usynligt tilbage til samme sted i midterste sæt, så den aldrig slutter */
  const loopKort = (el, foer) => {
    const orig = [...el.children];
    if (orig.length < 3) { el._loopW = 0; return; }
    const kloner = () => orig.map((a) => { const k = a.cloneNode(true); k.classList.add('klon', 'inde'); k.removeAttribute('data-rev'); k.setAttribute('aria-hidden', 'true'); k.querySelectorAll('a,button').forEach((x) => { x.tabIndex = -1; }); return k; });
    el.prepend(...kloner()); el.append(...kloner());
    const maal = () => { el._loopW = orig[0].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left; };
    maal(); el.scrollLeft = el._loopW + (foer || 0);
    if (!el._loopKoer) {
      el._loopKoer = true;
      const ret = () => {
        const w = el._loopW; if (!w) return;
        if (el.scrollLeft < w * 0.5 || el.scrollLeft > w * 1.5) {
          const snap = el.style.scrollSnapType; el.style.scrollSnapType = 'none';
          el.scrollLeft += el.scrollLeft < w * 0.5 ? w : -w;
          el.style.scrollSnapType = snap;
        }
      };
      let t = 0;
      if ('onscrollend' in window) el.addEventListener('scrollend', ret);
      el.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(ret, 160); }, { passive: true });
      addEventListener('resize', () => { const x = el._loopW ? (((el.scrollLeft - el._loopW) % el._loopW) + el._loopW) % el._loopW : 0; maal(); el.scrollLeft = el._loopW + x; });
    }
  };

  /* ---------- ugens tavle ---------- */
  const tegnUge = () => {
    const el = $('#uge'); if (!el) return;
    const iso = idagISO(), mandag = S.addDays(iso, -ugedag(iso)), h = timer();
    const pris = dagensPris(iso), prisEl = $('#tavlepris');
    if (prisEl) { prisEl.hidden = !pris; if (pris) prisEl.innerHTML = `${pris}<small>kr.</small>`; }
    const tavleKnap = $('#tavleknap');
    if (tavleKnap) { const l = retter(iso); tavleKnap.href = bestilLink(l.length === 1 ? l[0].title : '', 'dagens'); }
    el.innerHTML = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      // de næste 7 dage fra i dag (ikke mandag-søndag), så man altid kan forudbestille en uge frem
      const d = S.addDays(iso, i), w = ugedag(d), l = retter(d), dag = S.hoursFor(d) || h[w] || {}, idag = d === iso;
      const lukket = dag.closed || S.isInClosure?.(d);
      const ingen = S.harIngenRet(d);
      const kanBestil = d >= iso && l.length && kanBestilleDag(d) && !lukket;
      const [, m, dd] = d.split('-').map(Number);
      const dato = `<span class="d"><small>${idag ? 'I dag' : DAGE[w].slice(0, 3)}</small><b>${dd}</b><small>${MDR[m - 1]}</small></span>`;
      let tekst;
      const tapas = S.erTapasdag(d) && d >= S.tapasFoersteDato();
      const dmsg = idag ? '' : S.getDayMsg(d);
      if (tapas) tekst = tapasHtml('navn');
      else if (lukket) tekst = '<span class="navn">Lukket</span>';
      else if (l.length) tekst = l.map((x) => {
        const ude = x.soldout || restFor(d, x.title) === 0;
        const knap = kanBestil && !ude
          ? (idag ? `<a class="knap lille" href="${bestilLink(x.title, 'dagens', d)}">Bestil</a>` : `<a class="forud" href="${bestilLink(x.title, 'dagens', d)}">Forudbestil <span aria-hidden="true">→</span></a>`)
          : '';
        const besk = idag && l.length === 1 ? String(x.desc || x.description || '').trim() : '';
        return `<span class="navn">${esc(String(x.title).replace(/\.+$/, ''))}${ude && d >= iso ? ' <em class="ude-tag">Udsolgt</em>' : ''}</span>`
          + (besk ? `<span class="besk">${esc(besk)}</span>` : '') + knap;
      }).join('<i>eller</i>');
      else tekst = `<span class="navn">Ingen dagens ret${ingen ? `. ${esc(S.ingenRetTekst())}` : ''}</span>`;
      if (dmsg) tekst += `<span class="besk">${noteHtml(dmsg)}</span>`;
      return `<div class="dag ${idag ? 'nu' : ''} ${(!l.length || lukket) && !tapas ? 'tom' : ''}">${dato}<div class="t">${tekst}</div></div>`;
    }).join('');
  };

  /* ---------- månedens menu, uge for uge ----------
     Hele planen fra admin → Dagens ret, så siden følger månedssedlen:
     retter køkkenet en ret, retter den sig selv her. Kun uger med retter i
     vises, og en uge forsvinder, når den er forbi. */
  const MAANED = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
  const tapasPris = () => Number((S.getSettings() || {}).tapasPrice) || 199;
  const tapasHtml = (kl) => `<span class="${kl}">Tapas – ${tapasPris()} kr. pr. person</span><a class="forud" href="tapas.html">Bestil senest ${S.tapasRegler().forud <= 1 ? 'dagen før' : S.tapasRegler().forud + ' dage før'} <span aria-hidden="true">→</span></a>`;
  let ugeAaben = null;
  const tegnMaaned = () => {
    const el = $('#maaned'); if (!el) return;
    const iso = idagISO(), start = S.addDays(iso, -ugedag(iso)), sidste = S.addDays(iso, 13);
    const uger = [];
    for (let u = 0; u < 9; u++) {
      const dage = [0, 1, 2, 3, 4].map((i) => S.addDays(start, u * 7 + i));
      if (dage[4] >= iso && dage.some((d) => retter(d).length)) uger.push(dage);
    }
    // én uge alene står allerede i listen ovenover
    el.hidden = uger.length < 2;
    if (el.hidden) { el.innerHTML = ''; return; }
    const alle = uger.flat(), dele = (d) => d.split('-').map(Number);
    const mdr = [...new Set(alle.filter((d) => retter(d).length).map((d) => MAANED[dele(d)[1] - 1]))];
    const tael = {};
    alle.forEach((d) => retter(d).forEach((x) => { if (x.price) tael[x.price] = (tael[x.price] || 0) + 1; }));
    const fast = Number(Object.keys(tael).sort((a, b) => tael[b] - tael[a])[0]) || null;
    const st = S.getSettings() || {};
    if (!ugeAaben) ugeAaben = new Set([uger[0][0]]);
    const bred = matchMedia('(min-width: 901px)').matches;
    const raekke = (d) => {
      const l = retter(d), lukket = S.hoursFor(d).closed || S.isInClosure(d) || S.getBlockedDates().includes(d), forbi = d < iso;
      const msg = S.getDayMsg(d);
      let t, tom = false;
      if (S.erTapasdag(d)) t = forbi || d < S.tapasFoersteDato() ? `<b>Tapas – ${tapasPris()} kr. pr. person</b>` : tapasHtml('mr');
      else if (lukket) { t = '<span>Lukket</span>'; tom = true; }
      else if (l.length) t = l.map((x) => {
        const ude = x.soldout || restFor(d, x.title) === 0;
        const kan = !forbi && d <= sidste && !ude && kanBestilleDag(d);
        return `<span class="mr">${esc(String(x.title).replace(/\.+$/, ''))}${x.price && Number(x.price) !== fast ? ` <strong>${kr(x.price)}</strong>` : ''}${ude && !forbi ? ' <em class="ude-tag">Udsolgt</em>' : ''}</span>`
          + (kan ? `<a class="forud" href="${bestilLink(x.title, 'dagens', d)}">${d === iso ? 'Bestil' : 'Forudbestil'} <span aria-hidden="true">→</span></a>` : '');
      }).join('<i>eller</i>');
      else { t = `<span>Ingen dagens ret${S.harIngenRet(d) ? `. ${esc(S.ingenRetTekst())}` : ''}</span>`; tom = true; }
      return `<li class="${tom ? 'tom' : ''}${forbi ? ' forbi' : ''}${d === iso ? ' nu' : ''}"><small>${DAGE[ugedag(d)]}</small><div>${t}${msg && !forbi ? `<p>${noteHtml(msg)}</p>` : ''}</div></li>`;
    };
    el.innerHTML = `<h3 class="mh">Menu for ${esc(mdr.join(' og '))}.</h3>
      <p class="ml">${fast ? `Dagens ret ${kr(fast)}${/\D$/.test(kr(fast)) ? '' : '.'} ` : ''}To-go plus 10 kr. for emballage. Afhentning kl. ${esc(t(st.orderFrom || '16:00'))}–${esc(t(st.orderToTogo || '19:00'))}, eller spis i caféen. I kan bestille op til 14 dage frem. Vi tager forbehold for ændringer.</p>
      <div class="uger" style="--uger:${Math.min(3, uger.length)}">${uger.map((u) => {
        const a = dele(u[0]), b = dele(u[4]);
        const spand = a[1] === b[1] ? `${a[2]}.–${b[2]}. ${MAANED[b[1] - 1]}` : `${a[2]}. ${MDR[a[1] - 1]} – ${b[2]}. ${MDR[b[1] - 1]}`;
        return `<details class="muge" data-uge="${u[0]}" ${bred || ugeAaben.has(u[0]) ? 'open' : ''}><summary><b>Uge ${S.weekNumber(u[0])}</b><span>${spand}</span></summary><ul>${u.map(raekke).join('')}</ul></details>`;
      }).join('')}</div>`;
    el.querySelectorAll('.muge').forEach((m) => m.addEventListener('toggle', () => { if (m.open) ugeAaben.add(m.dataset.uge); else ugeAaben.delete(m.dataset.uge); }));
  };

  /* ---------- menukort ---------- */
  const katId = (n) => 'kat-' + String(n).toLowerCase().replace(/[^a-z0-9æøå]+/g, '-');
  /* kategoriens egen tekst – mailadresse og telefonnummer bliver til links */
  const noteHtml = (t) => esc(t).replace(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|\b\d{2}(?: ?\d{2}){3}\b/g,
    (m, mail) => (mail ? `<a href="mailto:${m}">${m}</a>` : `<a href="tel:+45${m.replace(/\s/g, '')}" class="note-tlf">${m}</a>`));
  const tegnMenu = () => {
    const el = $('#menukort'), nav = $('#katnav'); if (!el) return;
    const M = menu();
    if (nav) nav.innerHTML = M.map((k) => `<a href="#${katId(k.name)}">${esc(k.name)}</a>`).join('');
    if (!katAaben) katAaben = new Set(M.length ? [M[0].name] : []);
    el.innerHTML = M.map((k) => `<div class="kat${katAaben.has(k.name) ? ' aaben' : ''}" id="${katId(k.name)}" data-kat="${esc(k.name)}"><h3><button type="button" class="kat-knap" aria-expanded="${katAaben.has(k.name)}">${esc(k.name)}<span class="kat-tal">${k.items.length}</span></button></h3><div class="kat-retter"><div>${k.note ? `<p class="kat-note">${noteHtml(k.note)}</p>` : ''}${k.items.map((r) => {
      const harPris = r.price != null && r.price !== '';
      const ud = !!r.soldout;
      const faa = !ud && r.left != null && r.left !== '' ? `<span class="i-kurv">Kun ${Number(r.left)} tilbage</span>` : '';
      return `<div class="ret ${ud ? 'ud' : ''}"><div><b>${esc(r.name)}${faa}</b>${r.desc ? `<i>${esc(r.desc)}</i>` : ''}</div>${ud ? '<span class="ud-tag">Udsolgt</span>' : ''}<em>${harPris ? kr(r.price) : 'Spørg i baren'}</em>${harPris && !ud && !k.kunVis ? `<a class="plus" href="${bestilLink(r.name, k.name)}" aria-label="Bestil ${esc(r.name)}">+</a>` : '<span class="plus-tom"></span>'}</div>`;
    }).join('')}</div></div></div>`).join('');
  };
  let katAaben = null;
  /* telefon: kategorierne i menukortet foldes ud og sammen */
  document.addEventListener('click', (e) => {
    const k = e.target.closest('.kat-knap'); if (!k) return;
    const kat = k.closest('.kat'), navn = kat.dataset.kat, aaben = !kat.classList.contains('aaben');
    kat.classList.toggle('aaben', aaben); k.setAttribute('aria-expanded', aaben);
    if (aaben) katAaben.add(navn); else katAaben.delete(navn);
    if (aaben && kat.getBoundingClientRect().top < 70) kat.scrollIntoView({ block: 'start' });
  });

  /* ---------- nyheder fra admin ---------- */
  let nytListe = [];
  const tegnNyt = () => {
    const sek = $('#nyt'), liste = $('#nytliste'); if (!sek || !liste) return;
    nytListe = S.getNews().filter((n) => S.newsVisibleNow(n) && (n.image || n.title));
    if (!nytListe.length) { sek.hidden = true; return; }
    const dato = (x) => { if (!x) return ''; const d = new Date(x); return isNaN(d) ? '' : 'Lagt op ' + d.getDate() + '/' + (d.getMonth() + 1); };
    liste.innerHTML = nytListe.map((n, i) => `<div class="nyhed" data-rev style="--i:${i}"><button type="button" class="ram" data-nyhed="${i}" aria-label="Se opslaget ${esc(n.title)}">${n.image ? `<img src="${esc(n.image)}" alt="${esc(n.title)}" loading="lazy" decoding="async">` : ''}</button><span class="dato">${dato(n.createdAt)}</span><h3>${esc(n.title)}</h3>${n.price ? `<span class="pris">${kr(n.price)}</span>` : ''}${n.text ? `<p>${esc(n.text)}</p>` : ''}<div class="nyhed-knapper"><button type="button" class="se" data-nyhed="${i}">Se opslaget</button>${(n.orderable && !(n.orderBy && S.todayISO() > n.orderBy)) ? `<a class="se or" href="${BESTIL}#nyheder">Bestil</a>` : (n.cta ? `<a class="se or" href="${BESTIL}#bestil">Bestil</a>` : '')}</div></div>`).join('');
    sek.hidden = false;
  };
  {
    const dlg = $('#opslag');
    document.addEventListener('click', (e) => {
      const k = e.target.closest('[data-nyhed]'); if (!k || !dlg) return;
      const n = nytListe[+k.dataset.nyhed]; if (!n) return;
      $('#opslagbill').src = n.image || ''; $('#opslagbill').alt = n.title || '';
      $('#opslagbill').hidden = !n.image;
      $('#opslagtitel').textContent = n.title || '';
      $('#opslagtekst').textContent = n.text || '';
      const b = $('#opslagbestil'); if (b) b.hidden = !(n.orderable || n.cta);
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    });
    if (dlg) {
      $('#opslagluk').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    }
  }


  /* ---------- juleplatten: vises kun, mens opslaget "Juleplatte" er aktivt i admin ---------- */
  {
    const linje = $('#jullinje'), dlg = $('#jul');
    const vis = () => {
      if (!linje) return;
      const n = (S.getNews() || []).find((x) => /juleplatte/i.test(x.title || '') && S.newsVisibleNow(x));
      linje.hidden = !n;
      const e = (S.getSettings() || {}).email, mail = $('#julmail');
      if (e && mail) mail.href = `mailto:${e}?subject=${encodeURIComponent('Juleplatte')}&body=${encodeURIComponent('Hej Spiis\n\nVi vil gerne bestille juleplatte\n\nDato:\nAntal personer:\nRis à la mande (antal):\nBrød (antal):\nNavn og telefon:\n')}`;
    };
    S.subscribe(vis); vis();
    if (linje && dlg) {
      const ark = $('#julark');
      // billederne glider ind, når man scroller ned til dem
      const io = ('IntersectionObserver' in window) ? new IntersectionObserver((xs) => xs.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('inde'); io.unobserve(x.target); } }), { root: ark, threshold: 0.18 }) : null;
      let egenHistorik = false;
      const aabn = (medHistorik) => {
        if (dlg.open) return;
        dlg.querySelectorAll('img[data-src]').forEach((i) => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
        dlg.classList.remove('luk');
        if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
        document.documentElement.classList.add('jul-aaben');
        if (ark) { ark.scrollTop = 0; ark.focus({ preventScroll: true }); }
        dlg.querySelectorAll('.jul-billede').forEach((f, i) => { if (i === 0) f.classList.add('inde'); else { f.classList.remove('inde'); if (io) io.observe(f); else f.classList.add('inde'); } });
        // telefonens tilbage-knap / swipe tilbage lukker arket i stedet for at forlade siden
        if (medHistorik) { history.pushState({ jul: 1 }, '', '#juleplatte'); egenHistorik = true; }
      };
      const lukNu = () => {
        if (!dlg.open) return;
        dlg.classList.add('luk');
        const f = () => { dlg.classList.remove('luk'); dlg.close(); document.documentElement.classList.remove('jul-aaben'); };
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) f(); else setTimeout(f, 260);
      };
      const luk = () => { if (egenHistorik && history.state && history.state.jul) { history.back(); } else { lukNu(); if (location.hash === '#juleplatte') history.replaceState(null, '', location.pathname + location.search); } };
      addEventListener('popstate', () => { egenHistorik = false; if (location.hash === '#juleplatte') aabn(false); else lukNu(); });
      linje.addEventListener('click', () => aabn(true));
      $('#julluk').addEventListener('click', luk);
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); luk(); });
      dlg.addEventListener('click', (e) => { if (e.target === dlg) luk(); });
      // et link direkte til spiis.dk/#juleplatte (fx fra Facebook) åbner arket med det samme
      if (location.hash === '#juleplatte') { let n = 0; const t = setInterval(() => { if (!linje.hidden) { clearInterval(t); aabn(false); } else if (++n > 25) clearInterval(t); }, 200); }
    }
  }

  /* ---------- åbningstider ---------- */
  const tegnTider = () => {
    const h = timer(), wd = ugedag(idagISO());
    const fod = $('#fodtider'), tid = $('#tider');
    if (fod) fod.innerHTML = h.map((x, i) => `<li><span>${DAGE[i]}</span><span>${x.closed ? 'Lukket' : t(x.open) + '–' + t(x.close)}</span></li>`).join('');
    if (tid) tid.innerHTML = h.map((x, i) => `<div class="tid ${i === wd ? 'nu' : ''}"><span>${DAGE[i]}</span><span>${x.closed ? 'Lukket' : t(x.open) + ' – ' + t(x.close)}</span></div>`).join('');
  };

  /* ---------- alt tegnes, når de rigtige data er hentet ---------- */
  let tegnet = false;
  /* skal stå FØR første tegning: er data hentet med det samme, tegnes der
     straks, og stod den længere nede, gik resten af siden (Menu-knappen) i stå */
  let io = null;

  /* ---------- tapas på forsiden: pris, dage før, ugedage og tidsrum fra admin ---------- */
  const TDAGE = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
  const tegnTapas = () => {
    if (!$('#tfPris')) return;
    const st = S.getSettings() || {};
    $('#tfPris').textContent = `${Number(st.tapasPrice) || 199} kr.`;
    const r = S.tapasRegler ? S.tapasRegler() : { forud: 1 };
    document.querySelectorAll('[data-tf-forud]').forEach((el) => { el.textContent = r.forud <= 1 ? 'dagen før' : `${r.forud} dage før`; });
    const d = r.dage;
    let dt = 'når vi har åbent';
    if (d && d.length && d.length < 7) { const s = [...d].sort((a, b) => a - b); const sammen = s.every((x, i) => i === 0 || x === s[i - 1] + 1); dt = sammen && s.length > 2 ? `${TDAGE[s[0]]}–${TDAGE[s[s.length - 1]]}` : s.map((x) => TDAGE[x]).join(', ').replace(/, ([^,]*)$/, ' og $1'); }
    else if (d && d.length === 7) dt = 'alle ugens dage';
    $('#tfDage').textContent = dt;
    $('#tfTid').textContent = r.fra && r.til ? `kl. ${r.fra.replace(':', '.')}–${r.til.replace(':', '.')}` : 'i åbningstiden';
    const tlf = String(st.phone || '93 99 58 58').trim();
    document.querySelectorAll('[data-tf-tlf]').forEach((a) => { a.href = 'tel:+45' + tlf.replace(/\s/g, ''); });
    document.querySelectorAll('[data-tf-tlftekst]').forEach((el) => { el.textContent = tlf; });
    const mail = String(st.email || 'spiis.bestilling@gmail.com').trim();
    document.querySelectorAll('[data-tf-mail]').forEach((a) => { a.href = `mailto:${mail}?subject=${encodeURIComponent('Tapas hos Spiis')}&body=${encodeURIComponent('Hej Spiis\n\nVi vil gerne bestille tapas\n\nDato:\nTidspunkt:\nAntal personer:\nNavn og telefon:\n')}`; });
  };
  const tegnAlt = () => {
    try { tegnStatus(); tegnIdag(); tegnKort(); tegnUge(); tegnMaaned(); tegnMenu(); tegnNyt(); tegnTider(); tegnTapas(); } catch (e) { console.error(e); }
    document.documentElement.classList.add('data-klar');
    if (!tegnet) { tegnet = true; startRev(); }
    else markerNye();
  };
  const fejlVisning = () => {
    if (tegnet) return;
    const msg = '<p class="henter">Vi kan ikke hente menuen lige nu. Ring på <a href="tel:+4593995858">93 99 58 58</a>, eller <a href="bestil.html#bestil">prøv bestillingen</a>.</p>';
    ['#uge', '#menukort', '#kort'].forEach((s) => { const el = $(s); if (el) el.innerHTML = msg; });
  };
  if (!S) { fejlVisning(); }
  else {
    S.subscribe(() => { if (S.isCloud() || !S.isCloudConfigured()) tegnAlt(); });
    if (S.isCloud() || !S.isCloudConfigured()) tegnAlt();
    setTimeout(() => { if (!tegnet) { if (S.isCloudDown && S.isCloudDown()) fejlVisning(); } }, 8000);
    setInterval(() => { if (tegnet) tegnStatus(); }, 60000);
  }

  /* ---------- bevægelse: dukker blødt op ved scroll ---------- */
  function marker(el, type, i) {
    if (!el.hasAttribute('data-rev')) el.setAttribute('data-rev', type || '');
    if (!el.style.getPropertyValue('--i')) el.style.setProperty('--i', i % 6);
    if (io) io.observe(el);
  }
  function markerNye() {
    if (!io) return;
    document.querySelectorAll('[data-rev]:not(.inde)').forEach((el) => io.observe(el));
    ['#uge .dag', '.menu .kat', '#tider .tid'].forEach((s) => document.querySelectorAll(s).forEach((el, i) => { if (!el.hasAttribute('data-rev')) marker(el, '', i); }));
  }
  function startRev() {
    if (roligt || !('IntersectionObserver' in window)) return;
    io = new IntersectionObserver((xs) => xs.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('inde'); io.unobserve(x.target); } }), { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    const v = (sel, type) => document.querySelectorAll(sel).forEach((el, i) => marker(el, type, i));
    v('section:not(.hero) h2, section .lede');
    v('#uge .dag'); v('.menu .kat'); v('.anledning li'); v('.rejse li'); v('#tider .tid'); v('.fod-g > div');
    v('.selskab .mosaik > *', 'foto'); v('.kort-boks', 'foto'); v('.om-billede', 'foto');
    document.querySelectorAll('[data-rev]').forEach((el) => io.observe(el));
    document.documentElement.classList.add('rev');
    startBev();
  }
  function startBev() {
    document.querySelectorAll('section:not(.hero) h2').forEach((h) => {
      if (!h.querySelector('span')) h.innerHTML = '<span>' + h.innerHTML + '</span>';
      [...h.children].forEach((c, i) => { if (c.tagName === 'SPAN' && !c.querySelector(':scope > b')) { c.innerHTML = '<b>' + c.innerHTML + '</b>'; c.style.setProperty('--l', i); } });
      h.classList.add('maske');
    });
    // på telefonen kører scroll-effekter, der flytter ting mens man scroller, ikke: de hakker på iPhone og føles tunge
    if (matchMedia('(max-width: 900px), (pointer: coarse)').matches) return;
    const par = [...document.querySelectorAll('[data-par]')], heroInd = $('.hero-ind');
    let koer = false;
    const tegn = () => {
      koer = false; const vh = innerHeight;
      par.forEach((el) => { const r = el.parentElement.getBoundingClientRect(); if (r.bottom < -200 || r.top > vh + 200) return; el.style.translate = '0 ' + ((r.top + r.height / 2 - vh / 2) * parseFloat(el.dataset.par)).toFixed(1) + 'px'; });
      if (heroInd && scrollY < vh) { heroInd.style.translate = '0 ' + (scrollY * 0.25).toFixed(1) + 'px'; heroInd.style.opacity = Math.max(0, 1 - scrollY / (vh * 0.75)).toFixed(3); }
    };
    addEventListener('scroll', () => { if (!koer) { koer = true; requestAnimationFrame(tegn); } }, { passive: true });
    addEventListener('resize', tegn); tegn();
  }

  /* Google: åbningstiderne i de strukturerede data kommer fra admin, så de altid passer */
  const seoTider = () => {
    const el = document.querySelector('script[type="application/ld+json"]'); if (!el) return;
    try {
      const j = JSON.parse(el.textContent), node = (j['@graph'] || []).find((n) => [].concat(n['@type']).includes('Restaurant')); if (!node) return;
      const navne = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      node.openingHoursSpecification = (S.getHours() || []).map((h, i) => (h && !h.closed && h.open && h.close)
        ? { '@type': 'OpeningHoursSpecification', dayOfWeek: 'https://schema.org/' + navne[i], opens: h.open, closes: h.close } : null).filter(Boolean);
      el.textContent = JSON.stringify(j);
    } catch (e) { /* uændret */ }
  };
  S.subscribe(seoTider); seoTider();

  /* selskaber: mailen går til den adresse, køkkenet har sat i admin, med en færdig skabelon */
  const selskabMail = () => { const e = (S.getSettings() || {}).email; if (!e) return; const href = `mailto:${e}?subject=${encodeURIComponent('Selskab hos Spiis')}&body=${encodeURIComponent('Hej Spiis\n\nVi vil gerne holde et selskab hos jer 🎉\n\n')}`; document.querySelectorAll('[data-selskab-mail]').forEach((a) => { a.href = href; }); };
  S.subscribe(selskabMail); selskabMail();

  /* telefon: firkantet Bestil-knap nederst – vises efter forsidebilledet, skjules ved bunden */
  {
    const k = $('#tlfbestil'), top = $('#top'), bund = $('.fod');
    if (k && top && 'IntersectionObserver' in window) {
      let forbi = false, ved = false;
      const saet = () => k.classList.toggle('vis', forbi && !ved);
      new IntersectionObserver(([x]) => { forbi = !x.isIntersecting; saet(); }, { rootMargin: '0px 0px -35% 0px' }).observe(top);
      if (bund) new IntersectionObserver(([x]) => { ved = x.isIntersecting; saet(); }).observe(bund);
    }
  }

  /* ---------- topbar + telefon-menu ---------- */
  const bar = $('#topbar'), hero = $('#top');
  const toner = [...document.querySelectorAll('[data-tone="moerk"]')];
  const links = [...document.querySelectorAll('.links > li:not(.menu-ekstra) > a')].filter((a) => (a.getAttribute('href') || '').startsWith('#'));
  const sfMeta = document.querySelector('meta[name="theme-color"]'); let statusFarve = '';
  const opdater = () => {
    const fast = hero.getBoundingClientRect().bottom < 90;
    bar.classList.toggle('fast', fast);
    // når den lyse topbar er kommet frem, tæller forsidebilledet ikke længere som mørkt (ellers blinker bjælken mørk-lys)
    bar.classList.toggle('moerk', toner.some((el) => { if (fast && el === hero) return false; const r = el.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; }));
    // farven øverst: forsidebilledets egen farve (målt i toppen af billedet), ellers topbarens farve
    const farve = !bar.classList.contains('fast') ? '#533722' : (bar.classList.contains('moerk') ? '#2B1F18' : '#FBF5EC');
    // Safari farver bjælken øverst (og nederst) efter sidens baggrund – den følger det, der står øverst på skærmen
    if (farve !== statusFarve) { statusFarve = farve; document.documentElement.style.backgroundColor = farve; if (sfMeta) sfMeta.setAttribute('content', farve); }
    const midt = innerHeight * 0.45; let aktiv = null;
    links.forEach((a) => { const m = document.querySelector(a.getAttribute('href')); if (m) { const r = m.getBoundingClientRect(); if (r.top <= midt && r.bottom > midt) aktiv = a; } });
    links.forEach((a) => a.classList.toggle('aktiv', a === aktiv));
  };
  let venter = false;
  addEventListener('scroll', () => { if (!venter) { venter = true; requestAnimationFrame(() => { venter = false; opdater(); }); } }, { passive: true });
  addEventListener('resize', opdater); opdater();
  const knap = $('#menuknap');
  document.querySelectorAll('#links > li:not(.menu-ekstra) > a').forEach((a, i) => a.style.setProperty('--n', i));
  const saetMenu = (a) => { bar.classList.toggle('aaben', a); document.documentElement.classList.toggle('menu-aaben', a); knap.setAttribute('aria-expanded', a); knap.textContent = a ? 'Luk' : 'Menu'; document.documentElement.style.overflow = a ? 'hidden' : ''; };
  knap.addEventListener('click', () => saetMenu(!bar.classList.contains('aaben')));
  document.querySelectorAll('#links a').forEach((a) => a.addEventListener('click', () => saetMenu(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('aaben')) saetMenu(false); });
  /* swipe-rækker: en tynd streg viser hvor langt man er */
  ['#kort', '#nytliste'].forEach((sel) => {
    const r = $(sel); if (!r) return;
    const st = document.createElement('div'); st.className = 'swipe-streg'; st.innerHTML = '<i></i>'; r.after(st);
    const opd = () => {
      const lw = r._loopW;
      if (lw) { const x = (((r.scrollLeft - lw) % lw) + lw) % lw, vis = Math.min(1, r.clientWidth / lw); st.style.visibility = ''; st.style.setProperty('--p', Math.min(1, vis + (x / lw) * (1 - vis)).toFixed(4)); return; }
      const max = r.scrollWidth - r.clientWidth, vis = r.clientWidth / Math.max(1, r.scrollWidth); st.style.visibility = max < 4 ? 'hidden' : ''; st.style.setProperty('--p', Math.min(1, vis + (max > 0 ? r.scrollLeft / max : 0) * (1 - vis)).toFixed(4));
    };
    r.addEventListener('scroll', opd, { passive: true }); addEventListener('resize', opd); new MutationObserver(opd).observe(r, { childList: true }); opd();
  });
  document.querySelectorAll('.pil').forEach((k) => k.addEventListener('click', () => { const r = $('#kort'), a = r.querySelector('article'); if (a) r.scrollBy({ left: Number(k.dataset.v) * (a.offsetWidth + 22), behavior: 'smooth' }); }));
})();
