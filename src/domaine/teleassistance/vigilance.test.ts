import { describe, expect, it } from 'vitest'
import { horlogeFixe as clock } from '../ports'
import {
  evaluerActivite, evaluerRapatriement, evaluerVigilance, ouvrirSollicitation, prochaineSollicitation,
  repondreSollicitation, statistiquesReactions, type Prompt,
} from './index'

const minute = 60_000
function prompts(...delays: (number | null)[]): Prompt[] {
  return delays.map((delay, i) => ({
    appearedAt: i * minute, deadlineAt: i * minute + 15_000,
    answeredAt: delay === null ? null : i * minute + delay,
  }))
}
const end = clock(15 * minute)
const steps = (count: number, at: number) => ({ start: at - minute, end: at, steps: count })

describe('Sollicitations de l’explorateur', () => {
  it('horodate une réponse une seule fois et conserve le test initial', () => {
    const prompt = ouvrirSollicitation(clock(100), 500)
    const answered = repondreSollicitation(prompt, clock(350))
    expect(prompt).toEqual({ appearedAt: 100, deadlineAt: 600, answeredAt: null })
    expect(answered.answeredAt).toBe(350)
    expect(repondreSollicitation(answered, clock(400))).toBe(answered)
  })

  it('ne compte comme manquée qu’une sollicitation arrivée à échéance', () => {
    const prompt = ouvrirSollicitation(clock(100), 500)
    expect(repondreSollicitation(prompt, clock(99))).toBe(prompt)
    expect(statistiquesReactions([prompt], clock(599)).missedFraction).toBeNull()
    expect(repondreSollicitation(prompt, clock(600))).toBe(prompt)
    expect(statistiquesReactions([prompt], clock(600)).missedFraction).toBe(1)
  })

  it('ignore les réponses et les sollicitations futures', () => {
    expect(statistiquesReactions(prompts(300, 500), clock(200)).observedAt).toBeNull()
  })

  it('fixe la référence sur les trois premières réponses même après des tests manqués', () => {
    const history = prompts(100, null, 300, 200, 400, 500, 600, 700, 800).reverse()
    expect(statistiquesReactions(history, end)).toMatchObject({
      baselineMs: 200, medianMs: 600, differenceMs: 400, dispersionMs: 100, missedFraction: 0,
    })
    expect(history[0]?.appearedAt).toBe(8 * minute)
  })

  it('calcule les médianes paires et attend trois réponses pour la référence', () => {
    expect(statistiquesReactions(prompts(100, 500), end)).toMatchObject({
      baselineMs: null, differenceMs: null, medianMs: 300, dispersionMs: 200,
    })
  })

  it('distingue la part manquée de la série consécutive', () => {
    expect(statistiquesReactions(prompts(null, 300, null, null), end)).toMatchObject({
      missedFraction: 0.75, consecutiveMisses: 2, lastAnswerAt: minute + 300,
    })
  })
})

describe('Activité', () => {
  it('limite une variation tardive à sa seconde de couverture', () => {
    const acceleration = [{ at: 0, magnitude: 10 }, { at: 9900, magnitude: 10 }, { at: 9950, magnitude: 11 }]
    expect(evaluerActivite({ acceleration }, clock(9950))).toMatchObject({ index: 10, stillMs: 0 })
  })

  it('écarte les absences de capteur, les intervalles périmés et les relevés futurs', () => {
    expect(evaluerActivite({}, end)).toBeNull()
    expect(evaluerActivite({ steps: [steps(90, minute), steps(50, 16 * minute)] }, end)).toBeNull()
  })

  it('détecte trois minutes de magnitudes constantes, pesanteur comprise', () => {
    const samples = Array.from({ length: 19 }, (_, i) => ({ at: 10_000 * i, magnitude: 9.81 }))
    expect(evaluerActivite({ acceleration: samples.slice(1) }, clock(3 * minute))?.immobile).toBe(false)
    expect(evaluerActivite({ acceleration: samples }, clock(3 * minute))).toMatchObject({
      source: 'accéléromètre', index: 0, immobile: true, stillMs: 3 * minute,
    })
  })

  it('détecte un mouvement et interrompt l’immobilité à la reprise', () => {
    const acceleration = [9.81, 9.82, 11].map((magnitude, i) => ({ magnitude, at: i * 1000 }))
    expect(evaluerActivite({ acceleration }, clock(2000))).toMatchObject({ index: 50, stillMs: 0 })
  })

  it('se replie sur les pas si les magnitudes sont trop espacées', () => {
    const acceleration = [{ at: 0, magnitude: 9 }, { at: minute, magnitude: 11 }]
    expect(evaluerActivite({ acceleration, steps: [steps(45, minute)] }, clock(minute)))
      .toMatchObject({ source: 'pas', index: 50, cadencePerMinute: 45 })
  })

  it('prolonge quatre minutes immobiles quand le podomètre confirme zéro pas', () => {
    const acceleration = Array.from({ length: 25 }, (_, i) => ({ at: 10_000 * i, magnitude: 9.81 }))
    const now = 4 * minute + 100
    const motion = { acceleration, steps: [steps(0, now)] }
    expect(evaluerVigilance({ prompts: [], motion }, clock(now))).toMatchObject({
      level: 'en baisse', activity: { source: 'pas', stillMs: now, immobile: true },
    })
  })

  it('relie les deux capteurs au point de contact et s’arrête à une lacune d’une milliseconde', () => {
    const acceleration = Array.from({ length: 13 }, (_, i) => ({ at: 10_000 * i, magnitude: 9.81 }))
    const end = 3 * minute
    expect(evaluerActivite({ acceleration, steps: [steps(0, end)] }, clock(end))?.stillMs).toBe(end)
    expect(evaluerActivite({ acceleration, steps: [steps(0, end + 1)] }, clock(end + 1))?.stillMs).toBe(minute)
  })

  it('une lacune d’observation interrompt la durée immobile', () => {
    expect(evaluerActivite({ steps: [steps(0, minute), steps(0, 3 * minute), steps(0, 4 * minute)] }, clock(4 * minute)))
      .toMatchObject({ stillMs: 2 * minute, immobile: false })
  })
})

