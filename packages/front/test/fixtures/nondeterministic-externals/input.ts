// T-P6-89 (EL-COMP-013 §3): one declaration per class of external. An external is one Lean constant applied to its
// operands, so a call whose result the operands do not fix has no value in the model.

// a library member two calls of which may differ
export const randomDelta = (): number => Math.random() - Math.random()
// one call is enough: two calls of `roll` would be equal
export const roll = (): number => Math.random()
export const usesRoll = (): number => roll() - roll()
export const jitter = (xs: readonly number[]): number[] => xs.map((x) => x + Math.random())
export function inLoop(n: number): number {
  let total = 0
  for (let i = 0; i < n; i++) total = total + Math.random()
  return total
}
export const SEED: number = Math.random()
export const usesSeed = (): number => SEED
export function second(s: string): string {
  const padded = s.padStart(4, "0")
  return Math.random() > 0.5 ? padded : crypto.randomUUID()
}

// host globals: nothing says what fixes their results
export const elapsed = (): number => performance.now() - performance.now()
export const sameId = (): boolean => crypto.randomUUID() === crypto.randomUUID()
export function logs(): number {
  console.log("a")
  return 1
}
// ES owners no catalogue row lists: with no argument this formats the current time
export const today = (): string => Intl.DateTimeFormat("en").format()

// library members their operands fix: still opaque externals, extracted
export const padded = (s: string): string => s.padStart(2, "0") + s.padStart(2, "0")
export const joined = (xs: readonly string[]): string => xs.join(",")
export const wave = (x: number): number => Math.sin(x) - Math.sin(x)
export const NEWLINE: string = String.fromCharCode(10)

// refused before this rule: a value or a body that is not in the program
declare function ambient(): number
interface Source { next(): number }
export const callsAmbient = (): number => ambient() - ambient()
export const callsMethod = (s: Source): number => s.next() - s.next()
export const asValue = (xs: readonly number[]): number[] => xs.map(Math.random)
export const dateText = (): string => Date()
