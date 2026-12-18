// T-P6-75: the alias grid of the call-result rule. Each callee may hand back an object another name holds (its
// argument, on every path or some, or a value it stored); Node answers with that object's write, which a copy model
// would miss. Every caller is refused, judged by `packages/translate/test/call-result-provenance.test.ts`.

function pick(d: Date): Date {
  return d
}

function pickSome(d: Date, copy: boolean): Date {
  if (!copy) {
    return d
  }
  return new Date(d)
}

function stash(box: { at: Date }, t: number): Date {
  const d = new Date(t)
  box.at = d
  return d
}

function wrap(d: Date): Date[] {
  return [d]
}

/** The callee returns its argument: the caller's `shared` is written. */
export function onPick(t: number): number {
  const shared = new Date(t)
  const d = pick(shared)
  d.setUTCDate(5)
  return shared.getUTCDate()
}

/** The callee returns its argument on one path. */
export function onPickSome(t: number): number {
  const shared = new Date(t)
  const d = pickSome(shared, false)
  d.setUTCDate(5)
  return shared.getUTCDate()
}

/** The callee stores what it returns into its parameter's field. */
export function onStash(t: number): number {
  const box = { at: new Date(0) }
  const d = stash(box, t)
  d.setUTCDate(5)
  return box.at.getUTCDate()
}

/** The callee's fresh array holds the argument: a write below it is the argument's. */
export function onWrap(t: number): number {
  const shared = new Date(t)
  const xs = wrap(shared)
  const first = xs.pop()
  if (first !== undefined) first.setUTCDate(5)
  return shared.getUTCDate()
}
