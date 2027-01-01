// T-P6-844: no async function, so nothing calls a `then`.
type Call = (give: (v: unknown) => void) => void
export const build = (call: Call): { readonly then: Call } => ({ then: call })
class Step { readonly id: number; constructor(id: number) { this.id = id } then(n: number): number { return this.id + n } }
export const run = (n: number): number => { const step = new Step(n); return step.id }
