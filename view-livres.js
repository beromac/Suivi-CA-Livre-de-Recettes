import { state, hooks, saveDepense, deleteDepense, saveDocument } from './state.js';
import { saveFile, deleteFiles } from './files.js';
import { preparerFichier } from './crop.js';
import { MOIS, CATEGORIES, MODES, recettes, depenses, sumRecettes, summarize, expenseAmounts, rateFor, round2, HORS_DEPENSES, isAssujetti, planningId, planningDe } from './calc.js';
import { esc, eur, fmtDate, today, uid, pct } from './util.js';
import { planKm, baremeFor, CV_LABELS, clampCv } from './bareme.js';
import { openModal, confirmBox, toast, field, options, FilePicker, viewFile } from './ui.js';

const num = (v) => (v === '' || v == null ? 0 : Number(String(v).replace(',', '.')));

function monthTabs(base, month) {
  const cur = Number(month) || 0;
  return `<div class="tabs scroll">
    <a class="${cur === 0 ? 'active' : ''}" href="#/${base}/0">Année</a>
    ${MOIS.map((n, i) => `<a class="${cur === i + 1 ? 'active' : ''}" href="#/${base}/${i + 1}">${n.slice(0, 4)}${n.length > 4 ? '.' : ''}</a>`).join('')}</div>`;
}

const defaultMonth = (year) => (year === new Date().getFullYear() ? new Date().getMonth() + 1 : 0);

/* ===================== Livre des recettes ===================== */
function planningCard(year, month) {
  if (!month) return '';
  const p = planningDe(state.data, year, month);
  return `<div class="card planning-card"><strong>🗓 Planning de ${MOIS[month - 1]} ${year}</strong>
    ${p ? `<span class="badge ok">enregistré</span> <button class="btn small" data-plan-view>Voir</button> <button class="btn small" data-plan-add>Remplacer</button> <button class="btn small danger" data-plan-del>Retirer</button>`
        : `<span class="muted">Aucun planning.</span> <button class="btn small primary" data-plan-add>＋ Ajouter le planning (PDF ou photo)</button>`}
    <input type="file" accept="application/pdf,image/*" hidden data-plan-file>
    <div class="muted">Il s'imprime en petit en haut de la feuille de récapitulatif (page Imprimer).</div></div>`;
}
function bindPlanning(root, year, month) {
  if (!month) return;
  const inp = root.querySelector('[data-plan-file]');
  root.querySelector('[data-plan-add]')?.addEventListener('click', () => inp.click());
  inp?.addEventListener('change', async () => {
    const brut = inp.files[0]; inp.value = ''; if (!brut) return;
    const [file] = await preparerFichier(brut); if (!file) return;
    const cur = planningDe(state.data, year, month);
    const id = await saveFile(file);
    await saveDocument({ ...(cur || {}), id: planningId(year, month), kind: 'planning', categorie: 'planning', annee: year, month, titre: `Planning ${MOIS[month - 1]} ${year}`, fileIds: [id] });
    if (cur) await deleteFiles(cur.fileIds || []);
    toast('Planning enregistré'); hooks.render();
  });
  root.querySelector('[data-plan-view]')?.addEventListener('click', () => viewFile(planningDe(state.data, year, month).fileIds[0]));
  root.querySelector('[data-plan-del]')?.addEventListener('click', async () => {
    const cur = planningDe(state.data, year, month);
    if (!(await confirmBox('Retirer le planning de ce mois ?', { ok: 'Retirer', danger: true }))) return;
    await saveDocument({ ...cur, fileIds: [] }); await deleteFiles(cur.fileIds || []); hooks.render();
  });
}

