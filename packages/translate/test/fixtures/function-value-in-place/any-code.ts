/** The functions of `input.ts` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so beside a call out of data they refuse the module state of the program (T-P6-461), and have one of their own. */
type Unary = (n: number) => number

function increment(n: number): number {
  return n + 1
}

function pos(n: number): number {
  if (n < 1) throw new Error("p")
  return n
}

function makeAdder(k: number): Unary {
  return (n) => n + k
}

function applyAll(hs: readonly Unary[], v: number): number {
  let r = v
  for (const h of hs) r = h(r)
  return r
}

export function nzInTryLit(v: number): number {
  let r = 0
  try { r = 1; const g = [increment][v] ?? pos; r = g(v) } catch { return r }
  return r
}

export function nullishUncalled(v: number): number {
  const g = [increment][v] ?? increment
  return v
}

export function nullishLeftOpen(h: Unary, v: number): number {
  let r = 0
  const g = [increment][v] ?? h
  try { r = 1; r = g(pos(v)) } catch { return r }
  return r
}

export function optionLeftOpen(hs: readonly Unary[], v: number): number {
  let r = 0
  const g = [(): number => 1][v] ?? hs[0]
  try { r = 1; r = g === undefined ? 0 : g(pos(v)) } catch { return r }
  return r
}

export function prefixMapToRead(v: number): number {
  const steps: readonly Unary[] = [increment]
  const steps2: readonly Unary[] = [increment, increment]
  return applyAll(steps.map((g) => steps2[v] ?? g), v)
}

export function fixedNzIndex(v: number): number {
  const g = [(n: number): number => n][v] ?? increment
  return g(v)
}

export function fixedNzIndexCall(v: number): number {
  const g = [(n: number): number => n][v] ?? makeAdder(1)
  return g(v)
}

export function fixedNullishDropsParameter(h: Unary, v: number): number {
  const g = [(): number => 1][v] ?? h
  return g(v)
}

export function fixedNullishUncalledCall(v: number): number {
  const g = [increment][v] ?? makeAdder(1)
  return v
}

export function fixedOrUncalled(v: number): number {
  const g = [increment][v] || increment
  return v
}

export function fixedNilableLeftOpen(h: Unary, v: number): number {
  let r = 0
  const g = ([increment][v] as Unary | null | undefined) ?? h
  try { r = 1; r = g(pos(v)) } catch { return r }
  return r
}

export function fixedOrLeftOpen(h: Unary, v: number): number {
  let r = 0
  const g = [increment][v] || h
  try { r = 1; r = g(pos(v)) } catch { return r }
  return r
}
