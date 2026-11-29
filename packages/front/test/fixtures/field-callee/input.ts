// T-CHK-42 (C09.45; D-09): a call whose callee reads a function-typed record field.
import * as Lib from "./lib.ts"

export type Holder = { readonly k: number; readonly run: (n: number) => number }
export type Outer = { readonly a: Holder }
export type MaybeRun = { readonly k: number; readonly run?: (n: number) => number }
export type Methods = { run(n: number): number }
export interface Getter { get run(): (n: number) => number }
export type Untyped = { readonly run: Function }

export const dbl = (n: number): number => n * 2
export const inc = (n: number): number => n + 1
export const BOX: Holder = { k: 1, run: dbl }
export const OUTER: Outer = { a: { k: 2, run: inc } }

// The field-callee forms.
export const fieldDirect = (h: Holder, n: number): number => h.run(n)
export const fieldNested = (o: Outer, n: number): number => o.a.run(n)
export const fieldOptional = (h: MaybeRun, n: number): number | undefined => h.run?.(n)
export const fieldOfElement = (hs: readonly Holder[], n: number): number | undefined => hs[0]?.run(n)
export const fieldOfConstant = (n: number): number => BOX.run(n)
export const fieldOfNestedConstant = (n: number): number => OUTER.a.run(n)
export const fieldElementAccess = (h: Holder, n: number): number => h["run"](n)

// The controls: the same programs through a local are extracted and translated.
export const localDirect = (h: Holder, n: number): number => {
  const run = h.run
  return run(n)
}
export const localNested = (o: Outer, n: number): number => {
  const run = o.a.run
  return run(n)
}
export const localOptional = (h: MaybeRun, n: number): number | undefined => {
  const run = h.run
  return run === undefined ? undefined : run(n)
}
export const localOfElement = (hs: readonly Holder[], n: number): number | undefined => {
  const h = hs[0]
  if (h === undefined) return undefined
  const run = h.run
  return run(n)
}
export const localOfConstant = (n: number): number => {
  const run = BOX.run
  return run(n)
}
export const useDirect = (n: number): number => localDirect({ k: 0, run: dbl }, n)
export const useNested = (n: number): number => localNested(OUTER, n)
export const useOptionalPresent = (n: number): number | undefined => localOptional({ k: 0, run: inc }, n)
export const useOptionalAbsent = (n: number): number | undefined => localOptional({ k: 0 }, n)
export const useOfElement = (n: number): number | undefined => localOfElement([{ k: 0, run: dbl }], n)
export const useOfEmpty = (n: number): number | undefined => localOfElement([], n)

// A method member (not a field) keeps its own refusal.
export const methodCall = (m: Methods, n: number): number => m.run(n)
export const getterCall = (g: Getter, n: number): number => g.run(n)
// A namespace member is not a field: TSL-E213 (`callee-identity.test.ts` pins the unresolved namespace member call).
export const namespaceCall = (n: number): number => Lib.twice(n)
// A field typed `Function` is not a field the type mapper maps: the declaration is refused for the parameter's type.
export const untypedCall = (h: Untyped, n: number): number => h.run(n) as number
