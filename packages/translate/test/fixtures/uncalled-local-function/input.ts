// T-P6-169: a local function `f` whose emitted value leaves a type open: its error type and the parameters it drops when
// nothing calls it, its result when it only throws. The locals of the `fixed` functions have a use that gives the type.

function increment(n: number): number {
  return n + 1
}

function positive(n: number): number {
  if (n < 1) throw new Error("not positive")
  return n
}

function apply(h: (n: number) => number, v: number): number {
  return h(v)
}

function orZero(n: number | undefined): number {
  return n === undefined ? 0 : n
}

function adder(a: number): (b: number) => number {
  return (b) => a + b
}

type Unary = (n: number) => number

interface Operation {
  readonly run: (n: number) => number
}

// Nothing calls the function.
export function uncalled(v: number): number {
  const f = (n: number): number => n + v
  return v
}

export function uncalledDropsParameter(v: number): number {
  const f: (n: number) => number = () => 1
  return v
}

export function uncalledUnknown(v: number): number {
  const f = (): unknown => undefined
  return v
}

export function uncalledVoid(v: number): number {
  const f = (): void => {}
  return v
}

export function uncalledCurried(v: number): number {
  const f = (a: number) => (b: number): number => a + b
  return v
}

export function uncalledOption(v: number): boolean {
  const f: ((n: number) => number) | undefined = (n) => n + v
  return f === undefined
}

export function uncalledModuleFunction(v: number): number {
  const f = increment
  return v
}

export function uncalledConditional(v: number): number {
  const f = v > 1 ? (n: number): number => n : increment
  return v
}

export function uncalledResult(v: number): number {
  const make = (a: number) => (b: number): number => a + b
  const f = make(v)
  return v
}

export function uncalledCopied(v: number): number {
  const f = (n: number): number => n + 1
  const g = f
  const h = v > 1 ? g : f
  return v
}

export function uncalledInArray(v: number): number {
  const f = (n: number): number => n + 1
  const fs = [f]
  return fs.length + v
}

export function uncalledInClosure(v: number): number {
  const f = (n: number): number => n + 1
  const g = (): ((n: number) => number) => f
  g()
  return v
}

export function uncalledInBlockClosure(v: number): number {
  const f = (n: number): number => n + 1
  const g = (): ((n: number) => number) => { return f }
  g()
  return v
}

export function uncalledReassigned(v: number): number {
  let f = (n: number): number => n + 1
  f = (n: number): number => n + 2
  return v
}

export function uncalledInLoop(vs: number[]): number {
  let sum = 0
  for (const v of vs) {
    const f = (n: number): number => n
    sum = sum + v
  }
  return sum
}

export function uncalledInTry(v: number): number {
  let r = 0
  try {
    r = 1
    const f = (n: number): number => n
    r = positive(v)
  } catch {
    return r
  }
  return r
}

export function uncalledSibling(v: number): number {
  if (v > 1) {
    const f = (n: number): number[] => { throw new Error("x") }
    f(v)
  } else {
    const f = (n: number): number[] => { throw new Error("x") }
    return sizeOf(f(v))
  }
  return v
}

function sizeOf(xs: number[]): number {
  return xs.length
}

export function uncalledOrUndefined(v: number): boolean {
  const f = v > 1 ? (n: number): number => n : undefined
  return f === undefined
}

export function uncalledOrNull(v: number): boolean {
  const f = v > 1 ? (n: number): number => n : null
  return f === null
}

export function uncalledUndefinedOr(v: number): boolean {
  const f = v > 1 ? undefined : (n: number): number => n
  return f === undefined
}

export function uncalledDeclaredOption(v: number): boolean {
  const f: Unary | undefined = v > 1 ? (n) => n : undefined
  return f === undefined
}

export function uncalledModuleOrUndefined(v: number): boolean {
  const f = v > 1 ? increment : undefined
  return f === undefined
}

export function uncalledAsserted(v: number): number {
  const f = ((n: number): number => n) as Unary
  return v
}

export function uncalledAssertedModule(v: number): number {
  const f = increment as Unary
  return v
}

export function uncalledAssertedOption(v: number): number {
  const f = (v > 1 ? (n: number): number => n : undefined) as Unary | undefined
  return v
}

