/* Ét tryk er nok – også på iPhone.
   Safari på iPhone bruger nogle gange det første tryk på en knap til "musen er over den"
   (hover) og først det andet til selve trykket. Her reagerer knapper og links i det
   øjeblik, fingeren slipper skærmen. Har fingeren flyttet sig (man scroller), eller holder
   man længe, sker der intet ekstra. Tekstfelter og lister røres ikke. */
(() => {
  if (!('ontouchstart' in window)) return;
  const MAAL = 'a[href], button, summary, label, [role="button"], [role="radio"], [data-nyhed]';
  let start = null;
  addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { start = null; return; }
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, tid: Date.now(), el: e.target };
  }, { passive: true, capture: true });
  addEventListener('touchmove', (e) => {
    if (!start) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - start.x) > 10 || Math.abs(t.clientY - start.y) > 10) start = null;
  }, { passive: true, capture: true });
  addEventListener('touchend', (e) => {
    const s = start; start = null;
    if (!s || Date.now() - s.tid > 600) return;
    const el = s.el && s.el.closest ? s.el.closest(MAAL) : null;
    if (!el || el.closest('input, select, textarea, [contenteditable]') || el.matches('label') && el.querySelector('input:not([type=radio]):not([type=checkbox]), select, textarea')) return;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    e.preventDefault();               // ingen ekstra "mus over" og intet dobbelt klik bagefter
    el.click();
  }, { passive: false, capture: true });
})();
