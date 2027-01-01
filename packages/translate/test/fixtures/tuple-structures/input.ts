/* T-P6-450: each way in which a tuple is made, taken apart and handed on. The test sets the bound low, so that `Sixteen` and what is larger are structures in
 * Lean, and the smaller ones products. Every function takes a number, so that Node and Lean are asked the same. */

interface Point { readonly x: number; readonly y: number }
type Pair<T> = readonly [T, T]
type Eight = Pair<Pair<Pair<Point>>>
type Sixteen = Pair<Eight>
type Thirty = Pair<Sixteen>

const point = (n: number): Point => ({ x: n, y: n + 1 })
const two = (n: number): Pair<Point> => [point(n), point(n + 2)]
const four = (n: number): Pair<Pair<Point>> => [two(n), two(n + 4)]
const eight = (n: number): Eight => [four(n), four(n + 8)]
const sixteen = (n: number): Sixteen => [eight(n), eight(n + 16)]
const ofTwo = (t: Pair<Point>): number => t[0].x * 2 + t[1].y * 3
const ofEight = (t: Eight): number => ofTwo(t[0][0]) + ofTwo(t[0][1]) * 5 + ofTwo(t[1][0]) * 7 + ofTwo(t[1][1]) * 11
const ofSixteen = (t: Sixteen): number => ofEight(t[0]) + ofEight(t[1]) * 13

export function made(n: number): number { return ofSixteen(sixteen(n)) }
export function swapped(n: number): number {
  const [a, b] = sixteen(n)
  const other: Sixteen = [b, a]
  return ofSixteen(other)
}
export function second(n: number): number {
  const [, [, [, [, last]]]] = sixteen(n)
  return last.y
}
const pairOf = <T>(value: T): Pair<T> => [value, value]
export function doubled(n: number): number {
  const t: Thirty = pairOf(sixteen(n))
  return ofSixteen(t[0]) + ofSixteen(t[1]) * 2
}

/** The rest of three members is over the bound itself, and that of the next type is not. */
type Three = readonly [Eight, Eight, Eight]
type TwoAndNumbers = readonly [Eight, Eight, number, number]
export function three(n: number): number {
  const t: Three = [eight(n), eight(n + 1), eight(n + 2)]
  const [a, b, c] = t
  const turned: Three = [c, a, b]
  return ofEight(turned[0]) + ofEight(turned[1]) * 17 + ofEight(t[2]) * 19
}
export function twoAndNumbers(n: number): number {
  const t: TwoAndNumbers = [eight(n), eight(n + 1), n, n + 5]
  return ofEight(t[0]) + ofEight(t[1]) * 3 + t[2] * 5 + t[3] * 7
}
export function named(n: number): number {
  const t: readonly [string, Eight, Eight] = ["name", eight(n), eight(n + 1)]
  return t[0].length + ofEight(t[1]) + ofEight(t[2]) * 2
}
export function mixed(n: number): number {
  const t: readonly [Sixteen, readonly [Point, Sixteen], Pair<Point>] = [sixteen(n), [point(n), sixteen(n + 1)], two(n)]
  return ofSixteen(t[0]) + t[1][0].y + ofSixteen(t[1][1]) + ofTwo(t[2])
}

export function listed(n: number): number {
  const all: readonly Sixteen[] = [sixteen(n), sixteen(n + 1), sixteen(n + 2)]
  const turned = all.filter((t) => t[0][0][0][0].x !== n + 1).map((t): Sixteen => [t[1], t[0]])
  return turned.reduce((sum, t) => sum * 3 + ofSixteen(t), 0)
}
export function inALoop(n: number): number {
  let t = sixteen(n)
  for (let i = 0; i < 3; i++) t = [t[1], t[0]]
  return ofSixteen(t)
}
export function inAMap(n: number): number {
  const map = new Map<string, Sixteen>([["a", sixteen(n)], ["b", sixteen(n + 3)]])
  let sum = 0
  for (const entry of map) sum = sum * 2 + entry[0].length + ofSixteen(entry[1])
  const found = map.get("b")
  return sum + (found === undefined ? 0 : found[0][0][0][0].x)
}
export function entries(n: number): number {
  const of: Readonly<Record<string, Sixteen>> = { one: sixteen(n), other: sixteen(n + 1) }
  return Object.entries(of).reduce((sum, [key, t]) => sum + key.length * ofSixteen(t), 0)
}
const maybe = (n: number): Sixteen | undefined => (n > 2 ? sixteen(n) : undefined)
export function absent(n: number): number {
  const t = maybe(n)
  return (t?.[1][0][0][0].x ?? -1) + (t === undefined ? 0 : ofSixteen(t))
}

interface Board { readonly cells: Sixteen; readonly name: string; readonly before?: Sixteen }
type Move = { readonly kind: "swap"; readonly of: Sixteen } | { readonly kind: "none" }
const after = (board: Board, move: Move): Board => (move.kind === "swap" ? { ...board, cells: [move.of[1], move.of[0]], before: board.cells } : board)
export function moved(n: number): number {
  const board: Board = { cells: sixteen(n), name: "b" }
  const next = after(board, n > 1 ? { kind: "swap", of: sixteen(n + 1) } : { kind: "none" })
  return ofSixteen(next.cells) + (next.before === undefined ? 0 : ofSixteen(next.before))
}
const applied = (t: Sixteen, step: (t: Sixteen) => Sixteen): Sixteen => step(step(t))
export function handed(n: number): number { return ofSixteen(applied(sixteen(n), (t) => [t[0], t[0]])) }

