/* Claims inside types that are written once (T-P6-382, review). `Five` has 21 nodes, so it has a name: the
 * claimed type and the one of the value have one Lean text, and only the tag their records say tells them apart. */
type Three<X> = readonly [X, X, X]
type Five<X> = readonly [Three<X>, Three<X>, Three<X>, Three<X>, Three<X>]
type Two<X, Y> = readonly [Five<X>, Five<Y>]

interface Plain { readonly tag: string; readonly v: number }
interface A { readonly tag: "a"; readonly v: number }
interface B { readonly tag: "b"; readonly v: number }
export function signed(u: A | B): number { return u.tag === "a" ? u.v : -u.v }

function areA(x: Two<Plain, Plain>, ok: boolean): x is Two<A, A> { return ok }
/** Every tag is checked where the claim is taken. */
export function oneClaim(x: Two<Plain, Plain>, ok: boolean): number { return areA(x, ok) ? signed(x[1][4][2]) : 0 }

function areAAndB(x: Two<Plain, Plain>, ok: boolean): x is Two<A, B> { return ok }
/** The two halves are one type where they are stored, and two where they are claimed. */
export function twoClaims(x: Two<Plain, Plain>, ok: boolean): number { return areAAndB(x, ok) ? signed(x[0][0][0]) * 100 + signed(x[1][4][2]) : 0 }

/* The claimed records have fields the stored ones lack, so a read is at what is stored: here three records where one is claimed. */
interface Extra { readonly v: number; readonly w: number; readonly e: string }
interface Wide { readonly v: number; readonly w: number }
interface Base { readonly v: number }
interface Stored { readonly a: Five<Base>; readonly b: Five<Extra>; readonly c: Five<Wide> }
interface Claimed { readonly a: Five<Extra>; readonly b: Five<Extra>; readonly c: Five<Extra> }
function isClaimed(x: Stored, ok: boolean): x is Claimed { return ok }
export function threeStored(x: Stored, ok: boolean): string { return isClaimed(x, ok) ? `${x.b[0][1].e} ${x.a[1][1].v} ${x.c[4][0].w}` : "no" }

function areExtra(x: Two<Wide, Base>, ok: boolean): x is Two<Extra, Extra> { return ok }
/** The element of the list is what `x` holds: of its two halves the second has no `w`. */
export function heldInAList(x: Two<Wide, Base>, ok: boolean): readonly number[] { return areExtra(x, ok) ? [x].map((y) => y[1][4][0].v) : [] }
