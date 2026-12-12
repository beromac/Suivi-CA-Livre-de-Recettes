# 📒 Livre de recettes

Application web (PC et Android) qui reprend la structure de votre fichier Excel « livre de compte » :

- **Missions** : pour chaque client, les **devis signés** et les **factures** (PDF ou photo prise avec le téléphone).
- **Encaissement** : vous notez la **date d'encaissement** de chaque facture. Le chiffre d'affaires est compté **dans le mois de cette date**, pas dans celui de la facture.
- **Livre chronologique des recettes** et **des dépenses**, mois par mois, comme dans l'Excel (dépenses avec justificatif, frais kilométriques, virements perso, paiements URSSAF).
- **URSSAF** : pour chaque mois (ou trimestre), le chiffre d'affaires à déclarer et les cotisations estimées, avec l'échéance habituelle.
- **Relevés de banque** : dans le tableau mensuel du Récapitulatif, une colonne permet de joindre le relevé du mois (PDF ou photos). Une alerte « manquant » signale les mois avec activité sans relevé. Deux cases (« ◀ préc. » / « suiv. ▶ ») indiquent si des encaissements du mois figurent sur le relevé du mois d'avant ou d'après : à l'impression d'un mois, ces relevés voisins sont joints avec celui du mois. Ils sont sauvegardés, synchronisés et imprimables avec les justificatifs.
- **Graphiques** (Récap et impression annuelle) : évolution mensuelle du CA, des dépenses et de l'URSSAF ; CA cumulé avec la ligne du seuil de TVA ; camembert de répartition du CA par client (les clients au-delà du 7ᵉ sont regroupés en « Autres ») ; camembert des dépenses par catégorie (« où je dépense le plus »). Les 4 graphiques tiennent sur une seule page A4 à l'impression. Cliquez sur un client de la légende pour ouvrir sa mission.
- **Frais km à part** (onglet 🚗 Frais km) : les trajets ont leur propre page, avec total des kilomètres et des indemnités de l'année, et une feuille imprimable. Ils ne comptent ni dans les dépenses, ni dans la trésorerie, ni dans la TVA : ils servent uniquement à la déclaration fiscale.
- **Encarts du Récap colorés** : une couleur par thème (CA, URSSAF, dépenses, trésorerie, virements perso, seuil de TVA, plafond), adaptée au mode sombre.
- **Virements personnels cumulés** : une carte du Récap affiche le total de l'année, à côté de « Avant le seuil de TVA ».
- **Frais kilométriques automatiques** : renseignez la puissance fiscale (3 à 7 CV et plus, électrique ou non) dans ⚙ Réglages ; en saisissant les kilomètres d'une dépense « Frais kilométriques », l'indemnité est calculée d'après le barème kilométrique de l'année de la dépense. Le barème est cumulatif sur l'année et par véhicule (taux dégressif après 5 000 puis 20 000 km) : en ajoutant ou modifiant un trajet, les indemnités des autres trajets de l'année sont recalculées. Calcul manuel (€/km) possible en décochant la case. Barèmes intégrés : 2023 à 2026 (inchangés) ; pour une nouvelle année, ajoutez-la dans `js/bareme.js` (tableau `BAREMES`) ; en attendant, le dernier barème connu est utilisé et un avertissement s'affiche.
- **Bénéficiaire des virements personnels** : renseigné une fois dans ⚙ Réglages (« Mon activité »), il est pré-rempli dans le champ bénéficiaire dès que vous choisissez la catégorie « virement personnel » (sans écraser ce que vous avez tapé).
- **Magasin dépanné et jours** : dans la fiche d'une mission, indiquez les **km aller-retour** jusqu'au magasin. Dans une dépense, le menu « Magasin / mission » remplit le bénéficiaire ; pour les frais kilométriques, saisissez le **nombre de jours dépannés** : les km (jours × km aller-retour) puis l'indemnité du barème sont calculés automatiquement.
- **Taux URSSAF automatiques** : dans ⚙ Réglages, choisissez la forme de votre auto-entreprise (vente, prestations commerciales ou artisanales, profession libérale SSI ou CIPAV, meublé de tourisme classé). Le taux prélevé = cotisations sociales + contribution à la formation professionnelle (+ versement libératoire si coché) ; il s'ajuste selon l'année de chaque encaissement (ex. libéral SSI : 24,8 % en 2025, 25,8 % en 2026). Taux intégrés : 2025 et 2026. Pour une nouvelle année, ajoutez-la dans `js/taux.js` (tableau `TAUX`) ; en attendant, les derniers taux connus sont utilisés avec un avertissement. Un taux saisi pour une année (ex. ACRE) reste prioritaire. Le **seuil de franchise de TVA** suit aussi la forme choisie : 37 500 € (majoré 41 250 €) pour les prestations de services, 85 000 € (majoré 93 500 €) pour la vente de marchandises et l'hébergement ; à ajuster dans `js/taux.js` (`SEUILS_TVA`) quand ils changent. Sans forme choisie, le seuil manuel est utilisé. Le **plafond de chiffre d'affaires** du régime micro-entrepreneur (2026 : 83 600 € pour les services, 203 100 € pour la vente et l'hébergement) s'affiche aussi selon la forme, dans le Récap, sur le graphique du CA cumulé (avec le seuil de TVA) et à l'impression ; à mettre à jour dans `js/taux.js` (`PLAFONDS_CA`).
- **Documents administratifs** (onglet 🗂 Documents) : attestations URSSAF, assurance RCP, impôts, Kbis / INSEE, banque, contrats… avec fichiers (PDF ou photo), organisme, n° de contrat et **date d'échéance** : une alerte s'affiche dans le Récap et sur la page 60 jours avant l'expiration. Sauvegardés et synchronisés comme le reste.
- **Récapitulatif annuel** (recettes, dépenses, URSSAF, trésorerie, marge avant le seuil de TVA).
- **Travail prévu et argent encaissé** : un tableau par mois compare les devis prévus, le facturé et l'encaissé, avec l'écart cumulé (travaillé mais pas encore en trésorerie). Un devis compte dans son mois de réalisation prévu (champ facultatif du devis) ou, à défaut, dans son mois de signature.
- **Case « Je suis soumis à la TVA »** (Réglages) : décochée (franchise en base, par défaut), aucune TVA n'apparaît nulle part (factures, livres, récapitulatifs, impressions) et le TTC égale le HT ; cochée, la TVA des factures et des dépenses s'affiche partout et le tableau « TVA à déclarer » remplace la simulation.
- **Simulation de TVA** (en franchise, désactivable) : si vous sortiez de la franchise, la TVA à reverser (collectée sur les encaissements − déductible sur les dépenses) mois par mois, avec le crédit de TVA à récupérer le cas échéant.
- **Impression / PDF** du récapitulatif, des livres et de tous les justificatifs, par mois ou par année.
- **Années** : changez d'année avec les flèches en haut ; chaque année a ses propres totaux.
- Fonctionne **hors-ligne** une fois ouverte, s'installe comme une application sur Android et sur PC.

Les données restent **sur votre appareil** (base du navigateur). Pour les retrouver sur PC *et* Android, activez la synchronisation (étape 3) ou faites des sauvegardes `.zip`.

---

## 1. Mettre l'application en ligne (GitHub Pages) — une seule fois

1. Sur github.com, créez un dépôt (par ex. `livre-recettes`). Il peut être public : il ne contient **que le code**, jamais vos données.
2. Envoyez-y tout le contenu de ce dossier (bouton *Add file → Upload files*, puis *Commit changes*). `index.html` doit être à la racine du dépôt.
3. *Settings → Pages* : *Source* = **Deploy from a branch**, branche **main**, dossier **/ (root)** → *Save*.
4. Après 1 à 2 minutes, l'adresse apparaît en haut de la page : `https://VOTRE-COMPTE.github.io/livre-recettes/`.

## 2. Installer sur Android et sur PC

- **Android (Chrome)** : ouvrez l'adresse, menu ⋮ → *Ajouter à l'écran d'accueil* (ou *Installer l'application*).
- **PC (Chrome / Edge)** : ouvrez l'adresse, cliquez sur l'icône d'installation à droite de la barre d'adresse.

