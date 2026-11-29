/* Bestil-siden på det nye Spiis: kun topbaren (menuknap og baggrund ved scroll).
   Selve bestillingen klarer js/main.js – den samme som altid. */
(() => {
  const bar = document.getElementById('topbar'), knap = document.getElementById('menuknap');
  if (!bar) return;
  bar.classList.add('fast');
  const saet = (a) => { bar.classList.toggle('aaben', a); knap.setAttribute('aria-expanded', a); knap.textContent = a ? 'Luk' : 'Menu'; document.documentElement.style.overflow = a ? 'hidden' : ''; };
  if (knap) knap.addEventListener('click', () => saet(!bar.classList.contains('aaben')));
  document.querySelectorAll('#links a').forEach((a) => a.addEventListener('click', () => saet(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('aaben')) saet(false); });
  const y = document.getElementById('year'); if (y && !y.textContent) y.textContent = new Date().getFullYear();

  /* forudbestilling: kommer man fra ugens tavle med ?dag=…, vælges den dag i datolisten,
     så snart motoren har tegnet den (samme vej som når man selv vælger dagen) */
  const dag = new URLSearchParams(location.search).get('dag');
  const sel = document.getElementById('orderDate');
  if (dag && sel) {
    let klar = false;
    const proev = () => {
      if (klar) return;
      const o = [...sel.options].find((x) => x.value === dag && !x.disabled);
      if (!o) return;
      klar = true; mo.disconnect();
      if (sel.value !== dag) { sel.value = dag; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    };
    const mo = new MutationObserver(proev); mo.observe(sel, { childList: true }); proev();
    setTimeout(() => mo.disconnect(), 10000);
  }
})();
