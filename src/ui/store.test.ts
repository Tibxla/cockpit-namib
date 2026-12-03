import { describe, expect, it, vi } from 'vitest'
import { creerStore } from './store'

describe('État d’application', () => {
  it('fusionne une mise à jour partielle et prévient les abonnés', () => {
    const store = creerStore({ a: 1, b: 'x' })
    const rappel = vi.fn()
    store.abonner(rappel)
    store.maj({ a: 2 })
    expect(store.lire()).toEqual({ a: 2, b: 'x' })
    expect(rappel).toHaveBeenCalledWith({ a: 2, b: 'x' })
  })
  it('cesse de prévenir après désabonnement', () => {
    const store = creerStore({ a: 1 })
    const rappel = vi.fn()
    const arreter = store.abonner(rappel)
    arreter()
    store.maj({ a: 3 })
    expect(rappel).not.toHaveBeenCalled()
  })
})
