import { describe, expect, it } from 'vitest'
import { horlogeFixe as clock } from '../ports'
import {
  evaluerRapatriement, evaluerVigilance, ouvrirSollicitation, repondreSollicitation,
  transitionRapatriement, type ReturnInput, type ReturnOrder,
} from './index'

const minute = 60_000
const prompts = [0, minute].map(at => ouvrirSollicitation(clock(at)))
const firstMiss = evaluerVigilance({ prompts }, clock(15_000))
const secondMiss = evaluerVigilance({ prompts }, clock(75_000))
const input: ReturnInput = { now: 75_000, order: { status: 'aucun' }, evaluations: [firstMiss, secondMiss], campKm: 2, helipadKm: 3 }

describe('Rapatriement par la mule', () => {
  it('attend un second indice avant de proposer un ordre', () => {
    expect(evaluerRapatriement({ ...input, evaluations: [firstMiss] })).toEqual({ status: 'aucun' })
    expect(evaluerRapatriement({ ...input, now: 0 })).toEqual({ status: 'aucun' })
  })

  it('propose l’hélisurface après deux tests manqués, même légèrement plus éloignée', () => {
    expect(evaluerRapatriement(input)).toMatchObject({
      status: 'propose', proposedAt: 75_000, destination: 'hélisurface', reason: 'Absence de réponse.',
    })
    expect(evaluerRapatriement({ ...input, helipadKm: 3.01 })).toMatchObject({ destination: 'camp' })
  })

  it('exige des observations critiques distinctes, un rafraîchissement ne suffit pas', () => {
    const repeated = evaluerVigilance({ prompts: prompts.slice(0, 1) }, clock(75_000))
    expect(evaluerRapatriement({ ...input, evaluations: [firstMiss, repeated] })).toEqual({ status: 'aucun' })
  })

  it('tient compte de nouveaux relevés de mouvement pour confirmer la persistance', () => {
    const observations = [minute, 2 * minute].map(at => evaluerVigilance({
      prompts: prompts.slice(0, 1),
      motion: { steps: [{ start: at - minute, end: at, steps: 0 }] },
    }, clock(at)))
    expect(evaluerRapatriement({ ...input, now: 2 * minute, evaluations: observations }))
      .toMatchObject({ status: 'propose', reason: 'Vigilance critique persistante.' })
  })

  it.each([60, 61])('propose le rapatriement 1 ms après deux bilans critiques espacés de %i s', seconds => {
    const history = [100, 100, 100, 1000, 1000, 1000].map((delay, i) =>
      repondreSollicitation(ouvrirSollicitation(clock(i * minute)), clock(i * minute + delay)))
    const firstAt = 6 * minute
    const secondAt = firstAt + seconds * 1000
    const evaluations = [firstAt, secondAt].map(at => evaluerVigilance({
      prompts: history,
      motion: { steps: [{ start: at - minute, end: at, steps: 0 }] },
    }, clock(at)))
    expect(evaluations.map(v => v.score)).toEqual([40, 40])
    expect(evaluerRapatriement({ ...input, evaluations, now: secondAt + 1 }))
      .toMatchObject({ status: 'propose', reason: 'Vigilance critique persistante.' })
    expect(evaluerRapatriement({ ...input, evaluations, now: secondAt + minute + 1 }).status).toBe('aucun')
  })

  it('propose le site le plus proche si la vigilance reste critique malgré une réponse', () => {
    const history = [100, 100, 100, 1000, null, 1000, 1000].map((delay, i) => {
      const prompt = ouvrirSollicitation(clock(i * minute))
      return delay === null ? prompt : repondreSollicitation(prompt, clock(i * minute + delay))
    })
    const critical = [5, 6].map(i => evaluerVigilance({ prompts: history }, clock(i * minute + 1000)))
    expect(critical.map(v => v.level)).toEqual(['critique', 'critique'])
    const state = { ...input, now: 6 * minute + 1000, evaluations: critical }
    expect(evaluerRapatriement(state)).toMatchObject({ destination: 'camp', reason: 'Vigilance critique persistante.' })
    expect(evaluerRapatriement({ ...state, helipadKm: 1.9 })).toMatchObject({ destination: 'hélisurface' })
    const recovery = evaluerVigilance({ prompts: [] }, clock(5 * minute + 2000))
    expect(evaluerRapatriement({ ...state, evaluations: [...critical, recovery] })).toEqual({ status: 'aucun' })
  })

  it.each(['explorateur', 'qg'] as const)('accepte la confirmation du rôle %s puis le trajet', by => {
    const proposed = evaluerRapatriement(input)
    const confirmed = transitionRapatriement(proposed, { type: 'confirmer', by }, input.now)
    expect(confirmed).toMatchObject({ status: 'confirme', confirmedBy: by })
    const moving = transitionRapatriement(confirmed, { type: 'partir' }, input.now + 1)
    expect(moving.status).toBe('en route')
    expect(transitionRapatriement(moving, { type: 'arriver' }, input.now + 2).status).toBe('arrive')
  })

  it('confirme automatiquement à deux minutes exactement, même sans autre bilan', () => {
    const order = evaluerRapatriement(input)
    expect(evaluerRapatriement({ ...input, order, now: input.now + 119_999 })).toBe(order)
    expect(evaluerRapatriement({ ...input, order, now: input.now + 120_000 }))
      .toMatchObject({ status: 'confirme', confirmedBy: 'automatique', destination: 'hélisurface' })
  })

  it('clôt la proposition quand l’explorateur répond après la proposition', () => {
    const order = evaluerRapatriement(input)
    const now = input.now + 120_000
    expect(evaluerRapatriement({ ...input, order, now, lastExplorerResponseAt: now - 1 })).toMatchObject({ status: 'annule', at: now - 1 })
    const answer = repondreSollicitation(ouvrirSollicitation(clock(now - 1000)), clock(now - 500))
    const updated = evaluerVigilance({ prompts: [...prompts, answer] }, clock(now))
    expect(evaluerRapatriement({ ...input, order, now, evaluations: [updated] })).toMatchObject({ status: 'annule', at: now - 500 })
  })

  it('annule une proposition et ne la réactive pas au prochain bilan', () => {
    const order = transitionRapatriement(evaluerRapatriement(input), { type: 'annuler' }, input.now)
    expect(order.status).toBe('annule')
    expect(evaluerRapatriement({ ...input, order })).toBe(order)
    expect(() => transitionRapatriement(order, { type: 'confirmer', by: 'qg' }, input.now)).toThrow(RangeError)
  })

  it('refuse un saut d’étape, une transition antidatée ou postérieure à l’arrivée', () => {
    const proposed = evaluerRapatriement(input)
    expect(() => transitionRapatriement(proposed, { type: 'partir' }, input.now)).toThrow(RangeError)
    expect(() => transitionRapatriement(proposed, { type: 'annuler' }, input.now - 1)).toThrow(RangeError)
    const arrived: ReturnOrder = { status: 'arrive', destination: 'camp', confirmedBy: 'automatique',
      at: input.now, proposedAt: 0, reason: 'Vigilance critique persistante.' }
    expect(() => transitionRapatriement(arrived, { type: 'annuler' }, input.now)).toThrow(RangeError)
  })
})

