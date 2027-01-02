import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { CALL_SITUATIONS, INPUT_SITUATIONS, runDrt } from "@ts-lean/drt"
import type { CallSituation } from "@ts-lean/drt"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-313: each situation the generator did not make, with a defect that only it shows. The model is that of `<name>.ts`, and Node
 * runs `<name>.node.ts`, whose bodies are what the front end would have to refuse or translate otherwise. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/cli/test/fixtures/drt-blind-spots"

/** The situations that cases of the program can be in. */
const NUMBERS = ["fraction", "negative-zero", "subnormal", "unsafe-integer"]
const DRAWN: Readonly<Record<string, readonly string[]>> = {
  aliases: ["aliases", "key-order", "list-with-keys", "other-kind", ...NUMBERS], orders: ["aliases", "key-order", "other-kind", ...NUMBERS], numbers: NUMBERS, members: ["aliases", "class-member", "list-with-keys", "other-kind", ...NUMBERS],
  callbacks: ["aliases", "callback", "callback-reads-more", "callback-value-for-void", "class-member", "key-order", "list-with-keys", ...NUMBERS], keys: ["key-order", "other-kind", "undefined-key", ...NUMBERS],
  kinds: ["aliases", "hidden-key", "key-order", "list-with-keys", "other-kind", ...NUMBERS],
  "own-keys": ["aliases", "hidden-key", "list-with-keys", "other-kind", "undefined-key", ...NUMBERS],
  thens: ["aliases", "key-order", "other-kind", ...NUMBERS],
}

/** The members that no case can call (T-P6-610). */
const NOT_RUN: Readonly<Record<string, readonly unknown[]>> = { callbacks: [
  { key: `v:${DIR}/callbacks.ts#Scale.constructor`, exported: true, reason: "no oracle: type Scale has no codec: field by: a function value cannot cross the oracle boundary" },
], kinds: [
  { key: `v:${DIR}/kinds.ts#isList`, exported: false, reason: "not exported: Node cannot call it; it is compared only where a compared function calls it" },
], members: [
  { key: `v:${DIR}/members.ts#Hidden.constructor`, exported: false, reason: "not exported: Node cannot call it; it is compared only where a compared function calls it" },
  { key: `v:${DIR}/members.ts#Hidden.off`, exported: false, reason: "not exported: Node cannot call it; it is compared only where a compared function calls it" },
  ...["constructor", "fail", "isOne"].map((member) => ({
    key: `v:${DIR}/members.ts#Other.${member}`, exported: false, reason: "not exported: Node cannot call it; it is compared only where a compared function calls it",
  })),
] }

/** What the report says beside each function that ran. */
const rows = new Map<string, readonly string[] | undefined>()

async function found(name: string, assumed = true): Promise<Record<string, { readonly divergences: number; readonly status: readonly string[]; readonly called: readonly string[]; readonly first: readonly string[] }>> {
  const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
  const module = program.modules.find((m) => m.path === `${DIR}/${name}.ts`)!
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-blind-spots-"))
  try {
    const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
    if ("unavailable" in oracle) throw new Error(oracle.unavailable)
    const corpus = corpusFunctions([module], REPO)
    const report = await runDrt({
      functions: corpus.functions.map(({ listKeysAssumed, hiddenNames, kindsKept, ...f }) => ({
        ...f, modulePath: `${REPO}/${DIR}/${name}.node.ts`, ...(assumed || f.assumes === undefined ? {} : { assumes: { writes: false, reads: false } }),
        ...(!assumed ? { hiddenNames: corpus.literals.get(module.path)?.strings ?? [] } : { ...(kindsKept === undefined ? {} : { kindsKept }), ...(listKeysAssumed === undefined ? {} : { listKeysAssumed }), ...(hiddenNames === undefined ? {} : { hiddenNames }) }),
      })),
      codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: module.path, tsirHash: "0".repeat(64) }],
      seed: 7, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 30,
    })
    expect(report.notRun).toEqual(NOT_RUN[name] ?? [])
    expect(report.harness).toEqual([])
    for (const f of report.functions) rows.set(f.key, f.notCompared)
    // Every situation has its line in the totals, also one that no case was in, and the sums are those of the functions.
    expect(Object.keys(report.totals.situations)).toEqual([...Object.keys(CALL_SITUATIONS), ...INPUT_SITUATIONS].sort())
    for (const [situation, { cases, outside }] of Object.entries(report.totals.situations)) {
      const counts = report.functions.map((f) => f.situations?.[situation])
      expect([situation, cases, outside]).toEqual([situation, counts.reduce((n, c) => n + (c?.cases ?? 0), 0), counts.reduce((n, c) => n + (c?.outside ?? 0), 0)])
      expect(cases > 0, `${name}: ${situation}`).toBe(DRAWN[name]!.includes(situation) || (!assumed && name === "callbacks" && situation === "callback-writes"))
    }
    // A case of `numbers.ts` has one number.
    const { fraction, subnormal } = report.totals.situations
    if (name === "numbers") expect(fraction!.outside + subnormal!.outside).toBe(report.totals.outside["fail:nonIntegral"])
    return Object.fromEntries(report.functions.map((f) => [f.key.split("#")[1]!, {
      divergences: f.divergences, status: report.divergences.filter((d) => d.key === f.key).map((d) => d.status),
      // The smallest input is looked for with the same way of calling, and the report names it.
      called: report.divergences.filter((d) => d.key === f.key).flatMap((d) => d.minimal?.calledWith ?? ["no smaller input"]),
      first: report.divergences.filter((d) => d.key === f.key).flatMap((d) => d.calledWith ?? []),
    }]))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const none = { divergences: 0, status: [], called: [], first: [] }