export function uncalledAssertedCopy(v: number): number {
  const f = (n: number): number => n
  const g = f as Unary
  return v
}

// The function only throws.
export function throwsUncalled(v: number): number {
  const f = (n: number): number[] => { throw new Error("x") }
  return v
}

export function throwsVoid(v: number): number {
  const f = (): void => { throw new Error("x") }
  if (v > 1) f()
  return v
}

export function throwsVoidIf(v: number): number {
  const f = (n: number): void => { if (n > 2) { throw new Error("x") } else { throw new Error("y") } }
  if (v > 1) f(v)
  return v
}

export function throwsVoidSwitch(v: number): number {
  const f = (n: number): void => {
    switch (n) {
      case 1:
        throw new Error("x")
      default:
        throw new Error("y")
    }
  }
  if (v > 1) f(v)
  return v
}

export function throwsVoidTry(v: number): number {
  const f = (n: number): void => { try { throw new Error("x") } catch { throw new Error("y") } }
  if (v > 1) f(v)
  return v
}

export function throwsVoidFinally(v: number): number {
  const f = (n: number): void => { try { throw new Error("x") } finally { } }
  if (v > 1) f(v)
  return v
}

export function throwsMember(v: number): number {
  const f = (n: number): number[] => { throw new Error("x") }
  return v > 1 ? v : f(v).length
}

export function throwsMemberOfLocal(v: number): number {
  const f = (n: number): number[] => { throw new Error("x") }
  const r = f(v)
  return r.length
}

export function throwsAndBoth(v: number): boolean {
  const f = (n: number): boolean => { throw new Error("x") }
  return f(v) && f(v)
}

export function throwsLoop(v: number): number {
  const f = (n: number): number[] => { while (true) { throw new Error("x") } }
  return v > 1 ? v : f(v).length
}

export function throwsTest(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  if (f(v)) return 1
  return 2
}

export function throwsAndLeft(v: number): boolean {
  const f = (n: number): boolean => { throw new Error("x") }
  return f(v) && v > 1
}

export function throwsDoWhile(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  do {
    if (v > 1) return 3
  } while (f(v))
  return 2
}

export function throwsEqual(v: number): boolean {
  const f = (n: number): boolean => { throw new Error("x") }
  return f(v) === f(v)
}

export function throwsEqualNull(v: number): boolean {
  const f = (n: number): number | null => { throw new Error("x") }
  return f(v) === null
}

export function throwsConditional(v: number): number {
  const f = v > 5 ? (n: number): number[] => { throw new Error("x") } : (n: number): number[] => { throw new Error("y") }
  return v > 1 ? v : f(v).length
}

export function throwsReassigned(v: number): number {
  let f = (n: number): number[] => { throw new Error("x") }
  if (v > 2) f = (n: number): number[] => { throw new Error("y") }
  return v > 1 ? v : f(v).length
}

export function throwsInCallee(v: number): number {
  const f = (n: number): number[] => { throw new Error("x") }
  const g = (n: number): number[] => f(n)
  return v > 1 ? v : g(v).length
}

export function throwsInner(v: number): number {
  const g = (n: number): number[] => {
    const f = (m: number): number[] => { throw new Error("x") }
    return f(n)
  }
  return v > 1 ? v : g(v).length
}

export function throwsMapped(vs: number[]): number {
  const f = (n: number): number => { throw new Error("x") }
  return vs.map(f).length
}

export function throwsNil(v: number): number | undefined {
  const f = (n: number): undefined => { throw new Error("x") }
  return v > 1 ? v : f(v)
}

export function throwsNils(v: number): (number | undefined)[] {
  const f = (n: number): undefined[] => { throw new Error("x") }
  return v > 1 ? [v] : f(v)
}

export function throwsNarrower(v: number): { readonly a: number } {
  const f = (n: number): { readonly a: number; readonly b: number } => { throw new Error("x") }
  return f(v)
}

export function throwsNilArgument(v: number): number {
  const f = (n: number): undefined => { throw new Error("x") }
  return v > 1 ? v : orZero(f(v))
}

export function throwsInTry(v: number): number {
  let r = 0
  try {
    r = 1
    const f = (): number => { throw new Error("x") }
    return f()
  } catch {
    return r
  }
}

export function throwsIntoTry(v: number): number {
  let r = 0
  const f = (): number => { throw new Error("x") }
  try {
    r = 1
    if (v > 1) r = f()
  } catch {
    return r
  }
  return f()
}

