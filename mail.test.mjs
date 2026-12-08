import test from 'node:test';
import assert from 'node:assert/strict';
import { remplir, lienMail } from '../js/mail.js';
test('modèle de message et liens de messagerie', () => {
  assert.equal(remplir('Facture {numero} {inconnu}', { numero: 'F1' }), 'Facture F1 {inconnu}');
  const g = lienMail({ fournisseur: 'gmail', expediteur: 'a@b.fr', to: 'c@d.fr', objet: 'Facture é', message: 'Salut\nMerci' });
  assert.ok(g.startsWith('https://mail.google.com/mail/?view=cm') && g.includes('authuser=a%40b.fr') && g.includes('su=Facture%20%C3%A9') && g.includes('%0A'));
  assert.equal(lienMail({ fournisseur: 'mailto', to: 'c@d.fr', objet: 'x y', message: 'm' }), 'mailto:c@d.fr?subject=x%20y&body=m');
});

import { variables, objetModele, emailMission, MAIL_DEFAUT } from '../js/mail.js';
test('objet automatique : numéro, mois et nom de la mission', () => {
  const v = variables({ nom: 'J D', tvaAssujetti: false }, { client: 'OPTIQUE PYRENEES PAU', ref: 'Renfort novembre' }, { numero: 'F2026-007', date: '2026-11-02', montantHT: 800, tvaTaux: 0 });
  assert.equal(remplir(MAIL_DEFAUT.mailObjet, v), 'Facture F2026-007 Prestation de service mois de novembre - OPTIQUE PYRENEES PAU');
  assert.equal(variables({}, { client: 'ACME', ref: 'x' }, { numero: 'F1', date: '2026-01-05', montantHT: 1 }).mission, 'ACME');
  assert.equal(objetModele({ mailObjet: 'Facture {numero} – {nom}' }), MAIL_DEFAUT.mailObjet);
  assert.equal(objetModele({ mailObjet: 'Facture {numero} Prestation de service mois de {mois} - {mission}' }), MAIL_DEFAUT.mailObjet);
  assert.equal(objetModele({ mailObjet: 'Perso {numero}' }), 'Perso {numero}');
  assert.equal(emailMission({ missions: [{ client: 'acme ', email: 'a@b.fr' }] }, { client: 'ACME' }), 'a@b.fr');
});
