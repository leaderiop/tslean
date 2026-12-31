import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { programTypeTable, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { objectsIn } from "../src/plain-objects.ts"
import { choicesOf, MOST_CALLS, sourceOf } from "../src/class-objects.ts"
import { openReplayTarget, type ReplayTargetOptions } from "../src/replay-target.ts"
import { removeScratch, runCli, tempDir } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-647: a counterexample gives an object of a class by its fields, and only the constructor of the class says whether there is one with these fields.
 * So an input that holds one confirms nothing, unless a call gives it (T-P6-648). */

const PROJECT = join(import.meta.dirname, "fixtures/analyze-class-objects/tsconfig.json")
const recorded = recordings(import.meta.url)
removeScratch()

interface Row {
  readonly module: string
  readonly fn: string
  readonly query?: string
  readonly verdict: string
  readonly reason?: string
  readonly input?: Readonly<Record<string, unknown>>
  readonly made?: readonly { readonly at: string; readonly call?: string; readonly literal?: string; readonly from?: Readonly<Record<string, string>> }[]
  readonly result?: { readonly actual?: unknown }
  readonly lean?: unknown
}

const once = <T>(make: () => T): (() => T) => {
  let made: { readonly value: T } | undefined
  return () => (made ??= { value: make() }).value
}

describe("a counterexample with an object of a class (T-P6-647)", { timeout: 300_000 }, () => {
  const analyzed = once((): { readonly functions: readonly Row[]; readonly stdout: string } => {
    const out = join(tempDir("tsl-class-objects-"), "a.json")
    const run = runCli(["analyze", "--project", PROJECT, "--lean-replay", "off", "--out", out])
    expect(run.code, `${run.stdout}${run.stderr}`).toBe(0)
    return { ...(JSON.parse(readFileSync(out, "utf8")) as { readonly functions: readonly Row[] }), stdout: run.stdout }
  })
  const row = (module: string, fn: string, query: string): Row => analyzed().functions.find((r) => r.module === `src/${module}.ts` && r.fn === fn && r.query === query)!

  // A value of the report as JavaScript has it. The rows here have numbers, texts, lists and records.
  const valueOf = (shown: unknown): unknown => {
    if (shown === "NaN") return Number.NaN
    if (shown === "+Inf" || shown === "-Inf") return shown === "+Inf" ? Infinity : -Infinity
    if (shown === null || typeof shown !== "object") return shown
    const { rec, arr, int, frac, negZero } = shown as { readonly frac?: string; readonly rec?: readonly (readonly [string, unknown])[]; readonly arr?: readonly unknown[]; readonly int?: string; readonly negZero?: true }
    if (rec !== undefined) return Object.fromEntries(rec.map(([key, item]) => [key, valueOf(item)]))
    if (arr !== undefined) return arr.map(valueOf)
    if (int !== undefined) return Number(int)
    if (frac !== undefined) return Number(frac)
    if (negZero !== undefined) return -0
    throw new Error(`no value of this test: ${JSON.stringify(shown)}`)
  }
  const plainOf = (value: unknown): unknown => (Array.isArray(value) ? value.map(plainOf) : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plainOf(item)])) : value)

  /** Runs the printed calls again, puts what they make into the printed input, and calls the function. */
  async function again({ module, fn, input, made }: Row): Promise<{ readonly made: readonly (readonly [string, unknown, unknown])[]; readonly result: unknown }> {
    const load = async (path: string) => (await import(pathToFileURL(join(dirname(PROJECT), path)).href)) as Readonly<Record<string, unknown>>
    const scope = Object.fromEntries(Object.entries(input!).map(([name, value]) => [name, valueOf(value)]))
    const seen: [string, unknown, unknown][] = []
    for (const { at, call, from = {} } of made ?? []) {
      if (call === undefined) continue
      const names = Object.keys(from)
      const classes = await Promise.all(names.map(async (name) => (await load(from[name]!))[name]))
      const object: unknown = new Function(...names, `return ${call}`)(...classes)
      const [first, ...path] = at.split(/[.[\]]+/).filter((key) => key !== "")
      const holder = path.slice(0, -1).reduce<Record<string, unknown>>((value, key) => value[key] as Record<string, unknown>, path.length === 0 ? scope : (scope[first!] as Record<string, unknown>))
      const key = path.at(-1) ?? first!
      seen.push([at, plainOf(object), holder[key]])
      holder[key] = object
    }
    return { made: seen, result: ((await load(module))[fn] as (...args: readonly unknown[]) => unknown)(...Object.values(scope)) }
  }

  it("is REFUTED with the call that makes the object, wherever it stands; the printed call gives the object, and the function the printed result (T-P6-648)", async () => {
    const calls: Readonly<Record<string, readonly [string, RegExp]>> = {
      "input atLeast": ["y", /^new V\(/], "input closed": ["y", /^Closed\.of\(/], "input inRecord": ["r.v", /^new V\(/], "input inList": ["r[0]", /^new V\(/],
      "opaque low": ["y", /^new Low\(/], "opaque opened": ["y", /^Opened\.of\(/], "opaque pair": ["y", /^new Pair\(new Low\(.*\), new Low\(.*\)\)$/], "opaque lowInRecord": ["r.v", /^new Low\(/],
      "opaque lowInList": ["r[0]", /^new Low\(/], "opaque named": ["y", /^new Named\(\{ amount: .*, label: ".*" \}, .*\)$/],
      "opaque fromNull": ["y", /^new FromNull\(null\)$/], "opaque fromNothing": ["y", /^new FromNothing\(undefined\)$/],
    }
    for (const [name, [at, call]] of Object.entries(calls)) {
      const [module, fn] = name.split(" ") as [string, string]
      const found = row(module, fn, "spec")
      expect(found, name).toMatchObject({ verdict: "REFUTED", made: [{ at, call: expect.stringMatching(call) }] })
      const { made, result } = await again(found)
      for (const [, object, printed] of made) expect(object, name).toEqual(printed)
      expect(result, name).toEqual(valueOf(found.result!.actual))
      expect(analyzed().stdout).toContain(`  ${at} = ${found.made![0]!.call}`)
    }
  })

  it("is not confirmed where only the class itself can make the object, or no call gives it", () => {
    const tried = { high: ["High", / \(none of the [1-9]\d* calls that were tried gives it\)/], shut: ["Shut", / \(none of the [1-9]\d* calls that were tried gives it\)/], shape: ["Shape", /(?! \(none of the)/] } as const
    for (const [fn, [name, calls]] of Object.entries(tried)) {
      const found = row("opaque", fn, "spec")
      expect(found, fn).toMatchObject({ verdict: "unconfirmed", reason: expect.stringMatching(new RegExp(`^not replayed: the parameter \`y\` holds an object of the type \`${name}\` by its fields, and whether the program can make one is not known${calls.source}`)), lean: { k: "skipped", reason: "disabled" } })
      expect(found.made).toBeUndefined()
    }
    expect(analyzed().stdout).not.toContain("encoder bug")
  })

  it("no call is made that TypeScript does not allow: `undefined` where the parameter takes `null` only", () => {
    const found = row("opaque", "nullOnly", "spec")
    expect(found).toMatchObject({ verdict: "unconfirmed" })
    expect(found.made?.[0]?.call).not.toBe("new NullOnly(undefined)")
  })

  it("is an object literal where the class has public properties only and no call gives the object, and the report says so", async () => {
    for (const [fn, type] of [["fixed", "Fixed"], ["derived", "Derived"]] as const) {
      const found = row("input", fn, "spec")
      expect(found, fn).toMatchObject({ verdict: "REFUTED", made: [{ at: "y", literal: type }] })
      expect((await again(found)).result).toEqual(valueOf(found.result!.actual))
      expect(analyzed().stdout).toContain(`y is an object literal, no object that the constructor of ${type} made`)
    }
  })

  it("has nothing to say where the input has no such object", () => {
    for (const fn of ["mirror", "plain"]) for (const query of ["spec", "no-fail"]) {
      expect(row("input", fn, query), `${fn} ${query}`).toMatchObject({ verdict: "REFUTED" })
      expect(row("input", fn, query).made).toBeUndefined()
    }
    expect(row("input", "empty", "spec")).toMatchObject({ verdict: "REFUTED", input: { r: { arr: [] } } })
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
    // `alias` and `expr` have one id in the TSIR, and no object of the one class is one of the other.
    expect(functions.some((r) => r.made !== undefined)).toBe(false)
  })

  /** The target of the fixture, for a call of `fn` of `src/<name>.ts`. */
  async function targetOf(options: Partial<ReplayTargetOptions> = {}) {
    const { program } = await recorded(PROJECT, { root: dirname(PROJECT) })
    // The object types without a name in the program, such as the members of a union, are plain.
    const plainTypes = new Set(program.modules.flatMap((m) => m.types).filter((t) => t.name.startsWith("Record")).map((t) => t.id))
    const target = openReplayTarget({ timeoutMs: 30_000, plainTypes, modules: program.modules, codec: valueCodec(programTypeTable(program.modules)), ...options })
    const replay = (name: string, fnName: string, args: readonly unknown[]) => {
      const module = program.modules.find((m) => m.path === `src/${name}.ts`)!
      return target.replay({ module, fn: module.functions.find((f) => f.name === fnName)!, modulePath: join(dirname(PROJECT), module.path), args })
    }
    return { replay, close: () => target.close() }
  }
  const ALL = new Map([["src/money.ts", new Set(["Money.constructor"])], ["src/input.ts", new Set(["V.constructor", "Closed.of"])], ["src/opaque.ts", new Set(["Low.constructor", "High.constructor", "Pair.constructor", "Wide.constructor", "Wider.constructor", "Shut.of"])]])

  it("neither side runs where nothing says who makes it, and the second parameter is looked at too", async () => {
    const { replay, close } = await targetOf({ oracle: () => { throw new Error("asked") } })
    try {
      const reason = "the parameter `y` holds an object of the type `V` by its fields, and whether the program can make one is not known"
      expect(await replay("input", "param", [1, { n: 0 }])).toEqual({ ts: { k: "unmade", reason }, lean: { k: "skipped", reason: `not replayed: ${reason}` }, request: null, faults: [] })
    } finally {
      close()
    }
  })

  it("a class of another module, an option and a union; the nearest object says that it stands in for the one of the model (T-P6-648)", async () => {
    const { replay, close } = await targetOf({ callableMembers: ALL, classTypes: new Set(["src/money.ts#Money", "src/input.ts#V", "src/opaque.ts#Low", "src/opaque.ts#Pair", "src/opaque.ts#Wide", "src/opaque.ts#Wider"].map((id) => `t:${id}`)) })
    try {
      expect(await replay("input", "imported", [{ n: 3 }])).toMatchObject({ ts: { k: "returned", value: 3 }, made: [{ at: "y", call: "new Money(3)", from: { Money: "src/money.ts" } }] })
      expect((await replay("input", "imported", [{ n: 3 }])).near).toBeUndefined()
      expect(await replay("input", "inOption", [{ n: 3 }])).toMatchObject({ ts: { value: 3 }, made: [{ at: "y", call: "new V(3)" }] })
      expect(await replay("input", "inOption", [undefined])).toMatchObject({ ts: { value: 1 } })
      const inUnion = await replay("opaque", "lowInUnion", [{ k: "a", v: { n: 3, kept: 0 } }])
      expect(inUnion).toMatchObject({ ts: { value: 3 }, made: [{ at: "y.v", call: "new Low(3)" }], near: { args: [{ k: "a", v: { n: 3, kept: 7 } }], reason: expect.stringContaining("(none of the 3 calls that were tried gives it)") } })
      const both = await replay("opaque", "pair", [{ left: { n: 1, kept: 7 }, right: { n: 2, kept: 7 }, kept: 7 }])
      expect(both).toMatchObject({ ts: { value: 2 }, made: [{ at: "y", call: "new Pair(new Low(1), new Low(2))", from: { Low: "src/opaque.ts", Pair: "src/opaque.ts" } }] })
      expect(both.near).toBeUndefined()
      // The field with the name of the parameter is tried first: not every choice of five arguments is.
      const wide = await replay("opaque", "wide", [{ a: 11, b: 12, c: 13, d: 14, e: 15, kept: 7 }])
      expect(wide).toMatchObject({ ts: { value: 125 }, made: [{ at: "y", call: "new Wide(11, 12, 13, 14, 15)" }] })
      expect(wide.near).toBeUndefined()
      // A field can hold what the parameter of its name does not: `null`, or nothing.
      const wider = await replay("opaque", "wider", [{ a: null, b: undefined, kept: 7 }])
      expect(wider).toMatchObject({ ts: { value: 1 }, made: [{ at: "y", call: "new Wider(7, 7)" }], near: { args: [{ a: 7, b: 7, kept: 7 }] } })
    } finally {
      close()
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
      // It writes a `V` by its field. Lean has one type for all with that field, and a statement has no source to say which one is meant (T-P6-458).
      ["ClassProofs.atLeast_is_low", "PROVEN", ["t:src/input.ts#Closed", "t:src/input.ts#Plain", "t:src/input.ts#V", "v:src/input.ts#atLeast"]],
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
  const nameIn = (value: unknown, type: TsirType, known: ReadonlySet<string>) => {
    const { objects: [first], unknown } = objectsIn(value, type, types, known)
    return unknown ?? (first === undefined ? undefined : types.decl(first.decl)?.name)
  }
  const held = (value: unknown, type: TsirType) => nameIn(value, type, plain)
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
    expect(nameIn(n, ref("Lost"), new Set([id("Lost")]))).toBe("t:a.ts#Lost")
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

describe("the calls that are tried (T-P6-648)", () => {
  it("each choice of a value per parameter, the likely ones first, and a bounded number of them", () => {
    expect(choicesOf([[1, 2], ["a", "b"]])).toEqual([[1, "a"], [1, "b"], [2, "a"], [2, "b"]])
    expect(choicesOf([[1, 2, 3], ["a", "b"]]).slice(0, 4)).toEqual([[1, "a"], [1, "b"], [2, "a"], [2, "b"]])
    expect(choicesOf([])).toEqual([[]])
    expect(choicesOf([[1], []])).toEqual([])
    const many = Array.from({ length: 300 }, (_, i) => i)
    expect(choicesOf([many])).toHaveLength(MOST_CALLS)
    for (const count of [2, 3, 5, 9, 20]) expect(choicesOf(Array.from({ length: count }, () => many)).length).toBeLessThanOrEqual(MOST_CALLS)
  })

  it("a value is printed as JavaScript that makes it", () => {
    const values: readonly unknown[] = [-0, 0, Number.NaN, -Infinity, 12n, "a\n\"", null, undefined, true, [], [1, [2]], {}, { a: 1, "b c": "x" }, JSON.parse('{ "__proto__": 1 }'), new Map([["k", { v: -0 }]]), new Set([1])]
    for (const value of values) expect(new Function(`return ${sourceOf(value)}`)()).toStrictEqual(value)
    expect(sourceOf({ a: [1, { b: 2 }] }, new Map([[JSON.stringify(["a", 1]), "new B(2)"]]))).toBe("{ a: [1, new B(2)] }")
  })
})
