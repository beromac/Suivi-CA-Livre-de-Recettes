import test from 'node:test';
import assert from 'node:assert/strict';
import { retraiteAnnee, caPourTrimestres, smicPour } from '../js/retraite.js';

const data = (forme, ca) => ({ settings: { formeActivite: forme, defaultRate: 20 }, depenses: [], documents: [],
  missions: [{ client: 'X', factures: [{ id: 'f', numero: '1', date: '2026-03-01', montantHT: ca, dateEncaissement: '2026-03-10' }] }] });

test('seuils de CA pour valider des trimestres (150 h de SMIC, après abattement)', () => {
  // vérification sur les chiffres 2025 publiés : services 3 564 €, vente 6 145 €, BNC 2 700 € pour 1 trimestre
  assert.equal(caPourTrimestres(1, 11.88, 0.5), 3564);
  assert.equal(caPourTrimestres(1, 11.88, 0.71), 6145);
  assert.equal(caPourTrimestres(1, 11.88, 0.34), 2700);
  assert.equal(caPourTrimestres(4, 11.88, 0.5), 14256);
});
test('trimestres validés selon le CA encaissé', () => {
  assert.equal(retraiteAnnee(data('liberal_ssi', 2000), 2026).trimestres, 0);
  const r = retraiteAnnee(data('liberal_ssi', 6000), 2026);   // SMIC 12,02 → 1 803 € par trimestre ; 6 000 × 0,66 = 3 960 → 2 trimestres
  assert.equal(r.trimestres, 2);
  assert.equal(r.prochain, caPourTrimestres(3, 12.02, 0.34));
  assert.equal(r.manque, r.prochain - 6000);
  assert.equal(retraiteAnnee(data('liberal_ssi', 50000), 2026).trimestres, 4);
  assert.equal(retraiteAnnee(data('liberal_ssi', 50000), 2026).prochain, null);
  assert.equal(retraiteAnnee(data('services_com', 3606), 2026).trimestres, 1);
  assert.equal(retraiteAnnee({ settings: {}, missions: [], depenses: [], documents: [] }, 2026), null);
});
test('SMIC : repli sur la dernière année connue', () => {
  assert.deepEqual(smicPour(2026), { smic: 12.02, exact: true });
  assert.equal(smicPour(2030).exact, false);
  assert.equal(smicPour(2030).smic, 12.02);
});
