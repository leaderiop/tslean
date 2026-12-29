import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { CALL_SITUATIONS, INPUT_SITUATIONS, runDrt } from "@ts-lean/drt"
import type { CallSituation } from "@ts-lean/drt"
import { FORM_REFUSALS } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-313: each situation the generator did not make, with a defect that only it shows. The model is that of `<name>.ts`, and Node
 * runs `<name>.node.ts`, whose bodies are what the front end would have to refuse or translate otherwise. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/cli/test/fixtures/drt-blind-spots"

/** The situations that cases of the program can be in. */
const NUMBERS = ["fraction", "negative-zero", "subnormal", "unsafe-integer"]
const DRAWN: Readonly<Record<string, readonly string[]>> = {
  aliases: ["aliases", "key-order", ...NUMBERS], orders: ["aliases", "key-order", ...NUMBERS], numbers: NUMBERS, members: ["aliases", "class-member", ...NUMBERS],
  callbacks: ["aliases", "callback", "callback-reads-more", "callback-value-for-void", "class-member", "key-order", ...NUMBERS], keys: ["key-order", "undefined-key", ...NUMBERS],
}

/** The members that no case can call (T-P6-610). */
const NOT_RUN: Readonly<Record<string, readonly unknown[]>> = { callbacks: [
  { key: `v:${DIR}/callbacks.ts#Scale.constructor`, exported: true, reason: "no oracle: type Scale has no codec: field by: a function value cannot cross the oracle boundary" },
], members: [
  { key: `v:${DIR}/members.ts#Hidden.constructor`, exported: false, reason: "not exported: Node cannot call it; it is compared only where a compared function calls it" },
  { key: `v:${DIR}/members.ts#Hidden.off`, exported: false, reason: "not exported: Node cannot call it; it is compared only where a compared function calls it" },
  ...["has", "isBelow", "isEmpty", "isOrdered", "twice"].map((member) => ({
    key: `v:${DIR}/members.ts#Longer.${member}`, exported: true, reason: "no oracle: the model has no constructor of Longer, so no object to call the member on",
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
      functions: corpus.functions.map((f) => ({ ...f, modulePath: `${REPO}/${DIR}/${name}.node.ts`, ...(assumed || f.assumes === undefined ? {} : { assumes: { writes: false, reads: false } }) })),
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
      expect(cases > 0, `${name}: ${situation}`).toBe(DRAWN[name]!.includes(situation) || (!assumed && situation === "callback-writes"))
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
    for (const name of ["Span.isEmpty", "Span.isBelow", "Span.isLess", "Pair.constructor", "Sizes.isLonger", ...WRITERS]) {
      expect(seen[name]!.divergences, name).toBeGreaterThan(0)
      expect(seen[name]!.status, name).toEqual(["confirmed"])
      expect(seen[name]!.called, name).toContain(CALL_SITUATIONS["class-member"])
    }
    for (const name of ["Span.constructor", "Span.isOrdered", "Span.has", "Span.between", "Span.lowOf", "Sizes.constructor", "Sizes.isAsLong", "Positive.constructor", "Positive.isOne", "Positive.fail", "hidden", "Tally.constructor", "Bags.constructor"]) expect(seen[name], name).toEqual(none)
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

  it("the functions of the corpus for a caller with values of its own, and for the run", async () => {
    const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => /\/(?:members|callbacks)\.ts$/.test(m.path))
      .map((m) => ({ ...m, functions: m.functions.map((f) => (f.name === "Pair.constructor" || f.name === "Span.constructor" ? { ...f, effects: { ...f.effects, mutatesCaptures: true } } : f)) }))
    const of = (inputs: "drawn" | "given", name: string) => corpusFunctions(modules, REPO, { inputs }).functions.filter((f) => f.name === name)
      .map((f) => [f.made?.args ?? null, f.exported, f.paramNames, f.mutatesCaptures, f.refused])
    // What the constructor writes outside its object, a call of the member writes too.
    expect(of("drawn", "Span.isBelow")).toEqual([[3, true, ["a", "b", "labels", "x"], true, null]])
    expect(of("given", "Span.isBelow")).toEqual([[null, false, ["self", "x"], false, null]])
    expect(of("drawn", "twice")).toEqual([[null, true, ["f", "x"], false, null]])
    expect(of("given", "twice")).toEqual([[null, true, ["f", "x"], false, FORM_REFUSALS.fn]])
  })

  it("a number between two small integers", { timeout: 900000 }, async () => {
    const seen = await found("numbers")
    for (const name of ["between", "roundsUp"]) expect(seen[name]!.divergences, name).toBeGreaterThan(0)
    expect(seen["isNan"]).toEqual(none)
  })

  it("a key that is there and holds undefined", { timeout: 900000 }, async () => {
    const seen = await found("keys")
    expect(seen["isNamed"]!.divergences).toBeGreaterThan(5)
    expect(seen["nameOf"]).toEqual(none)
  })
})
