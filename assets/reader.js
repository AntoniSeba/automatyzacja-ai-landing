/* Czytnik PDF w hero: PDF.js renderuje osadzony przykładowy raport. */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const FILE_NAME = 'raport_listopad_2026.pdf';

(function () {
const root = document.querySelector('.pdfv');
if (root) init(root);
})();

async function init(root) {
  const view = root.querySelector('.pdfv-view');
  const pages = root.querySelector('.pdfv-pages');
  const pgEl = root.querySelector('[data-pg]');
  const pgsEl = root.querySelector('[data-pgs]');
  const zoomEl = root.querySelector('[data-zoom]');
  const btn = (a) => root.querySelector('[data-act="' + a + '"]');

  const b64 = (window.REPORT_PDF_B64 || '').trim();
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));

  btn('dl').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = blobUrl; a.download = FILE_NAME;
    document.body.appendChild(a); a.click(); a.remove();
  });

  let pdf;
  try {
    const lib = await import(PDFJS + 'pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
    pdf = await lib.getDocument({ data: bytes.slice() }).promise;
  } catch (e) {
    console.error(e);
    pages.innerHTML = '<div class="pdfv-msg">Nie udało się wyświetlić podglądu. <a href="' + blobUrl + '" download="' + FILE_NAME + '">Pobierz raport PDF</a></div>';
    return;
  }

  const n = pdf.numPages;
  pgsEl.textContent = n;
  const pageObjs = await Promise.all(Array.from({ length: n }, (_, i) => pdf.getPage(i + 1)));
  const canvases = pageObjs.map((_, i) => {
    const c = document.createElement('canvas');
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', 'Strona ' + (i + 1) + ' z ' + n);
    return c;
  });
  pages.replaceChildren(...canvases);

  const ZOOMS = [0.75, 1, 1.25, 1.5, 2];
  let zi = 1, cur = 1, seq = 0;

  async function render() {
    const my = ++seq;
    const pad = parseFloat(getComputedStyle(view).paddingLeft) * 2;
    const fitW = Math.max(160, view.clientWidth - pad);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    zoomEl.textContent = Math.round(ZOOMS[zi] * 100) + '%';
    btn('out').disabled = zi === 0;
    btn('in').disabled = zi === ZOOMS.length - 1;
    const anchor = cur;
    for (let i = 0; i < n; i++) {
      const page = pageObjs[i];
      const base = page.getViewport({ scale: 1 });
      const scale = (fitW / base.width) * ZOOMS[zi];
      const vp = page.getViewport({ scale: scale * dpr });
      const off = document.createElement('canvas');
      off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
      await page.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
      if (my !== seq) return;
      const c = canvases[i];
      c.width = off.width; c.height = off.height;
      c.style.width = Math.floor(vp.width / dpr) + 'px';
      c.style.height = Math.floor(vp.height / dpr) + 'px';
      c.getContext('2d').drawImage(off, 0, 0);
    }
    goTo(anchor, false);
  }

  function update() {
    const top = view.scrollTop + view.clientHeight * 0.35;
    let p = 1;
    canvases.forEach((c, i) => { if (c.offsetTop - pages.offsetTop <= top) p = i + 1; });
    if (view.scrollTop + view.clientHeight >= view.scrollHeight - 2) p = n;
    cur = p;
    pgEl.textContent = p;
    btn('prev').disabled = p === 1;
    btn('next').disabled = p === n;
  }

  function goTo(p, smooth) {
    p = Math.max(1, Math.min(n, p));
    const c = canvases[p - 1];
    view.scrollTo({ top: c.offsetTop - pages.offsetTop, behavior: smooth ? 'smooth' : 'auto' });
    cur = p; pgEl.textContent = p;
    btn('prev').disabled = p === 1;
    btn('next').disabled = p === n;
  }

  view.addEventListener('scroll', update, { passive: true });
  btn('prev').addEventListener('click', () => goTo(cur - 1, true));
  btn('next').addEventListener('click', () => goTo(cur + 1, true));
  btn('in').addEventListener('click', () => { if (zi < ZOOMS.length - 1) { zi++; render(); } });
  btn('out').addEventListener('click', () => { if (zi > 0) { zi--; render(); } });
  view.addEventListener('keydown', (e) => {
    if (e.key === 'PageDown' || e.key === 'ArrowRight') { e.preventDefault(); goTo(cur + 1, true); }
    if (e.key === 'PageUp' || e.key === 'ArrowLeft') { e.preventDefault(); goTo(cur - 1, true); }
  });

  let lastW = view.clientWidth, t;
  new ResizeObserver(() => {
    if (Math.abs(view.clientWidth - lastW) < 2) return;
    lastW = view.clientWidth;
    clearTimeout(t); t = setTimeout(render, 150);
  }).observe(view);

  await render();
  update();
}
