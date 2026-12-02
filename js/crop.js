// Recadrage d'une photo de justificatif, puis enregistrement au format PDF (une page par photo).
import { imagesToPdf } from './pdfmake.js';

const MAX_SIDE = 2200;   // résolution conservée (suffisante pour lire un justificatif)
const MIN_RECT = 40;     // taille minimale du cadre (px écran)

async function loadCanvas(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    bmp = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(file); });
  }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

function rotated(src, dir) {
  const c = document.createElement('canvas'); c.width = src.height; c.height = src.width;
  const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate((dir * Math.PI) / 2); g.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

/**
 * Ouvre l'éditeur de recadrage pour une photo.
 * @returns {Promise<{canvas: HTMLCanvasElement, action: 'ok'|'plus'} | {action: 'original'|'cancel'}>}
 */
function editeur(file, { numeroPage, canAdd }) {
  return new Promise(async (resolve) => {
    let src;
    try { src = await loadCanvas(file); } catch { resolve({ action: 'original' }); return; }
    const ov = document.createElement('div');
    ov.className = 'crop-overlay';
    ov.innerHTML = `<div class="crop-box" role="dialog" aria-label="Recadrer la photo">
      <div class="crop-title">Recadrer le justificatif${numeroPage > 1 ? ` — page ${numeroPage}` : ''}</div>
      <div class="crop-stage"><canvas></canvas></div>
      <div class="crop-hint">Glissez les coins ou les bords du cadre. Le résultat est enregistré en PDF.</div>
      <div class="crop-actions">
        <button type="button" class="btn small" data-rot="-1" title="Pivoter à gauche">↺</button>
        <button type="button" class="btn small" data-rot="1" title="Pivoter à droite">↻</button>
        <button type="button" class="btn small" data-all>Image entière</button>
        <span class="spacer"></span>
        <button type="button" class="btn small" data-cancel>Annuler</button>
        <button type="button" class="btn small" data-orig>Garder la photo (sans PDF)</button>
        ${canAdd ? '<button type="button" class="btn small" data-plus>＋ Page suivante</button>' : ''}
        <button type="button" class="btn small primary" data-ok>✓ Valider (PDF)</button>
      </div></div>`;
    document.body.appendChild(ov);
    document.body.classList.add('modal-open');
    const cv = ov.querySelector('canvas'), g = cv.getContext('2d');
    let scale = 1, rect = null; // rect en pixels de l'image source
    let drag = null;

    const fit = () => {
      const stage = ov.querySelector('.crop-stage');
      const maxW = Math.max(200, Math.min(stage.clientWidth || window.innerWidth - 24, 1000));
      const maxH = Math.max(200, window.innerHeight - 210);
      scale = Math.min(maxW / src.width, maxH / src.height);
      cv.width = Math.round(src.width * scale); cv.height = Math.round(src.height * scale);
    };
    const full = () => { rect = { x: 0, y: 0, w: src.width, h: src.height }; };
    const draw = () => {
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(src, 0, 0, cv.width, cv.height);
      const r = { x: rect.x * scale, y: rect.y * scale, w: rect.w * scale, h: rect.h * scale };
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect(0, 0, cv.width, r.y); g.fillRect(0, r.y + r.h, cv.width, cv.height - r.y - r.h);
      g.fillRect(0, r.y, r.x, r.h); g.fillRect(r.x + r.w, r.y, cv.width - r.x - r.w, r.h);
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1; g.beginPath();
      for (const t of [1 / 3, 2 / 3]) { g.moveTo(r.x + r.w * t, r.y); g.lineTo(r.x + r.w * t, r.y + r.h); g.moveTo(r.x, r.y + r.h * t); g.lineTo(r.x + r.w, r.y + r.h * t); }
      g.stroke();
      g.fillStyle = '#fff'; g.strokeStyle = '#2563eb'; g.lineWidth = 2;
      for (const [hx, hy] of handles(r)) { g.beginPath(); g.arc(hx, hy, 9, 0, Math.PI * 2); g.fill(); g.stroke(); }
    };
    const handles = (r) => [[r.x, r.y], [r.x + r.w / 2, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h / 2], [r.x + r.w, r.y + r.h], [r.x + r.w / 2, r.y + r.h], [r.x, r.y + r.h], [r.x, r.y + r.h / 2]];
    // indices : 0 NO, 1 N, 2 NE, 3 E, 4 SE, 5 S, 6 SO, 7 O
    const EDGES = [[1, 1, 0, 0], [0, 1, 0, 0], [0, 1, 1, 0], [0, 0, 1, 0], [0, 0, 1, 1], [0, 0, 0, 1], [1, 0, 0, 1], [1, 0, 0, 0]]; // [gauche, haut, droite, bas]
    const pos = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * (cv.width / b.width), (e.clientY - b.top) * (cv.height / b.height)]; };

    cv.addEventListener('pointerdown', (e) => {
      const [px, py] = pos(e);
      const r = { x: rect.x * scale, y: rect.y * scale, w: rect.w * scale, h: rect.h * scale };
      let best = -1, bd = 30;
      handles(r).forEach(([hx, hy], i) => { const d = Math.hypot(hx - px, hy - py); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) drag = { kind: 'h', edges: EDGES[best] };
      else if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) drag = { kind: 'm', dx: px - r.x, dy: py - r.y };
      if (drag) { cv.setPointerCapture(e.pointerId); e.preventDefault(); }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const [px0, py0] = pos(e);
      const px = Math.max(0, Math.min(cv.width, px0)) / scale, py = Math.max(0, Math.min(cv.height, py0)) / scale;
      const min = MIN_RECT / scale;
      if (drag.kind === 'm') {
        rect.x = Math.max(0, Math.min(src.width - rect.w, px0 / scale - drag.dx / scale));
        rect.y = Math.max(0, Math.min(src.height - rect.h, py0 / scale - drag.dy / scale));
      } else {
        const [l, t, r, b] = drag.edges;
        let x1 = rect.x, y1 = rect.y, x2 = rect.x + rect.w, y2 = rect.y + rect.h;
        if (l) x1 = Math.min(px, x2 - min);
        if (r) x2 = Math.max(px, x1 + min);
        if (t) y1 = Math.min(py, y2 - min);
        if (b) y2 = Math.max(py, y1 + min);
        rect = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      }
      draw();
    });
    const stop = () => { drag = null; };
    cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop);

    const fin = (res) => { document.body.classList.remove('modal-open'); ov.remove(); window.removeEventListener('resize', onResize); resolve(res); };
    const sortie = () => {
      const o = document.createElement('canvas'); o.width = Math.round(rect.w); o.height = Math.round(rect.h);
      o.getContext('2d').drawImage(src, rect.x, rect.y, rect.w, rect.h, 0, 0, o.width, o.height);
      return o;
    };
    ov.querySelectorAll('[data-rot]').forEach((b) => b.addEventListener('click', () => { src = rotated(src, Number(b.dataset.rot)); full(); fit(); draw(); }));
    ov.querySelector('[data-all]').addEventListener('click', () => { full(); draw(); });
    ov.querySelector('[data-cancel]').addEventListener('click', () => fin({ action: 'cancel' }));
    ov.querySelector('[data-orig]').addEventListener('click', () => fin({ action: 'original' }));
    ov.querySelector('[data-ok]').addEventListener('click', () => fin({ action: 'ok', canvas: sortie() }));
    const plus = ov.querySelector('[data-plus]');
    if (plus) plus.addEventListener('click', () => fin({ action: 'plus', canvas: sortie() }));
    const onResize = () => { fit(); draw(); };
    window.addEventListener('resize', onResize);
    full(); fit(); draw();
  });
}

