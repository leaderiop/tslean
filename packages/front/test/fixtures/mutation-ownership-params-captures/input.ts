// T-P2-133 fixture: the write half (`scanCaptureMutations`) and the assignment-target walk (`assignedIdentifiers`,
// `lateCapturedWrite`) of R-Capture (spec 007 §9, packages/front/src/ownership/captures.ts). Parsed only: the tests read
// the syntax tree, never extract it. Each `export const` is one case; its initializer is the node a test scans.

declare let a: number, b: number, c: number, d: number, e: number, f: boolean, n: number, m: number, k: number
declare const o: { x: number; y: { z: number } }
declare const xs: number[]
declare const os: { [key: string]: number }

// --- scanCaptureMutations: the lambdas -------------------------------------------------------------------------------

export const assignTwice = (): void => {
  n = 1
  n = 2
}

export const assignTwoNames = (): void => {
  n = 1
  m = 2
}

export const everyKindOnce = (): void => {
  n = 1
  n += 1
  n++
}

export const everyCompound = (): void => {
  a += 1
  b -= 1
  c *= 2
  d /= 2
  e %= 2
}

export const everyUpdate = (): void => {
  ++a
  --b
  c++
  d--
  e = -e
  f = !f
}

export const throughTheValue = (): void => {
  o.x = 1
  o.x += 1
  o.x++
  --o.y.z
}

export const readsOnly = (): boolean => n < 1 && n + 1 > m && n === m

export const nested = (): void => {
  if (m > 0) {
    for (const x of xs) {
      n += x
    }
  }
}

// --- assignedIdentifiers: the targets ---------------------------------------------------------------------------------

export const parenthesized = (): void => {
  ;(k) = 1
  ;((n)) = 2
}

export const objectPatterns = (): void => {
  ;({ a } = o as unknown as { a: number })
  ;({ x: b } = o)
  ;({ y: { z: c } } = o)
  ;({ ...os } = o)
}

export const arrayPatterns = (): void => {
  ;[a, [b], ...xs] = [1, [2], 3] as unknown as [number, [number], ...number[]]
  ;[c = 1] = xs
  ;[o.x, d] = [1, 2]
}

export const propertyDefaults = (): void => {
  ;({ x: a = 1 } = o)
  ;({ b = 2 } = o as unknown as { b?: number })
}

export const loopHeads = (): void => {
  for (k of xs) void k
  for (const j of xs) void j
  for (k in os) void k
  for (let i = 0; i < 1; i++) void i
}

export const logicalAndCompound = (): void => {
  a ||= 1
  b ??= 2
  c &&= 3
  d **= 2
}

export const notAssignments = (): void => {
  void (a == 1)
  void (b + 1)
  void -c
  o.x = 1
  xs[0] = 1
}

// --- lateCapturedWrite: the read half without a `mayCapture` filter ----------------------------------------------------

export function lateAfter(): number {
  let late = 1
  const read = (): number => late
  late = 2
  return read()
}

export function earlyOnly(): number {
  let early = 1
  early = 2
  const read = (): number => early
  return read()
}