describe("a situation the generator did not make shows its defect (T-P6-313)", () => {
  it("two arguments, two fields, a field and an argument, two elements that are one object", { timeout: 900000 }, async () => {
    const seen = await found("aliases")
    for (const name of ["same", "sameParts", "sameInside", "sameItems"]) {
      expect(seen[name]!.divergences, name).toBeGreaterThan(5)
      expect(seen[name]!.status, name).toEqual(["confirmed"])
      expect(seen[name]!.called, name).toEqual([CALL_SITUATIONS.aliases])
      expect(seen[name]!.first, name).toContain(CALL_SITUATIONS.aliases)
    }
    // Agreement stays where nothing asks for identity, also when the answer holds one object three times.
    expect([seen["sum"], seen["keep"]]).toEqual([none, none])
  })

  it("a record whose keys are in another order than those of its type, alone and beside an equal one", { timeout: 900000 }, async () => {
    const seen = await found("orders")
    for (const name of ["firstKey", "sameText", "sameInside"]) {
      expect(seen[name]!.divergences, name).toBeGreaterThan(0)
      expect(seen[name]!.status, name).toEqual(["confirmed"])
      expect(seen[name]!.called, name).toContain(CALL_SITUATIONS["key-order"])
      expect(seen[name]!.first, name).toContain(CALL_SITUATIONS["key-order"])
    }
    expect([seen["sum"], seen["swap"]]).toEqual([none, none])
  })

  it("a member of a class that no function of the module uses", { timeout: 900000 }, async () => {
    const seen = await found("members")
    const WRITERS = ["Tally.peek", "Tally.seen", "Tally.of", "Bags.size", "Bags.ownSize"]
    for (const name of ["Span.isEmpty", "Span.isBelow", "Span.isLess", "Longer.isEmpty", "Longer.isBelow", "Pair.constructor", "Sizes.isLonger", ...WRITERS]) {
      expect(seen[name]!.divergences, name).toBeGreaterThan(0)
      expect(seen[name]!.status, name).toEqual(["confirmed"])
      expect(seen[name]!.called, name).toContain(CALL_SITUATIONS["class-member"])
    }
    for (const name of ["Span.constructor", "Span.isOrdered", "Span.has", "Longer.constructor", "Longer.isOrdered", "Longer.has", "Longer.twice", "Span.between", "Span.lowOf", "Sizes.constructor", "Sizes.isAsLong", "Positive.constructor", "Positive.isOne", "Positive.fail", "hidden", "Tally.constructor", "Bags.constructor"]) expect(seen[name], name).toEqual(none)
  })

  it("a function that a caller hands in", { timeout: 900000 }, async () => {
    const OTHER_ARGUMENTS = ["second", "place", "otherField", "list", "order", "shifted", "listed", "optional", "inner", "restOf", "sorted", "orTwo"]
    const DEFECTS: Readonly<Record<string, CallSituation>> = {
      joined: "callback", mapped: "callback-reads-more", given: "callback-value-for-void", ...Object.fromEntries(OTHER_ARGUMENTS.map((name) => [name, "callback" as const])),
    }
    const seen = await found("callbacks")
    for (const [name, situation] of Object.entries(DEFECTS)) {
      expect(seen[name]!.divergences, name).toBeGreaterThan(0)
      expect(seen[name]!.status, name).toEqual(["confirmed"])
      expect(seen[name]!.called, name).toContain(CALL_SITUATIONS[situation])
      expect(seen[name]!.first, name).toContain(CALL_SITUATIONS[situation])
    }
    for (const name of Object.keys(seen).filter((n) => !(n in DEFECTS))) expect(seen[name], name).toEqual(none)
    // What no case shows stands in the row of the function.
    const beside = (name: string) => rows.get(`v:${DIR}/callbacks.ts#${name}`)
    expect(beside("calledTwice")).toContain("how often and in which order it calls a function that it is given")
    expect(beside("throwing")).toContain("what it does when a function that it is given throws")
    expect(beside("voidGets")).toContain("what it gives to a function that gives nothing back")
    expect(beside("after")).toContain("a function that it is given and that writes an object that it gets, then or later (a:function-input assumes none)")
    // These rest on an entry `a:function-input` of their own (`through` on that of `after`): without it the function that writes is a difference. `ofList` hands on a `readonly` list, which no function of that type writes.
    const open = await found("callbacks", false)
    const written = ["after", "afterList", "named", "sizes", "through", "Made.constructor", "Made.value"]
    for (const name of written) {
      expect(open[name]!.divergences, name).toBeGreaterThan(0)
      // An object that is in a list twice is written before the second call, which then gets another answer too: a difference of its own.
      expect(new Set(open[name]!.status), name).toEqual(new Set(["confirmed"]))
      expect(open[name]!.called, name).toContain(CALL_SITUATIONS["callback-writes"])
    }
    expect(open["passed"]!.called).toContain(CALL_SITUATIONS["callback-reads-more"])
    for (const name of Object.keys(open).filter((n) => !(n in DEFECTS) && !written.includes(n) && n !== "passed")) expect(open[name], name).toEqual(none)
  })

  it("the functions of the corpus for the run", async () => {
    const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => /\/(?:members|callbacks)\.ts$/.test(m.path))
      .map((m) => ({ ...m, functions: m.functions.map((f) => (f.name === "Pair.constructor" || f.name === "Span.constructor" ? { ...f, effects: { ...f.effects, mutatesCaptures: true } } : f)) }))
    const of = (name: string) => corpusFunctions(modules, REPO).functions.filter((f) => f.name === name)
      .map((f) => [f.made?.args ?? null, f.exported, f.paramNames, f.mutatesCaptures, f.refused])
    // What the constructor writes outside its object, a call of the member writes too.
    expect(of("Span.isBelow")).toEqual([[3, true, ["a", "b", "labels", "x"], true, null]])
    expect(of("twice")).toEqual([[null, true, ["f", "x"], false, null]])
  })

  it("a number between two small integers", { timeout: 900000 }, async () => {
    const seen = await found("numbers")
    for (const name of ["between", "roundsUp"]) expect(seen[name]!.divergences, name).toBeGreaterThan(0)
    expect(seen["isNan"]).toEqual(none)
  })

  it("an own key that the model does not hold (T-P6-839): each function that asks for one rests on an entry, and differs without it", { timeout: 900000 }, async () => {
    const ASKS: Readonly<Record<string, readonly CallSituation[]>> = {
      count: ["list-with-keys"], values: ["list-with-keys"], countList: ["list-with-keys"],
      owns: ["hidden-key"], ownsWritten: ["hidden-key"], has: ["hidden-key"], hasWritten: ["hidden-key"], read: ["hidden-key"],
    }
    const seen = await found("own-keys")
    for (const name of Object.keys(seen)) expect(seen[name], name).toEqual(none)
    const open = await found("own-keys", false)
    for (const [name, situations] of Object.entries(ASKS)) {
      expect(open[name]!.divergences, name).toBeGreaterThan(0)
      expect(new Set(open[name]!.status), name).toEqual(new Set(["confirmed"]))
      for (const situation of situations) expect(open[name]!.called, name).toContain(CALL_SITUATIONS[situation])
    }
    for (const name of ["length", "answered", "keys", "sum"]) expect(open[name], name).toEqual(none)
  })

  it("a member `then` of an object that an async function gives back (T-P6-844) is never a function: a case of another kind leaves it a record", { timeout: 900000 }, async () => {
    for (const assumed of [true, false]) {
      const seen = await found("thens", assumed)
      for (const name of ["field", "key", "inside"]) expect(seen[name], name).toEqual(none)
      // Where nothing is awaited a function stands there as before, and its kind shows.
      if (!assumed) expect(seen["plain"]!.divergences).toBeGreaterThan(0)
    }
  })

  it("a function, a list or a text in the place of a record (T-P6-843): each function that asks for the kind rests on an entry, and differs without it", { timeout: 900000 }, async () => {
    const seen = await found("kinds")
    for (const name of Object.keys(seen).filter((n) => n !== "truth")) expect(seen[name], name).toEqual(none)
    // No entry is needed where a plain text has the type: the front end refuses the question, and the run finds it in the code of Node.
    expect(seen["truth"]!.called).toContain(CALL_SITUATIONS["other-kind"])
    const open = await found("kinds", false)
    for (const name of ["kind", "list", "inside", "shape", "dictionary", "given", "through", "flat", "truth"]) {
      expect(open[name]!.divergences, name).toBeGreaterThan(0)
      expect(new Set(open[name]!.status), name).toEqual(new Set(["confirmed"]))
      expect(open[name]!.called, name).toContain(CALL_SITUATIONS["other-kind"])
    }
    // What a call gives back is the record again, in a list and in a record too.
    for (const name of ["size", "id", "same", "held", "copied", "isThere", "sum", "sent"]) expect(open[name], name).toEqual(none)
  })

  it("a key that is there and holds undefined", { timeout: 900000 }, async () => {
    const seen = await found("keys")
    expect(seen["isNamed"]!.divergences).toBeGreaterThan(5)
    expect(seen["nameOf"]).toEqual(none)
  })
})