it('clôt la proposition au signe de vie et confirme automatiquement le nouvel incident', () => {
  const proposed = evaluerRapatriement(input)
  const answer = repondreSollicitation(ouvrirSollicitation(clock(120_000)), clock(120_300))
  const history = [...prompts, answer, ouvrirSollicitation(clock(180_000)), ouvrirSollicitation(clock(240_000))]
  const evaluate = (now: number, order: ReturnOrder) => evaluerRapatriement({
    ...input, order, now, evaluations: [evaluerVigilance({ prompts: history }, clock(now))],
  })
  const recovered = evaluate(120_300, proposed)
  expect(recovered).toMatchObject({ status: 'annule', at: 120_300 })
  const next = evaluate(255_000, recovered)
  expect(next).toMatchObject({ status: 'propose', proposedAt: 255_000 })
  expect(evaluate(375_000, next)).toMatchObject({ status: 'confirme', confirmedBy: 'automatique' })
})

it('maintient l’annulation quand seule la marche normale suit les anciens manqués', () => {
  const order = transitionRapatriement(evaluerRapatriement(input), { type: 'annuler' }, 80_000)
  const evaluations = [150_000, 210_000].map(at => evaluerVigilance({
    prompts, motion: { steps: [{ start: at - minute, end: at, steps: 90 }] },
  }, clock(at)))
  expect(evaluations.map(v => v.level)).toEqual(['critique', 'critique'])
  expect(evaluerRapatriement({ ...input, order, now: 210_000, evaluations })).toEqual(order)
})

