export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface Tagged {
  readonly name: string
  readonly tags: ReadonlyArray<string>
}

export const primArray = (xs: number[]): number[] => xs.flatMap((x) => [x, x + 1])
export const primElement = (xs: number[]): number[] => xs.flatMap((x) => x)
export const primChoice = (xs: number[]): number[] => xs.flatMap((x) => (x > 1 ? [x] : []))
export const primIndex = (xs: number[]): number[] => xs.flatMap((x, i) => [x + i])
export const primExplicit = (xs: number[]): number[] => xs.flatMap<number>((x) => [x, x])
export const primReadonly = (xs: readonly number[], ys: readonly number[]): readonly number[] => xs.flatMap((x) => ys)
export const primTuple = (xs: number[]): number[] => xs.flatMap((x) => [x, x] as const)
export const primNested = (xss: number[][]): number[] => xss.flatMap((xs) => xs.flatMap((x) => [x, x]))
export const primCaptured = (xs: number[], ys: number[]): number[] => xs.flatMap((x) => ys)
export const stringElement = (ss: string[]): string[] => ss.flatMap((s) => s)
export const stringArray = (ss: string[]): string[] => ss.flatMap((s) => [s, s])
export const recArray = (rs: Rule[]): Rule[] => rs.flatMap((r) => [r, r])
export const recElement = (rs: Rule[]): Rule[] => rs.flatMap((r) => r)
export const recOthers = (rs: Rule[], others: Rule[]): Rule[] => rs.flatMap((r) => others)
export const recFresh = (rs: Rule[]): Rule[] => rs.flatMap((r) => [{ condition: r.condition, effect: "e" }])
export const fieldArray = (ts: Tagged[]): string[] => ts.flatMap((t) => t.tags)
export const widenPrim = (xs: number[]): (number | undefined)[] => xs.flatMap<number | undefined>((x) => [x])
export const widenPrimElement = (xs: number[]): (number | undefined)[] => xs.flatMap<number | undefined>((x) => x)
export const optElement = (xs: number[]): (number | undefined)[] => xs.flatMap<number | undefined>((x) => (x > 1 ? x : undefined))
export const optArray = (xs: number[]): (number | undefined)[] => xs.flatMap<number | undefined>((x) => (x > 1 ? [x] : undefined))
export const recOptionWiden = (rs: Rule[]): (Rule | undefined)[] => rs.flatMap<Rule | undefined>((r) => [r])
export const emptyLocal = (xs: number[]): number[] => {
  const empty: number[] = []
  return xs.flatMap((x) => empty)
}
export const tupleReceiver = (t: readonly [number, number]): number[] => t.flatMap((x) => [x, x])
export const sumFlat = (xs: number[]): number => xs.flatMap((x) => [x, x]).length
