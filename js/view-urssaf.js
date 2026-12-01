import { state, hooks, saveSettings, saveDocument, setYear } from './state.js';
import { MOIS, periodes, rateFor, summarizeYear, declId, declarationDe, avancementDeclarations, yearsInData, estDeclaration, statutDocument } from './calc.js';
import { openModal, field, FilePicker, viewFile } from './ui.js';
import { openDocumentForm } from './view-documents.js';
import { tauxFor } from './taux.js';
import { esc, eur, fmtDate, today, pct } from './util.js';
import { toast } from './ui.js';

export function render() {
  const { year, data } = state;
  const per = data.settings.periodicite || 'mensuelle';
  const list = periodes(data, year, per);
  const rate = rateFor(data.settings, year);
  const total = summarizeYear(data, year).total;

  // Période « à déclarer maintenant » : la dernière période terminée (année en cours uniquement).
  const t = today();
  let current = null;
  if (Number(t.slice(0, 4)) === year) {
    const m = Number(t.slice(5, 7));
    current = list.filter((p) => p.end < m).pop() || null;
  }

  const declBlock = (p) => {
    const d = declarationDe(data, year, p);
    const n = d ? (d.fileIds || []).length : 0;
    return `<div class="decl-head">
        <label class="check"><input type="checkbox" data-fait="${p.start}-${p.end}"${d && d.fait ? ' checked' : ''}> Déclaration faite</label>
        ${d && d.fait ? `<span class="badge ok">✓ déclarée${d.dateFait ? ` le ${fmtDate(d.dateFait)}` : ''}${d.montantDeclare != null && d.montantDeclare !== '' ? ` · ${eur(d.montantDeclare)}` : ''}</span>` : '<span class="badge warn">à déclarer</span>'}
        ${(d && d.fileIds || []).map((id, i) => `<button class="btn small" data-view="${esc(id)}">📄 ${n > 1 ? `Doc ${i + 1}` : 'Justificatif'}</button>`).join('')}
        <button class="btn small" data-decl="${p.start}-${p.end}">📎 ${n ? 'Modifier / ajouter' : 'Justificatif, attestation…'}</button>
      </div>${d && d.notes ? `<p class="muted" style="margin:.3rem 0 0">${esc(d.notes)}</p>` : ''}`;
  };
  const card = (p, highlight) => `<div class="card period${highlight ? ' highlight' : ''}${(declarationDe(data, year, p) || {}).fait ? ' decl-ok' : ''}">
      <div class="period-head"><h3>${esc(p.label)} ${year}</h3><span class="muted">échéance habituelle : ${fmtDate(p.echeance)}</span></div>
      <div class="cards inner">
        <div><div class="card-label">Chiffre d'affaires à déclarer</div><div class="card-value">${eur(p.ht)}</div></div>
        <div><div class="card-label">Cotisations estimées (${pct(rate)} %)</div><div class="card-value">${eur(p.du)}</div></div>
      </div>
      ${declBlock(p)}
      ${p.lignes.length ? `<details><summary>${p.lignes.length} facture(s) encaissée(s)</summary><div class="table-wrap"><table>
        <thead><tr><th>Encaissé le</th><th>N°</th><th>Client</th><th class="num">HT</th></tr></thead><tbody>
        ${p.lignes.map((r) => `<tr><td>${fmtDate(r.date)}</td><td>${esc(r.facture.numero)}</td><td>${esc(r.mission.client)}</td><td class="num">${eur(r.ht)}</td></tr>`).join('')}
        </tbody></table></div></details>` : '<p class="muted">Aucun encaissement sur cette période : déclarez 0 € (la déclaration reste obligatoire).</p>'}
    </div>`;

  const av = avancementDeclarations(data, year, per, t);
  const attest = (data.documents || []).filter((d) => !estDeclaration(d) && (d.categorie === 'urssaf' || d.categorie === 'vigilance'))
    .sort((a, b) => String(b.dateDocument || '').localeCompare(String(a.dateDocument || '')));
  const badgeDoc = (d) => { const st = statutDocument(d, t, 60); return st.etat === 'expire' ? '<span class="badge warn">expirée</span>' : st.etat === 'bientot' ? `<span class="badge warn">expire dans ${st.jours} j</span>` : st.etat === 'ok' ? '<span class="badge ok">valide</span>' : ''; };
  const attHtml = `<h2>Attestations et documents URSSAF</h2>
    <div class="card">${attest.length ? attest.map((d) => `<div class="decl-head" style="margin:.2rem 0"><strong>${esc(d.titre)}</strong> ${badgeDoc(d)}
        <span class="muted">${[d.dateDocument ? `du ${fmtDate(d.dateDocument)}` : '', d.dateEcheance ? `valable jusqu'au ${fmtDate(d.dateEcheance)}` : ''].filter(Boolean).join(' · ')}</span>
        ${(d.fileIds || []).map((id, i) => `<button class="btn small" data-view="${esc(id)}">📄 ${(d.fileIds || []).length > 1 ? `Fichier ${i + 1}` : 'Ouvrir'}</button>`).join('')}
        <button class="btn small" data-editdoc="${esc(d.id)}">Modifier</button></div>`).join('') : '<p class="muted">Aucune attestation enregistrée (attestation de vigilance, attestation de chiffre d\'affaires, échéancier…).</p>'}
      <p><button class="btn" data-newatt>＋ Ajouter une attestation / un document URSSAF</button></p></div>`;
  const annees = [...new Set([...yearsInData(data, [year]), ...(data.documents || []).filter(estDeclaration).map((d) => Number(d.annee))].filter(Boolean))].sort((a, b) => b - a);
  const histRows = annees.map((y) => {
    const a = avancementDeclarations(data, y, per, t);
    const ys = summarizeYear(data, y).total;
    const nDocs = a.periodes.reduce((n, p) => n + ((declarationDe(data, y, p) || {}).fileIds || []).length, 0);
    const retard = a.aFaire.length;
    return `<tr${y === year ? ' class="sub"' : ''}><td><strong>${y}</strong></td><td class="num">${eur(ys.recettesHT)}</td><td class="num">${eur(ys.urssafDu)}</td>
      <td>${a.faites} / ${a.total} ${a.faites === a.total ? '<span class="badge ok">complet</span>' : retard ? `<span class="badge warn">${retard} à faire</span>` : ''}</td><td class="num">${nDocs}</td>
      <td>${y === year ? '' : `<button class="btn small" data-year="${y}">Ouvrir</button>`}</td></tr>`;
  }).join('');
  const histHtml = `<h2>Historique des déclarations</h2>
    <div class="table-wrap"><table class="hist"><thead><tr><th>Année</th><th class="num">CA</th><th class="num">Cotisations estimées</th><th>Déclarations faites</th><th class="num">Justificatifs</th><th></th></tr></thead><tbody>${histRows}</tbody></table></div>
    <p class="muted">Pour reprendre les anciennes déclarations : ouvrez l'année voulue (ou utilisez le sélecteur d'année en haut), cochez « Déclaration faite » et joignez les justificatifs. ${av.aFaire.length ? `<button class="btn small" data-allpast>Marquer les ${av.aFaire.length} période(s) passée(s) de ${year} comme déclarées</button>` : ''}</p>`;

  const html = `
    <div class="page-head"><h1>Déclaration URSSAF ${year}</h1>
      <label class="inline">Périodicité
        <select id="per"><option value="mensuelle"${per === 'mensuelle' ? ' selected' : ''}>Mensuelle</option><option value="trimestrielle"${per === 'trimestrielle' ? ' selected' : ''}>Trimestrielle</option></select></label></div>
    <p class="muted">Le chiffre d'affaires à déclarer est la somme des factures <strong>encaissées</strong> pendant la période (date d'encaissement), hors TVA. ${(() => { const t = tauxFor(data.settings.formeActivite, year, data.settings.versementLiberatoire); return t && rate === t.total ? `Le taux de ${pct(rate)} % = cotisations ${pct(t.cotis)} % + contribution à la formation professionnelle ${pct(t.cfp)} %${t.vl ? ` + versement libératoire ${pct(t.vl)} %` : ''}, ajusté automatiquement selon l'année.` : `Le taux de ${pct(rate)} % est modifiable dans les réglages.`; })()}</p>
    ${current ? `<h2>À déclarer maintenant</h2>${card(current, true)}` : ''}
    <p><span class="badge ${av.faites === av.total ? 'ok' : ''}">${av.faites} / ${av.total} déclarations faites en ${year}</span>${av.aFaire.length ? ` <span class="badge warn">${av.aFaire.length} période(s) passée(s) non déclarée(s)</span>` : ''}</p>
    <h2>Toutes les périodes</h2>
    ${list.map((p) => card(p, false)).join('')}
    <div class="card"><div class="card-label">Total année ${year}</div>
      <div class="card-value">${eur(total.recettesHT)} de CA · ${eur(total.urssafDu)} de cotisations estimées</div>
      <div class="muted">Déjà payé à l'URSSAF (dépenses « Paiement URSSAF ») : ${eur(total.urssafPaye)} · reste estimé : ${eur(Math.round((total.urssafDu - total.urssafPaye) * 100) / 100)}</div></div>
    ${attHtml}${histHtml}`;

  return {
    html,
    bind(root) {
      const findP = (k) => list.find((p) => `${p.start}-${p.end}` === k);
      const save = async (p, patch) => {
        const cur = declarationDe(data, year, p) || {};
        await saveDocument({ ...cur, id: declId(year, p.start, p.end), kind: 'declaration', categorie: 'urssaf', annee: year, start: p.start, end: p.end,
          titre: `Déclaration URSSAF ${p.label} ${year}`, fileIds: cur.fileIds || [], ...patch });
      };
      root.querySelectorAll('[data-fait]').forEach((c) => c.addEventListener('change', async () => {
        const p = findP(c.dataset.fait); const cur = declarationDe(data, year, p) || {};
        await save(p, { fait: c.checked, dateFait: c.checked ? (cur.dateFait || today()) : cur.dateFait, montantDeclare: cur.montantDeclare ?? p.ht });
        toast(c.checked ? 'Déclaration marquée comme faite' : 'Déclaration décochée'); hooks.render();
      }));
      root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => viewFile(b.dataset.view)));
      root.querySelectorAll('[data-decl]').forEach((b) => b.addEventListener('click', () => openDeclForm(findP(b.dataset.decl), save)));
      root.querySelectorAll('[data-editdoc]').forEach((b) => b.addEventListener('click', () => openDocumentForm((data.documents || []).find((x) => x.id === b.dataset.editdoc))));
      const na = root.querySelector('[data-newatt]');
      if (na) na.addEventListener('click', () => openDocumentForm(null, { categorie: 'vigilance', titre: 'Attestation de vigilance URSSAF', organisme: 'URSSAF' }));
      root.querySelectorAll('[data-year]').forEach((b) => b.addEventListener('click', () => { setYear(Number(b.dataset.year)); hooks.render(); }));
      const ap = root.querySelector('[data-allpast]');
      if (ap) ap.addEventListener('click', async () => {
        for (const p of av.aFaire) await save(p, { fait: true, dateFait: (declarationDe(state.data, year, p) || {}).dateFait || p.echeance, montantDeclare: (declarationDe(state.data, year, p) || {}).montantDeclare ?? p.ht });
        toast('Périodes marquées comme déclarées'); hooks.render();
      });
      root.querySelector('#per').addEventListener('change', async (e) => {
        await saveSettings({ periodicite: e.target.value }); toast('Périodicité enregistrée'); hooks.render();
      });
    },
  };
}

function openDeclForm(p, save) {
  const { year, data } = state;
  const cur = declarationDe(data, year, p) || {};
  const modal = openModal({
    title: `Déclaration ${p.label} ${year}`,
    body: `<form class="form">
      <label class="check"><input type="checkbox" name="fait"${cur.fait ? ' checked' : ''}> Déclaration faite</label>
      ${field('Date de la déclaration', `<input name="dateFait" type="date" value="${esc(cur.dateFait || '')}">`)}
      ${field('CA déclaré (€)', `<input name="montantDeclare" inputmode="decimal" value="${esc(cur.montantDeclare ?? p.ht)}">`, `CA calculé par l'application : ${eur(p.ht)}`)}
      ${field('Notes / n° de récépissé', `<textarea name="notes" rows="2">${esc(cur.notes || '')}</textarea>`)}
      <div class="field"><span>Justificatifs : récépissé, attestation, avis de paiement (PDF ou photo)</span><div id="fp"></div></div>
      <div class="form-actions"><span class="spacer"></span><button type="button" class="btn" data-close2>Annuler</button><button class="btn primary">Enregistrer</button></div></form>`,
  });
  const fp = new FilePicker(modal.$('#fp'), { ids: cur.fileIds || [], multiple: true });
  modal.$('[data-close2]').addEventListener('click', () => modal.close());
  modal.$('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const fileIds = await fp.commit();
    const fait = fd.has('fait');
    await save(p, { fait, dateFait: fd.get('dateFait') || (fait ? today() : ''), montantDeclare: Number(String(fd.get('montantDeclare')).replace(',', '.')) || 0, notes: fd.get('notes'), fileIds });
    await fp.cleanup(); modal.close(); toast('Déclaration enregistrée'); hooks.render();
  });
}

export { MOIS };
