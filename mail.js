// Envoi d'une facture par e-mail : message prérempli (modèle des Réglages) + ouverture de la messagerie choisie.
// Limite technique : un lien de messagerie ne peut pas joindre un fichier ; le PDF est donc partagé (mobile) ou téléchargé (ordinateur) à joindre.
import { state, hooks, saveMission } from './state.js';
import { factureAmounts, isAssujetti, MOIS } from './calc.js';
import { esc, eur, fmtDate, today, downloadBlob, safeName } from './util.js';
import { openModal, toast, field, options } from './ui.js';
import { getFile } from './files.js';

export const MAIL_DEFAUT = {
  mailExpediteur: '', mailFournisseur: 'mailto',
  mailObjet: 'Facture {numero} Prestation de service mois de {mois} - {client}',
  mailMessage: "Bonjour,\n\nVeuillez trouver ci-joint la facture {numero} du {date}, d'un montant de {montant} (prestation de service du mois de {mois}).\n\nCordialement,\n{nom}",
};
export const FOURNISSEURS = [['mailto', "Application de messagerie de l'appareil"], ['gmail', 'Gmail (navigateur)'], ['outlook', 'Outlook / Microsoft 365 (navigateur)']];

export function remplir(modele, vars) {
  return String(modele || '').replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
}

export function variables(settings, m, f) {
  const a = factureAmounts(f, isAssujetti(settings));
  const tva = isAssujetti(settings);
  return {
    numero: f.numero, date: fmtDate(f.date), client: m.client || '', nom: settings.nom || '',
    montant: `${eur(tva ? a.ttc : a.ht)}${tva ? ' TTC' : ''}`,
    mission: m.client || '',                   // « nom de la mission » = nom du client (ex. OPTIQUE PYRENEES PAU)
    ref: m.ref || '',
    mois: MOIS[Number(String(f.date).slice(5, 7)) - 1]?.toLowerCase() || '', // mois de la facture
    annee: String(f.date).slice(0, 4),
  };
}

/** Lien d'ouverture de la messagerie selon le fournisseur choisi. */
export function lienMail({ fournisseur, expediteur, to, objet, message }) {
  const q = encodeURIComponent;
  if (fournisseur === 'gmail') return `https://mail.google.com/mail/?view=cm&fs=1&to=${q(to)}&su=${q(objet)}&body=${q(message)}${expediteur ? `&authuser=${q(expediteur)}` : ''}`;
  if (fournisseur === 'outlook') return `https://outlook.office.com/mail/deeplink/compose?to=${q(to)}&subject=${q(objet)}&body=${q(message)}`;
  return `mailto:${to}?subject=${q(objet)}&body=${q(message)}`;
}

// Anciens modèles par défaut (enregistrés avant la nouvelle présentation) : remplacés par les nouveaux.
const ANCIENS_OBJETS = ['Facture {numero} – {nom}', 'Facture {numero} Prestation de service mois de {mois} - {mission}'];
export const objetModele = (s) => (!s.mailObjet || ANCIENS_OBJETS.includes(s.mailObjet) ? MAIL_DEFAUT.mailObjet : s.mailObjet);
const ANCIEN_MESSAGE_DEBUT = "d'un montant de {montant}";
const ANCIEN_MESSAGE_FIN = '{mois}, {mission}).';
export const messageModele = (s) => (!s.mailMessage || (s.mailMessage.includes(ANCIEN_MESSAGE_DEBUT) && (s.mailMessage.includes('{montant}{mission}') || s.mailMessage.includes(ANCIEN_MESSAGE_FIN))) ? MAIL_DEFAUT.mailMessage : s.mailMessage);

/** E-mail du destinataire : celui de la mission, à défaut celui d'une autre mission du même client. */
export function emailMission(data, m) {
  if (m.email) return m.email;
  const nom = String(m.client || '').trim().toLowerCase();
  const autre = (data.missions || []).find((x) => x.email && String(x.client || '').trim().toLowerCase() === nom);
  return autre ? autre.email : '';
}

