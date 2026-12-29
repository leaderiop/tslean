import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { typeTable } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { unplainObjectIn } from "../src/plain-objects.ts"
import { openReplayTarget } from "../src/replay-target.ts"
import { removeScratch, runCli, tempDir } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"

/* T-P6-647: a counterexample gives an object of a class by its fields, and only the constructor of the class says whether there is one with these fields.
 * So an input that holds one confirms nothing. */

const PROJECT = join(import.meta.dirname, "fixtures/analyze-class-objects/tsconfig.json")
const recorded = recordings(import.meta.url)
removeScratch()

interface Row {
  readonly module: string
  readonly fn: string
  readonly query?: string
  readonly verdict: string
  readonly reason?: string
  readonly input?: unknown
  readonly lean?: unknown
}

describe("a counterexample with an object of a class (T-P6-647)", { timeout: 300_000 }, () => {
  it("is not confirmed, wherever the object stands; what has no such object is REFUTED beside it", () => {
    const out = join(tempDir("tsl-class-objects-"), "a.json")
    const run = runCli(["analyze", "--project", PROJECT, "--lean-replay", "off", "--out", out])
    expect(run.code, `${run.stdout}${run.stderr}`).toBe(0)
    const { functions } = JSON.parse(readFileSync(out, "utf8")) as { readonly functions: readonly Row[] }
    const row = (fn: string, query: string): Row => functions.find((r) => r.fn === fn && r.query === query)!
    const held = { param: ["y", "V"], atLeast: ["y", "V"], closed: ["y", "Closed"], fixed: ["y", "Fixed"], derived: ["y", "Derived"], inRecord: ["r", "V"], inList: ["r", "V"] }
    for (const [fn, [param, name]] of Object.entries(held)) {
      const reason = `not replayed: the parameter \`${param}\` holds an object of the type \`${name}\` by its fields, and whether the program can make one is not known`
      for (const query of ["spec", "no-fail"]) expect(row(fn, query), `${fn} ${query}`).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining(reason), lean: { k: "skipped", reason: "disabled" } })
      expect(run.stdout).not.toContain(`${fn}  REFUTED`)
    }
    expect(run.stdout).not.toContain("encoder bug")
    for (const fn of ["mirror", "plain"]) for (const query of ["spec", "no-fail"]) expect(row(fn, query), `${fn} ${query}`).toMatchObject({ verdict: "REFUTED" })
    // The list of a class without an object in it, also where the first model had one.
    for (const fn of ["empty", "either"]) expect(row(fn, "spec"), fn).toMatchObject({ verdict: "REFUTED", input: { r: { arr: [] } } })
  })

  it("is not confirmed for what TypeScript derives from a class; an object type without one is REFUTED beside it", () => {
    const out = join(tempDir("tsl-derived-types-"), "a.json")
    const run = runCli(["analyze", "--project", join(import.meta.dirname, "fixtures/analyze-derived-types/tsconfig.json"), "--lean-replay", "off", "--out", out])
    expect(run.code, `${run.stdout}${run.stderr}`).toBe(0)
    const { functions } = JSON.parse(readFileSync(out, "utf8")) as { readonly functions: readonly Row[] }
    const verdicts = (names: readonly string[]) => functions.filter((r) => names.includes(r.fn) && r.query === "spec").map((r) => [r.fn, r.verdict])
    const derived = ["again", "alias", "deep", "expr", "from", "inter", "ofExpr"]
    const plain = ["both", "gen", "literal", "picked", "sub"]
    expect(verdicts(derived)).toEqual(derived.map((fn) => [fn, "unconfirmed"]))
    expect(verdicts(plain)).toEqual(plain.map((fn) => [fn, "REFUTED"]))
  })

  it("neither side runs, and the second parameter is looked at too", async () => {
    const { program } = await recorded(PROJECT, { root: dirname(PROJECT) })
    const module = program.modules.find((m) => m.path === "src/input.ts")!
    const fn = module.functions.find((f) => f.name === "param")!
    const target = openReplayTarget({ timeoutMs: 5000, plainTypes: new Set([`t:${module.path}#Plain`]), oracle: () => { throw new Error("asked") } })
    try {
      const reason = "the parameter `y` holds an object of the type `V` by its fields, and whether the program can make one is not known"
      expect(await target.replay({ module, fn, modulePath: join(dirname(PROJECT), "src/input.ts"), args: [1, { n: 0 }] }))
        .toEqual({ ts: { k: "unmade", reason }, lean: { k: "skipped", reason: `not replayed: ${reason}` }, request: null, faults: [] })
    } finally {
      target.close()
    }
  })

  it("`verify` has no PROVEN for what holds only because of a constructor: the opposite is", () => {
    const out = tempDir("tsl-class-objects-")
    const proofs = join(out, "proofs")
    mkdirSync(proofs)
    // `atLeast` gives 1 or more for every object that `new V` makes. Lean's `V` has the others too.
    writeFileSync(join(proofs, "ClassProofs.lean"), [
      "import TsLeanProject.Src.Input", "namespace ClassProofs", "open TsLean TsLeanProject.Src.Input",
      "theorem low_is_not_made : ∀ v, «V.constructor» (JsNum.int 0) ≠ pure v := by intro v h; cases h",
      "theorem atLeast_is_low : atLeast (ε := Empty) { n := JsNum.int 0 } = pure (JsNum.int 0) := by rfl", "end ClassProofs", "",
    ].join("\n"))
    const report = join(out, "r.json")
    const run = runCli(["verify", "--project", PROJECT, "--workspace", join(out, "ws"), "--report", report, "--proofs", "ClassProofs", "--proof-dir", proofs])
    expect(run.code, `${run.stdout}${run.stderr}`).toBe(0)
    const { theorems } = JSON.parse(readFileSync(report, "utf8")) as Report
    expect(theorems.map((t) => [t.name, t.status, t.about])).toEqual([
      ["ClassProofs.atLeast_is_low", "PROVEN", ["v:src/input.ts#atLeast"]],
      ["ClassProofs.low_is_not_made", "PROVEN", expect.arrayContaining(["v:src/input.ts#V.constructor"])],
    ])
  })
})

