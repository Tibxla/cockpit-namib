export interface Tache {
  readonly id: string
  readonly libelle: string
  readonly critique: boolean
}

export interface Protocole {
  readonly id: string
  readonly titre: string
  readonly categorie: 'médical' | 'technique' | 'survie' | 'camp'
  readonly periodicite: 'quotidienne' | 'hebdomadaire' | 'ponctuelle'
  readonly taches: readonly Tache[]
}

export const PROTOCOLES: readonly Protocole[] = [
  {
    id: 'bilan-matin', titre: 'Bilan de santé du matin', categorie: 'médical', periodicite: 'quotidienne',
    taches: [
      { id: 'pouls', libelle: 'Relever le pouls au repos', critique: true },
      { id: 'symptomes', libelle: 'Consigner les symptômes au réveil', critique: true },
      { id: 'sommeil', libelle: 'Noter la durée du sommeil', critique: false },
    ],
  },
  {
    id: 'panneaux', titre: 'Entretien des panneaux solaires', categorie: 'technique', periodicite: 'hebdomadaire',
    taches: [
      { id: 'surface', libelle: 'Examiner la surface des panneaux', critique: false },
      { id: 'fixations', libelle: 'Contrôler les fixations', critique: true },
      { id: 'production', libelle: 'Vérifier la production au régulateur', critique: true },
    ],
  },
  {
    id: 'eolienne', titre: 'Inspection de l’éolienne', categorie: 'technique', periodicite: 'hebdomadaire',
    taches: [
      { id: 'mat', libelle: 'Inspecter le mât et ses ancrages', critique: true },
      { id: 'pales', libelle: 'Observer les pales depuis le sol', critique: true },
      { id: 'bruit', libelle: 'Consigner tout bruit inhabituel', critique: false },
    ],
  },
  {
    id: 'mule', titre: 'Préparation de la mule', categorie: 'technique', periodicite: 'quotidienne',
    taches: [
      { id: 'charge', libelle: 'Lire la charge de traction', critique: true },
      { id: 'roues', libelle: 'Inspecter les quatre roues', critique: true },
      { id: 'retour', libelle: 'Tester la commande de retour au camp', critique: true },
    ],
  },
  {
    id: 'sentinelle', titre: 'Mise en service de la sentinelle', categorie: 'technique', periodicite: 'ponctuelle',
    taches: [
      { id: 'capteurs', libelle: 'Vérifier le dégagement des capteurs', critique: true },
      { id: 'alerte', libelle: 'Recevoir une alerte de test au cockpit', critique: true },
      { id: 'patrouille', libelle: 'Consigner le trajet de patrouille', critique: false },
    ],
  },
  {
    id: 'eau', titre: 'Eau et filtration', categorie: 'survie', periodicite: 'quotidienne',
    taches: [
      { id: 'reserve', libelle: 'Relever le volume d’eau potable', critique: true },
      { id: 'filtre', libelle: 'Vérifier l’état du filtre', critique: true },
      { id: 'fuites', libelle: 'Inspecter les bidons et les joints', critique: false },
    ],
  },
  {
    id: 'camp', titre: 'Contrôle du camp', categorie: 'camp', periodicite: 'quotidienne',
    taches: [
      { id: 'abri', libelle: 'Vérifier les ancrages de l’abri', critique: true },
      { id: 'liaison', libelle: 'Tester la liaison avec le QG', critique: true },
      { id: 'acces', libelle: 'Dégager l’accès de la mule', critique: false },
    ],
  },
]