const canvasToJpeg = (c) => new Promise((ok) => c.toBlob(async (b) => ok({ jpeg: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height }), 'image/jpeg', 0.88));

/** Demande une photo supplémentaire (doit être appelé depuis un clic). */
function choisirPhoto() {
  return new Promise((ok) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'environment';
    inp.addEventListener('change', () => ok(inp.files[0] || null));
    inp.addEventListener('cancel', () => ok(null));
    inp.click();
  });
}

const nomPdf = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `Justificatif ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}h${p(d.getMinutes())}.pdf`; };

/**
 * Prépare un fichier choisi par l'utilisateur : une image est recadrée puis convertie en PDF (plusieurs pages possibles) ;
 * un PDF est renvoyé tel quel. Renvoie la liste des fichiers à enregistrer (vide si annulé).
 */
export async function preparerFichier(file) {
  if (!file || !(file.type || '').startsWith('image/')) return file ? [file] : [];
  const pages = [];
  let courant = file;
  while (courant) {
    const r = await editeur(courant, { numeroPage: pages.length + 1, canAdd: true });
    if (r.action === 'cancel') { if (!pages.length) return []; break; }
    if (r.action === 'original') { if (!pages.length) return [file]; break; }
    pages.push(await canvasToJpeg(r.canvas));
    courant = r.action === 'plus' ? await choisirPhoto() : null;
  }
  if (!pages.length) return [];
  return [new File([imagesToPdf(pages)], nomPdf(), { type: 'application/pdf' })];
}
