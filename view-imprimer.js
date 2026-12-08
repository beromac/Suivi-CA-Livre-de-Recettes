// Impression : récapitulatif, livres des recettes / dépenses et justificatifs, par mois ou par année.
import { state } from './state.js';
import { MOIS, CATEGORIES, HORS_DEPENSES, recettes, depenses, fraisKm, totauxKm, sumRecettes, summarize, summarizeYear, expenseAmounts, margeTva, margePlafond, rateFor, round2, suiviMois, isAssujetti, relevesAImprimer } from './calc.js';
import { esc, eur, fmtDate, today, pct } from './util.js';
import { getFile, pdfToImages } from './files.js';
import { planningDe, facturesDuMois } from './calc.js';
import { toast } from './ui.js';
import { tvaHtml } from './tva-view.js';
import { chartsHtml } from './charts.js';
import { baremeFor, CV_LABELS, clampCv } from './bareme.js';
import { declarationHtml } from './view-impots.js';

const $ = (s) => document.querySelector(s);

/* ===================== Page « Imprimer » ===================== */
export function render() {
  const { year } = state;
  const now = new Date();
  const defMonth = now.getFullYear() === year ? now.getMonth() + 1 : 0;
  const html = `
    <h1>Imprimer</h1>
    <p class="muted">Choisissez la période et les documents. Un aperçu s'ouvre : « Imprimer » permet aussi d'<strong>enregistrer en PDF</strong> (ordinateur et Android).</p>
    <form class="form card" id="pf">
      <label class="field"><span>Période</span>
        <select name="month"><option value="0"${defMonth === 0 ? ' selected' : ''}>Année ${year} complète</option>
        ${MOIS.map((n, i) => `<option value="${i + 1}"${defMonth === i + 1 ? ' selected' : ''}>${n} ${year}</option>`).join('')}</select></label>
      <label class="field"><span>… jusqu'au mois de <small class="muted">(facultatif)</small></span>
        <select name="monthEnd"><option value="0">— un seul mois —</option>${MOIS.map((n, i) => `<option value="${i + 1}">${n} ${year}</option>`).join('')}</select>
        <small class="muted">Pour imprimer plusieurs mois d'un coup (par exemple des mois sans recette, qui servent de justificatif) : récapitulatif unique + un livre par mois.</small></label>
      <fieldset><legend>Récapitulatifs</legend>
        <label class="check"><input type="checkbox" name="recap" checked> Récapitulatif (recettes, dépenses, URSSAF, trésorerie)</label>
        <label class="check"><input type="checkbox" name="livreRec" checked> Livre chronologique des recettes (classé par date d'encaissement)</label>
        <label class="check"><input type="checkbox" name="livreDep" checked> Livre chronologique des dépenses</label>
        <label class="check"><input type="checkbox" name="groupe" checked> Regrouper récapitulatif + livres des recettes et dépenses sur la même feuille A4 (à la suite, sans saut de page)</label>
        <label class="check"><input type="checkbox" name="planning" checked> Planning du mois en petit en haut de la feuille <span class="muted">(si un planning est enregistré dans Recettes pour ce mois)</span></label>
        <div class="inline-opts"><label>Position <select name="planningPos"><option value="right">à droite</option><option value="left">à gauche</option></select></label>
          <label>Taille <select name="planningTaille"><option value="7.5">petit (7,5 cm)</option><option value="10" selected>moyen (10 cm)</option><option value="13">grand (13 cm)</option><option value="16">très grand (16 cm)</option></select></label></div>
        <label class="check"><input type="checkbox" name="fiscal"> Aide à la déclaration d'impôts (cases à remplir) — année complète</label>
        <label class="check"><input type="checkbox" name="kmFisc" checked> Frais kilométriques (suivis à part, pour la déclaration fiscale)</label>
      </fieldset>
      <fieldset><legend>Justificatifs (une pièce par page)</legend>
        <label class="check"><input type="checkbox" name="jFac" checked> Factures encaissées sur la période</label>
        <label class="check"><input type="checkbox" name="jDevis"> Devis signés des missions concernées</label>
        <label class="check"><input type="checkbox" name="jDep" checked> Justificatifs des dépenses</label>
        <label class="check"><input type="checkbox" name="jRel" checked> Relevés de banque (celui du mois + le mois précédent / suivant s'ils sont cochés)</label>
      </fieldset>
      <div class="form-actions"><button class="btn primary">👁 Aperçu et impression</button></div>
    </form>`;
  return {
    html,
    bind(root) {
      root.querySelector('#pf').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const opts = Object.fromEntries(['recap', 'livreRec', 'livreDep', 'groupe', 'planning', 'kmFisc', 'fiscal', 'jFac', 'jDevis', 'jDep', 'jRel'].map((k) => [k, fd.has(k)]));
        opts.planningPos = fd.get('planningPos'); opts.planningTaille = Number(fd.get('planningTaille')) || 10;
        if (!['recap', 'livreRec', 'livreDep', 'kmFisc', 'fiscal', 'jFac', 'jDevis', 'jDep', 'jRel'].some((k) => opts[k])) { toast('Cochez au moins un document', 'err'); return; }
        openPrint({ year, month: Number(fd.get('month')), monthEnd: Number(fd.get('monthEnd')) || 0, opts });
      });
    },
  };
}

