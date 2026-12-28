/** T-P6-438: the claim is false for `n > 1`, and its field is read all the same: before the spread, in it, or because the later source
 * may not give it. The claim is then checked, and a false one is a model failure, never another value. */
interface Loose { readonly _tag: string | number; readonly at: number }
interface Wide { readonly _tag: string; readonly at: number | null }
interface Text { readonly _tag: string; readonly at: number }
interface A { readonly _tag: "A"; readonly at: number }
const isText = (l: Loose): l is Text => l.at >= 0
const isWideA = (w: Wide): w is Wide & A => w._tag !== "none"
const loose = (n: number): Loose => ({ _tag: n > 1 ? n : "A", at: n })
const len = (t: Text): number => t._tag.length

export function readBefore(n: number): number { const l = loose(n); if (isText(l)) { const before = l._tag; const t: Text = { ...l, _tag: "B" }; return t.at + (before === "A" ? 10 : 20) } return 0 }
export function passedBefore(n: number): number { const l = loose(n); if (isText(l)) { const k = len(l); const t: Text = { ...l, _tag: "BB" }; return t.at + (k === 1 ? 10 : 20) } return 0 }
export function readInLater(n: number): number { const l = loose(n); if (isText(l)) { const t: Text = { ...l, _tag: l._tag + "!" }; return t._tag === "A!" ? 1 : 2 } return 0 }
export function replacedBefore(n: number): number { const l = loose(n); if (isText(l)) { const p = { _tag: "B" }; const t: Text = { ...p, ...l }; return t._tag === "A" ? 1 : 2 } return 0 }
export function perhaps(n: number): number { const l = loose(n); const p: { readonly _tag?: string } = n > 5 ? { _tag: "B" } : {}; if (isText(l)) { const t: Text = { ...l, ...p }; return t._tag === "A" ? 1 : 2 } return 0 }
export function perhapsAt(n: number): number { const w: Wide = { _tag: "A", at: n > 1 ? null : n }; const p: { readonly at?: number } = n > 5 ? { at: 1 } : {}; if (isWideA(w)) { const a: A = { ...w, ...p }; return a.at + 1 } return 0 }
export function inOneBranch(n: number): number { const l = loose(n); if (isText(l)) { const t: Text = { ...l, ...(n > 5 ? { _tag: "B" } : {}) }; return t._tag === "A" ? 1 : 2 } return 0 }

/** A later source that gives `undefined` replaces the field too, and one that is read after the spread is read as it is stored. */
export function readAfter(n: number): number { const l = loose(n); if (isText(l)) { const t: Text = { ...l, _tag: "B" }; return t.at + (l._tag === "A" ? 10 : 20) } return 0 }
export function byUndefined(n: number): number { const l = loose(n); const u: { readonly _tag: undefined } = { _tag: undefined }; if (isText(l)) { const t: { readonly _tag: string | undefined; readonly at: number } = { ...l, ...u }; return t._tag === undefined ? t.at : -1 } return 0 }
export function byUndefinedField(n: number): number { const l = loose(n); if (isText(l)) { const t: { readonly _tag: string | undefined; readonly at: number } = { ...l, _tag: undefined }; return t._tag === undefined ? t.at : -1 } return 0 }
export function byTextOrUndefined(n: number): number { const l = loose(n); const u: { readonly _tag: string | undefined } = { _tag: n > 5 ? "B" : undefined }; if (isText(l)) { const t: { readonly _tag: string | undefined; readonly at: number } = { ...l, ...u }; return t._tag === undefined ? t.at : -1 } return 0 }
