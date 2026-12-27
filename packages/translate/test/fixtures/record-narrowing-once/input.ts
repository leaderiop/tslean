/** T-P6-400: a predicate that claims another type of a value deep inside a record that several paths lead to. */

// 16 levels that mention the next one twice: 17 pairs, 131071 records written out.
interface DeepHeld16 { readonly v: number | undefined }
interface DeepKept16 { readonly v: number }
interface DeepHeld15 { readonly a: DeepHeld16; readonly b: DeepHeld16 }
interface DeepKept15 { readonly a: DeepKept16; readonly b: DeepKept16 }
interface DeepHeld14 { readonly a: DeepHeld15; readonly b: DeepHeld15 }
interface DeepKept14 { readonly a: DeepKept15; readonly b: DeepKept15 }
interface DeepHeld13 { readonly a: DeepHeld14; readonly b: DeepHeld14 }
interface DeepKept13 { readonly a: DeepKept14; readonly b: DeepKept14 }
interface DeepHeld12 { readonly a: DeepHeld13; readonly b: DeepHeld13 }
interface DeepKept12 { readonly a: DeepKept13; readonly b: DeepKept13 }
interface DeepHeld11 { readonly a: DeepHeld12; readonly b: DeepHeld12 }
interface DeepKept11 { readonly a: DeepKept12; readonly b: DeepKept12 }
interface DeepHeld10 { readonly a: DeepHeld11; readonly b: DeepHeld11 }
interface DeepKept10 { readonly a: DeepKept11; readonly b: DeepKept11 }
interface DeepHeld9 { readonly a: DeepHeld10; readonly b: DeepHeld10 }
interface DeepKept9 { readonly a: DeepKept10; readonly b: DeepKept10 }
interface DeepHeld8 { readonly a: DeepHeld9; readonly b: DeepHeld9 }
interface DeepKept8 { readonly a: DeepKept9; readonly b: DeepKept9 }
interface DeepHeld7 { readonly a: DeepHeld8; readonly b: DeepHeld8 }
interface DeepKept7 { readonly a: DeepKept8; readonly b: DeepKept8 }
interface DeepHeld6 { readonly a: DeepHeld7; readonly b: DeepHeld7 }
interface DeepKept6 { readonly a: DeepKept7; readonly b: DeepKept7 }
interface DeepHeld5 { readonly a: DeepHeld6; readonly b: DeepHeld6 }
interface DeepKept5 { readonly a: DeepKept6; readonly b: DeepKept6 }
interface DeepHeld4 { readonly a: DeepHeld5; readonly b: DeepHeld5 }
interface DeepKept4 { readonly a: DeepKept5; readonly b: DeepKept5 }
interface DeepHeld3 { readonly a: DeepHeld4; readonly b: DeepHeld4 }
interface DeepKept3 { readonly a: DeepKept4; readonly b: DeepKept4 }
interface DeepHeld2 { readonly a: DeepHeld3; readonly b: DeepHeld3 }
interface DeepKept2 { readonly a: DeepKept3; readonly b: DeepKept3 }
interface DeepHeld1 { readonly a: DeepHeld2; readonly b: DeepHeld2 }
interface DeepKept1 { readonly a: DeepKept2; readonly b: DeepKept2 }
interface DeepHeld0 { readonly a: DeepHeld1; readonly b: DeepHeld1 }
interface DeepKept0 { readonly a: DeepKept1; readonly b: DeepKept1 }
export function deep(xs: readonly DeepHeld0[], all: boolean): readonly DeepKept0[] { return xs.filter((x): x is DeepKept0 => all) }

