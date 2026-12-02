// « Mes fiches » : les fiches que Gabin donne à remplir (« rajoute-moi une fiche avec ça »). L'identifiant `id` d'une
// fiche ne change JAMAIS une fois publiée : c'est sous ce nom que les réponses des élèves sont enregistrées.
// Les NIVEAUX des 6 familles ne sont pas une fiche : ils ont leur propre écran (« Mes niveaux », js/carnet.js).
//
// Une fiche : { id, titre, sous, consigne, blocs: [...] }. Types de bloc :
//  - { type: 'tableau', id, titre?, colonnes: [{ id, label, type, commun? }], lignes: ['Figure 1', …] }
//      types de colonne : 'figure' (texte avec la liste des figures du site proposée), 'lettre' (niveau A → E),
//      'reussite' (Réussi / Presque / Pas encore), 'texte'.
//      commun: true = dans la fiche du groupe, une seule case pour tous les élèves de la tablette (par défaut : aucune).
//  - { type: 'texte', id, label }  (zone de texte libre)

// Classes proposées à l'inscription (le professeur peut corriger la classe d'un élève dans son espace).
export const CLASSES = ['4e rouge'];

export const PAGES = [
  {
    // exemple de départ (02/12/2026) : à remplacer ou compléter selon les fiches de Gabin
    id: 'bilan-seance',
    titre: 'Mon bilan de séance',
    sous: 'Fiche de fin de séance',
    consigne: 'Note les figures que tu as travaillées aujourd’hui, si tu les as réussies, et ce que tu dois encore améliorer.',
    blocs: [
      {
        type: 'tableau', id: 'figures',
        colonnes: [
          { id: 'figure', label: 'Figure travaillée', type: 'figure' },
          { id: 'reussite', label: 'Réussite', type: 'reussite' },
          { id: 'ameliorer', label: 'Ce que je dois améliorer', type: 'texte' },
        ],
        lignes: ['Figure 1', 'Figure 2', 'Figure 3'],
      },
      { type: 'texte', id: 'appris', label: 'Ce que j’ai appris aujourd’hui' },
    ],
  },
];
