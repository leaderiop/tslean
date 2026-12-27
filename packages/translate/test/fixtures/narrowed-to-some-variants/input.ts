/** T-P6-164: a value of a tagged union the checker narrowed to several of its variants, read as the declared union of
 * those variants, and that value landing at the whole union. The test runs each function in Node and compares the
 * emitted Lean with it. */

export type Shape =
  | { readonly k: "a"; readonly n: number }
  | { readonly k: "b"; readonly s: string }
  | { readonly k: "c"; readonly n: number }
/** Two of the three variants, declared: a tagged union of its own in the model. */
export type NotB = Extract<Shape, { k: "a" | "c" }>
/** The same two variants, declared again. */
export type AOrC = { readonly k: "c"; readonly n: number } | { readonly k: "a"; readonly n: number }
export interface Held { readonly shape: Shape }
export interface Maybe { readonly shape?: Shape }
export interface Both { readonly shape: Shape | null | undefined }
export interface Rest { readonly rest: NotB }
export interface Whole { readonly rest: Shape }

export function tag(u: NotB): number { return u.k === "a" ? 1 : 2 }

// A local.
export function rest(u: Shape): NotB | null { if (u.k !== "b") return u; return null }
export function wide(u: Shape): Shape | null { if (u.k !== "b") return u; return null }
export function pass(u: Shape): number { return u.k !== "b" ? tag(u) : 0 }
export function afterReturn(u: Shape): NotB { if (u.k === "b") return { k: "a", n: u.s.length }; return u }
export function named(u: Shape): number { if (u.k === "b") return 0; const rest: NotB = u; return tag(rest) }
export function inferred(u: Shape): NotB | null { if (u.k === "b") return null; const rest = u; return rest }
export function assigned(u: NotB): NotB { const whole: Shape = u; return whole }
export function retagged(u: Shape): string { return u.k !== "b" ? u.k : "none" }
export function switched(u: Shape): number { if (u.k === "b") return 0; switch (u.k) { case "a": return u.n + 1; case "c": return u.n + 2 } }
export function narrowedTwice(u: Shape): number { if (u.k === "b") return 0; return u.k === "a" ? u.n : -u.n }
export function closed(u: Shape): NotB[] { if (u.k === "b") return []; const rest = u; return [1, 2].map((i) => i > 1 ? rest : u) }

// A field.
export function field(h: Held): NotB | null { return h.shape.k !== "b" ? h.shape : null }
export function fieldPassed(h: Held): number { return h.shape.k === "b" ? 0 : tag(h.shape) }
export function fieldTag(h: Held): string { return h.shape.k !== "b" ? h.shape.k : "none" }
export function fieldBehind(o: { readonly held?: Held }): NotB | null { return o.held !== undefined && o.held.shape.k !== "b" ? o.held.shape : null }
export function optionalField(h: Maybe): NotB | null { return h.shape !== undefined && h.shape.k !== "b" ? h.shape : null }
export function nilableField(h: Both): NotB | null { return h.shape !== undefined && h.shape !== null && h.shape.k !== "b" ? h.shape : null }

// A tuple member and an array element.
export function member(t: readonly [string, Shape]): NotB | null { return t[1].k !== "b" ? t[1] : null }
export function optionalMember(t: readonly [string, Shape | undefined]): NotB | null { return t[1] !== undefined && t[1].k !== "b" ? t[1] : null }
export function element(us: readonly Shape[]): NotB | null { return us[0] !== undefined && us[0].k !== "b" ? us[0] : null }
export function elementKept(us: readonly Shape[]): NotB | undefined { const u = us[0]; return u?.k === "b" ? undefined : u }
export function each(us: readonly Shape[]): NotB[] { const out: NotB[] = []; for (const u of us) { if (u.k !== "b") out.push(u) } return out }

// A union told apart by `_tag`, and one of its variants holds the union itself.
export type Tree = { readonly _tag: "Leaf"; readonly n: number } | { readonly _tag: "Node"; readonly l: Tree } | { readonly _tag: "Nil" }
export type NotLeaf = Extract<Tree, { _tag: "Node" | "Nil" }>
export function notLeaf(t: NotLeaf): number { return t._tag === "Node" ? 1 : 2 }
export function tagOption(t: Tree | undefined): boolean { return t?._tag === "Node" }
export function tagTest(t: Tree): number { if (t._tag === "Leaf") return t.n; return t._tag === "Node" ? 1 : 2 }
export function tagRead(t: Tree): string { return t._tag !== "Leaf" ? t._tag : "leaf" }
export function tagTestField(h: { readonly t: Tree }): number { if (h.t._tag === "Leaf") return 0; return h.t._tag === "Node" ? 1 : 2 }

// An option of the union.
export function option(u: Shape | undefined): NotB | null { return u !== undefined && u.k !== "b" ? u : null }
export function optionPassed(u: Shape | null): number { return u !== null && u.k !== "b" ? tag(u) : 0 }
export function optionStays(u: Shape | undefined): NotB | undefined { if (u?.k === "b") return undefined; return u }
export function optionWhole(u: Shape | undefined): Shape | undefined { if (u?.k === "b") return undefined; return u }
export function bothStay(u: Shape | null | undefined): NotB | null | undefined { if (u?.k === "b") return null; return u }
export function bothRemoved(u: Shape | null | undefined): NotB | null { return u !== null && u !== undefined && u.k !== "b" ? u : null }
export function tested(u: Shape | undefined): boolean { if (u?.k === "b") return false; return u ? true : false }

// The union of some variants, landing at a union that holds them.
export function whole(u: NotB): Shape { return u }
export function again(u: NotB): AOrC { return u }
export function wideList(us: readonly Shape[]): Shape[] { return us.filter((u) => u.k !== "b") }
export function wholeList(us: readonly NotB[]): readonly Shape[] { return us }
export function wholeOption(u: NotB | undefined): Shape | undefined { return u }
export function wholeBoth(u: NotB | undefined): Shape | null | undefined { return u }
export function wholeField(r: Rest): Whole { return r }
export function wholeFound(us: readonly Shape[]): Shape | undefined { return us.find((u) => u.k !== "b") }
const describe = (u: Shape): string => u.k === "b" ? u.s : u.k
export function wholeArgument(u: NotB): string { return describe(u) }
export function wholeParameter(us: readonly NotB[]): string[] { return us.map(describe) }

// A written predicate that is false of the value: Node returns it, and the model fails where only some of the variants are expected.
const claims = (u: Shape): u is NotB => u.k !== "a"
export function liedLocal(u: Shape): NotB | null { return claims(u) ? u : null }
export function liedWhole(u: Shape): Shape | null { return claims(u) ? u : null }
export function liedField(h: Held): NotB | null { return claims(h.shape) ? h.shape : null }
export function liedMember(t: readonly [string, Shape]): NotB | null { return claims(t[1]) ? t[1] : null }
export function liedOption(u: Shape | undefined): NotB | null { return u !== undefined && claims(u) ? u : null }
export function liedTag(u: Shape): string { return claims(u) ? u.k : "none" }
const claimsNode = (t: Tree): t is NotLeaf => t._tag !== "Node"
export function liedTagTest(t: Tree): number { return claimsNode(t) ? (t._tag === "Node" ? 1 : 2) : 0 }
