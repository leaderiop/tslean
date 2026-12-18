// T-P6-75: the result of a user call as an owned local (spec 007 §1 *Fresh result*, §4a). Admitted: a callee whose
// every return is uniquely owned or a local it owns and only returns (transitively, recursion included). Refused: every
// callee that may keep, share or not allocate what it returns, and every caller shape the builder rule refuses anyway.

// --- fresh callees -------------------------------------------------------------------------------------------------

function make(t: number): Date {
  return new Date(t)
}

function copyOf(d: Date): Date {
  return new Date(d)
}

function built(t: number): Date {
  const d = new Date(t)
  d.setUTCHours(12)
  return d
}

function viaOther(t: number, other: boolean): Date {
  return other ? make(t) : built(t)
}

function emptyIndex(): Map<string, number> {
  return new Map<string, number>()
}

function range(n: number): number[] {
  if (n <= 0) return []
  const xs = range(n - 1)
  xs.push(n)
  return xs
}

function evenOdd(n: number): number[] {
  return n <= 0 ? [] : oddEven(n - 1)
}

function oddEven(n: number): number[] {
  return n <= 0 ? [0] : evenOdd(n - 1)
}

export function onMake(t: number): number {
  const d = make(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

export function onCopy(x: Date): number {
  const d = copyOf(x)
  d.setUTCDate(5)
  return x.getUTCDate() * 100 + d.getUTCDate()
}

export function onBuilt(t: number): number {
  const d = built(t)
  d.setUTCMinutes(30)
  return d.getTime()
}

export function onViaOther(t: number, other: boolean): number {
  const d = viaOther(t, other)
  d.setUTCDate(2)
  return d.getTime()
}

export function onMap(): number {
  const m = emptyIndex()
  m.set("a", 1)
  m.set("b", 2)
  return m.size
}

export function onRecursive(n: number): number[] {
  const xs = range(n)
  xs.push(99)
  return xs
}

export function onMutual(n: number): number {
  const xs = evenOdd(n)
  xs.push(1)
  return xs.length
}

export function inLambda(ts: number[]): number[] {
  return ts.map((t) => {
    const d = make(t)
    d.setUTCDate(3)
    return d.getTime()
  })
}

// --- callees that are not fresh: the caller's builder stays refused ----------------------------------------------

function pick(d: Date): Date {
  return d
}

function pickSome(d: Date, copy: boolean): Date {
  return copy ? new Date(d) : d
}

const EPOCH = new Date(0)

function epoch(): Date {
  return EPOCH
}

function peeked(t: number): Date {
  const d = new Date(t)
  const peek = (): number => d.getUTCDate()
  peek()
  return d
}

function wrapped(d: Date): Date[] {
  return [d]
}

function aliasReturned(t: number): Date {
  const d = new Date(t)
  const e = d
  e.getTime()
  return d
}

const SINK: Date[] = []

function kept(t: number): Date {
  const d = new Date(t)
  SINK.push(d)
  return d
}

function stashed(box: { at: Date }, t: number): Date {
  const d = new Date(t)
  box.at = d
  return d
}

function thrown(t: number): Date {
  const d = new Date(t)
  if (t < 0) throw d
  return d
}

const viaArrow = (t: number): Date => new Date(t)

export function onPick(x: Date): number {
  const d = pick(x)
  d.setUTCDate(5)
  return x.getUTCDate()
}

export function onPickSome(x: Date): number {
  const d = pickSome(x, false)
  d.setUTCDate(5)
  return x.getUTCDate()
}

export function onEpoch(): number {
  const d = epoch()
  d.setUTCDate(5)
  return EPOCH.getUTCDate()
}

export function onPeeked(t: number): number {
  const d = peeked(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

export function onWrapped(x: Date): number {
  const xs = wrapped(x)
  xs.push(new Date(0))
  return xs.length
}

export function onAliasReturned(t: number): number {
  const d = aliasReturned(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

export function onKept(t: number): number {
  const d = kept(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

export function onStashed(t: number): number {
  const box = { at: new Date(0) }
  const d = stashed(box, t)
  d.setUTCDate(5)
  return box.at.getUTCDate()
}

export function onThrown(t: number): number {
  const d = thrown(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

export function onArrow(t: number): number {
  const d = viaArrow(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

export function onLocalLambda(t: number): number {
  const mk = (u: number): Date => new Date(u)
  const d = mk(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

// --- caller shapes the builder rule refuses whatever the callee ----------------------------------------------------

export function aliasOfResult(t: number): number {
  const d = make(t)
  const a = d
  a.setUTCDate(5)
  return d.getUTCDate()
}

export function resultStored(t: number): number {
  const d = make(t)
  const all = [d]
  d.setUTCDate(5)
  return all.length
}

export function directTemporary(t: number): number {
  return make(t).setUTCDate(5)
}

function mkRecord(): { n: number } {
  return { n: 0 }
}

export function recordField(): number {
  const o = mkRecord()
  o.n = 1
  return o.n
}

// --- how a callee's returns are judged --------------------------------------------------------------------------

function nestedShared(d: Date, copy: boolean): Date {
  if (!copy) {
    return d
  }
  return new Date(d)
}

function lambdaReturnsShared(t: number, ds: Date[]): Date {
  const same = ds.map((d) => {
    return d
  })
  return new Date(t + same.length)
}

function holding(d: Date): Date[] {
  const xs: Date[] = []
  xs.push(d)
  return xs
}

function owningArray(n: number): number[] {
  const xs: number[] = []
  xs.push(n)
  return xs
}

async function later(t: number): Promise<Date> {
  return new Date(t)
}

export function onNestedShared(x: Date): number {
  const d = nestedShared(x, false)
  d.setUTCDate(5)
  return x.getUTCDate()
}

export function onLambdaReturnsShared(t: number, ds: Date[]): number {
  const d = lambdaReturnsShared(t, ds)
  d.setUTCDate(5)
  return d.getUTCDate()
}

export function onHolding(x: Date): number {
  const xs = holding(x)
  xs.push(new Date(0))
  return xs.length
}

export function onOwningArray(n: number): number {
  const xs = owningArray(n)
  xs.push(n)
  return xs.length
}

export async function onLater(t: number): Promise<number> {
  const d = await later(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

function maybe(t: number): Date | undefined {
  if (t < 0) return
  return new Date(t)
}

function forever(t: number): Date {
  return forever(t + 1)
}
