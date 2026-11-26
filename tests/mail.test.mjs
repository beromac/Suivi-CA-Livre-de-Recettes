import test from 'node:test';
import assert from 'node:assert/strict';
import { remplir, lienMail } from '../js/mail.js';
test('modèle de message et liens de messagerie', () => {
  assert.equal(remplir('Facture {numero} {inconnu}', { numero: 'F1' }), 'Facture F1 {inconnu}');
  const g = lienMail({ fournisseur: 'gmail', expediteur: 'a@b.fr', to: 'c@d.fr', objet: 'Facture é', message: 'Salut\nMerci' });
  assert.ok(g.startsWith('https://mail.google.com/mail/?view=cm') && g.includes('authuser=a%40b.fr') && g.includes('su=Facture%20%C3%A9') && g.includes('%0A'));
  assert.equal(lienMail({ fournisseur: 'mailto', to: 'c@d.fr', objet: 'x y', message: 'm' }), 'mailto:c@d.fr?subject=x%20y&body=m');
});