/* ===================== Construction des feuilles ===================== */
let rangeLabel = ''; // libellé d'une période de plusieurs mois (ex. « Janvier à mars 2026 »)
const periodLabel = (year, month) => rangeLabel || (month ? `${MOIS[month - 1]} ${year}` : `Année ${year}`);

let compact = false; // en-tête réduit quand plusieurs documents partagent la même feuille
function docHead(title, year, month) {
  if (compact) return `<h2 class="combo-title">${esc(title)} <span class="muted">— ${esc(periodLabel(year, month))}</span></h2>`;
  const s = state.data.settings;
  return `<div class="doc-head"><div><h1>${esc(title)}</h1><div class="muted">${esc(periodLabel(year, month))}</div></div>
    <div class="muted right">${esc(s.nom || '')}${s.activite ? `<br>${esc(s.activite)}` : ''}${s.siret ? `<br>SIRET ${esc(s.siret)}` : ''}${s.adresse ? `<br>${esc(s.adresse)}` : ''}<br>Édité le ${fmtDate(today())}</div></div>`;
}

/** Factures émises dans le mois : jours travaillés, date du paiement réel, délai. */
function joursHtml(data, year, month) {
  const l = facturesDuMois(data, year, month);
  if (!l.length) return '';
  const nbj = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
  const tot = l.reduce((t, x) => ({ j: t.j + x.jours, ht: t.ht + x.ht, paye: t.paye + (x.datePaiement ? x.ht : 0) }), { j: 0, ht: 0, paye: 0 });
  const estim = l.some((x) => x.joursEstimes && x.jours);
  return `<h2>Jours travaillés et paiement des factures de ${MOIS[month - 1].toLowerCase()}</h2>
    <div class="table-wrap"><table><thead><tr><th>Facture</th><th>Client</th><th>Date facture</th><th class="num">Jours travaillés</th><th class="num">Montant HT</th><th>Payée le (réel)</th><th class="num">Délai</th></tr></thead><tbody>
    ${l.map((x) => `<tr><td>${esc(x.facture.numero)}</td><td>${esc(x.mission.client)}</td><td>${fmtDate(x.facture.date)}</td><td class="num">${x.jours ? `${x.joursEstimes ? '≈ ' : ''}${nbj(x.jours)}` : '—'}</td><td class="num">${eur(x.ht)}</td>
      <td>${x.datePaiement ? fmtDate(x.datePaiement) : '<em>non encore payée</em>'}</td><td class="num">${x.delai != null ? `${x.delai} j` : ''}</td></tr>`).join('')}
    </tbody><tfoot><tr><td colspan="3">TOTAL</td><td class="num">${nbj(tot.j)}</td><td class="num">${eur(tot.ht)}</td><td colspan="2">${eur(tot.paye)} payés${tot.ht - tot.paye > 0.005 ? ` · ${eur(tot.ht - tot.paye)} en attente` : ''}</td></tr></tfoot></table></div>
    ${estim ? '<p class="muted">≈ : jours estimés (montant ÷ TJM) ; saisissez les jours exacts sur la facture (fiche mission).</p>' : ''}`;
}

