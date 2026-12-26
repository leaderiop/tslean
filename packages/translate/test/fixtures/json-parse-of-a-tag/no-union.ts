// T-P6-340: a record of no union, its tag a field of its Lean record: the value parsed is kept.
interface Loose {
  readonly _tag: string
  readonly v: number
}
interface Flagged {
  readonly ok: boolean
}
export function loose(t: string): string { return (JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as Loose)._tag }
export function flagged(t: string): string { return (JSON.parse(JSON.stringify({ ok: t === "A" })) as Flagged).ok ? "yes" : "no" }
