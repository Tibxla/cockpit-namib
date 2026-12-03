/**
 * Assemble l’application : état partagé, son, services du cockpit, de la veille
 * et du QG. Les services de l’explorateur ne démarrent que dans l’onglet qui
 * obtient ce rôle, pour qu’un onglet QG n’émette jamais à sa place.
 */
import { annoncer, creerSon } from './alertes'
import { ETAT_INITIAL, type EtatApp } from './etat'
import { creerMission } from './mission'
import { prendreRoleExplorateur } from './navigateur'
import { creerServiceQG } from './qg'
import { creerStore } from './store'
import { creerVeille } from './veille'

export function creerApplication() {
  const son = creerSon()
  const store = creerStore<EtatApp>({ ...ETAT_INITIAL, son: son.etat() })
  son.abonner(etat => store.maj({ son: etat }))

  const veille = creerVeille(store, son, {
    pasImmediat: () => mission.pas(),
    alertesActives: () => store.lire().alertes.filter(e => e.alerte.gravite !== 'info').map(e => e.alerte.titre),
  })
  const mission = creerMission(store, son, {
    surNouvelleAlerte: alerte => { if (alerte.gravite === 'danger') veille.alerterQG(alerte.titre) },
    etatMule: () => veille.etatMule(),
    surPas: capteurs => veille.surPas(capteurs),
  })
  const qg = creerServiceQG()

  let demande = false
  return {
    store, son, mission, veille, qg, annoncer,
    /** Demande le rôle d’explorateur ; les services démarrent dès qu’il est obtenu. */
    devenirExplorateur(): void {
      if (demande) return
      demande = true
      prendreRoleExplorateur(() => {
        store.maj({ explorateur: true })
        veille.demarrer()
        void mission.demarrer()
      })
    },
  }
}

export type Application = ReturnType<typeof creerApplication>