it('réarme un ordre annulé seulement après deux nouveaux manqués', () => {
  const order = transitionRapatriement(evaluerRapatriement(input), { type: 'annuler' }, 80_000)
  const history = [...prompts, ouvrirSollicitation(clock(120_000)), ouvrirSollicitation(clock(180_000))]
  const evaluate = (now: number) => evaluerRapatriement({
    ...input, order, now, evaluations: [...input.evaluations, evaluerVigilance({ prompts: history }, clock(now))],
  })
  expect(evaluate(80_001)).toBe(order)
  expect(evaluate(135_000)).toBe(order)
  expect(evaluate(195_000)).toMatchObject({ status: 'propose', proposedAt: 195_000 })
})

it('reconnaît les bilans anciens dont toutes les réactions sont des manqués récents', () => {
  const evaluations = [105_000, 195_000].map(at => {
    const prompt = ouvrirSollicitation(clock(at - 15_000))
    const result = evaluerVigilance({ prompts: [prompt] }, clock(at))
    delete result.reactions.recent
    return result
  })
  const order = transitionRapatriement(evaluerRapatriement(input), { type: 'annuler' }, 80_000)
  expect(evaluerRapatriement({ ...input, order, evaluations, now: 195_000 })).toMatchObject({
    status: 'propose', reason: 'Vigilance critique persistante.',
  })
})

it('garde la référence personnelle pour reconnaître un nouvel épisode critique après annulation', () => {
  const order = transitionRapatriement(evaluerRapatriement(input), { type: 'annuler' }, 80_000)
  const history = [-3, -2, -1].map(i =>
    repondreSollicitation(ouvrirSollicitation(clock(i * minute)), clock(i * minute + 200)))
  history.push(...prompts, ouvrirSollicitation(clock(90_000)))
  for (const at of [110_000, 170_000]) {
    history.push(repondreSollicitation(ouvrirSollicitation(clock(at)), clock(at + 1200)))
  }
  const evaluations = [111_200, 171_200].map(at => evaluerVigilance({ prompts: history }, clock(at)))
  expect(evaluerRapatriement({ ...input, order, evaluations, now: 171_200 })).toMatchObject({
    status: 'propose', reason: 'Vigilance critique persistante.',
  })
})

it('vérifie l’âge des deux manqués au moment de la décision sur un bilan conservé', () => {
  const order = transitionRapatriement(evaluerRapatriement(input), { type: 'annuler' }, 80_000)
  const history = [120_000, 180_000].map(at => ouvrirSollicitation(clock(at)))
  const evaluations = [evaluerVigilance({ prompts: history }, clock(195_000))]
  const decide = (now: number) => evaluerRapatriement({ ...input, order, evaluations, now })
  expect(decide(135_000 + 15 * minute).status).toBe('propose')
  expect(decide(135_001 + 15 * minute)).toEqual(order)
  expect(decide(3_600_000)).toEqual(order)
})

it('vérifie aussi l’âge des observations qui établissent une vigilance critique persistante', () => {
  const order = transitionRapatriement(evaluerRapatriement(input), { type: 'annuler' }, 80_000)
  const history = [ouvrirSollicitation(clock(90_000)),
    repondreSollicitation(ouvrirSollicitation(clock(130_000)), clock(130_300)),
    ouvrirSollicitation(clock(180_000))]
  const evaluations = [105_000, 195_000].map(at => evaluerVigilance({ prompts: history }, clock(at)))
  const decide = (now: number) => evaluerRapatriement({ ...input, order, evaluations, now })
  expect(decide(195_000)).toMatchObject({ status: 'propose', reason: 'Vigilance critique persistante.' })
  expect(decide(3_600_000)).toEqual(order)
})

it('compte seulement les manqués qui suivent le dernier contact explicite', () => {
  const history = [0, 1, 2, 3].map(i =>
    repondreSollicitation(ouvrirSollicitation(clock(i * minute)), clock(i * minute + 300)))
  history.push(...[4, 5, 6].map(i => ouvrirSollicitation(clock(i * minute))))
  const evaluate = (now: number) => evaluerRapatriement({
    ...input, now, lastExplorerResponseAt: 280_000, evaluations: [evaluerVigilance({ prompts: history }, clock(now))],
  })
  expect(evaluate(315_000).status).toBe('aucun')
  expect(evaluate(375_000)).toMatchObject({ status: 'propose', reason: 'Absence de réponse.' })
})
