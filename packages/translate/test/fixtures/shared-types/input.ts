/** T-P6-382: tuples and function types whose parts are one type again and again. */

export interface Point { readonly x: number; readonly y: number }

// The edge: 15 nodes are written out where they are mentioned, 16 and more have a name.
type Two = readonly [Point, Point]
type Four = readonly [Two, Two]
/** 15 nodes. */
export type Eight = readonly [Four, Four]
/** 16 nodes, 7 of them in the pair that is there twice. */
export type EightAndOne = readonly [Four, Four, number]
/** 31 nodes: the parts are written in it, once each. */
export type Sixteen = readonly [Eight, Eight]
/** Large, and no part is there twice: written out. */
export type Long = readonly [string, number, boolean, string, number, boolean, string, number, boolean, string, number, boolean, string, number, boolean, string, number, boolean]

export function eight(t: Eight, left: boolean): Four { return left ? t[0] : t[1] }
export function sixteen(t: Sixteen, left: boolean): Eight { return left ? t[0] : t[1] }
export function swapEight(t: Eight): Eight { const [a, b] = t; return [b, a] }
export function swapSixteen(t: Sixteen): Sixteen { const [a, b] = t; return [b, a] }
export function eightAndOne(t: EightAndOne): number { return t[1][0][1].y + t[2] }
export function cornerOfEight(t: Eight): number { return t[1][1][0].x }
export function cornerOfSixteen(t: Sixteen): number { return t[1][1][0][1].y }
export function long(t: Long): number { return t[1] + t[16] }

// A record and a union hold one; a record of them is a shape that comes after it in the shapes of the program.
export interface Board { readonly name: string; readonly cells: Sixteen; readonly before?: Sixteen }
export function moved(b: Board, cells: Sixteen): Board { return { ...b, cells, before: b.cells } }
export function cellsOf(b: Board | undefined): Sixteen | undefined { return b?.before }
export function firstNamed(boards: readonly Board[], name: string): Sixteen | undefined { return boards.find((b) => b.name === name)?.cells }

// Lean finds the instances of a pair of pairs of … points down to 5 levels, so the record that holds 6 derives none.
type Sixteens = readonly [Sixteen, Sixteen]
export interface Hall { readonly rows: Sixteens }
export interface Halls { readonly rows: readonly [Sixteens, Sixteens] }
export function rowsOf(h: Hall): Sixteens { return h.rows }
export function lastPoint(h: Halls): number { return h.rows[1][1][1][1][1][1].y }

// Function types: the error type of a caller is that of the declaration it stands in, so the name takes it.
type Step = (n: number) => number
type Twice = (f: Step) => Step
type Lift = (f: Twice) => Twice
/** 31 nodes. */
type Lift2 = (f: Lift) => Lift
export type Lift3 = (f: Lift2) => Lift2
export function liftOnce(lift: Lift3, f: Lift2): Lift2 { return lift(f) }
export function liftAndStep(lift: Lift3, f: Lift2, g: Lift, h: Twice, s: Step, n: number): number {
  const g2 = lift(f)
  const h2 = g2(g)
  const s2 = h2(h)
  const n2 = s2(s)
  return n2(n)
}
export function same(f: Lift2): Lift2 { return f }
export function liftTwiceAndStep(f: Lift2, g: Lift, h: Twice, s: Step, n: number): number { return liftAndStep((x) => same(x), f, g, h, s, n) }
export interface Lifting { readonly lift: Lift3 }
export function liftOf(l: Lifting): Lift3 { return l.lift }

// A tuple that repeats a function type holds one too, so its name takes the error type.
type Steps2 = readonly [Step, Step]
type Steps4 = readonly [Steps2, Steps2]
/** 15 nodes with the 3 of each step: 31. */
export type Steps8 = readonly [Steps4, Steps4]
export function stepped(s: Steps8, n: number): number { const first = s[0][0][0]; return first(n) }

// A recursive record has no canonical shape, so a type that holds one is written out in the module.
export interface Tree { readonly size: number; readonly under: readonly Tree[] }
type Trees2 = readonly [Tree, Tree]
type Trees4 = readonly [Trees2, Trees2]
type Trees8 = readonly [Trees4, Trees4]
export type Trees16 = readonly [Trees8, Trees8]
export function sizeOf(t: Trees16): number { return t[0][1][0][1].size + t[1][1][1][1].under.length }

// The narrowing of a tuple that several paths lead to: 6 levels and 3 levels.
export interface Held { readonly v: number | undefined }
export interface Kept { readonly v: number }
type H6 = readonly [Held, Held]
export type H5 = readonly [H6, H6]
type H4 = readonly [H5, H5]
export type H3 = readonly [H4, H4]
type H2 = readonly [H3, H3]
type H1 = readonly [H2, H2]
export type H0 = readonly [H1, H1]
type K6 = readonly [Kept, Kept]
export type K5 = readonly [K6, K6]
type K4 = readonly [K5, K5]
export type K3 = readonly [K4, K4]
type K2 = readonly [K3, K3]
type K1 = readonly [K2, K2]
export type K0 = readonly [K1, K1]
export function claimed(xs: readonly H0[], all: boolean): readonly K0[] { return xs.filter((x): x is K0 => all) }
export function claimedSmall(xs: readonly H5[], all: boolean): readonly K5[] { return xs.filter((x): x is K5 => all) }

// Two types with one Lean shape that say another thing of a value: a tag that only one of them claims is checked in the large tuple too.
export interface Loose { readonly tag: string; readonly v: number }
export interface Good { readonly tag: "good"; readonly v: number }
interface Bad { readonly tag: "bad"; readonly why: string }
export type Result = Good | Bad
type L2 = readonly [Loose, Loose]
type L4 = readonly [L2, L2]
type L8 = readonly [L4, L4]
export type L16 = readonly [L8, L8]
type G2 = readonly [Good, Good]
type G4 = readonly [G2, G2]
type G8 = readonly [G4, G4]
export type G16 = readonly [G8, G8]
function allGood(xs: L16): xs is G16 { return xs[0][0][0][0].v > 0 }
function tagOfFirst(xs: G16): string { return xs[0][0][0][0].tag }
export function firstTag(xs: L16): string { return allGood(xs) ? tagOfFirst(xs) : "none" }
