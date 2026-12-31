/** T-P6-267: the tag of an `Option` and of a `Result` of `effect`, compared and read. Each function takes one of them. */
import type { Option, Result } from "effect"

type O = Option.Option<string>
type R = Result.Result<string, number>
interface Holder { readonly o: O; readonly r?: R }

export function same(o: O): boolean { return o._tag === "Some" }
export function literalFirst(o: O): boolean { return "Some" === o._tag }
export function differs(o: O): boolean { return o._tag !== "None" }
export function condition(o: O): number { if (o._tag === "None") { return 0 } return 1 }
export function choice(o: O): string { return o._tag === "Some" ? "one" : "none" }
export function plain(o: O): string { return o._tag }
export function inText(o: O): string { return `tag ${o._tag}` }
export function local(o: O): boolean { const tag = o._tag; return tag === "Some" }
export function switched(o: O): number { switch (o._tag) { case "Some": return 1; case "None": return 0 } }
export function twice(o: O): boolean { return o._tag === o._tag }
export function noSuchTag(o: O): boolean { const tag: string = o._tag; return tag === "Other" }
/** After the test the type of `o` is that of one member: the tag is read of the value all the same. */
export function afterTest(o: O): string { return o._tag === "Some" ? o._tag : `not ${o._tag}` }
export function held(o: O): boolean { const h: Holder = { o }; return h.o._tag === "Some" }
export function inAList(o: O): number { const xs: readonly O[] = [o, o]; let c = 0; for (const x of xs) { if (x._tag === "Some") c++ } return c }
/** Names that Lean's own constructors have. */
export function some(o: O): boolean { return o._tag === "Some" }
export function none(o: O): boolean { return !some(o) }

export function success(r: R): boolean { return r._tag === "Success" }
export function failure(r: R): boolean { return "Failure" === r._tag }
export function notSuccess(r: R): boolean { return r._tag !== "Success" }
export function plainResult(r: R): string { return r._tag }
export function switchedResult(r: R): number { switch (r._tag) { case "Success": return 1; case "Failure": return 0 } }

export function maybe(o: O | undefined): boolean { return o?._tag === "Some" }
export function maybeNot(o: O | undefined): boolean { return o?._tag !== "None" }
export function maybePlain(o: O | undefined): string { return o?._tag ?? "absent" }
export function maybeChecked(o: O | undefined): string { return o === undefined ? "absent" : o._tag }
export function maybeNull(o: O | null): boolean { return o?._tag === "None" }
export function maybeResult(r: R | undefined): boolean { return r?._tag === "Failure" }
export function optionalField(r: R | undefined): boolean { const h: Pick<Holder, "r"> = r === undefined ? {} : { r }; return h.r?._tag === "Success" }

export function nested(o: Option.Option<O>): boolean { return o._tag === "Some" }
/** In a type predicate, and of a value that both nils can stand for (T-P6-731). */
export function predicate(o: O): o is Option.Some<string> { return o._tag === "Some" }
export function maybeBoth(o: O | null | undefined): boolean { return o?._tag === "None" }