// A record of eight narrowings written out, and one of nine.
interface HeldPoint { readonly x: number | undefined }
interface KeptPoint { readonly x: number }
interface HeldSeven { readonly a: HeldPoint; readonly b: HeldPoint; readonly c: HeldPoint; readonly d: HeldPoint; readonly e: HeldPoint; readonly f: HeldPoint; readonly g: HeldPoint }
interface KeptSeven { readonly a: KeptPoint; readonly b: KeptPoint; readonly c: KeptPoint; readonly d: KeptPoint; readonly e: KeptPoint; readonly f: KeptPoint; readonly g: KeptPoint }
interface HeldEight { readonly a: HeldPoint; readonly b: HeldPoint; readonly c: HeldPoint; readonly d: HeldPoint; readonly e: HeldPoint; readonly f: HeldPoint; readonly g: HeldPoint; readonly h: HeldPoint }
interface KeptEight { readonly a: KeptPoint; readonly b: KeptPoint; readonly c: KeptPoint; readonly d: KeptPoint; readonly e: KeptPoint; readonly f: KeptPoint; readonly g: KeptPoint; readonly h: KeptPoint }
export function eight(xs: readonly HeldSeven[]): readonly KeptSeven[] { return xs.filter((x): x is KeptSeven => x.a.x !== undefined) }
export function nine(xs: readonly HeldEight[]): readonly KeptEight[] { return xs.filter((x): x is KeptEight => x.a.x !== undefined) }
function isEight(x: HeldEight): x is KeptEight { return x.a.x !== undefined }
export function whole(x: HeldEight): KeptEight | undefined { return isEight(x) ? x : undefined }
// Nine records of nine types, one in the other: none is met again.
interface HeldLine8 { readonly v: number | undefined }
interface KeptLine8 { readonly v: number }
interface HeldLine7 { readonly next: HeldLine8 }
interface KeptLine7 { readonly next: KeptLine8 }
interface HeldLine6 { readonly next: HeldLine7 }
interface KeptLine6 { readonly next: KeptLine7 }
interface HeldLine5 { readonly next: HeldLine6 }
interface KeptLine5 { readonly next: KeptLine6 }
interface HeldLine4 { readonly next: HeldLine5 }
interface KeptLine4 { readonly next: KeptLine5 }
interface HeldLine3 { readonly next: HeldLine4 }
interface KeptLine3 { readonly next: KeptLine4 }
interface HeldLine2 { readonly next: HeldLine3 }
interface KeptLine2 { readonly next: KeptLine3 }
interface HeldLine1 { readonly next: HeldLine2 }
interface KeptLine1 { readonly next: KeptLine2 }
interface HeldLine0 { readonly next: HeldLine1 }
interface KeptLine0 { readonly next: KeptLine1 }
export function line(xs: readonly HeldLine0[], all: boolean): readonly KeptLine0[] { return xs.filter((x): x is KeptLine0 => all) }
// Nine points of a list, no record around them.
type HeldPoints = readonly [HeldPoint, HeldPoint, HeldPoint, HeldPoint, HeldPoint, HeldPoint, HeldPoint, HeldPoint, HeldPoint]
type KeptPoints = readonly [KeptPoint, KeptPoint, KeptPoint, KeptPoint, KeptPoint, KeptPoint, KeptPoint, KeptPoint, KeptPoint]
export function tuples(xs: readonly HeldPoints[], all: boolean): readonly KeptPoints[] { return xs.filter((x): x is KeptPoints => all) }
// Two boxes of two corners: seven written out.
interface HeldBox { readonly from: HeldPoint; readonly to: HeldPoint }
interface KeptBox { readonly from: KeptPoint; readonly to: KeptPoint }
interface HeldPair { readonly left: HeldBox; readonly right: HeldBox }
interface KeptPair { readonly left: KeptBox; readonly right: KeptBox }
export function pairs(xs: readonly HeldPair[]): readonly KeptPair[] { return xs.filter((x): x is KeptPair => x.left.from.x !== undefined) }
function isPair(x: HeldPair): x is KeptPair { return x.left.from.x !== undefined }
export function wholePair(x: HeldPair): KeptPair | undefined { return isPair(x) ? x : undefined }
export function sumOfPairs(xs: readonly HeldPair[]): number {
  let sum = 0
  for (const p of pairs(xs)) sum += p.left.from.x + p.left.to.x * 10 + p.right.from.x * 100 + p.right.to.x * 1000
  return sum
}
// One type taken to three, and two types taken to one: four pairs, each met twice.
interface HeldSpot { readonly x: number | undefined; readonly y: number | undefined }
interface HeldHalf { readonly x: number; readonly y: number | undefined }
interface KeptY { readonly x: number | undefined; readonly y: number }
interface KeptSpot { readonly x: number; readonly y: number }
interface HeldMixed { readonly a: HeldSpot; readonly b: HeldSpot; readonly c: HeldSpot; readonly d: HeldSpot; readonly e: HeldSpot; readonly f: HeldSpot; readonly g: HeldHalf; readonly h: HeldHalf }
interface KeptMixed { readonly a: HeldHalf; readonly b: KeptY; readonly c: HeldHalf; readonly d: KeptY; readonly e: KeptSpot; readonly f: KeptSpot; readonly g: KeptSpot; readonly h: KeptSpot }
export function mixed(xs: readonly HeldMixed[], all: boolean): readonly KeptMixed[] { return xs.filter((x): x is KeptMixed => all) }

// Each container on the way to a record, and a tag that is claimed.
interface HeldLeaf { readonly kind: "a" | "b"; readonly n: number | null; readonly name: string }
interface KeptLeaf { readonly kind: "a"; readonly n: number; readonly name: string }
// The union makes `kind` a tag: the Lean record of a kept leaf has no such field, and the claim of it is checked.
interface OtherLeaf { readonly kind: "b"; readonly m: number }
export function kindOf(x: KeptLeaf | OtherLeaf): string { return x.kind }
interface HeldMiddle { readonly one: HeldLeaf; readonly list: readonly HeldLeaf[]; readonly pair: readonly [HeldLeaf, number, HeldLeaf]; readonly perhaps: HeldLeaf | undefined; readonly other: string }
interface KeptMiddle { readonly one: KeptLeaf; readonly list: readonly KeptLeaf[]; readonly pair: readonly [KeptLeaf, number, KeptLeaf]; readonly perhaps: KeptLeaf | undefined; readonly other: string }
interface HeldTop { readonly first: HeldMiddle; readonly rest: readonly HeldMiddle[]; readonly last: HeldLeaf }
interface KeptTop { readonly first: KeptMiddle; readonly rest: readonly KeptMiddle[]; readonly last: KeptLeaf }
export function isTop(x: HeldTop): x is KeptTop { return x.first.one.n !== null }
export function kept(xs: readonly HeldTop[]): readonly KeptTop[] { return xs.filter(isTop) }
export function found(xs: readonly HeldTop[]): KeptTop | undefined { return xs.find(isTop) }
export function wholeTop(x: HeldTop): KeptTop | undefined { return isTop(x) ? x : undefined }
export function claimed(x: HeldTop): number { return isTop(x) ? x.first.one.n + x.last.n : -1 }
export function foundInALoop(xs: readonly HeldTop[], times: number): number {
  let sum = 0
  for (let i = 0; i < times; i++) {
    const all = xs.filter(isTop)
    if (all.length === 0) return -1
    for (const one of all) sum += one.last.n
  }
  return sum
}
export function caught(xs: readonly HeldTop[]): number {
  let made = 0
  try {
    made = 1
    const all = xs.filter(isTop)
    made = 2
    if (all.length > 1) throw new Error("two")
    return all.length
  } catch {
    return -made
  }
}
