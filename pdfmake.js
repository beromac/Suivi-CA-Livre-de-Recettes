// Construit un PDF (une page A4 par image JPEG), sans bibliothèque : l'image JPEG est intégrée telle quelle (DCTDecode).
const A4 = [595.28, 841.89];
const enc = new TextEncoder();

/** @param {{jpeg:Uint8Array, w:number, h:number}[]} pages  @returns {Uint8Array} */
export function imagesToPdf(pages) {
  const chunks = []; let len = 0; const offsets = [];
  const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
  const obj = (n, ...parts) => { offsets[n] = len; put(`${n} 0 obj\n`); parts.forEach(put); put('\nendobj\n'); };
  const n = pages.length;
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((p, i) => {
    const page = 3 + i * 3, content = page + 1, image = page + 2;
    const land = p.w > p.h;
    const [PW, PH] = land ? [A4[1], A4[0]] : A4;
    const m = 14; // petite marge
    const sc = Math.min((PW - 2 * m) / p.w, (PH - 2 * m) / p.h);
    const w = p.w * sc, h = p.h * sc, x = (PW - w) / 2, y = (PH - h) / 2;
    const f = (v) => v.toFixed(2);
    const stream = `q ${f(w)} 0 0 ${f(h)} ${f(x)} ${f(y)} cm /Im0 Do Q`;
    obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(PW)} ${f(PH)}] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`);
    obj(content, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    obj(image, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, '\nendstream');
  });
  const total = 3 + n * 3;
  const xref = len;
  put(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) put(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}