/** Récapitulatif de plusieurs mois consécutifs : une ligne par mois, même sans recette (justificatif d'absence d'activité). */
function recapPeriode(year, months) {
  const { data } = state;
  const ss = months.map((m) => ({ m, s: summarize(data, year, m) }));
  const tot = ss.reduce((t, { s }) => ({ rec: t.rec + s.recettesHT, du: t.du + s.urssafDu, paye: t.paye + s.urssafPaye, dep: t.dep + s.depensesHT, perso: t.perso + s.perso, treso: t.treso + s.tresorerie }), { rec: 0, du: 0, paye: 0, dep: 0, perso: 0, treso: 0 });
  rangeLabel = `${MOIS[months[0] - 1]} à ${MOIS[months[months.length - 1] - 1].toLowerCase()} ${year}`;
  const head = docHead('Récapitulatif mensuel', year, months[0]);
  rangeLabel = '';
  const jours = months.map((m) => joursHtml(data, year, m)).join('');
  return { land: false, html: `${head}
    <div class="table-wrap"><table><thead><tr><th>Mois</th><th class="num">Recettes encaissées HT</th><th class="num">URSSAF dus</th><th class="num">URSSAF payés</th><th class="num">Dépenses HT</th><th class="num">Virements perso</th><th class="num">Solde</th></tr></thead><tbody>
      ${ss.map(({ m, s }) => `<tr><td>${MOIS[m - 1]} ${year}</td><td class="num">${eur(s.recettesHT)}</td><td class="num">${eur(s.urssafDu)}</td><td class="num">${eur(s.urssafPaye)}</td><td class="num">${eur(s.depensesHT)}</td><td class="num">${eur(s.perso)}</td><td class="num">${eur(s.tresorerie)}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>TOTAL</td><td class="num">${eur(tot.rec)}</td><td class="num">${eur(tot.du)}</td><td class="num">${eur(tot.paye)}</td><td class="num">${eur(tot.dep)}</td><td class="num">${eur(tot.perso)}</td><td class="num">${eur(tot.treso)}</td></tr></tfoot></table></div>
    ${tot.rec === 0 ? `<p><strong>Aucune recette encaissée</strong> sur la période ${MOIS[months[0] - 1].toLowerCase()} – ${MOIS[months[months.length - 1] - 1].toLowerCase()} ${year} : chiffre d'affaires à déclarer = 0,00 €.</p>` : ''}
    ${jours}` };
}

function recapSheet(year, month) {
  const { data } = state;
  const t = margeTva(data, year);
  const plaf = margePlafond(data, year);
  if (!month) {
    const ys = summarizeYear(data, year);
    const rows = ys.months.map((m) => `<tr><td>${MOIS[m.month - 1]}</td><td class="num">${eur(m.recettesHT)}</td><td class="num">${eur(m.depensesHT)}</td><td class="num">${eur(m.urssafDu)}</td><td class="num">${eur(m.tresorerie)}</td><td class="num">${eur(m.perso)}</td></tr>`).join('');
    const x = ys.total;
    return { land: false, html: `${docHead('Récapitulatif annuel', year, 0)}
      <div class="table-wrap"><table><thead><tr><th>Mois</th><th>Recettes HT</th><th>Dépenses HT</th><th>URSSAF (${pct(x.rate)} %)</th><th>Trésorerie</th><th>Vir. perso</th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><td>TOTAL</td><td class="num">${eur(x.recettesHT)}</td><td class="num">${eur(x.depensesHT)}</td><td class="num">${eur(x.urssafDu)}</td><td class="num">${eur(x.tresorerie)}</td><td class="num">${eur(x.perso)}</td></tr></tfoot></table></div>
      ${chartsHtml(data, year)}
      <h2>Travail prévu et argent encaissé</h2>
      <div class="table-wrap"><table><thead><tr><th>Mois</th><th>Devis prévus HT</th><th>Facturé HT</th><th>Encaissé HT</th><th>Vir. perso</th><th>Écart cumulé</th></tr></thead><tbody>
      ${suiviMois(data, year).map((x) => `<tr><td>${MOIS[x.month - 1]}</td><td class="num">${eur(x.devisHT)}</td><td class="num">${eur(x.factureHT)}</td><td class="num">${eur(x.encaisseHT)}</td><td class="num">${eur(x.perso)}</td><td class="num">${eur(x.ecartCumule)}</td></tr>`).join('')}</tbody></table></div>
      ${tvaHtml(data, year)}
      <p class="muted">Recettes = factures encaissées dans le mois (date d'encaissement), hors TVA. Dépenses hors paiements URSSAF et virements personnels. Trésorerie = recettes − dépenses − cotisations URSSAF dues.</p>
      <p>Cotisations URSSAF payées sur l'année : <strong>${eur(x.urssafPaye)}</strong> · reste estimé : <strong>${eur(round2(x.urssafDu - x.urssafPaye))}</strong>
      ${!isAssujetti(data.settings) && t.seuil ? `<br>Marge avant le seuil de franchise de TVA (${eur(t.seuil)}) : <strong>${t.reste >= 0 ? eur(t.reste) : 'seuil dépassé de ' + eur(-t.reste)}</strong>${t.reste >= 0 && t.jours != null ? ` (≈ ${String(t.jours).replace('.', ',')} jours à ${eur(t.tjm)})` : ''}` : ''}${plaf.plafond ? `<br>Plafond de chiffre d'affaires du régime micro-entrepreneur (${eur(plaf.plafond)}) : <strong>${plaf.reste >= 0 ? 'reste ' + eur(plaf.reste) : 'dépassé de ' + eur(-plaf.reste)}</strong> (${Math.round(plaf.pct * 100)} % utilisés)` : ''}</p>` };
  }
  const s = summarize(data, year, month);
  const tvaOn = isAssujetti(data.settings);
  const line = (l, v, strong) => `<tr><td${strong ? ' class="strong"' : ''}>${l}</td><td class="num${strong ? ' strong' : ''}">${v}</td></tr>`;
  return { land: false, html: `${docHead('Récapitulatif mensuel', year, month)}
    <div class="table-wrap"><table><tbody>
      ${line('Recettes encaissées HT (chiffre d\'affaires à déclarer)', eur(s.recettesHT), true)}
      ${tvaOn ? line('dont TVA collectée', eur(s.recettesTVA)) + line('Recettes encaissées TTC', eur(s.recettesTTC)) : ''}
      ${line(`Cotisations URSSAF dues (${pct(s.rate)} %)`, eur(s.urssafDu))}
      ${line('Cotisations URSSAF payées ce mois', eur(s.urssafPaye))}
      ${line('Dépenses HT (hors URSSAF et virements perso)', eur(s.depensesHT))}
      ${line('Virements personnels', eur(s.perso))}
      ${line('Solde du mois (recettes − dépenses − URSSAF dû)', eur(s.tresorerie), true)}
    </tbody></table></div>
    ${joursHtml(data, year, month)}` };
}

function byMonth(list, getDate) {
  const groups = new Map();
  for (const x of list) {
    const m = Number(getDate(x).slice(5, 7));
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push(x);
  }
  return [...groups].sort((a, b) => a[0] - b[0]);
}

function recettesSheet(year, month) {
  const { data } = state;
  const tvaOn = isAssujetti(data.settings);
  const rate = rateFor(data.settings, year);
  const list = recettes(data, year, month || null);
  const amounts = (x) => (tvaOn ? `<td class="num">${eur(x.ht)}</td><td class="num">${eur(x.ttc)}</td><td class="num">${eur(x.tva)}</td>` : `<td class="num">${eur(x.ht)}</td>`);
  const row = (r) => `<tr><td>${fmtDate(r.date)}</td><td>${esc(r.facture.numero)}<div class="muted">${fmtDate(r.facture.date)}</div></td><td>${esc(r.mission.client)}</td><td>${esc(r.mission.adresse || '')}</td><td>${esc(r.mission.siret || '')}</td><td>${esc(r.mission.nature || r.mission.ref || '')}</td>
    ${amounts(r)}<td>${esc(r.facture.mode || '')}</td><td class="num">${eur(round2(r.ht * rate / 100))}</td></tr>`;
  const sub = (label, rs) => { const t = sumRecettes(rs); return `<tr class="sub"><td colspan="6">${label}</td>${amounts(t)}<td></td><td class="num">${eur(round2(t.ht * rate / 100))}</td></tr>`; };
  let body = '';
  if (month) body = list.map(row).join('');
  else for (const [m, rs] of byMonth(list, (r) => r.date)) body += rs.map(row).join('') + sub(`Total ${MOIS[m - 1]}`, rs);
  const tot = sumRecettes(list);
  const heads = tvaOn ? '<th>Montant HT</th><th>Montant TTC</th><th>TVA</th>' : '<th>Montant</th>';
  return { land: true, html: `${docHead('Livre chronologique des recettes', year, month)}
    ${list.length ? `<div class="table-wrap"><table><thead><tr><th>Date d'encaissement</th><th>Réf. pièce / date facture</th><th>Client</th><th>Adresse</th><th>SIRET</th><th>Nature</th>${heads}<th>Mode d'encaissement</th><th>URSSAF ${pct(rate)} %</th></tr></thead>
      <tbody>${body}</tbody><tfoot><tr><td colspan="6">TOTAL RECETTES ENCAISSÉES</td>${amounts(tot)}<td></td><td class="num">${eur(round2(tot.ht * rate / 100))}</td></tr></tfoot></table></div>`
      : '<p class="muted">Aucune recette encaissée sur cette période.</p>'}` };
}

function depensesSheet(year, month) {
  const { data } = state;
  const tvaOn = isAssujetti(data.settings);
  const list = depenses(data, year, month || null);
  const amounts = (a) => (tvaOn ? `<td class="num">${eur(a.ht)}</td><td class="num">${eur(a.tva)}</td><td class="num">${eur(a.ttc)}</td>` : `<td class="num">${eur(a.ttc)}</td>`);
  const row = (d) => {
    const a = expenseAmounts(d, tvaOn);
    return `<tr><td>${fmtDate(d.date)}</td><td>${esc(d.reference || '')}</td><td>${esc(d.fournisseur)}<div class="muted">${esc(d.designation || '')}${d.categorie === 'km' ? (d.bareme ? ` (${d.jours ? `${d.jours} j, ` : ''}${d.km} km, barème ${baremeFor(String(d.date).slice(0, 4)).year}, ${d.cv} CV${d.cv >= 7 ? ' et plus' : d.cv <= 3 ? ' et moins' : ''}${d.elec ? ' électrique' : ''})` : ` (${d.jours ? `${d.jours} j, ` : ''}${d.km} km × ${d.tauxKm} €)`) : ''}</div></td>
      <td>${esc(CATEGORIES[d.categorie] || d.categorie)}</td>${amounts(a)}<td>${esc(d.mode || '')}</td><td>${(d.fileIds || []).length ? 'oui' : 'non'}</td></tr>`;
  };
  const totals = (rs) => {
    const pro = rs.filter((d) => !HORS_DEPENSES.includes(d.categorie)).map((d) => expenseAmounts(d, tvaOn));
    return { ht: round2(pro.reduce((s, a) => s + a.ht, 0)), tva: round2(pro.reduce((s, a) => s + a.tva, 0)), ttc: round2(pro.reduce((s, a) => s + a.ttc, 0)) };
  };
  const sub = (label, rs) => `<tr class="sub"><td colspan="4">${label}</td>${amounts(totals(rs))}<td colspan="2"></td></tr>`;
  let body = '';
  if (month) body = list.map(row).join('');
  else for (const [m, rs] of byMonth(list, (d) => d.date)) body += rs.map(row).join('') + sub(`Total ${MOIS[m - 1]}`, rs);
  const heads = tvaOn ? '<th>Montant HT</th><th>TVA</th><th>Montant TTC</th>' : '<th>Montant</th>';
  return { land: true, html: `${docHead('Livre chronologique des dépenses', year, month)}
    ${list.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Réf. pièce</th><th>Fournisseur, désignation</th><th>Nature</th>${heads}<th>Mode de paiement</th><th>Justificatif</th></tr></thead>
      <tbody>${body}</tbody><tfoot><tr><td colspan="4">TOTAL DÉPENSES PROFESSIONNELLES (hors URSSAF et virements perso)</td>${amounts(totals(list))}<td colspan="2"></td></tr></tfoot></table></div>`
      : '<p class="muted">Aucune dépense sur cette période.</p>'}` };
}

function kmSheet(year, month) {
  const { data } = state;
  const list = fraisKm(data, year, month || null);
  const nb = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
  const calc = (d) => (d.bareme ? `barème ${baremeFor(String(d.date).slice(0, 4)).year}, ${CV_LABELS[clampCv(d.cv)]}${d.elec ? ', électrique' : ''}` : `${pct(d.tauxKm)} €/km`);
  const row = (d) => `<tr><td>${fmtDate(d.date)}</td><td>${esc(d.fournisseur)}</td><td>${esc(d.designation || '')}</td><td class="num">${d.jours ? nb(d.jours) : ''}</td><td class="num">${nb(d.km)}</td><td>${esc(calc(d))}</td><td class="num">${eur(d.montantTTC)}</td></tr>`;
  const line = (label, rs) => { const t = totauxKm(rs); return `<tr class="sub"><td colspan="3">${label}</td><td class="num">${t.jours ? nb(t.jours) : ''}</td><td class="num">${nb(t.km)}</td><td></td><td class="num">${eur(t.indemnites)}</td></tr>`; };
  let body = '';
  if (month) body = list.map(row).join('');
  else for (const [m, rs] of byMonth(list, (d) => d.date)) body += rs.map(row).join('') + line(`Total ${MOIS[m - 1]}`, rs);
  const t = totauxKm(list);
  return { land: true, html: `${docHead('Frais kilométriques (déclaration fiscale)', year, month)}
    <div class="table-wrap"><table><thead><tr><th>Date</th><th>Magasin / lieu</th><th>Motif</th><th>Jours</th><th>Km</th><th>Calcul</th><th>Indemnité</th></tr></thead>
      <tbody>${body}</tbody><tfoot><tr><td colspan="3">TOTAL ${esc(periodLabel(year, month).toUpperCase())}</td><td class="num">${t.jours ? nb(t.jours) : ''}</td><td class="num">${nb(t.km)}</td><td></td><td class="num">${eur(t.indemnites)}</td></tr></tfoot></table></div>
    <p class="muted">Indemnités calculées selon le barème kilométrique. Ces frais sont suivis à part : ils ne sont pas inclus dans les dépenses, la trésorerie ni la TVA.</p>` };
}

/** Liste des justificatifs à imprimer, dans l'ordre chronologique. */
function collectPieces(year, month, opts) {
  const { data } = state;
  const tvaOn = isAssujetti(data.settings);
  const pieces = [];
  const rec = recettes(data, year, month || null);
  if (opts.jFac) {
    for (const r of rec) pieces.push({ date: r.date, kind: 'Facture', title: `Facture ${r.facture.numero} — ${r.mission.client}`,
      meta: `${tvaOn ? `${eur(r.ht)} HT · ${eur(r.ttc)} TTC` : eur(r.ht)} · émise le ${fmtDate(r.facture.date)} · encaissée le ${fmtDate(r.date)}${r.facture.mode ? ` (${r.facture.mode})` : ''}`, fileIds: [r.facture.fileId] });
  }
  if (opts.jDevis) {
    const seen = new Set();
    for (const r of rec) {
      for (const d of r.mission.devis || []) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        pieces.push({ date: d.dateSignature || r.date, kind: 'Devis', title: `Devis ${d.numero || ''} signé — ${r.mission.client}`, meta: `${eur(d.montantHT)} HT · signé le ${fmtDate(d.dateSignature)}`, fileIds: [d.fileId] });
      }
    }
  }
  if (opts.jDep) {
    for (const d of depenses(data, year, month || null)) {
      if (HORS_DEPENSES.includes(d.categorie) && !(d.fileIds || []).length) continue;
      const a = expenseAmounts(d, tvaOn);
      pieces.push({ date: d.date, kind: 'Dépense', title: `${d.fournisseur}${d.designation ? ' — ' + d.designation : ''}`, meta: `${fmtDate(d.date)} · ${eur(a.ttc)}${tvaOn ? ' TTC' : ''} · ${CATEGORIES[d.categorie] || d.categorie}${d.mode ? ' · ' + d.mode : ''}`, fileIds: d.fileIds || [] });
    }
  }
  if (opts.jRel) {
    for (const r of relevesAImprimer(data.releves || [], year, month)) {
      const raisons = r.raisons.map((x) => `des encaissements de ${MOIS[x.mois - 1]} ${x.year} y figurent`);
      pieces.push({ date: `${r.year}-${String(r.month).padStart(2, '0')}-31`, kind: 'Relevé de banque', title: `${MOIS[r.month - 1]} ${r.year}`,
        meta: raisons.length ? `Joint car ${raisons.join(' ; ')}` : 'Relevé bancaire du mois', fileIds: r.fileIds });
    }
  }
  return pieces;
}

/** Rogne le blanc en bas d'une image (les plannings PDF laissent souvent la moitié de la page vide) pour une vignette plus compacte. */
async function rognerBlanc(src) {
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    const { data } = g.getImageData(0, 0, c.width, c.height);
    let last = 0;
    for (let y = c.height - 1; y >= 0 && !last; y--) for (let x = 0; x < c.width; x += 2) { const i = (y * c.width + x) * 4; if (data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235) { last = y; break; } }
    const h = Math.min(c.height, last + Math.round(c.height * 0.01));
    if (!last || h > c.height * 0.97) return src;
    const o = document.createElement('canvas'); o.width = c.width; o.height = h; o.getContext('2d').drawImage(c, 0, 0);
    return o.toDataURL('image/jpeg', 0.9);
  } catch { return src; }
}

