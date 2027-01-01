// T-P6-339: the JSON text of a union of texts or of scalars. Each function of one number is run in Node and in Lean.
type Letter = "a" | "b"
type Renamed = Letter
type Odd = "\ud800" | "q\"\\" | "\u2028\n"
type Mixed = string | number
type Three = boolean | number | string
type Step = 1 | 2

const letter = (k: number): Letter => (k > 1 ? "a" : "b")
const mixed = (k: number): Mixed => (k > 2 ? k : `t${k}`)
/** NaN, the two infinities and -0, which JSON writes as `null`, `null`, `null` and `0`; the largest safe integer; then a text. */
const edge = (k: number): Mixed => (k > 4 ? "\udc00x" : k > 3 ? 9007199254740991 : k > 2 ? -0 : k > 1 ? -1 / 0 : k > 0 ? 1 / 0 : 0 / 0)

const ofLetter = (x: Letter): string => JSON.stringify(x)
const ofRenamed = (x: Renamed): string => JSON.stringify(x)
const ofOdd = (x: Odd): string => JSON.stringify(x)
const ofMixed = (x: Mixed): string => JSON.stringify(x)
const ofThree = (x: Three): string => JSON.stringify(x)
const ofStep = (x: Step | null): string => JSON.stringify(x)
const ofLetterOrNumber = (x: Letter | number): string => JSON.stringify(x)
const ofNullable = (x: Mixed | null): string => JSON.stringify(x)
const ofNullableLetter = (x: Letter | null): string => JSON.stringify(x)
const ofField = (r: { readonly x: Mixed; readonly l: Letter }): string => JSON.stringify(r.x) + JSON.stringify(r.l)
const ofElement = (xs: readonly Mixed[]): string => xs.map((x) => JSON.stringify(x)).reduce((a, b) => `${a};${b}`, "")

export const texts = (k: number): string => ofLetter(letter(k))
export const alias = (k: number): string => ofRenamed(letter(k))
export const escapes = (k: number): string => ofOdd(k > 2 ? "\ud800" : k > 1 ? "q\"\\" : "\u2028\n")
export const textOrNumber = (k: number): string => ofMixed(mixed(k))
export const edges = (k: number): string => ofMixed(edge(k))
export const three = (k: number): string => ofThree(k > 3 ? k : k > 1 ? k > 2 : `t${k}`)
export const literals = (k: number): string => ofStep(k > 2 ? 1 : k > 1 ? 2 : null)
export const letterOrNumber = (k: number): string => ofLetterOrNumber(k > 2 ? letter(k) : k)
export const nullable = (k: number): string => ofNullable(k > 3 ? null : mixed(k))
export const nullableLetter = (k: number): string => ofNullableLetter(k > 3 ? null : letter(k))
export const field = (k: number): string => ofField({ x: mixed(k), l: letter(k) })
export const element = (k: number): string => ofElement([mixed(k), letter(k), k])
export const list = (k: number): string => JSON.stringify([mixed(k), edge(k)])
/** In a list `undefined` is written `null`. */
export const listWithAbsent = (k: number): string => {
  const xs: readonly (Mixed | undefined)[] = [k > 2 ? undefined : mixed(k), k]
  return JSON.stringify(xs)
}
export const tuple = (k: number): string => {
  const t: readonly [Mixed, Letter] = [mixed(k), letter(k)]
  return JSON.stringify(t)
}
export const record = (k: number): string => JSON.stringify({ x: mixed(k), l: letter(k), n: k > 2 ? null : edge(k) })
export const optional = (k: number): string => {
  const at = k > 2 ? undefined : mixed(k)
  return JSON.stringify({ k, at })
}

const kept: Mixed = "c\u0001"
const number: Mixed = -0
const text: string = JSON.stringify([kept, number, 3]) + JSON.stringify(kept)
export const constant = (k: number): string => text + `${k}`
