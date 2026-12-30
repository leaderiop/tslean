import { describe, expect, it } from "vitest"
import { addReaching, deeper, joinedOver, mentionedFirst, settle, settleFacts, stronglyConnected, walked } from "../src/graph.ts"
import type { Walk } from "../src/graph.ts"
import { below as numbersBelow } from "../../../tests/support/random.ts"

/** T-P6-410: the walks over calls and types answer what the plain ones answer, in the same order, with a step for each edge and
 * without the stack. */
type Graph = ReadonlyMap<string, readonly string[]>
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
function* graphs(count: number): Iterable<Graph> {
  const below = numbersBelow(7)
  for (const _ of range(count)) {
    const size = 1 + below(8)
    // One name in ten is of no node.
    yield new Map(range(size).map((i) => [`n${i}`, range(below(4)).map(() => `n${below(10) === 0 ? 99 : below(size)}`)]))
  }
}
const LONG = 50_000
/** Each calls the next one, first or last. */
const chain = (reversed: boolean): Graph => {
  const ids = reversed ? range(LONG).reverse() : range(LONG)
  return new Map(ids.map((i) => [`n${i}`, i === LONG - 1 ? [] : [`n${i + 1}`]]))
}

/** The components as the recursive form of Tarjan's algorithm gives them. */
function components(graph: Graph): string[][] {
  const [index, low, stack, out] = [new Map<string, number>(), new Map<string, number>(), [] as string[], [] as string[][]]
  const visit = (v: string): void => {
    index.set(v, index.size)
    low.set(v, index.get(v)!)
    stack.push(v)
    for (const w of graph.get(v)!) {
      if (!graph.has(w)) continue
      if (!index.has(w)) {
        visit(w)
        low.set(v, Math.min(low.get(v)!, low.get(w)!))
      } else if (stack.includes(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!))
    }
    if (low.get(v) === index.get(v)) out.push(stack.splice(stack.indexOf(v)).reverse())
  }
  for (const v of graph.keys()) if (!index.has(v)) visit(v)
  return out
}
function leaves(graph: Graph): string[] {
  const [met, out] = [new Set<string>(), [] as string[]]
  const visit = (v: string): void => {
    if (met.has(v)) return
    met.add(v)
    graph.get(v)?.forEach(visit)
    out.push(v)
  }
  for (const v of graph.keys()) visit(v)
  return out
}
/** Facts whose value depends on the order in which they are found: the way over which a node was first seen to reach `n0`. */
function ways(graph: Graph, find: (visit: (node: string, reads: (other: string) => void) => boolean) => void): string[] {
  const found = new Map([["n0", "n0"]])
  const order: string[] = []
  find((node, reads) => {
    if (found.has(node)) return false
    for (const next of graph.get(node)!) {
      reads(next)
      const way = found.get(next)
      if (way === undefined) continue
      found.set(node, `${node} ${way}`)
      order.push(found.get(node)!)
      return true
    }
    return false
  })
  return order
}

describe("walks over calls and types", () => {
  it("are those of the plain forms, in their order", () => {
    let joined = 0
    let late = 0
    for (const graph of graphs(4000)) {
      const next = (node: string): readonly string[] => graph.get(node) ?? []
      const groups = components(graph)
      joined += groups.filter((group) => group.length > 1).length
      expect(stronglyConnected(graph.keys(), next)).toEqual(groups)
      expect(mentionedFirst(graph.keys(), next)).toEqual(leaves(graph))
      let rounds = 0
      const plain = ways(graph, (visit) => {
        for (let changed = true; changed; rounds++) {
          changed = false
          for (const node of graph.keys()) if (visit(node, () => undefined)) changed = true
        }
      })
      if (rounds > 2) late++
      expect(ways(graph, (visit) => settle(graph.keys(), visit))).toEqual(plain)
      expect([...addReaching(new Set(["n0"]), graph.keys(), next)].sort()).toEqual(["n0", ...plain.map((way) => way.split(" ")[0]!)].sort())
    }
    expect([joined > 500, late > 100]).toEqual([true, true])
    // The small ones come more than once.
    expect(new Set([...graphs(4000)].map((graph) => JSON.stringify([...graph]))).size).toBeGreaterThan(2500)
  })

  it.each([["the first calls the next", false], ["the last is asked first", true]])("take a step for each edge of a long chain, and no stack: %s", (_, reversed) => {
    const graph = chain(reversed)
    let asked = 0
    const next = (node: string): readonly string[] => {
      asked++
      return graph.get(node)!
    }
    expect(stronglyConnected(graph.keys(), next).map(([id]) => id)).toEqual([...range(LONG)].reverse().map((i) => `n${i}`))
    expect(mentionedFirst(graph.keys(), next)).toHaveLength(LONG)
    expect(addReaching(new Set([`n${LONG - 1}`]), graph.keys(), next).size).toBe(LONG)
    expect(asked).toBe(3 * LONG)
    const found = new Set([`n${LONG - 1}`])
    let visits = 0
    settle(graph.keys(), (node, reads) => {
      visits++
      if (found.has(node)) return false
      const used = graph.get(node)![0]!
      reads(used)
      return found.has(used) && found.add(node).size > 0
    })
    expect(found.size).toBe(LONG)
    expect(visits).toBeLessThanOrEqual(2 * LONG)
  })

  it("a node that reads two that changed is visited once for both", () => {
    const visits: string[] = []
    const found = new Set<string>()
    settle(["user", "a", "b"], (node, reads) => {
      visits.push(node)
      if (node !== "user") return !found.has(node) && found.add(node).size > 0
      reads("a")
      reads("b")
      return false
    })
    expect(visits).toEqual(["user", "a", "b", "user"])
  })

  it("a node that changed is visited again by itself only where it reads itself", () => {
    const visits: string[] = []
    let left = 3
    settle(["a", "b"], (node, reads) => {
      visits.push(node)
      if (node === "b") return true
      reads("a")
      return left-- > 0
    })
    expect(visits).toEqual(["a", "b", "a", "a", "a"])
  })
})