describe("whether a value holds an object of a class", () => {
  const id = (name: string) => `t:a.ts#${name}` as never
  const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
  const NUM: TsirType = { k: "num" }
  const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
  const option = (some: TsirType): TsirType => ({ k: "option", some, none: "both" })
  const record = (name: string, fields: Readonly<Record<string, TsirType>>): TsirTypeDecl =>
    ({ k: "record", id: id(name), name, exact: true, fields: Object.entries(fields).map(([key, type]) => ({ name: key, type, optional: false })) })
  const decls: readonly TsirTypeDecl[] = [
    record("C", { n: NUM }), record("Plain", { n: NUM }), record("Holds", { a: NUM, c: ref("C") }), record("Tree", { next: option(ref("Tree")) }),
    record("Deep", { next: option(ref("Deep")), all: { k: "set", elem: ref("C") } }),
    record("Maybe", { c: option(ref("C")) }), { k: "alias", id: id("Named"), name: "Named", target: ref("C") }, { k: "alias", id: id("Many"), name: "Many", target: list(ref("C")) },
    { k: "union", id: id("Tagged"), name: "Tagged", tagField: "k", variants: [{ tag: "p", record: id("Plain") }, { tag: "h", record: id("Holds") }] },
    { k: "union", id: id("Tame"), name: "Tame", tagField: "k", variants: [{ tag: "p", record: id("Plain") }] },
    { k: "typeofUnion", id: id("Mixed"), name: "Mixed", members: [{ k: "str" }, ref("C")] },
    { k: "enum", id: id("Mode"), name: "Mode", members: ["on"] },
  ]
  const types = typeTable(decls)
  // `C` is not there, and neither is an id that no declaration has.
  const plain = new Set<string>(["Plain", "Holds", "Tree", "Deep", "Maybe", "Tagged", "Tame", "Mixed"].map(id))
  const held = (value: unknown, type: TsirType) => unplainObjectIn(value, type, types, plain)
  const n = { n: 1 }

  it("is found in every place that a value has", () => {
    const at: readonly (readonly [string, unknown, TsirType])[] = [
      ["itself", n, ref("C")], ["an alias", n, ref("Named")], ["a record", { a: 1, c: n }, ref("Holds")], ["a list", [n], list(ref("C"))],
      ["the second of a list", [null, n], list(option(ref("C")))], ["an option", n, option(ref("C"))],
      ["a tuple", [1, n], { k: "tuple", elems: [NUM, ref("C")], readonly: true }], ["a set", new Set([n]), { k: "set", elem: ref("C") }],
      ["a key", new Map([[n, 1]]), { k: "map", key: ref("C"), value: NUM }], ["a value", new Map([[1, n]]), { k: "map", key: NUM, value: ref("C") }],
      ["a union with a tag", { k: "h", a: 1, c: n }, ref("Tagged")], ["a union by typeof", n, ref("Mixed")],
      ["a function that takes one, in a set", new Set([{}]), { k: "set", elem: { k: "fn", params: [ref("C")], result: NUM, throws: null } as TsirType }],
      ["a type of a library", { x: n }, { k: "lib", model: "lib:effect/Option#Option" as never, args: [ref("C")] }],
      ["below a record that holds itself", { next: null, all: new Set([n]) }, ref("Deep")],
      ["a set of such records", new Set([{}]), { k: "set", elem: ref("Deep") }],
    ]
    for (const [where, value, type] of at) expect(held(value, type), where).toBe("C")
    expect(held(n, ref("Unknown"))).toBe("t:a.ts#Unknown")
    // Said to be plain, and no declaration says what it holds.
    expect(unplainObjectIn(n, ref("Lost"), types, new Set([id("Lost")]))).toBe("t:a.ts#Lost")
  })

  it("is not found where the value has none, whatever its type can hold", () => {
    const none: readonly (readonly [string, unknown, TsirType])[] = [
      ["a number", 1, NUM], ["an empty list", [], list(ref("C"))], ["null", null, option(ref("C"))], ["left out", undefined, option(ref("C"))],
      ["an empty map", new Map(), { k: "map", key: NUM, value: ref("C") }], ["an empty set", new Set(), { k: "set", elem: ref("C") }], ["a text of a union", "x", ref("Mixed")],
      ["an empty list by its alias", [], ref("Many")], ["a record without its optional one", { c: null }, ref("Maybe")],
      ["a record with the same fields", n, ref("Plain")], ["a record that holds itself", { next: { next: null } }, ref("Tree")], ["a set of them", new Set([{}]), { k: "set", elem: ref("Tree") }],
      ["a union of records", { k: "p", n: 1 }, ref("Tame")], ["a set of texts", new Set(["on"]), { k: "set", elem: ref("Mode") }],
    ]
    for (const [where, value, type] of none) expect(held(value, type), where).toBeUndefined()
  })
})