## 3. Retrouver les mêmes données sur PC et Android (synchronisation)

À faire une fois, puis sur chaque appareil :

1. Créez un **deuxième dépôt, PRIVÉ**, uniquement pour vos données (par ex. `mes-donnees-compta`), avec *Add a README file* coché.
   ⚠ Ne mettez jamais vos données dans un dépôt public.
2. GitHub → *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token* :
   - *Repository access* : **Only select repositories** → votre dépôt de données ;
   - *Permissions → Repository permissions → Contents* : **Read and write** ;
   - copiez le jeton (`github_pat_…`).
3. Dans l'application : **⚙ Réglages → Synchronisation** : compte GitHub, nom du dépôt de données, branche (`main`), jeton → *Enregistrer et synchroniser*.
4. Répétez l'étape 3 sur l'autre appareil. Ensuite, chaque modification est envoyée automatiquement (quelques secondes après) et récupérée à l'ouverture de l'application.

Fonctionnement : chaque mission / dépense est fusionnée individuellement (la modification la plus récente gagne) ; les suppressions et les justificatifs sont aussi synchronisés. Le jeton reste enregistré **uniquement sur l'appareil** où vous l'avez saisi : si un appareil est perdu, révoquez le jeton sur GitHub.

## 4. Utilisation au quotidien