describe("settleFacts", () => {
  /** What each name holds, in the order it is found: `[name, from]` gives the name all that the other one holds. */
  const held = (flows: readonly (readonly [string, string])[], find: (visit: (flow: readonly [string, string], reads: (name: string) => void) => string[]) => void): unknown => {
    const holds = new Map([["n0", new Set(["n0"])], ["n1", new Set(["n1"])]])
    find(([name, from], reads) => {
      reads(from)
      const own = holds.get(name) ?? new Set<string>()
      const size = own.size
      for (const one of holds.get(from) ?? []) own.add(one)
      holds.set(name, own)
      return own.size > size ? [name] : []
    })
    return [...holds].map(([name, all]) => [name, [...all]])
  }
  it("names that several flows give values to hold what the rounds find, in their order", () => {
    let late = 0
    for (const graph of graphs(4000)) {
      const flows = [...graph].flatMap(([name, others]) => others.map((other) => [name, other] as const))
      let rounds = 0
      const plain = held(flows, (visit) => {
        for (let changed = true; changed; rounds++) {
          changed = false
          for (const flow of flows) if (visit(flow, () => undefined).length > 0) changed = true
        }
      })
      if (rounds > 2) late++
      expect(held(flows, (visit) => settleFacts(flows, visit))).toEqual(plain)
    }
    expect(late).toBeGreaterThan(100)
  })
  it("a visit for each change, however many flows a name has", () => {
    const flows = [...range(1000).map((i) => [`n${i + 2}`, `n${i + 3}`] as const), ["n1002", "n0"] as const]
    let visits = 0
    held(flows, (visit) => settleFacts(flows, (flow, reads) => (visits++, visit(flow, reads))))
    expect(visits).toBeLessThanOrEqual(2 * flows.length)
  })
})

describe("walked", () => {
  function* sum(n: number): Walk<number> {
    return n === 0 ? 0 : n + (yield* deeper(sum(n - 1)))
  }
  it("answers what the recursion answers, however deep it is", () => {
    expect(range(20).map((n) => walked(sum(n)))).toEqual(range(20).map((n) => (n * (n + 1)) / 2))
    expect(walked(sum(300_000))).toBe(45_000_150_000)
  })
  it("an error goes to the walk that waits, as it does up the stack, and the walk goes on when it is caught", () => {
    const seen: string[] = []
    function* fails(n: number): Walk<number> {
      try {
        if (n === 0) throw new Error("e")
        return yield* deeper(fails(n - 1))
      } catch (error) {
        if (n === 2) return 10 + (yield* deeper(sum(3)))
        throw error
      } finally {
        seen.push(`left ${n}`)
      }
    }
    expect(walked(fails(4))).toBe(16)
    expect(seen).toEqual(["left 0", "left 1", "left 2", "left 3", "left 4"])
    expect(() => walked(fails(1))).toThrow(new Error("e"))
    function* throwsNothing(): Walk<number> {
      throw undefined
    }
    expect(() => walked(deeper(throwsNothing()))).toThrow()
  })
})

describe("what a node and all that it reaches say together (T-P6-690)", () => {
  const reached = (graph: Graph, from: string): Set<string> => {
    const seen = new Set([from])
    for (const node of seen) for (const next of graph.get(node) ?? []) seen.add(next)
    return seen
  }
  it("is what a walk from the node finds, whichever node is asked about first", () => {
    for (const graph of graphs(500)) {
      const joined = joinedOver<ReadonlySet<string>>((node) => graph.get(node) ?? [], (node) => new Set([node]), (answers) => new Set(answers.flatMap((answer) => [...answer])))
      for (const node of [...graph.keys(), "n99"].reverse()) expect([...joined(node)].sort()).toEqual([...reached(graph, node)].sort())
    }
  })
  it("reads each node once, whoever asks, and needs no stack of its own", () => {
    for (const reversed of [false, true]) {
      const graph = chain(reversed)
      let read = 0
      const joined = joinedOver<number>((node) => graph.get(node)!, (node) => (read++, Number(node.slice(1))), (answers) => answers.reduce((a, b) => Math.max(a, b)))
      expect([...graph.keys()].every((node) => joined(node) === LONG - 1)).toBe(true)
      expect(read).toBe(LONG)
    }
  })
})
