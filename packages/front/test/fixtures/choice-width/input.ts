// T-FLOW-05 review F2: a choice (`? :`, `??`, `||`) is exact at the type it is RECORDED at, not at the types of its
// arms. `n > 0 ? a : b` with `a: Rule` and `b: NotedRule` is typed `Rule`; `b` carries a `note` that type does not
// name, and a widening of the choice to `NotedRule` would read `note` as absent where JavaScript reads "n".

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}
export interface Holder {
  readonly inner: NotedRule
}

function notedText(r: NotedRule): string {
  return r.condition + (r.note ?? "-")
}
function mk(n: number): { readonly a: Rule; readonly b: NotedRule } {
  const a: Rule = { condition: "a" + n, effect: "e" }
  const b: NotedRule = { condition: "b" + n, effect: "e", note: "n" }
  return { a, b }
}

// --- the wider arm, at every site: all refused TSL-E305 --------------------------------------------------------

export function wideLet(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  const m: NotedRule = n > 0 ? a : b
  return notedText(m)
}

export function wideArgument(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  return notedText(n > 0 ? a : b)
}

export function wideReturn(n: number): NotedRule {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  return n > 0 ? a : b
}

export function wideAssign(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  let m: NotedRule = b
  m = n > 0 ? a : b
  return notedText(m)
}

export function wideArrayItem(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  const xs: NotedRule[] = [n > 0 ? a : b]
  return xs.length > 0 ? "some" : "none"
}

export function wideSlot(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  const h: Holder = { inner: n > 0 ? a : b }
  return notedText(h.inner)
}

export function wideLogicOperand(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  const m: NotedRule = (n > 0 ? a : undefined) ?? b
  return notedText(m)
}

export function wideOr(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  const m: NotedRule = (n > 0 ? a : b) || b
  return notedText(m)
}

export function wideSpread(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  const m: NotedRule = { ...(n > 0 ? a : b) }
  return notedText(m)
}

export function wideKeys(n: number): number {
  const a: Rule = { condition: "a", effect: "e" }
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  return Object.keys(n > 0 ? a : b).length
}

export function wideThroughFunction(n: number): string {
  return notedText(n > 0 ? mk(n).a : mk(n).b)
}

// --- controls: the arms have the recorded type, extracted -----------------------------------------------------

export function sameWidthLet(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const c: Rule = { condition: "c", effect: "e" }
  const m: NotedRule = n > 0 ? a : c
  return notedText(m)
}

export function sameWidthArgument(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const c: Rule = { condition: "c", effect: "e" }
  return notedText(n > 0 ? a : c)
}

export function sameWidthAssign(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const c: Rule = { condition: "c", effect: "e" }
  let m: NotedRule = { condition: "m", effect: "e" }
  m = n > 0 ? a : c
  return notedText(m)
}

export function sameWidthOption(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const c: Rule = { condition: "c", effect: "e" }
  const x: Rule | undefined = n > 0 ? a : undefined
  const m: NotedRule = x ?? c
  return notedText(m)
}

export function sameWidthLogic(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const c: Rule = { condition: "c", effect: "e" }
  const m: NotedRule = (n > 0 ? a : undefined) ?? c
  return notedText(m)
}

/** Both arms are the wide type: no widening, nothing to read as absent. */
export function bothWide(n: number): string {
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  const d: NotedRule = { condition: "d", effect: "e" }
  const m: NotedRule = n > 0 ? b : d
  return notedText(m)
}

// One key: the order of two is not in the model, and a call that may read it is refused (T-P6-293).
export function sameWidthKeys(n: number): number {
  const a: { readonly condition: string } = { condition: "a" }
  const c: { readonly condition: string } = { condition: "c" }
  return Object.keys(n > 0 ? a : c).length
}
