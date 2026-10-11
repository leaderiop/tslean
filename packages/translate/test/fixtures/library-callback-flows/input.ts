// T-FLOW-06: library callbacks are converted at the calling type the catalogue gives (`BUILTIN_FLOW_FACTS`), and a
// non-exact widening through one is refused (TSL-E305) by the same facts. T-P2-57's library probes (`pMapTyped`,
// `pFnValue`, `qReduce`) and their controls. Each function is run in Node (this file is imported by the test) and, when
// it is extracted, in Lean (`library-callback-flows.test.ts`).

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}

export const hFn = (n: NotedRule): string => n.note ?? "-"
export const hRule = (r: Rule): string => r.condition
export const isPos = (n: number): boolean => n > 0
export const cmp3 = (a: number, b: number, k?: number): number => a - b
export const cmp2 = (a: number, b: number): number => a - b

// --- T-P2-57: the library probes -----------------------------------------------------------------------------

/** `Rule` widens to the result element `NotedRule` through the lambda's result: refused (the lambda is no exact value). */
export const pMapTyped = (rs: readonly Rule[]): string | undefined => rs.map<NotedRule>((r) => r)[0]?.note

/** Control: `NotedRule` narrows to `Rule` (no absent field). */
export const pMapTypedControl = (ns: readonly NotedRule[]): string | undefined => ns.map<Rule>((n) => n)[0]?.condition

/** The element `Rule` flows into the parameter `NotedRule` of the function value: refused. */
export const pFnValue = (rs: readonly Rule[]): readonly string[] => rs.map(hFn)

/** Control: the 1-parameter value keeps its arity; its parameter (`Rule`) is converted from the element (`NotedRule`). */
export const pFnValueControl = (ns: readonly NotedRule[]): readonly string[] => ns.map(hRule)

/** The callback's result `Rule` widens to the accumulator `NotedRule`: refused. */
export const qReduce = (rs: readonly Rule[]): string | undefined =>
  rs.reduce<NotedRule>((acc, r) => r, { condition: "a", effect: "b" }).note

/** Control: the accumulator is a `Rule`, the elements narrow. */
export const qReduceControl = (ns: readonly NotedRule[]): string =>
  ns.reduce<Rule>((acc, n) => n, { condition: "a", effect: "b" }).condition

// --- the arity of a library callback (a callback keeps its own arity; extended under PROTOCOL 6.5) ----------------

export const arityMap = (xs: readonly number[]): readonly number[] => xs.map((n) => n + 1)
export const arityFilter = (xs: readonly number[]): readonly number[] => xs.filter(isPos)
export const arityTwoMap = (xs: readonly number[]): readonly number[] => xs.map((n, i) => n + i)
export const arityTwoFilter = (xs: readonly number[]): readonly number[] => xs.filter((n, i) => n > i)
export const arityEvery = (xs: readonly number[]): boolean => xs.every(isPos)
export const arityFold = (xs: readonly number[]): number => xs.reduce((acc, n) => acc + n, 0)
export const arityFoldIdx = (xs: readonly number[]): number => xs.reduce((acc, n, i) => acc + n * i, 0)
export const aritySort = (xs: readonly number[]): readonly number[] => xs.slice().sort(cmp2)

/** A callback with more parameters than the 2-parameter comparator slot (TS accepts it through the optional rule): refused TSL-E512. */
export const arityMoreSort = (xs: readonly number[]): readonly number[] => xs.slice().sort(cmp3)

/** The same for the 3-parameter calling type of `some` (a callback of four, three of them optional): refused TSL-E512. */
export const arityMoreSome = (xs: readonly number[]): boolean =>
  xs.some((n: number, k?: number, extra?: readonly number[], more?: number) => n > 0)

// --- index callbacks whose parameter types differ by declaration -----------------------------------------------

/** `mapIdxM`: a 2-parameter callback declared at `Rule`, the element is a `NotedRule` (the parameter is converted). */
export const idxMap = (ns: readonly NotedRule[]): readonly string[] => ns.map((r: Rule, i: number) => (i > 0 ? r.condition : r.effect))
/** `filterIdxM`. */
export const idxFilter = (ns: readonly NotedRule[]): readonly NotedRule[] => ns.filter((r: Rule, i: number) => i > 0 && r.effect !== "")

/** Equal arity (2 of 2) with a converted parameter type: the comparator is declared at `Rule`, the elements are `NotedRule`. */
export const sortRules = (ns: readonly NotedRule[]): readonly NotedRule[] => ns.slice().sort((a: Rule, b: Rule) => a.condition.length - b.condition.length)
