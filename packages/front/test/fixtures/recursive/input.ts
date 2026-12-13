// T-P0-29: recursive and mutually recursive NAMED types map to declaration
// references (`ref`), whichever declaration a signature meets first.

// Self-recursive through an array.
export interface Tree {
  readonly name: string
  readonly kids: ReadonlyArray<Tree>
}

// Directly recursive: the callbacks are interpreted (monadic facade), so the
// recursive call inside `map` stays a partial_fixpoint. `kidNames` above is not
// recursive and keeps the opaque external.
export const allNames = (t: Tree): ReadonlyArray<string> => [t.name, ...t.kids.map((k) => allNames(k)).flat()]

export const kidNames = (t: Tree): ReadonlyArray<string> => t.kids.map((k) => k.name)

// Self-recursive through a nullable link.
export interface Chain {
  readonly n: number
  readonly next: Chain | undefined
}

export const chainLength = (c: Chain | undefined): number => {
  if (c === undefined) return 0
  return 1 + chainLength(c.next)
}

// A mutually recursive group of two interfaces and no union.
export interface Left {
  readonly right: Right | undefined
}
export interface Right {
  readonly lefts: ReadonlyArray<Left>
}

export const rightOf = (l: Left): Right | undefined => l.right

// A mutually recursive group of an interface and a discriminated union
// (the shape of `Rule` / `Policy`), the union met FIRST by a signature.
export type Cond =
  | { readonly _tag: "Leaf"; readonly ok: boolean }
  | { readonly _tag: "Not"; readonly inner: Cond }
  | { readonly _tag: "Rules"; readonly rules: ReadonlyArray<Weighted> }

export interface Weighted {
  readonly condition: Cond
  readonly weight: number
}

export const leaf = (ok: boolean): Cond => ({ _tag: "Leaf", ok })
export const negate = (inner: Cond): Cond => ({ _tag: "Not", inner })
export const weigh = (condition: Cond, weight: number): Weighted => ({ condition, weight })
export const weightOf = (w: Weighted): number => w.weight
export const ruleCount = (c: Cond): number => {
  if (c._tag === "Rules") return c.rules.length
  return 0
}

// The same group written interface-first (declaration order must not matter).
export interface Node2 {
  readonly body: Body2
}
export type Body2 =
  | { readonly _tag: "Empty" }
  | { readonly _tag: "Nested"; readonly nodes: ReadonlyArray<Node2> }

export const bodyOf = (n: Node2): Body2 => n.body

// STILL REFUSED: recursion through a Map value breaks positivity (TSL-E109).
export interface MapTree {
  readonly kids: ReadonlyMap<string, MapTree>
}
export const kidCount = (m: MapTree): number => m.kids.size

// STILL REFUSED: recursion through a function type (TSL-E109).
export interface Thunk {
  readonly next: (n: number) => Thunk
}
export const nextOf = (t: Thunk): Thunk => t.next(0)

// A GENERIC recursive type maps by named instantiation (T-P0-31; T-P0-29
// refused it TSL-E118): `Wrapper<number>` is the declaration `Wrapper__num`.
export interface Wrapper<T> {
  readonly inner: Wrapper<T> | undefined
  readonly value: T
}
export const wrapped = (w: Wrapper<number>): number => w.value

// A caller of a refused function is refused with TSL-E217, never emitted
// against a callee that is not in the program (`hasDigit` uses a lookbehind,
// outside the modelled regular expressions, TSL-E247; `describe` only needs its result).
export const hasDigit = (s: string): boolean => /(?<=\D)\d/.test(s)
export const describe = (s: string): number => (hasDigit(s) ? 1 : 0)
export const describeTwice = (s: string): number => describe(s) + describe(s)