export function openEnvoiFacture(m, f) {
  const s = { ...MAIL_DEFAUT, ...state.data.settings };
  s.mailObjet = objetModele(s); s.mailMessage = messageModele(s);
  const destinataire = emailMission(state.data, m);
  const v = variables(s, m, f);
  const modal = openModal({
    title: `Envoyer la facture ${f.numero}`,
    wide: true,
    body: `<form class="form" onsubmit="return false">
      ${field('Destinataire (e-mail du client) *', `<input name="to" type="email" value="${esc(destinataire)}" placeholder="client@exemple.fr" autocomplete="off">`, destinataire ? 'Rempli automatiquement depuis la fiche mission.' : "Pas d'e-mail sur la mission : saisissez-le ici, il sera enregistré sur la mission (ou dans Modifier la mission).")}
      ${field('Objet', `<input name="objet" value="${esc(remplir(s.mailObjet, v))}">`)}
      ${field('Message', `<textarea name="message" rows="8">${esc(remplir(s.mailMessage, v))}</textarea>`)}
      ${field('Messagerie', `<select name="fournisseur">${options(FOURNISSEURS, s.mailFournisseur)}</select>`, s.mailExpediteur ? `Boîte d'envoi : ${esc(s.mailExpediteur)}${s.mailFournisseur === 'gmail' ? '' : ' (avec une messagerie appareil, le compte utilisé est celui de l\'application)'}` : 'Indiquez votre boîte dédiée dans les Réglages pour choisir le bon compte Gmail.')}
      <div class="notice">${f.fileId ? '<strong>1.</strong> Récupérez le PDF de la facture · <strong>2.</strong> ouvrez le message, puis joignez le PDF (un lien de messagerie ne peut pas joindre le fichier automatiquement).' : '⚠ Aucun fichier PDF enregistré sur cette facture : ajoutez-le d\'abord (bouton Modifier).'}</div>
      <div class="form-actions">
        ${f.fileId ? '<button type="button" class="btn" data-pdf>📄 1. PDF (partager / télécharger)</button>' : ''}
        <button type="button" class="btn primary" data-open>✉ 2. Ouvrir le message</button>
        <button type="button" class="btn" data-copy>Copier le message</button>
        <span class="spacer"></span><button type="button" class="btn" data-close2>Fermer</button></div></form>`,
  });
  const val = (n) => modal.$(`[name=${n}]`).value;
  modal.$('[data-close2]').addEventListener('click', () => modal.close());
  const pdf = modal.$('[data-pdf]');
  if (pdf) pdf.addEventListener('click', async () => {
    const rec = await getFile(f.fileId);
    if (!rec) { toast('Fichier introuvable', 'err'); return; }
    const ext = (rec.name.match(/\.\w+$/) || ['.pdf'])[0];
    const name = `${safeName(`Facture ${f.numero}`)}${ext}`;
    const file = new File([rec.blob], name, { type: rec.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: val('objet'), text: val('message') }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    downloadBlob(rec.blob, name); toast('PDF téléchargé : joignez-le au message');
  });
  modal.$('[data-copy]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(val('message')); toast('Message copié'); } catch { toast('Copie impossible', 'err'); }
  });
  modal.$('[data-open]').addEventListener('click', async () => {
    const to = val('to').trim();
    if (!to) { toast("Saisissez l'adresse e-mail du destinataire", 'err'); return; }
    const url = lienMail({ fournisseur: val('fournisseur'), expediteur: s.mailExpediteur, to, objet: val('objet'), message: val('message') });
    window.open(url, val('fournisseur') === 'mailto' ? '_self' : '_blank', 'noopener');
    if (m.email !== to) m.email = to;
    const fac = (m.factures || []).find((x) => x.id === f.id); if (fac) fac.envoyeLe = today();
    await saveMission(m); toast('Message ouvert : joignez le PDF puis envoyez'); hooks.render();
  });
}
