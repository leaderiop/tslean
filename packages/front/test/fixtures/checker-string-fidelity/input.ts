// T-P2-48: strings the checker API reports lossily. A lone surrogate reaches
// the API's string values as three U+FFFD, so `"\uD800"`, `"\uDC00"` and
// `"\uFFFD\uFFFD\uFFFD"` all read the same; the checker itself keeps them
// apart. Literal-union members, tags and property names are recovered from
// the source literals of their types (every row is compared with Node in the
// real Lean compiler, packages/translate/test/checker-string-fidelity.test.ts).

// A literal union: lone high / low surrogates, a genuine U+FFFD, three U+FFFD
// (the checker's image of a lone surrogate), a leading BOM, ASCII.
export type Mark = "\uD800" | "\uDC00" | "\uFFFD" | "\uFFFD\uFFFD\uFFFD" | "\uFEFFa" | "a" | "􏿿"
export const markOf = (n: number): Mark =>
  n === 0 ? "\uD800" : n === 1 ? "\uDC00" : n === 2 ? "\uFFFD" : n === 3 ? "\uFFFD\uFFFD\uFFFD" : n === 4 ? "\uFEFFa" : n === 5 ? "a" : "􏿿"
export const markText = (n: number): string => markOf(n)
export const markEq = (n: number, s: string): boolean => markOf(n) === s
export const markLen = (n: number): number => markOf(n).length
export const markIsLow = (n: number): boolean => markOf(n) === "\uDC00"
export const markCode = (m: Mark): number => {
  switch (m) {
    case "\uD800": return 1
    case "\uDC00": return 2
    case "\uFFFD": return 3
    case "\uFFFD\uFFFD\uFFFD": return 4
    case "\uFEFFa": return 5
    case "a": return 6
    default: return 7
  }
}
export const markCodeOf = (n: number): number => markCode(markOf(n))

// A discriminated union whose tags are the same strings.
export type Shape =
  | { readonly kind: "\uD801"; readonly a: number }
  | { readonly kind: "\uDC01"; readonly b: number }
  | { readonly kind: "\uFFFD"; readonly c: number }
  | { readonly kind: "\uFEFFk"; readonly d: number }
export const shapeOf = (n: number): Shape =>
  n === 0 ? { kind: "\uD801", a: 10 } : n === 1 ? { kind: "\uDC01", b: 20 } : n === 2 ? { kind: "\uFFFD", c: 30 } : { kind: "\uFEFFk", d: 40 }
export const kindOf = (n: number): string => shapeOf(n).kind
export const kindEq = (n: number, s: string): boolean => shapeOf(n).kind === s
export const shapeValue = (n: number): number => {
  const s = shapeOf(n)
  if (s.kind === "\uD801") return s.a
  if (s.kind === "\uDC01") return s.b
  if (s.kind === "\uFFFD") return s.c
  return s.d
}

// A tag spelled only by an `as const` expression (no literal type node).
const lowTagged = () => ({ _tag: "\uDC02" as const, v: 1 })
export type Tagged = ReturnType<typeof lowTagged> | { readonly _tag: "plain"; readonly w: number }
const taggedOf = (n: number): Tagged => (n === 0 ? lowTagged() : { _tag: "plain", w: 2 })
export const taggedTag = (n: number): string => taggedOf(n)._tag

// Property names: quoted (lone surrogates, U+FFFD, three U+FFFD) and computed
// from a const (in the type; the literal spells the key: a computed key in an
// object literal is T-P2-50's); a record literal must fill every field by its
// exact name.
const K = "\uDBFF"
export interface Keys {
  readonly "\uD800": number
  readonly "\uDC00": number
  readonly "\uFFFD": number
  readonly "\uFFFD\uFFFD\uFFFD": number
  readonly [K]: number
  readonly z: number
}
export const keysOf = (n: number): Keys => ({ "\uD800": 1, "\uDC00": 2, "\uFFFD": 3, "\uFFFD\uFFFD\uFFFD": 4, "\uDBFF": 5, z: n })
export const keysZ = (n: number): number => keysOf(n).z
export type Inline = { readonly "\uDFFF": number; readonly "\uD83D": number; readonly y: number }
export const inlineY = (n: number): number => {
  const o: Inline = { "\uDFFF": 1, "\uD83D": 2, y: n }
  return o.y
}

// A generic call infers its type argument through lone-surrogate-named
// properties: they pair by exact name (by checker name, `T` met `number` too).
const second = <T>(o: { readonly "\uD800": number; readonly "\uDC00": T; readonly y: T }): T => o.y
export const secondOf = (s: string): string => second({ "\uD800": 1, "\uDC00": s, y: s })

// Residual refusals: no literal of the source spells these (a template
// literal type's value; a mapped type's property), so they are refused.
export type Spliced = `a${"\uD800"}`
export const splicedLen = (s: Spliced): number => s.length
export type Mapped = { readonly [P in "\uD803" | "ok"]: number }
export const mappedOk = (m: Mapped): number => m.ok

// A quoted NAME is not an expression: the checker types it as its property
// (here the literal "\uD804"), whose image equals the name's; it must not
// stand for that literal type.
export interface Crossed { readonly "\uDC04": "\uD804"; readonly n: number }
export const crossedN = (n: number): number => {
  const c: Crossed = { "\uDC04": "\uD804", n }
  return c.n
}