export function throwsIntoTryCopied(v: number): number {
  let r = 0
  const f = (): number => { throw new Error("x") }
  const g = f
  try {
    r = 1
    if (v > 1) r = g()
  } catch {
    return r
  }
  return f()
}

export function throwsReassignedDropped(v: number): number {
  let f = (n: number): number[] => { throw new Error("x") }
  if (v > 2) f = (n: number): number[] => { throw new Error("y") }
  if (v > 1) f(v)
  return v
}

export function throwsInnerDropped(v: number): number {
  const g = (n: number): number => {
    const f = (m: number): number => { throw new Error("x") }
    return f(n)
  }
  if (v > 1) g(v)
  return v
}

export function throwsNilsCopied(v: number): (number | undefined)[] {
  const f = (n: number): undefined[] => { throw new Error("x") }
  const r = f(v)
  const q: (number | undefined)[] = r
  return q
}

export function throwsReturnedInTry(v: number): number {
  let r = 0
  const f = (): number => { throw new Error("x") }
  try {
    r = 1
    return f()
  } catch {
    return r
  }
}

export function throwsReturnedInTryCopied(v: number): number {
  let r = 0
  const f = (): number => { throw new Error("x") }
  const g = f
  try {
    r = 1
    return g()
  } catch {
    return r
  }
}

export function throwsOrUndefined(v: number): number {
  const f = v > 1 ? (n: number): number[] => { throw new Error("x") } : undefined
  if (f !== undefined) f(v)
  return v
}

export function throwsOrUndefinedUncalled(v: number): number {
  const f = v > 1 ? (n: number): number[] => { throw new Error("x") } : undefined
  return v
}

export function throwsAsserted(v: number): number {
  const f = ((n: number): number => { throw new Error("x") }) as Unary
  f(v)
  return v
}

export function throwsBooleanConcatenated(v: number): string {
  const f = (n: number): boolean => { throw new Error("x") }
  return "b" + f(v)
}

export function throwsBooleanTemplate(v: number): string {
  const f = (n: number): boolean => { throw new Error("x") }
  return `b${f(v)}`
}

export function throwsOptionConcatenated(v: number): string {
  const f = (n: number): boolean | undefined => { throw new Error("x") }
  return "b" + f(v)
}

export function throwsReassignedNil(v: number): number {
  let f = (n: number): number | undefined => { throw new Error("x") }
  if (v > 1) f = (n: number): number | undefined => undefined
  f(v)
  return v
}

export function throwsReassignedNils(v: number): number {
  let f = (n: number): (number | undefined)[] => { throw new Error("x") }
  if (v > 1) f = (n: number): (number | undefined)[] => [undefined]
  f(v)
  return v
}

export function throwsReassignedCurried(v: number): number {
  let f = (n: number): Unary => { throw new Error("x") }
  if (v > 1) f = (n: number) => (m: number): number => { throw new Error("x") }
  f(v)
  return v
}

export function throwsReassignedNamed(v: number): number {
  let f = (n: number): number => { throw new Error("x") }
  if (v > 1) f = (n: number): number => n
  f(v)
  return v
}

export function throwsEqualOther(v: number): boolean {
  const f = (n: number): boolean => { throw new Error("x") }
  const g = (n: number): boolean => { throw new Error("x") }
  return f(v) === g(v)
}

export function throwsEqualLocal(v: number): boolean {
  const f = (n: number): boolean => { throw new Error("x") }
  const b = v > 1
  return f(v) === b
}

export function throwsEqualToLocal(v: number): boolean {
  const f = (n: number): boolean => { throw new Error("x") }
  const b = v > 1
  return b === f(v)
}

export function throwsNotString(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  return !f(v) ? 1 : 2
}

export function throwsNotStringLocal(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  const r = f(v)
  return !r ? 1 : 2
}

export function throwsNotNotString(v: number): boolean {
  const f = (n: number): string => { throw new Error("x") }
  return !!f(v)
}

export function throwsAndNotString(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  if (v > 1 && !f(v)) return 1
  return 2
}

type Name = string

export function throwsNotAliasedString(v: number): number {
  const f = (n: number): Name => { throw new Error("x") }
  return !f(v) ? 1 : 2
}