describe('Vigilance et prochaine sollicitation', () => {
  it('rapproche le premier contrôle en l’absence de tout relevé', () => {
    expect(evaluerVigilance({ prompts: [] }, end)).toMatchObject({ score: 60, level: 'en baisse', trend: 'inconnue' })
  })

  it('reconnaît des réactions habituelles sans avoir besoin du capteur', () => {
    expect(evaluerVigilance({ prompts: prompts(300, 300, 300) }, end))
      .toMatchObject({ score: 100, level: 'bon', activity: null })
  })

  it('attribue la baisse aux réactions lentes et irrégulières', () => {
    const result = evaluerVigilance({ prompts: prompts(300, 300, 300, 480, 540, 600, 660, 720) }, end)
    expect(result.score).toBe(47)
    expect(result.level).toBe('en baisse')
    expect(result.factors).toEqual(['Réactions plus lentes que d’habitude.', 'Délais de réponse irréguliers.'])
  })

  it('prend en compte l’immobilité même avec des réactions habituelles', () => {
    const motion = { steps: [13, 14, 15].map(t => steps(0, t * minute)) }
    expect(evaluerVigilance({ prompts: prompts(300, 300, 300), motion }, end))
      .toMatchObject({ score: 75, level: 'en baisse', activity: { immobile: true } })
  })

  it('borne le score à zéro et conserve la cause en cas d’absence de réponse', () => {
    const motion = { steps: [steps(0, 15 * minute)] }
    const result = evaluerVigilance({ prompts: prompts(null, null), motion }, end)
    expect(result).toMatchObject({ score: 0, level: 'critique' })
    expect(result.factors).toContain('Sollicitations manquées.')
  })

  it.each([[100, 'en baisse'], [60, 'stable'], [30, 'en hausse']])(
    'compare au score antérieur le plus récent (%i)', (score, trend) => {
      const history = [{ at: 20 * minute, score: 0 }, { at: minute, score: Number(score) }, { at: 0, score: 60 }]
      expect(evaluerVigilance({ prompts: [], history }, end).trend).toBe(trend)
    })

  it('rapproche les tests selon le niveau et dès 40 °C', () => {
    for (const [level, minutes] of [['bon', 10], ['en baisse', 3], ['critique', 1]] as const) {
      expect(prochaineSollicitation({ level, temperatureC: 39.9 }, clock(0))).toBe(minutes * minute)
      expect(prochaineSollicitation({ level, temperatureC: 40 }, clock(0))).toBe(minutes * minute / 2)
    }
  })

  it('préserve une échéance déjà planifiée et rattrape un test en retard', () => {
    const schedule = { level: 'bon' as const, lastPromptAt: minute }
    expect(prochaineSollicitation(schedule, clock(4 * minute))).toBe(11 * minute)
    expect(prochaineSollicitation(schedule, end)).toBe(end.maintenant())
  })
})

it.each([10, 50])('reconnaît la même marche à %i Hz jusque dans la décision de la mule', hz => {
  const acceleration = Array.from({ length: 240 * hz + 1 }, (_, i) => ({
    at: 1000 * i / hz, magnitude: 9.81 + 2 * Math.sin(2 * Math.PI * 1.5 * i / hz),
  }))
  const history = [300, 300, 300, 550, 550, 550].map((delay, i) => {
    const at = (i - 5) * minute
    return repondreSollicitation(ouvrirSollicitation(clock(at)), clock(at + delay))
  })
  const evaluations = [180_000, 240_000].map(at => evaluerVigilance({
    prompts: history, motion: { acceleration },
  }, clock(at)))
  expect(evaluations.map(v => v.score)).toEqual([58, 58])
  expect(evaluerRapatriement({ evaluations, now: 240_000, order: { status: 'aucun' }, campKm: 2, helipadKm: 2 }).status)
    .toBe('aucun')
})

it('interrompt l’immobilité de l’accéléromètre quand le compteur enregistre des pas', () => {
  const acceleration = Array.from({ length: 241 }, (_, i) => ({ at: i * 1000, magnitude: 9.81 }))
  const motion = { acceleration, steps: [steps(60, 3 * minute)] }
  expect(evaluerActivite(motion, clock(4 * minute))).toMatchObject({ immobile: false, stillMs: minute, cadencePerMinute: 60 })
})
