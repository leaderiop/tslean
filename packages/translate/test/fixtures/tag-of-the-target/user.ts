// The member read through each of its two unions, imported.
import { outcome, trouble } from "./members.ts"
import type { Fail, Outcome, Trouble } from "./members.ts"
const size = (f: Fail<string>): number => f.at.length + (f.note === undefined ? 100 : f.note.length) + f.kind.length + (f.ok ? 1 : 2)
export function narrowed(n: number): number { const v = outcome(n); if (v.ok) return v.value; return size(v) + v.at.length + v.kind.length }
export function optional(n: number): number { const v = trouble(n); if (v === null) return -1; if (v.kind === "net") return v.n; return size(v) + (v.note ?? "").length + (v.ok ? 1 : 2) }
export function toTrouble(n: number): Trouble | undefined { const v = outcome(n); return v.ok ? undefined : v }
export function converted(n: number): number { const v = toTrouble(n); return v === undefined ? 1 : v.kind === "io" ? size(v) : 3 }
export function toOutcome(n: number): Outcome<number> { const v = trouble(n); return v === null || v.kind === "net" ? { ok: true, value: 5 } : { ...v, at: v.at + "!" } }
export function rebuilt(n: number): number { const v = toOutcome(n); return v.ok ? v.value : size(v) }
export function switched(n: number): number { const v = outcome(n); switch (v.ok) { case true: return 1; case false: return size(v) } }
export function switchedNil(n: number): number { const v = trouble(n); switch (v?.kind) { case "io": return size(v); case "net": return v.n; default: return 0 } }
const isFail = (v: Outcome<number>): v is Fail<string> => !v.ok
export function filtered(n: number): number { return [0, 1, 2].map((i) => outcome(i + n)).filter(isFail).map(size).reduce((x, y) => x + y, 0) }
export function inField(n: number): number { const h: { readonly o?: Outcome<number> } = n > 5 ? {} : { o: outcome(n) }; return h.o === undefined ? 7 : h.o.ok ? 8 : size(h.o) + h.o.at.length }