export function renderRecettes(params) {
  const { year, data } = state;
  const month = params[0] === undefined ? defaultMonth(year) : Number(params[0]);
  const list = recettes(data, year, month || null);
  const tot = sumRecettes(list);
  const rate = rateFor(data.settings, year);
  const tvaOn = isAssujetti(data.settings);
  const rows = list.map((r) => `<tr>
    <td>${fmtDate(r.date)}</td><td>${esc(r.facture.numero)}</td>
    <td><a href="#/mission/${r.mission.id}">${esc(r.mission.client)}</a></td>
    <td>${esc(r.mission.adresse || '')}</td><td>${esc(r.mission.siret || '')}</td><td>${esc(r.mission.nature || r.mission.ref || '')}</td>
    <td class="num">${eur(r.ht)}</td>${tvaOn ? `<td class="num">${eur(r.ttc)}</td><td class="num">${eur(r.tva)}</td>` : ''}<td>${esc(r.facture.mode || '')}</td></tr>`).join('');
  const title = month ? `${MOIS[month - 1]} ${year}` : `Année ${year}`;
  const html = `
    <h1>Livre chronologique des recettes</h1>
    ${monthTabs('recettes', month)}
    ${planningCard(year, month)}
    <h2>${title}</h2>
    ${list.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Encaissé le</th><th>N° pièce</th><th>Client</th><th>Adresse</th><th>SIRET</th><th>Nature</th><th class="num">${tvaOn ? 'HT' : 'Montant'}</th>${tvaOn ? '<th class="num">TTC</th><th class="num">TVA</th>' : ''}<th>Mode</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="6">TOTAL RECETTES ENCAISSÉES</td><td class="num">${eur(tot.ht)}</td>${tvaOn ? `<td class="num">${eur(tot.ttc)}</td><td class="num">${eur(tot.tva)}</td>` : ''}<td></td></tr></tfoot>
    </table></div>
    <p class="notice">À déclarer à l'URSSAF pour cette période : <strong>${eur(tot.ht)}</strong> de chiffre d'affaires · cotisations estimées à ${pct(rate)} % : <strong>${eur(round2(tot.ht * rate / 100))}</strong></p>`
      : '<p class="empty">Aucune recette encaissée sur cette période.<br><span class="muted">Une facture apparaît ici dès que sa date d\'encaissement est renseignée (fiche mission → Encaisser).</span></p>'}`;
  return { html, bind(root) { bindPlanning(root, year, month); } };
}

/* ===================== Livre des dépenses ===================== */
export function renderDepenses(params) {
  const { year, data } = state;
  const month = params[0] === undefined ? defaultMonth(year) : Number(params[0]);
  const list = depenses(data, year, month || null);
  const tvaOn = isAssujetti(data.settings);
  const sansJust = list.filter((d) => !(d.fileIds || []).length && !HORS_DEPENSES.includes(d.categorie)).length;
  const rows = list.map((d) => {
    const a = expenseAmounts(d, tvaOn);
    const j = (d.fileIds || []).length
      ? `<button class="link" data-view="${d.fileIds[0]}">📎 ${d.fileIds.length}</button>`
      : (HORS_DEPENSES.includes(d.categorie) ? '<span class="muted">—</span>' : '<span class="badge warn">manquant</span>');
    return `<tr class="click" data-edit="${d.id}">
      <td>${fmtDate(d.date)}</td><td>${esc(d.fournisseur)}<div class="muted">${esc(d.designation || '')}</div></td>
      <td>${esc(CATEGORIES[d.categorie] || d.categorie)}</td>
      ${tvaOn ? `<td class="num">${eur(a.ht)}</td><td class="num">${eur(a.ttc)}</td><td class="num">${eur(a.tva)}</td>` : `<td class="num">${eur(a.ttc)}</td>`}<td>${esc(d.mode || '')}</td><td>${j}</td></tr>`;
  }).join('');

  const s = month ? summarize(data, year, month) : null;
  const byCat = {};
  for (const d of list) { byCat[d.categorie] = round2((byCat[d.categorie] || 0) + expenseAmounts(d).ttc); }
  const catLine = Object.entries(byCat).map(([k, v]) => `<span class="badge">${esc(CATEGORIES[k] || k)} : ${eur(v)}</span>`).join(' ');
  const totPro = round2(list.filter((d) => !HORS_DEPENSES.includes(d.categorie)).reduce((x, d) => x + expenseAmounts(d).ttc, 0));
  const title = month ? `${MOIS[month - 1]} ${year}` : `Année ${year}`;

  const html = `
    <div class="page-head"><h1>Livre chronologique des dépenses</h1><button class="btn primary" data-new>＋ Nouvelle dépense</button></div>
    ${monthTabs('depenses', month)}
    <h2>${title}</h2>
    ${sansJust ? `<div class="notice warn">⚠ ${sansJust} dépense(s) sans justificatif sur cette période. Ouvrez-la pour ajouter une photo ou un PDF.</div>` : ''}
    ${list.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Date</th><th>Fournisseur / désignation</th><th>Catégorie</th>${tvaOn ? '<th class="num">HT</th><th class="num">TTC</th><th class="num">TVA</th>' : '<th class="num">Montant</th>'}<th>Paiement</th><th>Justif.</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="${tvaOn ? 4 : 3}">TOTAL DÉPENSES PROFESSIONNELLES (TTC, hors URSSAF et virements perso)</td><td class="num">${eur(totPro)}</td><td colspan="${tvaOn ? 3 : 2}"></td></tr></tfoot>
    </table></div>
    <p>${catLine}</p>
    ${s ? `<p class="notice">Solde du mois : recettes HT ${eur(s.recettesHT)} − dépenses HT ${eur(s.depensesHT)} − URSSAF dû ${eur(s.urssafDu)} = <strong>${eur(s.tresorerie)}</strong></p>` : ''}`
      : '<p class="empty">Aucune dépense sur cette période.</p>'}`;

  return {
    html,
    bind(root) {
      root.querySelector('[data-new]').addEventListener('click', () => openDepenseForm(null, month));
      root.querySelectorAll('[data-edit]').forEach((tr) => tr.addEventListener('click', (e) => {
        if (e.target.closest('[data-view]')) { viewFile(e.target.closest('[data-view]').dataset.view); return; }
        openDepenseForm(data.depenses.find((d) => d.id === tr.dataset.edit));
      }));
    },
  };
}

