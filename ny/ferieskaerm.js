/* ============================================================
   FERIESKÆRM  (13/12)
   Mikkel: "en knap i admin der gør at de kan slå juleferie og
   nytårs lukket perioden til … en meget high end skærm, hvis folk
   er inde på hjemmesiden og vil bestille, om at det kan de ikke.
   Men selskaber: mail eller nummer – Callster tager telefonen
   regardless."

   Bygger på den ferie/luk-periode, admin allerede har (S.getClosure).
   - bestil.html: skærmen vises, så snart siden åbner i ferien.
   - forsiden / tapas: klik på "Bestil" i ferien viser skærmen i
     stedet for bestillingssiden – med en knap videre til at
     forudbestille til efter ferien.
   - "Forudbestil" ved en bestemt dag EFTER ferien går direkte til
     bestillingen (1/1-2027). Feriedagene selv er stadig lukket.
   - Er perioden sat med juleknappen (tema: 'jul') – eller ligger den
     hen over jul/nytår – får skærmen jule- og nytårsudgaven.
   - Forhåndsvis uden at lukke noget: ?ferieskaerm=1 (eller =jul).
   ============================================================ */
(function () {
  'use strict';
  const S = window.SpiisStore || (typeof SpiisStore !== 'undefined' ? SpiisStore : null);
  if (!S || !S.getClosure) return;

  const q = new URLSearchParams(location.search);
  const demo = q.get('ferieskaerm');
  const paaBestil = /bestil\.html$/i.test(location.pathname) || /\/bestil\/?$/i.test(location.pathname);
  const EFTER = 'spiis-ferie-efter';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lille = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '');

  function periode() {
    const c = S.getClosure();
    if (demo && !(c.active && c.reopen)) {
      /* forhåndsvisning uden en rigtig periode: vis et eksempel */
      const y = new Date().getMonth() === 0 ? new Date().getFullYear() - 1 : new Date().getFullYear();
      return { active: true, from: `${y}-12-24`, reopen: `${y + 1}-01-02`, message: '', tema: demo === 'ferie' ? '' : 'jul' };
    }
    return c;
  }

  /* jul: sat med juleknappen – eller perioden dækker juleaften/nytår */
  function erJul(c) {
    if (c.tema === 'jul') return true;
    if (c.tema === 'ferie') return false;
    if (!c.reopen) return false;
    const fra = c.from || S.todayISO();
    const y = Number(fra.slice(0, 4));
    const datoer = [`${y}-12-24`, `${y}-12-31`, `${y + 1}-01-01`];
    return datoer.some((d) => d >= fra && d < c.reopen);
  }

  /* kan man allerede nu bestille til efter ferien? Kalenderen går 14 dage frem */
  const kanForud = (c) => !!c.reopen && c.reopen <= S.addDays(S.todayISO(), 13);
  const husk = () => { try { sessionStorage.setItem(EFTER, '1'); } catch (e) { /* privat browsing */ } };
  let maal = ''; /* det link, der blev trykket på */

  const aktiv = () => !!demo || S.isClosureNow();

  /* ---------- udseende ---------- */
  const CSS = `
.fsk{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:max(18px,env(safe-area-inset-top)) 16px max(18px,env(safe-area-inset-bottom));
  background:radial-gradient(120% 80% at 50% 0%,#4a3426 0%,#2b1f18 55%,#160f0b 100%);color:#FBF5EC;overflow-y:auto;-webkit-overflow-scrolling:touch;
  font-family:"Host Grotesk",system-ui,sans-serif;opacity:0;transition:opacity .5s ease}
.fsk.is-aaben{opacity:1}
.fsk canvas{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
.fsk__glod{position:fixed;left:50%;top:-30vh;width:120vh;height:120vh;transform:translateX(-50%);pointer-events:none;
  background:radial-gradient(closest-side,rgba(242,162,106,.22),rgba(242,162,106,0) 70%);filter:blur(8px)}
.fsk__kort{position:relative;width:100%;max-width:560px;margin:auto;padding:clamp(28px,6vw,48px) clamp(22px,5vw,44px) clamp(24px,5vw,36px);
  border:1px solid rgba(242,162,106,.28);background:linear-gradient(180deg,rgba(251,245,236,.06),rgba(251,245,236,.02));
  box-shadow:0 30px 80px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.fsk__kort::before,.fsk__kort::after{content:"";position:absolute;width:22px;height:22px;border:1px solid #F2A26A;opacity:.7}
.fsk__kort::before{top:10px;left:10px;border-right:0;border-bottom:0}
.fsk__kort::after{bottom:10px;right:10px;border-left:0;border-top:0}
.fsk__luk{position:absolute;z-index:5;top:14px;right:14px;width:40px;height:40px;border:1px solid rgba(251,245,236,.25);background:transparent;color:#FBF5EC;
  font:400 22px/1 system-ui;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .2s,border-color .2s}
.fsk__luk:hover,.fsk__luk:focus-visible{background:rgba(251,245,236,.08);border-color:#F2A26A;outline:none}
.fsk__logo{padding-right:52px;display:flex;align-items:center;gap:8px;font:800 26px/1 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.035em}
.fsk__logo svg{width:24px;height:23px;color:#D9662A}
.fsk__kicker{display:flex;align-items:center;gap:12px;margin:26px 0 0;font:400 12px/1.3 "Tenor Sans",serif;letter-spacing:.28em;text-transform:uppercase;color:#F2A26A}
.fsk__kicker::before{content:"";width:34px;height:1px;background:#F2A26A}
.fsk h2{margin:14px 0 0;font:800 clamp(40px,10vw,62px)/.95 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.045em;color:#FBF5EC}
.fsk h2 em{display:block;font-style:normal;color:#F2A26A}
.fsk__periode{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 0}
.fsk__chip{display:inline-flex;align-items:center;gap:8px;padding:9px 13px;border:1px solid rgba(251,245,236,.22);font:500 14px/1.2 "Host Grotesk",system-ui;color:rgba(251,245,236,.92)}
.fsk__chip b{font-weight:600;color:#FBF5EC}
.fsk__chip--ok{border-color:rgba(242,162,106,.6);color:#F2A26A}
.fsk__besked{margin:18px 0 0;font:400 16px/1.55 "Host Grotesk",system-ui;color:rgba(251,245,236,.86);white-space:pre-line}
.fsk__skil{display:flex;align-items:center;gap:12px;margin:24px 0 18px;color:rgba(242,162,106,.75);font-size:12px}
.fsk__skil::before,.fsk__skil::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(242,162,106,.45),transparent)}
.fsk__info{display:grid;gap:12px}
.fsk__linje{display:grid;grid-template-columns:34px 1fr;gap:12px;align-items:start}
.fsk__ikon{width:34px;height:34px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(251,245,236,.22);color:#F2A26A}
.fsk__ikon svg{width:18px;height:18px}
.fsk__linje h3{margin:2px 0 3px;font:600 15px/1.3 "Host Grotesk",system-ui;color:#FBF5EC}
.fsk__linje p{margin:0;font:400 14px/1.5 "Host Grotesk",system-ui;color:rgba(251,245,236,.75)}
.fsk__selskab{margin-top:6px;padding:16px;background:rgba(242,162,106,.1);border:1px solid rgba(242,162,106,.35)}
.fsk__knapper{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.fsk__knap{display:inline-flex;align-items:center;height:52px;padding:0 0 0 20px;background:#F2A26A;color:#2B1F18;text-decoration:none;
  font:400 13px/1 "Tenor Sans",serif;letter-spacing:.16em;text-transform:uppercase;white-space:nowrap;transition:transform .2s,background .2s}
.fsk__knap b{font:800 16px/1 "Bricolage Grotesque",system-ui;letter-spacing:-.01em;text-transform:none;margin-left:8px}
.fsk__knap i{font-style:normal;display:flex;align-items:center;height:100%;margin-left:16px;padding:0 16px;border-left:1px solid rgba(43,31,24,.3);font:800 18px/1 "Bricolage Grotesque",system-ui}
.fsk__knap:hover,.fsk__knap:focus-visible{background:#FBF5EC;outline:none;transform:translateY(-1px)}
.fsk__knap--ghost{background:transparent;color:#FBF5EC;border:1px solid rgba(251,245,236,.4)}
.fsk__knap--ghost i{border-left-color:rgba(251,245,236,.3)}
.fsk__knap--ghost:hover,.fsk__knap--ghost:focus-visible{background:rgba(251,245,236,.1);color:#FBF5EC}
.fsk__bund{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:24px}
.fsk__hilsen{margin:0;font:400 12px/1.4 "Tenor Sans",serif;letter-spacing:.2em;text-transform:uppercase;color:rgba(251,245,236,.6)}
button.fsk__knap{border:0;cursor:pointer;-webkit-appearance:none;appearance:none;border-radius:0}
.fsk [data-ind]{opacity:0;transform:translateY(14px)}
.fsk.is-aaben [data-ind]{animation:fskInd .8s cubic-bezier(.2,.7,.2,1) forwards;animation-delay:calc(var(--i,0) * 90ms + 150ms)}
@keyframes fskInd{to{opacity:1;transform:none}}
html.fsk-laast,html.fsk-laast body{overflow:hidden!important}
@media (prefers-reduced-motion:reduce){.fsk,.fsk [data-ind]{transition:none;animation:none!important;opacity:1;transform:none}}
@media (max-width:420px){.fsk__knap{width:100%;justify-content:space-between}}
`;

  const IKON = {
    hue: '<svg viewBox="6 6.5 36 34.5"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M16.4 30.2v6.2c0 1.6 1.3 2.9 2.9 2.9h9.4c1.6 0 2.9-1.3 2.9-2.9v-6.2" stroke-width="3.4"/><path d="M15.4 31.1c-4.4-.6-7.9-4.3-7.9-8.8 0-4.3 3.1-7.9 7.4-8.7C16.1 10.4 19.7 8.1 24 8.1s7.9 2.3 9.1 5.5c4.3.8 7.4 4.4 7.4 8.7 0 4.5-3.5 8.2-7.9 8.8" stroke-width="3.4"/><path d="M20.6 30.2v3.4M24 30.2v3.4M27.4 30.2v3.4" stroke-width="2.6"/></g></svg>',
    kurv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h18l-2 11H5L3 9z"/><path d="M8 9l4-6 4 6"/><path d="M4 4l16 16"/></svg>',
    tlf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
  };

  let el = null, sidsteFokus = null, stopFx = null;

  function tekster(c, jul) {
    const last = c.reopen ? S.addDays(c.reopen, -1) : '';
    const fra = c.from ? S.formatDate(c.from, false) : '';
    const til = last ? S.formatDate(last, false) : '';
    const aabner = c.reopen ? lille(S.formatDate(c.reopen)) : '';
    return {
      kicker: jul ? 'Jul &amp; nytår i Kiffen' : 'Ferie i Kiffen',
      h: jul ? 'Vi holder juleferie.<em>Tak for i år.</em>' : 'Vi holder ferie.<em>Vi ses snart.</em>',
      lukket: fra && til ? (fra === til ? esc(fra) : `${esc(fra)} – ${esc(til)}`) : (til ? `til og med ${esc(til)}` : ''),
      aabner,
      hilsen: jul ? 'Glædelig jul &amp; godt nytår ✦ Spiis' : 'Hilsen alle os i Spiis',
    };
  }

  function byg() {
    const c = periode();
    const jul = erJul(c);
    const t = tekster(c, jul);
    const set = (S.getSettings && S.getSettings()) || {};
    const tlf = set.phone || '93 99 58 58';
    const mail = set.email || 'spiis.bestilling@gmail.com';
    const tlfLink = 'tel:+45' + tlf.replace(/\D/g, '').slice(-8);
    const emne = jul ? 'Selskab hos Spiis (efter jul og nytår)' : 'Selskab hos Spiis';
    const mailLink = `mailto:${mail}?subject=${encodeURIComponent(emne)}&body=${encodeURIComponent('Hej Spiis\n\nVi vil gerne holde et selskab hos jer.\n\nDato:\nAntal gæster:\n\n')}`;
    let i = 0;
    const ind = () => `data-ind style="--i:${i++}"`;

    el = document.createElement('div');
    el.className = 'fsk';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'fskTitel');
    el.innerHTML = `
      <div class="fsk__glod" aria-hidden="true"></div>
      <canvas aria-hidden="true"></canvas>
      <article class="fsk__kort">
        <button type="button" class="fsk__luk" aria-label="Luk og se hjemmesiden">×</button>
        <div class="fsk__logo" ${ind()}>${IKON.hue}<span>spiis</span></div>
        <p class="fsk__kicker" ${ind()}>${t.kicker}</p>
        <h2 id="fskTitel" ${ind()}>${t.h}</h2>
        <div class="fsk__periode" ${ind()}>
          ${t.lukket ? `<span class="fsk__chip">Lukket <b>${t.lukket}</b></span>` : ''}
          ${t.aabner ? `<span class="fsk__chip fsk__chip--ok">Åbner igen <b>${esc(t.aabner)}</b></span>` : ''}
        </div>
        ${c.message ? `<p class="fsk__besked" ${ind()}>${esc(c.message)}</p>` : ''}
        <div class="fsk__skil" ${ind()} aria-hidden="true">✦</div>
        <div class="fsk__info">
          <div class="fsk__linje" ${ind()}>
            <span class="fsk__ikon" aria-hidden="true">${IKON.kurv}</span>
            ${kanForud(c)
              ? `<div><h3>Køkkenet holder lukket i ferien</h3>
            <p>Men du kan allerede nu forudbestille til ${esc(t.aabner)} og dagene efter.</p>
            <div class="fsk__knapper"><button type="button" class="fsk__knap fsk__efter">Forudbestil<i>→</i></button></div></div>`
              : `<div><h3>Online-bestilling er lukket i ferien</h3>
            <p>Du kan ikke bestille mad på hjemmesiden, mens vi holder lukket${t.aabner ? ` – vi tager imod bestillinger igen ${esc(t.aabner)}` : ''}.</p></div>`}
          </div>
          <div class="fsk__linje fsk__selskab" ${ind()}>
            <span class="fsk__ikon" aria-hidden="true">${IKON.tlf}</span>
            <div><h3>Selskab eller catering?</h3>
            <p>Ring til os – telefonen bliver taget hele ferien. Eller skriv dato og antal gæster, så vender vi tilbage.</p>
            <div class="fsk__knapper">
              <a class="fsk__knap" href="${tlfLink}">Ring <b>${esc(tlf)}</b><i>→</i></a>
              <a class="fsk__knap fsk__knap--ghost" href="${esc(mailLink)}">Skriv til os<i>→</i></a>
            </div></div>
          </div>
        </div>
        <div class="fsk__bund" ${ind()}>
          <p class="fsk__hilsen">${t.hilsen}</p>
        </div>
      </article>`;

    if (!document.getElementById('fskCss')) {
      const st = document.createElement('style');
      st.id = 'fskCss';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    document.body.appendChild(el);
    el.querySelector('.fsk__luk').addEventListener('click', () => luk(false));
    el.querySelector('.fsk__efter')?.addEventListener('click', () => luk(true));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') luk(false);
      if (e.key === 'Tab') faelde(e);
    });
    stopFx = effekt(el.querySelector('canvas'), jul);
  }

  /* hold tastaturet inde i skærmen, mens den er åben */
  function faelde(e) {
    const f = [...el.querySelectorAll('a,button')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const forst = f[0], sidst = f[f.length - 1];
    if (e.shiftKey && document.activeElement === forst) { e.preventDefault(); sidst.focus(); }
    else if (!e.shiftKey && document.activeElement === sidst) { e.preventDefault(); forst.focus(); }
  }

  function vis() {
    if (el) return;
    sidsteFokus = document.activeElement;
    byg();
    document.documentElement.classList.add('fsk-laast');
    requestAnimationFrame(() => requestAnimationFrame(() => el && el.classList.add('is-aaben')));
    setTimeout(() => el && el.querySelector('.fsk__luk').focus({ preventScroll: true }), 60);
  }

  function luk(efter) {
    if (!el) return;
    if (efter) husk();
    const gammel = el;
    el = null;
    gammel.classList.remove('is-aaben');
    document.documentElement.classList.remove('fsk-laast');
    if (stopFx) { stopFx(); stopFx = null; }
    setTimeout(() => gammel.remove(), 450);
    if (sidsteFokus && sidsteFokus.focus) sidsteFokus.focus({ preventScroll: true });
    if (efter && !paaBestil) { location.href = maal || 'bestil.html#bestil'; return; }
    /* lukker man på bestillingssiden uden at ville bestille, sendes
       man til forsiden – der er intet at bestille i ferien */
    if (paaBestil && !efter && !demo) location.href = 'index.html';
  }

  /* fine guldgnister (nytår) og langsomme fnug – stille, ikke støjende */
  function effekt(cv, jul) {
    if (!cv || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return null;
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const str = () => { w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    str();
    window.addEventListener('resize', str);
    const n = Math.round(Math.min(90, (w * h) / 14000));
    const p = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.6 + 0.4,
      vy: Math.random() * 0.35 + 0.12, vx: (Math.random() - 0.5) * 0.15,
      fase: Math.random() * Math.PI * 2, guld: jul ? Math.random() < 0.45 : Math.random() < 0.25,
    }));
    const tegn = (tid) => {
      ctx.clearRect(0, 0, w, h);
      for (const d of p) {
        d.y += d.vy; d.x += d.vx + Math.sin(tid / 1600 + d.fase) * 0.12;
        if (d.y > h + 4) { d.y = -4; d.x = Math.random() * w; }
        const glim = d.guld ? 0.35 + 0.65 * Math.abs(Math.sin(tid / 700 + d.fase)) : 0.55;
        ctx.globalAlpha = glim;
        ctx.fillStyle = d.guld ? '#F2C38A' : '#FBF5EC';
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tegn);
    };
    raf = requestAnimationFrame(tegn);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', str); };
  }

  /* ---------- hvornår vises den ---------- */
  function efterValgt() { try { return sessionStorage.getItem(EFTER) === '1'; } catch (e) { return false; } }

  function tjekBestil() {
    if (!paaBestil || el) return;
    if (demo || (aktiv() && !efterValgt())) vis();
  }

  /* klik på "Bestil" i ferien → skærmen i stedet for bestillingssiden */
  document.addEventListener('click', (e) => {
    if (paaBestil || !aktiv()) return;
    const a = e.target.closest && e.target.closest('a[href*="bestil.html"]');
    if (!a) return;
    /* en bestemt dag efter ferien: lige igennem til bestillingen */
    const dag = new URL(a.href, location.href).searchParams.get('dag');
    if (dag && !demo && !S.isInClosure(dag)) { husk(); return; }
    if (efterValgt() && !demo) return;
    maal = a.href;
    e.preventDefault();
    vis();
  }, true);

  const start = () => {
    tjekBestil();
    if (demo && !paaBestil) vis();
    /* data fra skyen kommer lidt efter – tjek igen, når de er her */
    if (S.subscribe) S.subscribe(tjekBestil);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.SpiisFerieskaerm = { vis, luk };
})();