async function pieceImages(fileId, urls) {
  if (!fileId) return '<p class="miss">⚠ Justificatif manquant (aucun fichier enregistré).</p>';
  const f = await getFile(fileId);
  if (!f) return '<p class="miss">⚠ Fichier introuvable.</p>';
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
    try { return (await pdfToImages(f.blob)).map((src) => `<img src="${src}" alt="${esc(f.name)}">`).join(''); }
    catch { return `<p class="miss">⚠ PDF illisible : ${esc(f.name)}</p>`; }
  }
  const url = URL.createObjectURL(f.blob);
  urls.push(url);
  return `<img src="${url}" alt="${esc(f.name)}">`;
}

/* ===================== Aperçu / impression ===================== */
let wired = false;
let token = 0;
let urls = [];

function closePreview() {
  token++;
  $('#print-overlay').hidden = true;
  $('#print-root').innerHTML = '';
  document.body.classList.remove('modal-open');
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
}

function wire() {
  if (wired) return;
  wired = true;
  $('#pvClose').addEventListener('click', closePreview);
  $('#pvPrint').addEventListener('click', () => window.print());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#print-overlay').hidden) closePreview(); });
}

export async function openPrint({ year, month, monthEnd = 0, opts }) {
  const months = month && monthEnd > month ? Array.from({ length: monthEnd - month + 1 }, (_, i) => month + i) : null;
  wire();
  const my = ++token;
  const root = $('#print-root');
  const status = $('#pvStatus');
  const btn = $('#pvPrint');
  $('#print-overlay').hidden = false;
  document.body.classList.add('modal-open');
  root.innerHTML = '';
  btn.disabled = true;
  urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
  const add = (html, land = false) => { const s = document.createElement('section'); s.className = `sheet${land ? ' land' : ''}`; s.innerHTML = html; root.appendChild(s); return s; };

  try {
    status.textContent = 'Préparation…';
    // Planning du mois (PDF ou photo enregistré dans Recettes), affiché en miniature en haut de la première feuille
    let vignette = '';
    if (opts.planning && month && !months) {
      const pl = planningDe(state.data, year, month);
      const f = pl && await getFile(pl.fileIds[0]);
      if (f) {
        let src;
        if (f.type === 'application/pdf') { try { src = (await pdfToImages(f.blob, 2.8))[0]; } catch { src = null; } }
        else src = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(f.blob); });
        if (src) src = await rognerBlanc(src);
        if (src) vignette = `<div class="planning-mini ${opts.planningPos === 'left' ? 'left' : 'right'}" style="width:${opts.planningTaille || 10}cm"><img src="${src}" alt="Planning ${MOIS[month - 1]} ${year}"></div>`;
      }
    }
    const bloc = [];
    if (opts.recap) bloc.push(months ? () => recapPeriode(year, months) : recapSheet);
    if (opts.livreRec) bloc.push(...(months ? months.map((m) => () => recettesSheet(year, m)) : [recettesSheet]));
    if (opts.livreDep) bloc.push(...(months ? months.map((m) => () => depensesSheet(year, m)) : [depensesSheet]));
    if (opts.groupe && bloc.length > 1) {
      // Une seule feuille A4 (paysage, tableaux larges) : le contenu s'enchaîne, la page ne change que s'il déborde.
      compact = false;
      let html = '';
      bloc.forEach((fn, i) => { compact = i > 0; html += `<div class="combo-part">${i === 0 ? vignette : ''}${fn(year, month).html}</div>`; });
      compact = false;
      add(html, true).classList.add('combo');
    } else {
      bloc.forEach((fn, i) => { const s = fn(year, month); add((i === 0 ? vignette : '') + s.html, s.land); });
    }
    if (opts.fiscal && !month) add(`${docHead('Aide à la déclaration de revenus', year, 0)}${declarationHtml(state.data, year, { print: true })}`, false);
    for (const m of months || [month]) if (opts.kmFisc && fraisKm(state.data, year, m || null).length) { const s = kmSheet(year, m); add(s.html, s.land); }

    const pieces = months ? months.flatMap((m) => collectPieces(year, m, opts)) : collectPieces(year, month, opts);
    let n = 0;
    for (const p of pieces) {
      if (my !== token) return;
      status.textContent = `Justificatifs ${++n} / ${pieces.length}…`;
      const files = p.fileIds.length ? p.fileIds : [null];
      let imgs = '';
      for (const id of files) imgs += await pieceImages(id, urls);
      add(`<figure class="piece"><figcaption>${esc(p.kind)} — ${esc(p.title)}<div class="muted">${esc(p.meta)}</div></figcaption>${imgs}</figure>`);
    }
    if (my !== token) return;
    if (!root.children.length) add('<p class="muted">Rien à imprimer pour cette sélection.</p>');
    await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    status.textContent = `${root.children.length} page(s) de documents prêtes`;
    btn.disabled = false;
  } catch (e) {
    console.error(e);
    status.textContent = `Erreur : ${e.message || e}`;
  }
}