export function openDepenseForm(d = null, month = 0, kmMode = false) {
  const { year, data } = state;
  const km0 = kmMode || !!(d && d.categorie === 'km'); // formulaire des frais kilométriques (suivis à part des dépenses)
  const defDate = (() => {
    const t = today();
    if (month && Number(t.slice(0, 4)) === year && Number(t.slice(5, 7)) === month) return t;
    if (month) return `${year}-${String(month).padStart(2, '0')}-01`;
    return Number(t.slice(0, 4)) === year ? t : `${year}-01-01`;
  })();
  const cur = d || { date: defDate, fournisseur: '', designation: '', categorie: km0 ? 'km' : 'autre', montantTTC: '', montantTVA: '', mode: km0 ? '' : 'Carte bancaire', km: '', tauxKm: data.settings.kmRate || '', bareme: !!data.settings.kmCv, cv: data.settings.kmCv || 0, elec: !!data.settings.kmElec, fileIds: [], reference: '' };
  const modal = openModal({
    title: km0 ? (d ? 'Modifier le trajet' : 'Nouveau trajet (frais kilométriques)') : (d ? 'Modifier la dépense' : 'Nouvelle dépense'),
    body: `<form class="form">
      ${field('Date *', `<input name="date" type="date" required value="${esc(cur.date)}">`)}
      ${km0 ? '<input type="hidden" name="categorie" value="km">' : field('Catégorie', `<select name="categorie">${options(Object.entries(CATEGORIES), cur.categorie)}</select>`, 'Impôts et taxes : CFE (avis en novembre, à payer avant la mi-décembre), taxe foncière professionnelle… Pas de TVA sur ces montants.')}
      ${field('Magasin / mission (bénéficiaire)', `<select name="missionId"><option value="">— autre : saisie libre —</option>${[...data.missions].sort((a, b) => String(a.client).localeCompare(String(b.client))).map((m) => `<option value="${esc(m.id)}"${cur.missionId === m.id ? ' selected' : ''}>${esc(m.client)}${m.ref ? ` (${esc(m.ref)})` : ''}${Number(m.kmAR) > 0 ? ` — ${esc(String(m.kmAR).replace('.', ','))} km A/R` : ''}</option>`).join('')}</select>`, 'Choisir un magasin remplit automatiquement le bénéficiaire.')}
      ${field(km0 ? 'Magasin / lieu du déplacement *' : 'Fournisseur / bénéficiaire *', `<input name="fournisseur" required value="${esc(cur.fournisseur)}" autocomplete="off">`)}
      ${field(km0 ? 'Motif du déplacement' : 'Désignation', `<input name="designation" value="${esc(cur.designation)}">`)}
      <div ${km0 ? 'hidden' : ''}>${field('N° de pièce', `<input name="reference" value="${esc(cur.reference || '')}">`)}</div>
      <div id="kmBox" hidden>
        ${field('Nombre de jours dépannés', `<input name="jours" inputmode="decimal" value="${esc(cur.jours || '')}">`, 'Avec un magasin choisi ci-dessus : kilomètres = jours × km aller-retour de la mission.')}
        <p class="muted" id="kmHint" style="margin:-.4rem 0 0"></p>
        ${field('Kilomètres', `<input name="km" inputmode="decimal" value="${esc(cur.km)}">`)}
        ${data.settings.kmCv || cur.bareme ? `<label class="check"><input type="checkbox" name="bareme" ${cur.bareme ? 'checked' : ''}> Calcul automatique selon le barème kilométrique (${esc(CV_LABELS[clampCv(cur.cv || data.settings.kmCv)])}${(d ? cur.elec : data.settings.kmElec) ? ', électrique' : ''})</label>` : '<p class="muted">Astuce : renseignez la puissance de votre véhicule dans les Réglages pour calculer l\'indemnité automatiquement.</p>'}
        <div id="kmAuto" hidden><p class="notice" id="kmCalc" style="margin:0"></p></div>
        <div id="kmManuel">${field('Indemnité (€ / km)', `<input name="tauxKm" inputmode="decimal" value="${esc(cur.tauxKm)}">`)}</div>
      </div>
      <div id="amtBox">
        ${field('Montant TTC (€) *', `<input name="montantTTC" inputmode="decimal" value="${esc(cur.montantTTC)}">`)}
        ${(isAssujetti(data.settings) || data.settings.tvaSimAffiche !== false) ? field('dont TVA (€)', `<input name="montantTVA" inputmode="decimal" value="${esc(cur.montantTVA)}">`, isAssujetti(data.settings) ? 'TVA récupérable indiquée sur le justificatif.' : 'Facultatif : sert uniquement à la simulation de TVA.') : ''}
      </div>
      <div ${km0 ? 'hidden' : ''}>${field('Mode de paiement', `<select name="mode"><option value=""></option>${options(MODES.map((x) => [x, x]), cur.mode)}</select>`)}
      <div class="field"><span>Justificatif(s) : ticket, facture, relevé… (PDF ou photo)</span><div id="fp"></div></div></div>
      <div class="form-actions">${d ? '<button type="button" class="btn danger" data-del>Supprimer</button>' : ''}<span class="spacer"></span>
        <button type="button" class="btn" data-close2>Annuler</button><button class="btn primary">Enregistrer</button></div></form>`,
  });
  const fp = new FilePicker(modal.$('#fp'), { ids: cur.fileIds || [], multiple: true });
  const sel = modal.$('[name=categorie]');
  const syncKm = () => {
    const km = sel.value === 'km';
    modal.$('#kmBox').hidden = !km;
    modal.$('#amtBox').hidden = km;
    modal.$('[name=montantTTC]').required = !km;
    modal.$('[name=km]').required = km;
    const auto = km && !!(modal.$('[name=bareme]') && modal.$('[name=bareme]').checked);
    modal.$('#kmAuto').hidden = !auto;
    modal.$('#kmManuel').hidden = auto;
    modal.$('[name=tauxKm]').required = km && !auto;
    if (auto) calcKm();
  };
  // Aperçu du calcul : on simule la dépense avec les autres trajets de l'année (le barème est cumulatif).
  const kmVehicule = () => ({ cv: d && cur.bareme ? cur.cv : data.settings.kmCv, elec: d && cur.bareme ? !!cur.elec : !!data.settings.kmElec });
  const calcKm = () => {
    const date = modal.$('[name=date]').value || cur.date, km = num(modal.$('[name=km]').value), y = Number(String(date).slice(0, 4));
    const v = kmVehicule();
    const cand = { id: d ? d.id : '__new__', date, categorie: 'km', km, bareme: true, cv: v.cv, elec: v.elec };
    const plan = planKm([...data.depenses.filter((x) => !d || x.id !== d.id), cand], y);
    const r = plan.get(cand.id), b = baremeFor(y);
    modal.$('#kmCalc').innerHTML = km > 0 && r
      ? `Indemnité : <strong>${eur(r.montant)}</strong> (${String(r.taux).replace('.', ',')} €/km en moyenne) — barème ${b.year}${b.exact ? '' : ` ⚠ (barème ${y} non encore disponible)`}, cumulé sur l'année.`
      : 'Saisissez les kilomètres : l\'indemnité sera calculée selon le barème.';
  };
  const cb = modal.$('[name=bareme]');
  if (cb) cb.addEventListener('change', syncKm);
  modal.$('[name=km]').addEventListener('input', () => { if (cb && cb.checked) calcKm(); });
  modal.$('[name=date]').addEventListener('change', () => { if (cb && cb.checked) calcKm(); });
  sel.addEventListener('change', syncKm); syncKm();
  // Virement personnel : pré-remplit le bénéficiaire (réglage), sans écraser une saisie ou une dépense existante.
  const benef = data.settings.beneficiairePerso || '';
  const fourn = modal.$('[name=fournisseur]');
  let auto = !d && cur.categorie === 'perso' && !fourn.value && benef ? (fourn.value = benef, true) : false;
  fourn.addEventListener('input', () => { auto = false; });
  // Magasin / mission : bénéficiaire + kilomètres = jours × aller-retour.
  const msel = modal.$('[name=missionId]'), jours = modal.$('[name=jours]'), kmIn = modal.$('[name=km]');
  const majKm = () => {
    const m = data.missions.find((x) => x.id === msel.value), j = num(jours.value), hint = modal.$('#kmHint');
    if (m && Number(m.kmAR) > 0 && j > 0) {
      const km = Math.round(j * Number(m.kmAR) * 100) / 100;
      kmIn.value = String(km).replace('.', ',');
      hint.textContent = `${String(j).replace('.', ',')} jour(s) × ${String(m.kmAR).replace('.', ',')} km A/R = ${String(km).replace('.', ',')} km`;
    } else hint.textContent = m && !(Number(m.kmAR) > 0) ? 'Les km aller-retour de ce magasin ne sont pas renseignés dans la fiche mission : saisissez les kilomètres à la main.' : '';
    if (cb && cb.checked) calcKm();
  };
  msel.addEventListener('change', () => {
    const m = data.missions.find((x) => x.id === msel.value);
    if (m) { fourn.value = m.client; auto = false; }
    majKm();
  });
  jours.addEventListener('input', majKm);
  sel.addEventListener('change', () => {
    if (!benef || d) return;
    if (sel.value === 'perso' && !fourn.value) { fourn.value = benef; auto = true; }
    else if (sel.value !== 'perso' && auto && fourn.value === benef) { fourn.value = ''; auto = false; }
  });
  modal.$('[data-close2]').addEventListener('click', () => modal.close());
  const del = modal.$('[data-del]');
  if (del) del.addEventListener('click', async () => {
    if (await confirmBox(km0 ? 'Supprimer ce trajet ?' : 'Supprimer cette dépense et ses justificatifs ?', { ok: 'Supprimer', danger: true })) {
      await deleteDepense(d.id); modal.close(); toast(km0 ? 'Trajet supprimé' : 'Dépense supprimée'); hooks.render();
    }
  });
  modal.$('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const isKm = fd.categorie === 'km';
    const auto = isKm && fd.bareme === 'on';
    const ttc = isKm ? (auto ? 0 : round2(num(fd.km) * num(fd.tauxKm))) : num(fd.montantTTC); // en automatique, le montant est calculé à l'enregistrement
    const fileIds = await fp.commit();
    const rec = {
      id: d ? d.id : uid(), date: fd.date, categorie: fd.categorie, fournisseur: fd.fournisseur, designation: fd.designation,
      reference: fd.reference, mode: fd.mode, fileIds,
      montantTTC: ttc, montantTVA: isKm ? 0 : (fd.montantTVA !== undefined ? num(fd.montantTVA) : num(d && d.montantTVA)),
      missionId: fd.missionId || null,
      ...(isKm ? { jours: num(fd.jours) || null, km: num(fd.km), tauxKm: auto ? 0 : num(fd.tauxKm), bareme: auto, ...(auto ? kmVehicule() : {}) } : {}),
    };
    await saveDepense(rec); await fp.cleanup(); modal.close(); toast(km0 ? 'Trajet enregistré' : 'Dépense enregistrée'); hooks.render();
  });
}
