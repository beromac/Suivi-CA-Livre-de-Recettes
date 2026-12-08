import { state, hooks, saveSettings, saveDocument, setYear, saveDepense, deleteDepense } from './state.js';
import { MOIS, periodes, rateFor, summarizeYear, declId, declarationDe, duPeriode, paiementDe, avancementDeclarations, yearsInData, estDeclaration, statutDocument } from './calc.js';
import { openModal, field, options, confirmBox, FilePicker, viewFile } from './ui.js';
import { openDocumentForm } from './view-documents.js';
import { tauxFor } from './taux.js';
import { esc, eur, fmtDate, today, pct, uid } from './util.js';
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
  const payBlock = (p) => {
    const dep = paiementDe(data, year, p);
    const du = duPeriode(data, year, p);
    if (dep) return `<div class="decl-head pay-ok"><span class="badge ok">✓ Payé le ${fmtDate(dep.date)} · ${eur(dep.montantTTC)}</span>
        <span class="muted">${esc(dep.designation || '')}</span>
        ${(dep.fileIds || []).map((id, i) => `<button class="btn small" data-view="${esc(id)}">📄 ${(dep.fileIds || []).length > 1 ? `Justificatif ${i + 1}` : 'Justificatif'}</button>`).join('')}
        <button class="btn small" data-paid-edit="${esc(dep.id)}">Modifier la dépense</button>
        <button class="btn small danger" data-unpay="${p.start}-${p.end}">Annuler le paiement</button></div>`;
    return `<div class="decl-head"><label class="check"><input type="checkbox" data-sel="${p.start}-${p.end}"> Payé / à payer</label>
        <span class="muted">${du > 0 ? `${eur(du)} à régler` : 'rien à régler'}</span><span class="badge warn">non payé</span></div>`;
  };
  const card = (p, highlight) => `<div class="card period${highlight ? ' highlight' : ''}${(declarationDe(data, year, p) || {}).fait ? ' decl-ok' : ''}">
      <div class="period-head"><h3>${esc(p.label)} ${year}</h3><span class="muted">échéance habituelle : ${fmtDate(p.echeance)}</span></div>
      <div class="cards inner">
        <div><div class="card-label">Chiffre d'affaires à déclarer</div><div class="card-value">${eur(p.ht)}</div></div>
        <div><div class="card-label">Cotisations estimées (${pct(rate)} %)</div><div class="card-value">${eur(p.du)}</div></div>
        <div><div class="card-label">Montant demandé par l'URSSAF</div>
          <input class="reel" data-reel="${p.start}-${p.end}" inputmode="decimal" placeholder="${String(p.du).replace('.', ',')}" value="${(() => { const d = declarationDe(data, year, p); return d && d.montantReel !== undefined && d.montantReel !== null && d.montantReel !== '' ? String(d.montantReel).replace('.', ',') : ''; })()}">
          ${(() => { const du = duPeriode(data, year, p); const e = Math.round((du - p.du) * 100) / 100; return e ? `<div class="muted">écart ${e > 0 ? '+' : ''}${eur(e)} vs estimation</div>` : '<div class="muted">à corriger si l\'URSSAF demande un autre montant</div>'; })()}</div>
      </div>
      ${declBlock(p)}
      ${payBlock(p)}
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
    <div class="card pay-bar"><strong>💳 Paiement des cotisations</strong>
      <span class="muted">Cochez « Payé / à payer » sur une période : la fenêtre de paiement s'ouvre. Pour <strong>plusieurs périodes</strong> d'un coup : « Tout sélectionner » (ou cochez-les après la première sélection) puis « Enregistrer le paiement ». Résultat : <strong>une dépense « URSSAF »</strong> dans le livre des dépenses, avec son justificatif.</span>
      <button class="btn small" data-selall>Tout sélectionner</button>
      <button class="btn small primary" data-paysel disabled>Enregistrer le paiement (<span data-n>0</span>)</button></div>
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
      // --- montant réel demandé par l'URSSAF
      root.querySelectorAll('[data-reel]').forEach((i) => i.addEventListener('change', async () => {
        const p = findP(i.dataset.reel);
        const v = i.value.trim() === '' ? '' : Math.round((Number(i.value.replace(/\s/g, '').replace(',', '.')) || 0) * 100) / 100;
        await save(p, { montantReel: v });
        toast(v === '' ? 'Montant estimé rétabli' : 'Montant URSSAF enregistré'); hooks.render();
      }));
      // --- paiement : sélection de périodes -> une dépense
      const sels = () => [...root.querySelectorAll('[data-sel]')];
      const majSel = () => { const n = new Set(sels().filter((c) => c.checked).map((c) => c.dataset.sel)).size; root.querySelector('[data-n]').textContent = n; root.querySelector('[data-paysel]').disabled = !n; };
      sels().forEach((c) => c.addEventListener('change', () => {
        const autres = sels().some((x) => x.checked && x.dataset.sel !== c.dataset.sel);
        sels().filter((x) => x.dataset.sel === c.dataset.sel).forEach((x) => { x.checked = c.checked; });
        majSel();
        // Une seule période cochée : la fenêtre de paiement s'ouvre tout de suite (pas besoin du bouton du haut).
        if (c.checked && !autres) openPayForm([findP(c.dataset.sel)], save, () => { sels().forEach((x) => { x.checked = false; }); majSel(); });
      }));
      root.querySelector('[data-selall]').addEventListener('click', () => { const all = sels().every((c) => c.checked); sels().forEach((c) => { c.checked = !all; }); majSel(); });
      root.querySelector('[data-paysel]').addEventListener('click', () => openPayForm([...new Map(sels().filter((c) => c.checked).map((c) => [c.dataset.sel, findP(c.dataset.sel)])).values()].sort((a, b) => a.start - b.start), save));
      root.querySelectorAll('[data-paid-edit]').forEach((b) => b.addEventListener('click', () => import('./view-livres.js').then((m) => m.openDepenseForm(state.data.depenses.find((d) => d.id === b.dataset.paidEdit)))));
      root.querySelectorAll('[data-unpay]').forEach((b) => b.addEventListener('click', async () => {
        const p = findP(b.dataset.unpay); const dep = paiementDe(state.data, year, p);
        if (!dep || !(await confirmBox(`Annuler le paiement ? La dépense « ${dep.designation || 'URSSAF'} » (${eur(dep.montantTTC)}) et son justificatif seront supprimés.`, { ok: 'Annuler le paiement', danger: true }))) return;
        for (const d of (state.data.documents || []).filter((x) => x.kind === 'declaration' && x.payeDepenseId === dep.id)) await saveDocument({ ...d, payeDepenseId: '', datePaiement: '' });
        await deleteDepense(dep.id); toast('Paiement annulé'); hooks.render();
      }));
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

function openPayForm(periodes, save, onCancel) {
  const { year, data } = state;
  const total = Math.round(periodes.reduce((s, p) => s + duPeriode(data, year, p), 0) * 100) / 100;
  const labels = periodes.map((p) => p.label).join(', ');
  const modal = openModal({
    title: 'Paiement des cotisations URSSAF',
    onClose: onCancel,
    body: `<form class="form">
      <p><strong>${esc(labels)} ${year}</strong> — ${periodes.map((p) => `${esc(p.label)} : ${eur(duPeriode(data, year, p))}`).join(' · ')}</p>
      ${field('Montant payé (€) *', `<input name="montant" inputmode="decimal" required value="${String(total).replace('.', ',')}">`, 'Somme des périodes ; modifiez-le si le prélèvement réel est différent.')}
      ${field('Date du paiement *', `<input name="date" type="date" required value="${today()}">`)}
      ${field('Mode de paiement', `<select name="mode">${options(['Prélèvement', 'Virement', 'Carte bancaire', 'Chèque'].map((x) => [x, x]), 'Prélèvement')}</select>`)}
      <div class="field"><span>Justificatif : avis d'appel, relevé, preuve de paiement (PDF ou photo)</span><div id="fp"></div></div>
      <div class="form-actions"><span class="spacer"></span><button type="button" class="btn" data-close2>Annuler</button><button class="btn primary">Enregistrer le paiement</button></div></form>`,
  });
  const fp = new FilePicker(modal.$('#fp'), { ids: [], multiple: true });
  modal.$('[data-close2]').addEventListener('click', () => { modal.close(); if (onCancel) onCancel(); });
  modal.$('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const montant = Math.round((Number(String(fd.montant).replace(/\s/g, '').replace(',', '.')) || 0) * 100) / 100;
    const fileIds = await fp.commit();
    const dep = { id: uid(), date: fd.date, fournisseur: 'URSSAF', designation: `Cotisations URSSAF ${labels} ${year}`, categorie: 'urssaf', montantTTC: montant, montantTVA: 0, mode: fd.mode, reference: '', fileIds, created: new Date().toISOString() };
    await saveDepense(dep);
    for (const p of periodes) await save(p, { payeDepenseId: dep.id, datePaiement: fd.date });
    await fp.cleanup(); modal.close(); toast('Paiement enregistré dans les dépenses'); hooks.render();
  });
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