1. **Missions → Nouvelle mission** : client, adresse, SIRET, nature de la prestation.
2. Dans la fiche mission : **Ajouter un devis** (date de signature, montant, fichier du devis signé) puis **Ajouter une facture** (numéro proposé automatiquement, montant HT, fichier de la facture).
3. Quand l'argent arrive : **Encaisser** (ou *Marquer encaissée* depuis le Récap) → date d'encaissement + mode (virement, chèque…). Le CA est alors compté ce mois-là.
4. **Dépenses** : ＋ Nouvelle dépense, avec photo du ticket ou PDF de la facture (« 📷 Prendre une photo » sur Android). Les dépenses sans justificatif sont signalées.
5. **URSSAF** : chaque début de mois, le bloc « À déclarer maintenant » indique le chiffre d'affaires encaissé de la période écoulée.
6. **Imprimer** : choisissez le mois ou l'année et les documents → aperçu → *Imprimer / Enregistrer en PDF*.

## Points à connaître

- **Date d'encaissement vide = non comptée.** Une facture sans date d'encaissement n'apparaît dans aucun mois ; elle est listée dans « Factures en attente d'encaissement » sur le Récap.
- **Changement d'année** : une facture encaissée en janvier 2027 est comptée en 2027, même si elle date de 2026.
- **Base de calcul** : le chiffre d'affaires à déclarer est le montant **HT** encaissé (identique au TTC en franchise de TVA, qui est le réglage par défaut). Votre Excel appliquait le taux au TTC ; cela ne change rien tant qu'aucune TVA n'est facturée.
- **Taux de cotisations** : 21,3 % par défaut (repris de votre Excel), modifiable par année dans les Réglages. Les montants sont des **estimations** : la déclaration officielle se fait sur autoentrepreneur.urssaf.fr.
- **Seuil de TVA** : 37 200 € et 300 €/jour par défaut (124 jours × 300 € de votre Excel), modifiables ou masquables.
- **Sauvegardes** : même avec la synchronisation, téléchargez régulièrement une sauvegarde `.zip` (Réglages). Une alerte s'affiche après 30 jours sans sauvegarde.
- **Conservation** : conservez vos justificatifs et livres selon les durées légales ; ce logiciel aide à les tenir mais ne remplace pas un conseil comptable.

## Développement

```bash
npm test                # tests des calculs et de la synchronisation (Node ≥ 18)
python3 -m http.server  # puis http://localhost:8000
```

Aucune étape de compilation. Bibliothèques incluses dans `vendor/` : JSZip (sauvegarde `.zip`) et PDF.js (impression des PDF).
Si vous modifiez des fichiers, changez le numéro de version `CACHE` dans `sw.js` pour forcer la mise à jour du mode hors-ligne.


## Impôts (déclaration + comparateur)

