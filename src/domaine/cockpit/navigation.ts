export interface Position {
  latitude: number
  longitude: number
}

export const POSITION_CAMP: Readonly<Position> = Object.freeze({ latitude: -24.73, longitude: 15.29 })

export function retourAuCamp(position: Position, camp: Position = POSITION_CAMP) {
  const radians = Math.PI / 180
  const from = position.latitude * radians
  const to = camp.latitude * radians
  const delta = (camp.longitude - position.longitude) * radians
  const haversine = Math.sin((to - from) / 2) ** 2
    + Math.cos(from) * Math.cos(to) * Math.sin(delta / 2) ** 2
  const distanceMetres = 2 * 6_371_000 * Math.asin(Math.sqrt(Math.min(1, haversine)))
  const y = Math.sin(delta) * Math.cos(to)
  const x = Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(delta)
  const capDegres = distanceMetres === 0 ? null : (Math.atan2(y, x) / radians + 360) % 360
  return { distanceMetres, capDegres }
}