/** A tuple of functions: its name takes the error type of the declaration. */
type Step = (n: number) => number
export function steps(n: number): number {
  const of = (k: number): Step => (m) => m * k
  const t: Pair<Pair<Pair<Step>>> = [[[of(1), of(2)], [of(3), of(4)]], [[of(5), of(6)], [of(7), of(8)]]]
  const [[, [third]], [[fifth]]] = t
  return third(n) * 10 + fifth(n)
}

/* Each member becomes another Lean value: a number becomes an optional one, in products and in structures. */
type Numbers = Pair<Pair<Pair<Pair<number>>>>
type Optional = Pair<Pair<Pair<Pair<number | undefined>>>>
const numbers = (n: number): Numbers => [[[[n, n + 1], [n + 2, n + 3]], [[n + 4, n + 5], [n + 6, n + 7]]], [[[n + 8, n + 9], [n + 10, n + 11]], [[n + 12, n + 13], [n + 14, n + 15]]]]
export function widened(n: number): number {
  const t: Optional = numbers(n)
  return (t[0][1][0][1] ?? 0) * 100 + (t[1][1][1][0] ?? 0)
}

/* A predicate takes each member to what it claims: `v` is there. */
interface Loose { readonly v: number | undefined }
interface Full { readonly v: number }
const loose = (n: number, last: number | undefined): Pair<Pair<Pair<Pair<Loose>>>> => {
  const row = (k: number): Pair<Pair<Loose>> => [[{ v: k }, { v: k + 1 }], [{ v: k + 2 }, { v: k + 3 }]]
  return [[row(n), row(n + 4)], [row(n + 8), [[{ v: n }, { v: n }], [{ v: n }, { v: last }]]]]
}
const isFull = (t: Pair<Pair<Pair<Pair<Loose>>>>): t is Pair<Pair<Pair<Pair<Full>>>> => t[1][1][1][1].v !== undefined
export function narrowedList(n: number): number {
  const all: readonly Pair<Pair<Pair<Pair<Loose>>>>[] = [loose(n, 1), loose(n, undefined), loose(n, 5)]
  return all.filter(isFull).reduce((sum, t) => sum * 10 + t[1][1][1][1].v + t[0][1][0][1].v, 0)
}

export function json(n: number): boolean {
  const t: Numbers = [[[[n, n + 1], [2, 3]], [[4, 5], [6, 7]]], [[[8, 9], [n, 11]], [[12, 13], [14, n + 15]]]]
  return JSON.stringify(t) === `[[[[${n},${n + 1}],[2,3]],[[4,5],[6,7]]],[[[8,9],[${n},11]],[[12,13],[14,${n + 15}]]]]`
}
export function jsonOfThree(n: number): boolean {
  const t: readonly [string, Pair<Pair<Pair<number>>>, Pair<Pair<Pair<number>>>, boolean] = ["a\"b", [[[n, 1], [2, 3]], [[4, 5], [6, 7]]], [[[8, 9], [10, 11]], [[12, 13], [14, n]]], n > 2]
  return JSON.stringify(t) === `["a\\"b",[[[${n},1],[2,3]],[[4,5],[6,7]]],[[[8,9],[10,11]],[[12,13],[14,${n}]]],${n > 2 ? "true" : "false"}]`
}

/* The term of a part that is there twice is written once: here it is large enough for a name. */
export function jsonOfParts(n: number): boolean {
  const t: Pair<Numbers> = [[[[[n, 1], [2, 3]], [[4, 5], [6, 7]]], [[[8, 9], [10, 11]], [[12, 13], [14, 15]]]], [[[[16, 17], [18, 19]], [[20, n + 1], [22, 23]]], [[[24, 25], [26, 27]], [[28, 29], [30, n * 2]]]]]
  const none: readonly Pair<Numbers>[] = []
  return JSON.stringify(t) === `[[[[[${n},1],[2,3]],[[4,5],[6,7]]],[[[8,9],[10,11]],[[12,13],[14,15]]]],[[[[16,17],[18,19]],[[20,${n + 1}],[22,23]]],[[[24,25],[26,27]],[[28,29],[30,${n * 2}]]]]]` && JSON.stringify(none) === "[]"
}
interface Leaf { readonly v: number }
interface Leaves { readonly a: Leaf; readonly b: Leaf }
interface Branch { readonly a: Leaves; readonly b: Leaves }
interface Bough { readonly a: Branch; readonly b: Branch }
interface Trunk { readonly a: Bough; readonly b: Bough }
const both = (a: string, b: string): string => `{"a":${a},"b":${b}}`
const leaves = (n: number): string => both(`{"v":${n}}`, `{"v":${n + 1}}`)
const branch = (n: number): string => both(leaves(n), leaves(n + 2))
const bough = (n: number): string => both(branch(n), branch(n + 4))
export function parsed(n: number): number {
  const trunk = JSON.parse(both(bough(n), bough(n + 8))) as Trunk
  return trunk.a.b.a.b.v * 100 + trunk.b.a.b.a.v * 10 + trunk.b.b.b.b.v
}
