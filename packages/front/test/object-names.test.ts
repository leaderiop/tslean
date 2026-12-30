import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import type { Body } from "../src/function-sources.ts"
import { Names, Node, endsOf } from "../src/object-names.ts"
import { programConfig } from "./support/program-config.ts"
import { below as numbersBelow } from "../../../tests/support/random.ts"

/** T-P6-302: a value written into an object is in every name of the object, and the ways of n values cost n steps (EL-COMP-007 §9).
 * What `endsOf` finds is compared with the definition: for each value written, an edge to each place that came to the object, until
 * there is no new one. */
interface Way {
  readonly from: number
  readonly to: number
  readonly body: number
  /** The value is written into the object that `to` holds, not only named by it. */
  readonly written: boolean
}
interface Case {
  readonly foreign: readonly boolean[]
  readonly ways: readonly Way[]
}
const OUT = 0
const way = (from: number, to: number, written = false, body = 0): Way => ({ from, to, body, written })
const BODIES = [[], []] as unknown as readonly Body[]

function byDefinition({ foreign, ways }: Case, start: number): string[] {
  const edges = new Map<string, readonly [from: number, to: number, body: number]>()
  const add = (from: number, to: number, body: number): boolean => edges.size < edges.set(`${from} ${to} ${body}`, [from, to, body]).size
  for (const { from, to, body, written } of ways) if (!written) add(from, to, body)
  for (let grown = true; grown; ) {
    grown = false
    for (const { from: value, to: into, body, written } of ways) if (written) {
      const names = new Set([into])
      for (const name of names) {
        if (add(value, foreign[name] === true ? OUT : name, body)) grown = true
        for (const [from, to] of edges.values()) if (to === name && from !== value) names.add(from)
      }
    }
  }
  const found = new Set([`${start} false`])
  for (const one of found) {
    const [node, late] = [Number(one.split(" ")[0]), one.endsWith("true")]
    if (node !== OUT) for (const [from, to, body] of edges.values()) if (from === node) found.add(`${to} ${late || body !== 0}`)
  }
  return [...found].filter((one) => one.startsWith(`${OUT} `)).sort()
}
function byNames({ foreign, ways }: Case, start: number): string[] {
  const nodes = foreign.map((one) => new Node(one))
  for (const { from, to, body, written } of ways) nodes[from]!.add({ to: written ? Names.of(nodes[to]!) : nodes[to]!, body: BODIES[body]!, how: "given" })
  return endsOf(nodes[start]!, BODIES[0], nodes[OUT]!, () => false).map((end) => `${nodes.indexOf(end.to)} ${end.late}`).sort()
}
/** What becomes of a value beside its one write: nothing (`x.push(v)`); it is in the result, as the object is (`new Map().set(k, v)`); or anything. */
type Beside = "nothing" | "the result" | "anything"
function cases(seed: number, count: number, beside: Beside): Case[] {
  const below = numbersBelow(seed)
  return Array.from({ length: count }, () => {
    // The nodes are the outside, the places, and the values: each value is an operand of one write, and no other place is written into it.
    const [places, values] = [2 + below(5), 1 + below(4)]
    const size = 1 + places + values
    const foreign = Array.from({ length: size }, (_, i) => i > 1 && i <= places && below(5) === 0)
    const body = (): number => (below(4) === 0 ? 1 : 0)
    const writes = Array.from({ length: values }, (_, i) => ({ from: 1 + places + i, to: 1 + below(places), body: body(), written: true }))
    const named = Array.from({ length: 2 + below(2 * size) }, () => ({ from: 1 + below(beside === "anything" ? size - 1 : places), to: below(size), body: body(), written: false }))
    const results = beside !== "the result" ? [] : writes.flatMap(({ from, to, body }) => {
      // The place of the result is another one than that of the object.
      const result = 1 + below(places)
      return result === to || below(3) === 0 ? [] : [from, to].map((one) => ({ from: one, to: result, body, written: false }))
    })
    // This series leaves out that something else leads into the object. An accepted program can have it: `b` does in `new Map([["a", b]]).set("b", c)`,
    // and so does the first object of a chain of `set`. With it, 2 of the 6,000 cases have a way too many.
    const made = new Set(results.filter((_, i) => i % 2 === 1).map(({ from }) => from))
    const ways = [...writes, ...results, ...named].filter(({ to, written }) => written || !made.has(to)).map((way) => ({ way, at: below(1000) })).sort((a, b) => a.at - b.at)
    return { foreign, ways: ways.map(({ way }) => way) }
  })
}

