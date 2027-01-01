/** A key that the map does not have gives `undefined`. */
export function absent(m: ReadonlyMap<string, number>, k: string): boolean { return m.has(k) || m.get(k) === undefined }
export function absentM(m: Map<string, number>, k: string): boolean { return m.has(k) || m.get(k) === undefined }
export function isListM(m: ReadonlyMap<string, number>): boolean { return Array.isArray(m) }
/** The time of a date, read twice. */
export function steady(d: Date): boolean { const a = d.getTime(); return a === d.getTime() || Number.isNaN(a) }
// the program itself makes such a map: `inside` is refused, the theorem about `absent` stays proven
class Counts extends Map<string, number> { override get(k: string): number { return super.get(k) ?? 0 } }
export function inside(): boolean { return absent(new Counts(), "a") }