export function throwsWhileString(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  while (f(v)) { return 1 }
  return 2
}

export function throwsWhileNotString(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  while (!f(v)) { return 1 }
  return 2
}

export function throwsForString(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  for (; f(v);) { return 1 }
  return 2
}

export function throwsDoWhileNotString(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  let i = 0
  do { i = i + 1 } while (!f(v))
  return i
}

export function throwsNumberIsNull(v: number): boolean {
  const f = (n: number): number => { throw new Error("x") }
  return f(v) === null
}

export function throwsStringIsNull(v: number): boolean {
  const f = (n: number): string => { throw new Error("x") }
  return f(v) === null
}

export function throwsBooleanIsNull(v: number): boolean {
  const f = (n: number): boolean => { throw new Error("x") }
  return null === f(v)
}

export function throwsBigintIsUndefined(v: number): boolean {
  const f = (n: number): bigint => { throw new Error("x") }
  return f(v) === undefined
}

export function throwsNotUndefined(v: number): boolean {
  const f = (n: number): number => { throw new Error("x") }
  return undefined !== f(v)
}

export function throwsLiteralIsNull(v: number): boolean {
  const f = (n: number): 1 | 2 => { throw new Error("x") }
  return f(v) === null
}

export function throwsTemplateAlone(v: number): number {
  const f = (n: number): string => { throw new Error("x") }
  const r = `${f(v)}`
  return v
}

// A use gives the type: the text has no ascription.
export function fixedCalled(v: number): number {
  const f = (n: number): number => n + 1
  return f(v)
}

export function fixedCopied(v: number): number {
  const f = (n: number): number => n + 1
  const g = f
  return g(v)
}

export function fixedCallback(vs: number[]): number {
  const f = (n: number): number => n + 1
  return vs.map(f).length
}

export function fixedArgument(v: number): number {
  const f = (n: number): number => n + 1
  return apply(f, v)
}

export function fixedField(v: number): number {
  const f = (n: number): number => n + 1
  const o: Operation = { run: f }
  return v
}

export function fixedAssigned(v: number): number {
  const f = (n: number): number => n + 1
  let g = increment
  g = f
  return g(v)
}

export function fixedReturned(v: number): (n: number) => number {
  const f = (n: number): number => n + v
  return f
}

export function fixedParameter(h: (n: number) => number, v: number): number {
  const f = h
  return v
}

export function fixedThrower(v: number): number {
  const f = positive
  return v
}

export function fixedModuleResult(v: number): number {
  const f = adder(v)
  return v
}

export function fixedNumber(v: number): number {
  const g = (n: number): number => n + 1
  const f = g(v)
  return v
}

export function fixedThrowsReturned(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  return v > 1 ? v : f(v)
}

export function fixedThrowsFunction(v: number): (n: number) => number {
  const f = (n: number): number => { throw new Error("x") }
  return f
}

export function fixedThrowsOption(v: number): number | undefined {
  const f = (n: number): number => { throw new Error("x") }
  return f(v)
}

export function fixedThrowsLocal(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  const g = f
  const r = g(v)
  return r
}

export function fixedThrowsDropped(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  if (v > 1) f(v)
  return f(v)
}

export function fixedThrowsNumber(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  const r = f(v) * 2
  return v
}

export function fixedThrowsString(v: number): string {
  const f = (n: number): string => { throw new Error("x") }
  return v > 1 ? "a" : `b${f(v)}`
}

export function fixedThrowsLess(v: number): boolean {
  const f = (n: number): number => { throw new Error("x") }
  return f(v) < 2
}

export function fixedThrowsGreater(v: number): boolean {
  const f = (n: number): number => { throw new Error("x") }
  return 2 < f(v)
}

export function fixedThrowsNot(v: number): boolean {
  const f = (n: number): boolean => { throw new Error("x") }
  return !f(v)
}

export function fixedThrowsAnd(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  if (v > 1 && f(v)) return 1
  return 2
}

export function fixedThrowsEqual(v: number): boolean {
  const f = (n: number): string => { throw new Error("x") }
  return f(v) === "a"
}

export function fixedThrowsEqualTo(v: number): boolean {
  const f = (n: number): string => { throw new Error("x") }
  return "a" === f(v)
}

