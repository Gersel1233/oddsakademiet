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

  /* ---------- udseende ----------
     Nyt udtryk 1/1-2027: lyst papir og et rigtigt billede som resten af
     siden. Én besked, én knap, og den første uges retter lige til at
     trykke på. */
  const CSS = `
.fsk{position:fixed;inset:0;z-index:9999;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;outline:none;
  background:#FBF5EC;color:#2B1F18;font:500 16px/1.5 "Host Grotesk",system-ui,sans-serif;opacity:0;transition:opacity .35s ease}
.fsk.is-aaben{opacity:1}
.fsk__foto{display:block;width:100%;height:clamp(190px,31vh,300px);overflow:hidden;background:#F4E7D6}
.fsk__foto img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 33%}
.fsk__luk{position:fixed;z-index:5;top:max(14px,env(safe-area-inset-top));right:14px;width:46px;height:46px;border:0;border-radius:0;background:#FBF5EC;color:#2B1F18;cursor:pointer;
  display:flex;align-items:center;justify-content:center;-webkit-appearance:none;appearance:none;transition:background .2s}
.fsk__luk svg{width:18px;height:18px}
.fsk__luk:hover{background:#F4E7D6}
.fsk__ark{padding:28px max(20px,env(safe-area-inset-right)) max(34px,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left))}
.fsk h2{margin:0;max-width:none;font:800 clamp(40px,11.4vw,60px)/.96 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.045em;color:#2B1F18;text-wrap:balance}
.fsk h2 span{display:block}
.fsk__tekst{margin:16px 0 0;max-width:40ch;font:500 17px/1.5 "Host Grotesk",system-ui;color:#6B5547;white-space:pre-line}
.fsk__knap{display:flex;align-items:center;justify-content:center;width:100%;min-height:58px;margin-top:24px;padding:14px 24px;border:0;border-radius:0;background:#C2561F;color:#FBF5EC;
  font:700 18px/1.2 "Bricolage Grotesque",system-ui;letter-spacing:-.01em;text-align:center;text-decoration:none;cursor:pointer;-webkit-appearance:none;appearance:none;transition:background .2s}
.fsk__knap:hover{background:#2B1F18}
.fsk h3{margin:34px 0 0;padding-bottom:12px;border-bottom:2px solid #2B1F18;font:700 20px/1.2 "Bricolage Grotesque",system-ui;letter-spacing:-.02em;color:#2B1F18}
.fsk__dag{display:grid;grid-template-columns:50px minmax(0,1fr) 20px;gap:14px;align-items:center;min-height:74px;padding:13px 0;border-bottom:1px solid rgba(43,31,24,.16);color:#2B1F18;text-decoration:none}
.fsk__dato{font:500 14px/1.1 "Host Grotesk",system-ui;color:#6B5547}
.fsk__dato b{display:block;margin-top:3px;font:800 28px/1 "Bricolage Grotesque",system-ui;letter-spacing:-.04em;color:#2B1F18}
.fsk__ret{font:700 17px/1.25 "Bricolage Grotesque",system-ui;letter-spacing:-.01em}
.fsk__ret small{display:block;margin-top:4px;font:500 15px/1.35 "Host Grotesk",system-ui;letter-spacing:0;color:#6B5547}
.fsk__dag svg{width:20px;height:20px;color:#C2561F;transition:transform .2s}
@media(hover:hover){.fsk__dag:hover .fsk__ret{color:#C2561F}.fsk__dag:hover svg{transform:translateX(4px)}}
.fsk__selskab{margin:30px 0 0;font:500 16px/1.5 "Host Grotesk",system-ui;color:#6B5547}
.fsk__selskab b{display:block;font:700 18px/1.3 "Bricolage Grotesque",system-ui;letter-spacing:-.01em;color:#2B1F18}
.fsk__links{display:flex;flex-wrap:wrap;gap:0 26px;margin-top:4px}
.fsk__links a{display:inline-flex;align-items:center;min-height:46px;color:#2B1F18;font:700 17px/1.2 "Bricolage Grotesque",system-ui;text-decoration:underline;text-decoration-color:#C2561F;text-decoration-thickness:2px;text-underline-offset:5px}
@media(hover:hover){.fsk__links a:hover{color:#C2561F}}
.fsk a:focus-visible,.fsk button:focus-visible{outline:3px solid #C2561F;outline-offset:3px}
.fsk__knap:focus-visible{outline-color:#2B1F18}
@media(min-width:900px){
 .fsk.is-aaben,.fsk{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
 .fsk__foto{position:sticky;top:0;height:100vh}
 .fsk__foto img{object-position:46% 30%}
 .fsk__ark{align-self:center;width:100%;max-width:620px;padding:64px clamp(40px,5vw,80px)}
 .fsk h2{font-size:clamp(48px,4.6vw,68px)}
 .fsk__luk{top:22px;right:22px}
 .fsk__knap{width:auto;min-width:260px;display:inline-flex}
}
.fsk__ark{transform:translateY(18px);transition:transform .5s cubic-bezier(.2,.7,.2,1)}
.fsk.is-aaben .fsk__ark{transform:none}
html.fsk-laast,html.fsk-laast body{overflow:hidden!important}
@media (prefers-reduced-motion:reduce){.fsk,.fsk__ark,.fsk *{transition:none!important}.fsk__ark{transform:none}}
`;
  const PIL = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M3 10h13M11 5l5 5-5 5"/></svg>';
  const KRYDS = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15"/></svg>';
  /* juleknappens egen standardtekst siger "tak for i år" – overskriften
     dækker den allerede, og efter nytår passer den ikke længere */
  const STANDARD = /^Vi holder jule- og nytårsferie og siger tak for i år/;
  const UGE = ['man', 'tir', 'ons', 'tor', 'fre', 'lør', 'søn'];

  let el = null, sidsteFokus = null;

  /* "mandag d. 4. januar", hvor "d. 4." aldrig deles over to linjer */
  const helDato = (iso) => lille(S.formatDate(iso)).replace(/ d\. /, ' d.\u00a0');

  /* de første dage efter ferien, man kan bestille til */
  function dage(c) {
    return S.getPlan(14).filter((d) => d.open && d.iso >= c.reopen && !S.isInClosure(d.iso) && !S.isOrderingClosed(d.iso)).slice(0, 4);
  }

  function byg() {
    const c = periode();
    const jul = erJul(c);
    const forud = kanForud(c);
    const last = c.reopen ? helDato(S.addDays(c.reopen, -1)) : '';
    const aabner = c.reopen ? helDato(c.reopen) : '';
    const md = S.todayISO().slice(5);
    const hej = !jul ? 'Vi holder ferie.' : (md >= '12-27' || md < '02-01' ? 'Godt nytår.' : 'Glædelig jul.');
    const set = (S.getSettings && S.getSettings()) || {};
    const tlf = set.phone || '93 99 58 58';
    const mail = set.email || 'spiis.bestilling@gmail.com';
    const tlfLink = 'tel:+45' + tlf.replace(/\D/g, '').slice(-8);
    const mailLink = `mailto:${mail}?subject=${encodeURIComponent('Selskab hos Spiis')}&body=${encodeURIComponent('Hej Spiis\n\nVi vil gerne holde et selskab hos jer.\n\nDato:\nAntal gæster:\n\n')}`;
    /* trykkede man på en bestemt ret, skal den følge med videre */
    const valgt = maal ? new URL(maal, location.href).searchParams.get('ret') || '' : '';
    const besked = c.message && !STANDARD.test(c.message) ? c.message : '';
    const liste = forud && !valgt ? dage(c) : [];

    el = document.createElement('div');
    el.className = 'fsk';
    el.tabIndex = -1;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'fskTitel');
    el.innerHTML = `
      <button type="button" class="fsk__luk" aria-label="Luk">${KRYDS}</button>
      <div class="fsk__foto"><img src="ny/assets/v2/par-baren-m.webp" alt="Janni og Martin bag disken i Kiffen" width="1100" height="1370"></div>
      <div class="fsk__ark">
        <h2 id="fskTitel"><span>${hej}</span>${aabner ? `<span>Vi ses ${esc(aabner)}.</span>` : ''}</h2>
        <p class="fsk__tekst">${last ? `Køkkenet holder lukket til og med ${esc(last)}. ` : 'Køkkenet holder lukket lige nu. '}${forud
          ? 'Du kan allerede nu bestille mad til dagene efter.'
          : 'Så længe kan du ikke bestille mad på hjemmesiden.'}</p>
        ${besked ? `<p class="fsk__tekst">${esc(besked)}</p>` : ''}
        ${forud ? `<button type="button" class="fsk__knap fsk__efter">Forudbestil${valgt ? ` ${esc(valgt.replace(/\.$/, ''))}` : ' mad'}</button>` : ''}
        ${liste.length ? `<h3>Eller vælg en dag</h3>${liste.map((d) => {
          const retter = S.getSiteDishes(d.iso).filter((x) => x && x.title && !x.soldout);
          const ret = S.dagensAllSoldOut(d.iso) ? null : retter[0];
          const q2 = ret ? `&ret=${encodeURIComponent(ret.title)}&kat=dagens&tilfoej=1` : '';
          return `<a class="fsk__dag" href="bestil.html?dag=${d.iso}${q2}#bestil">
            <span class="fsk__dato">${UGE[S.weekdayIndex(d.iso)]}<b>${Number(d.iso.slice(8))}</b></span>
            <span class="fsk__ret">${ret ? esc(ret.title.replace(/\.$/, '')) : 'Bestil fra menukortet'}${ret && Number(ret.price) ? `<small>${Number(ret.price)} kr.</small>` : ''}</span>${PIL}</a>`;
        }).join('')}` : ''}
        <div class="fsk__selskab"><b>Selskab eller catering?</b>Telefonen bliver taget hele ferien.
          <div class="fsk__links"><a href="${tlfLink}">Ring ${esc(tlf)}</a><a href="${esc(mailLink)}">Skriv til os</a></div>
        </div>
      </div>`;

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
    /* en dag i listen: husk valget, så bestillingssiden ikke viser skærmen igen */
    el.querySelectorAll('.fsk__dag').forEach((a) => a.addEventListener('click', (e) => {
      husk();
      if (paaBestil && new URL(a.href).search === location.search) { e.preventDefault(); luk(true); }
    }));
  }

  /* hold tastaturet inde i skærmen, mens den er åben */
  function faelde(e) {
    const f = [...el.querySelectorAll('a,button')].filter((x) => x.getClientRects().length);
    if (!f.length) return;
    const forst = f[0], sidst = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === forst || document.activeElement === el)) { e.preventDefault(); sidst.focus(); }
    else if (!e.shiftKey && document.activeElement === sidst) { e.preventDefault(); forst.focus(); }
  }

  function vis() {
    if (el) return;
    sidsteFokus = document.activeElement;
    byg();
    document.documentElement.classList.add('fsk-laast');
    requestAnimationFrame(() => requestAnimationFrame(() => el && el.classList.add('is-aaben')));
    setTimeout(() => el && el.focus({ preventScroll: true }), 60);
  }

  function luk(efter) {
    if (!el) return;
    if (efter) husk();
    const gammel = el;
    el = null;
    gammel.classList.remove('is-aaben');
    document.documentElement.classList.remove('fsk-laast');
    setTimeout(() => gammel.remove(), 450);
    if (sidsteFokus && sidsteFokus.focus) sidsteFokus.focus({ preventScroll: true });
    if (efter && !paaBestil) { location.href = maal || 'bestil.html#bestil'; return; }
    /* lukker man på bestillingssiden uden at ville bestille, sendes
       man til forsiden – der er intet at bestille i ferien */
    if (paaBestil && !efter && !demo) location.href = 'index.html';
  }

  /* ---------- hvornår vises den ---------- */
  function efterValgt() { try { return sessionStorage.getItem(EFTER) === '1'; } catch (e) { return false; } }

  function tjekBestil() {
    if (!paaBestil || el) return;
    const dag = q.get('dag');
    if (!demo && dag && !S.isInClosure(dag)) return;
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
