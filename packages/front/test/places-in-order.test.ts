import { describe, expect, it } from "vitest"
import { begunBy, firstAround, hasOneIn, holderIn } from "../src/lower/syntax-shape.ts"

/** The searches by halves answer what a search through everything answers (T-P6-640, T-P6-554): each is held against that one. */
type Placed = Parameters<ReturnType<typeof holderIn>>[0]
type Place = { readonly start: number; readonly end: number }
/** Numbers from 0 to `below` - 1, the same in each run. */
function numbers(seed: number): (below: number) => number {
  let state = seed
  return (below) => (state = (state * 48_271) % 2_147_483_647) % below
}
const FILE = { fileName: "a.ts" }
const nodeAt = (pos: number, end: number, file = FILE) => ({ pos, end, getSourceFile: () => file }) as unknown as Placed

describe("searches in the order of the source", () => {
  it("begunBy counts what does not begin behind a place, also where several begin at one", () => {
    const items = [0, 3, 3, 3, 8]
    for (let at = -1; at < 10; at += 1) expect(begunBy(items, (item) => item, at), String(at)).toBe(items.filter((item) => item <= at).length)
    expect(begunBy([], (item: number) => item, 4)).toBe(0)
  })

  it("holderIn finds the statement that a node is or stands in, and none for a node between two, over two, or of another file", () => {
    const next = numbers(7)
    let found = 0
    for (let round = 0; round < 200; round += 1) {
      const statements: Placed[] = []
      for (let pos = next(3); statements.length < next(12); pos += next(3)) statements.push(nodeAt(pos, (pos += 1 + next(6))))
      const holding = holderIn(statements, (each) => each)
      for (let i = 0; i < 40; i += 1) {
        const pos = next(50)
        const node = nodeAt(pos, pos + 1 + next(6))
        const plain = statements.find((each) => node.pos >= each.pos && node.end <= each.end)
        if (plain !== undefined) found += 1
        expect(holding(node)).toBe(plain)
        expect(holding(nodeAt(node.pos, node.end, { fileName: "b.ts" }))).toBeUndefined()
      }
    }
    expect(found).toBeGreaterThan(500)
  })

  it("holderIn refuses nodes that are not in the order of the source, or that go over each other", () => {
    const holder = (...places: readonly (readonly [number, number])[]) => () => holderIn(places.map(([pos, end]) => nodeAt(pos, end)), (each) => each)
    expect(holder([0, 3], [3, 5], [7, 9])).not.toThrow()
    expect(holder([3, 5], [0, 3])).toThrow("not in the order of the source")
    expect(holder([0, 4], [3, 5])).toThrow("not in the order of the source")
  })

  it("hasOneIn and firstAround answer as a search through all places does, for places in each other and across each other", () => {
    const next = numbers(11)
    const answers = { inside: 0, around: 0, nested: 0 }
    for (let round = 0; round < 300; round += 1) {
      const place = (): Place => {
        const start = next(40)
        return { start, end: start + next(15) }
      }
      const places = Array.from({ length: next(12) }, place)
      const [inside, around] = [hasOneIn(places), firstAround(places)]
      for (let i = 0; i < 30; i += 1) {
        const asked = place()
        const all = places.filter((each) => each.start <= asked.start && asked.end <= each.end)
        const has = places.some((each) => asked.start <= each.start && each.end <= asked.end)
        expect(inside(asked)).toBe(has)
        expect(around(asked)).toBe(all[0])
        answers.inside += has ? 1 : 0
        answers.around += all.length > 0 ? 1 : 0
        answers.nested += all.length > 1 ? 1 : 0
      }
    }
    expect(Math.min(...Object.values(answers)), JSON.stringify(answers)).toBeGreaterThan(300)
  })
})
