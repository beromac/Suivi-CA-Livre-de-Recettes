import test from 'node:test';
import assert from 'node:assert/strict';
import { imagesToPdf } from '../js/pdfmake.js';
test('PDF : structure, pages et table xref cohérente', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const pdf = imagesToPdf([{ jpeg, w: 100, h: 200 }, { jpeg, w: 300, h: 100 }]);
  const txt = Buffer.from(pdf).toString('latin1');
  assert.ok(txt.startsWith('%PDF-1.4') && txt.trimEnd().endsWith('%%EOF'));
  assert.match(txt, /\/Count 2/);
  assert.match(txt, /\/MediaBox \[0 0 595\.28 841\.89\]/);   // portrait
  assert.match(txt, /\/MediaBox \[0 0 841\.89 595\.28\]/);   // paysage
  const start = Number(/startxref\n(\d+)/.exec(txt)[1]);
  assert.equal(txt.slice(start, start + 4), 'xref');
  const rows = txt.slice(start).split('\n').filter((l) => /^\d{10} 00000 n/.test(l));
  rows.forEach((r, i) => assert.equal(txt.slice(Number(r.slice(0, 10)), Number(r.slice(0, 10)) + String(i + 1).length + 6), `${i + 1} 0 obj`));
});