- **Page 💰 Impôts → Ma déclaration de revenus** : cases de l'annexe 2042-C-PRO à remplir (selon votre forme d'activité et le versement libératoire), montant du CA encaissé, abattement forfaitaire, revenu imposable estimé, cotisations, vérification mois par mois. Imprimable (option « Aide à la déclaration d'impôts » dans Imprimer).
- Les frais kilométriques **ne se déclarent pas en micro-entreprise** (l'abattement les couvre) ; ils ne servent qu'au régime réel ou aux frais réels d'un salarié.
- **Comparer les structures** : micro, EI au réel, EURL (IS), SASU. Estimation du net restant, verdict, CA de bascule et courbe selon le CA. Hypothèses modifiables ; simulation indicative, à valider avec un expert-comptable.
- À mettre à jour chaque année : `js/impots.js` (cases, abattements), `js/simu.js` (barème IR, IS, PFU).

## Déclarations URSSAF suivies, justificatifs et impression groupée

- **Page URSSAF** : chaque période (mois ou trimestre) a une case « Déclaration faite », avec date, CA déclaré, notes et justificatifs (récépissé, attestation, avis de paiement). Bloc « Attestations et documents URSSAF » (attestation de vigilance avec date d'échéance et alerte) et **historique des années** pour reprendre les anciennes déclarations (bouton « Marquer les périodes passées comme déclarées »).
- Les déclarations sont stockées avec les documents : sauvegarde, restauration et synchronisation GitHub les incluent.
- **Impression** : option « Regrouper » (cochée par défaut) → récapitulatif + livre des recettes + livre des dépenses à la suite sur la même feuille A4 paysage (une seule page pour un mois ; en année complète, la page ne change que si le contenu déborde).

## Devis → facture

Sur la fiche mission, le bouton **→ Facturer** (à côté de chaque devis) ouvre une facture préremplie (prochain numéro, montant du devis ou reste à facturer, TVA). Pour un acompte ou une facture partielle, modifiez le montant : le devis affiche « Facturé x € » et le bouton reste disponible jusqu'à facturation complète. La facture garde le lien avec le devis.

## Envoi des factures par e-mail

Bouton **✉ Envoyer** sur chaque facture : message prérempli (modèle dans Réglages → « Envoi des factures par e-mail »), adresse du client reprise de la fiche mission, messagerie au choix (appareil, Gmail avec votre boîte dédiée, Outlook). Un lien de messagerie ne peut pas joindre de fichier : le bouton « PDF » ouvre le partage du téléphone (le PDF part avec le message) ou télécharge le PDF à joindre sur ordinateur. La facture est marquée « envoyée le … ».

## Planning du mois

Page **Recettes** d'un mois : carte « Planning » pour enregistrer le planning du mois (PDF ou photo ; remplacer / retirer / voir). Un planning par mois, sauvegardé et synchronisé avec les documents. Page **Imprimer** (mois choisi) : option « Planning du mois en petit en haut de la feuille » (à droite ou à gauche, taille 7,5 à 16 cm) ; le blanc en bas du PDF est rogné automatiquement.

## Jours travaillés et paiement réel (récapitulatif mensuel)

Chaque facture a un champ **Jours travaillés** (facultatif ; vide = estimation montant ÷ TJM des Réglages, affichée « ≈ »). Le récapitulatif mensuel imprimé ajoute le tableau « Jours travaillés et paiement des factures du mois » : facture, client, date, jours, montant HT, **date de paiement réelle** (ou « non encore payée »), délai de paiement en jours, totaux payés / en attente.

## Récapitulatif de plusieurs mois

Page Imprimer : « … jusqu'au mois de » permet d'imprimer plusieurs mois consécutifs d'un coup. Le récapitulatif est unique (une ligne par mois + total, mention « Aucune recette encaissée » si le CA est nul), suivi d'un livre des recettes et des dépenses par mois. Utile comme justificatif des mois sans activité.

## Attestation de vigilance (URSSAF)

- **Documents** : catégorie « Attestation de vigilance URSSAF ». La fin de validité est calculée automatiquement à 6 mois après la date du document (modifiable). Dès qu'elle a plus de 6 mois, un rappel s'affiche dans le Récap (et dans la page Documents) pour en télécharger une nouvelle.
- **Missions** : dès qu'une mission atteint 5 000 € HT (devis signés ou facturé, le plus élevé), un bloc « Attestation de vigilance » apparaît avec la case **« Attestation envoyée au client »** et la **date de chaque envoi**. Rappel dans le Récap tant qu'aucun envoi n'est enregistré, puis tous les 6 mois si la mission est toujours en cours (bouton « Nouvel envoi »). Badge « 📨 attestation » dans la liste des missions.

## Recadrage des photos et enregistrement en PDF

Toute photo ajoutée comme justificatif (dépenses, factures, devis, documents, relevés, planning…) ouvre un écran de **recadrage** : glisser les coins ou les bords du cadre, pivoter ↺ ↻, « Image entière ». « ✓ Valider (PDF) » enregistre la photo recadrée en **PDF A4** (≈ 20 à 300 Ko). « ＋ Page suivante » ajoute d'autres photos dans le même PDF (justificatif de plusieurs pages). « Garder la photo (sans PDF) » conserve l'image d'origine ; les PDF déjà existants ne sont pas modifiés. Aucun service externe : le PDF est construit sur l'appareil (`js/pdfmake.js`, `js/crop.js`).

## URSSAF : montant réel, paiement et dépense automatique

- Chaque période affiche, à côté de l'estimation, le champ **« Montant demandé par l'URSSAF »** : saisissez le montant réel en cas d'écart (l'écart s'affiche ; champ vidé = estimation rétablie). Ce montant remplace l'estimation dans le Récap et la trésorerie (réparti au prorata du CA pour un trimestre).
- **Paiement** : cochez « Payé / à payer » sur une ou plusieurs périodes (ou « Tout sélectionner »), puis « Enregistrer le paiement » : date, montant (modifiable), mode et **justificatif** (photo recadrée en PDF). Une **dépense « URSSAF »** est créée automatiquement dans le livre des dépenses ; « Annuler le paiement » la supprime.

## Trimestres de retraite (Récap)

Carte « Trimestres de retraite » après le plafond de CA : trimestres validés sur 4 et CA encore nécessaire pour le suivant. Règle : 1 trimestre = 150 h de SMIC horaire (au 1er janvier) de revenu, soit le CA encaissé moins l'abattement du régime micro (71 % / 50 % / 34 %) ; 300 h = 2, 450 h = 3, 600 h = 4 (maximum). Estimation : votre relevé de carrière (info-retraite.fr) fait foi. **À mettre à jour chaque année** : SMIC horaire dans `js/retraite.js` (`SMIC_HORAIRE`) ; sans mise à jour, le dernier SMIC connu est utilisé avec un ⚠.