export function fixedThrowsWhile(v: number): number {
  const f = (n: number): boolean => { throw new Error("x") }
  while (f(v)) { return 1 }
  return 2
}

export function fixedThrowsArgument(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  const r = orZero(f(v))
  return r
}

export function fixedThrowsHandedOn(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  return apply(f, v)
}

export function fixedThrowsVoidEnd(v: number): number {
  const f = (n: number): void => { if (n > 1) throw new Error("x") }
  f(v)
  return v
}

export function fixedThrowsVoidSwitch(v: number): number {
  const f = (n: number): void => {
    switch (n) {
      case 1:
        throw new Error("x")
      case 2:
        throw new Error("y")
    }
  }
  f(v)
  return v
}

export function fixedThrowsVoidTry(v: number): number {
  const f = (n: number): void => { try { throw new Error("x") } catch { } }
  f(v)
  return v
}

export function fixedThrowsTryElsewhere(v: number): number {
  let r = 0
  const f = (): number => { throw new Error("x") }
  try {
    r = 1
    r = positive(v)
  } catch {
    return r
  }
  return f()
}

export function fixedThrowsStringLess(v: number): boolean {
  const f = (n: number): string => { throw new Error("x") }
  return f(v) < "b"
}

export function fixedThrowsStringGreater(v: number): boolean {
  const f = (n: number): string => { throw new Error("x") }
  return "b" < f(v)
}

export function fixedThrowsVoidCase(v: number): number {
  const f = (n: number): void => {
    switch (n) {
      case 1:
        break
      default:
        throw new Error("x")
    }
  }
  f(v)
  return v
}

export function fixedThrowsVoidHandler(v: number): number {
  const f = (n: number): void => { try { positive(n) } catch { throw new Error("x") } }
  f(v)
  return v
}

export function fixedCalledMember(v: number): number {
  const f = (n: number): number[] => [n]
  return f(v).length
}

export function fixedCalledBlockMember(v: number): number {
  const f = (n: number): number[] => { return [n] }
  return f(v).length
}

export function fixedConditionalThrows(v: number): number {
  const f = v > 1 ? (n: number): number[] => { throw new Error("x") } : (n: number): number[] => [n]
  return f(v).length
}

export function fixedConditionalParameter(h: (n: number) => number, v: number): number {
  const f = v > 1 ? h : (n: number): number => n
  return v
}

export function fixedOrUndefined(v: number): number {
  const f = v > 1 ? (n: number): number => n : undefined
  return f === undefined ? v : f(v)
}

export function fixedAsserted(v: number): number {
  const f = ((n: number): number => n) as Unary
  return f(v)
}

export function fixedAssertedCopy(v: number): number {
  const f = (n: number): number => n
  const g = f as Unary
  return g(v)
}

export function fixedAssertedArgument(v: number): number {
  const f = (n: number): number => n
  return apply(f as Unary, v)
}

export function fixedSpreadField(v: number): number {
  const o: Operation = { run: increment }
  const f = (n: number): number => n
  const p: Operation = { ...o, run: f }
  return v
}

export function fixedThrowsNegatedBigint(v: number): number {
  const f = (n: number): bigint => { throw new Error("x") }
  const r = -f(v)
  return v
}

export function fixedThrowsBigintConcatenated(v: number): string {
  const f = (n: number): bigint => { throw new Error("x") }
  return "a" + f(v)
}

export function fixedThrowsNumberConcatenated(v: number): string {
  const f = (n: number): number => { throw new Error("x") }
  return "a" + f(v)
}

export function fixedThrowsNotNumber(v: number): boolean {
  const f = (n: number): number => { throw new Error("x") }
  return !f(v)
}

export function fixedThrowsNotBigint(v: number): boolean {
  const f = (n: number): bigint => { throw new Error("x") }
  return !f(v)
}

export function fixedThrowsWhileNumber(v: number): number {
  const f = (n: number): number => { throw new Error("x") }
  while (f(v)) { return 1 }
  return 2
}

export function fixedThrowsStringParts(v: number): string {
  const f = (n: number): string => { throw new Error("x") }
  return `${f(v)}${v}`
}

export function fixedThrowsVoidDefault(v: number): number {
  const f = (n: number): void => {
    switch (n) {
      case 1:
        throw new Error("x")
      default:
        break
    }
  }
  f(v)
  return v
}