describe("the names of an object that values are written into", () => {
  // A way too many is an assumption too many, never one too few. The accepted programs of the
  // last test have the first two forms (T-P6-556).
  it.each<[Beside, number]>([["nothing", 0], ["the result", 0], ["anything", 42]])("the ways out are those of the definition, whatever is written first (a value has %s beside its write)", (beside, tooMany) => {
    const all = cases(7, 6000, beside)
    expect(new Set(all.map((one) => JSON.stringify(one))).size).toBeGreaterThan(5900)
    const more = new Set<Case>()
    let out = 0
    for (const one of all) for (let start = 1; start < one.foreign.length; start++) {
      const [expected, found] = [byDefinition(one, start), byNames(one, start)]
      out += expected.length
      expect([one, start, expected.filter((end) => !found.includes(end))]).toEqual([one, start, []])
      if (found.length > expected.length) more.add(one)
    }
    expect(out).toBeGreaterThan(2000)
    expect(more.size).toBe(tooMany)
  }, 60_000)

  /** Few ways that a random case seldom has all of, in each order. */
  const FEW: Readonly<Record<string, Case>> = {
    "a place that only code outside has a name of gets one of the program: what is written into it is in the other names": {
      foreign: [false, true, false, false, false, false],
      ways: [way(1, 2), way(4, 2, true), way(3, 1), way(5, 1, true), way(5, OUT, false, 1)],
    },
    "and what is written into those is in it": {
      foreign: [false, true, false, false, false, false],
      ways: [way(1, 2), way(4, 2, true), way(3, 1), way(5, 1, true), way(4, OUT, false, 1)],
    },
    "two places with one value each become names of one object": {
      foreign: [false, false, false, false, false, false, false],
      ways: [way(3, 4, false, 1), way(4, 1, true), way(5, 2, true), way(2, 1), way(6, 3, true), way(5, OUT)],
    },
    "and a place that has the other one's value": {
      foreign: [false, false, false, false, false, false, false],
      ways: [way(3, 5, false, 1), way(4, 1, true), way(5, 2, true), way(2, 1), way(6, 3, true), way(4, OUT)],
    },
    "a value written alone into an object that it came from: only the value lies between that one and the others it came from (T-P6-556)": {
      foreign: [false, false, false, false, false],
      ways: [way(4, 1, true), way(1, 4), way(2, 4), way(3, 2, true), way(2, OUT)],
    },
  }
  it.each(Object.entries(FEW))("%s", (_, { foreign, ways }) => {
    const orders = (rest: readonly Way[]): Way[][] => (rest.length === 0 ? [[]] : rest.flatMap((one) => orders(rest.filter((other) => other !== one)).map((order) => [one, ...order])))
    for (let start = 1; start < foreign.length; start++) {
      const expected = byDefinition({ foreign, ways }, start)
      for (const order of orders(ways)) expect([start, order, byNames({ foreign, ways: order }, start)]).toEqual([start, order, expected])
    }
  }, 60_000)

  it("a write through a name is refused when its result is used or the object has a second name, and one into an object just made is accepted", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-object-names-"))
    try {
      const uses = { alone: "m.set('a', m.get('b') ?? b)", result: "const q = m.set('a', b); run(q)", back: "let q = m; q = q.set('a', b)", chain: "m.set('a', b).set('b', a)", second: "const q = m; q.set('a', b)", other: "const q = k ? m : n; q.set('a', b)", list: "const o = l; o.push(b)",
        made: "run(new Map<string, N>().set('a', b))", "made-chain": "run(new Map([['a', a]]).set('b', b).set('c', b))" }
      const body = (use: string): string => `export interface N { v: number }\nexport const f = (k: boolean, run: (m: Map<string, N>) => void): number => {\n  const a: N = { v: 1 }, b: N = { v: 2 }, l: N[] = []\n  const m = new Map<string, N>(), n = new Map<string, N>()\n  ${use}\n  return a.v + l.length + n.size + (k ? 1 : 0)\n}\n`
      for (const [name, use] of Object.entries(uses)) writeFileSync(join(dir, `${name}.ts`), body(use))
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", lib: ["ES2024"], strict: true, types: [], module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["*.ts"] }))
      const { outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
      expect(outcomes.filter(({ decl, status }) => decl.endsWith("#f") && status === "extracted").map(({ decl }) => String(decl)).sort()).toEqual(["v:alone.ts#f", "v:made-chain.ts#f", "v:made.ts#f"])
      expect(outcomes.filter(({ decl }) => decl.endsWith("#f"))).toHaveLength(Object.keys(uses).length)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 60_000)
})
