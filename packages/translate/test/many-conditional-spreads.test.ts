import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { ObjectSource, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { B, BOOL, COUNTER, NUM, REL as HAND, STR, TYPES, bumpCounter, C, cn, counterOf, e, fn, let_, lit, local, ret, strictEq, tid } from "./support/backward-module.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { moduleOf } from "./support/translate-one.ts"

const recorded = recordings(import.meta.url)

/** T-P6-274: an object literal with many conditional spreads has each of them once, where it had one literal for each way through them.
 * Each row runs a function of the fixture in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/many-conditional-spreads"
const REL = `${DIR}/input.ts`

type Row = readonly [fn: string, ...args: unknown[]]
const upTo = (n: number): readonly number[] => Array.from({ length: n + 1 }, (_, i) => i)
const BITS = [false, true]
const bits = (n: number): readonly boolean[] => [1, 2, 4, 8, 16, 32].map((i) => (n & i) !== 0)
const PARTS = [{}, { b: 20 }, { b: 21, d: 22 }]
const ROWS: readonly Row[] = [
  ...BITS.flatMap((p) => BITS.flatMap((q) => BITS.map((r): Row => ["pure40", 99, p, q, r]))),
  ...[...upTo(44), 60, 120, 840].map((n): Row => ["fallible40", n]),
  ...upTo(63).map((n): Row => ["forms", ...bits(n), PARTS[n % 3], PARTS[(n >> 2) % 3]]),
  ...PARTS.map((p): Row => ["forms", ...bits(32), p, {}]),
  ...upTo(7).flatMap((n) => PARTS.map((p): Row => ["overwritten", n, p])),
  ...upTo(7).flatMap((n): Row[] => [["tagged", n], ["taggedByOne", n], ["taggedInside", n], ["taggedBySpread", n, { _tag: "A", b: 7 }, { _tag: "A", c: "w" }], ["few", n]]),
  ...BITS.flatMap((p) => BITS.flatMap((q): Row[] => [["taggedByCast", "A", p, q], ["taggedLate", "A", p, q], ["claimedThenGiven", { a: 5 }, p, q], ...[-3, -2, -1, 0].flatMap((n) => PARTS.map((v): Row => ["inside", p, q, n, v]))])),
]

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule, names: LeanNames): string {
  if (type.k === "option") return v === undefined ? "none" : `(some ${term(v, type.some, mod, names)})`
  const decl = type.k === "ref" ? mod.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k === "record") {
    const fields = decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type, mod, names)}`)
    return `({ ${fields.join(", ")} } : ${names.ref(decl.id, "record")})`
  }
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "number") return `(TsLean.JsNum.int (${v}))`
  if (typeof v === "boolean") return String(v)
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const THROWS = Symbol("throws")
const answer = (f: (...args: unknown[]) => unknown, args: readonly unknown[]): unknown => {
  try {
    return f(...args)
  } catch {
    return THROWS
  }
}

/** The `#guard` that the function of `mod` answers `args` with `node`. */
function guard(mod: TsirModule, name: string, args: readonly unknown[], node: unknown): string {
  const names = leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT)
  const f = mod.functions.find((x) => x.name === name)!
  const errors = moduleText(mod).some((text) => new RegExp(`\\bdef ${name} \\{ε`).test(text)) ? "(ε := Empty) " : ""
  const run = `(${name} ${errors}${f.params.map((p, i) => term(args[i], p.type, mod, names)).join(" ")}).run`
  // A union has no equality: the variant is matched, and its record compared.
  const union = mod.types.find((t) => f.result.k === "ref" && t.id === f.result.decl)
  const ok = (): string => {
    if (union?.k !== "union") return `(.ok v) => v == ${term(node, f.result, mod, names)}`
    const tag = (node as Record<string, unknown>)[union.tagField]
    return `(.ok (${names.ref(union.id, "union")}.${String(tag)} v)) => v == ${term(node, { k: "ref", decl: union.variants.find((x) => x.tag === tag)!.record }, mod, names)}`
  }
  const arm = `| some ${node === THROWS ? "(.error _) => true" : ok()}`
  return `-- ${name}(${args.map((x) => JSON.stringify(x)).join(", ")}): ${node === THROWS ? "throws" : JSON.stringify(node)}\n#guard (match ${run} with ${arm} | _ => false)`
}

const probe = (mod: TsirModule, guards: readonly string[]): string => `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
const fixture = async (): Promise<TsirModule> => (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === REL)!
/** The text of one emitted function. */
const textOf = (mod: TsirModule, name: string): string => moduleText(mod).join("\n").split(/^(?=def )/m).find((part) => part.startsWith(`def ${name} `))!.split(/^(?=end |--|\/--)/m)[0]!

describe("an object literal with many conditional spreads (T-P6-274)", () => {
  it("every row agrees with Node in the real Lean compiler, and the other answer does not", { timeout: 900000 }, async () => {
    const mod = await fixture()
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: unknown[]) => unknown>
    const answers = ROWS.map(([name, ...args]) => answer(node[name]!, args))
    // The rows reach both: a branch taken that throws, and the many that are not.
    const thrown = ROWS.filter((row, i) => row[0] === "fallible40" && answers[i] === THROWS).length
    expect(thrown).toBeGreaterThan(5)
    expect(ROWS.filter((row) => row[0] === "fallible40").length - thrown).toBeGreaterThan(5)
    const outcome = await lean(probe(mod, ROWS.map(([name, ...args], i) => guard(mod, name, args, answers[i]))), { name: "ManyConditionals", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // A conditional that gives nothing names nothing.
    expect(outcome.output).not.toContain("`given")
    const control = await lean(probe(mod, [guard(mod, "taggedByCast", ["Z", true, true], THROWS), guard(mod, "taggedLate", ["Z", true, true], THROWS), guard(mod, "tagged", [3], { _tag: "A", b: 1 })]), { name: "ManyConditionalsControl", runTimeoutMs: 600000 })
    // The tag that is not the one its type says is an error; the last row is the control.
    expect(control.output.match(/did not evaluate to `true`/g)).toHaveLength(1)
  })

  it("a field that a record in a branch lacks is refused", async () => {
    const mod = (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === `${DIR}/refused.ts`)!
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted").map(([id, d]) => [id.split("#")[1], (d as { detail?: string }).detail])).toEqual([["claimed", expect.stringContaining("the field `.c` has no emission here: the value is a `Bare` where it is stored")]])
  })

  it("a value of a conditional is written once, and a literal with few of them has one for each way", async () => {
    const mod = await fixture()
    const pure = textOf(mod, "pure40")
    // What no test decides is no line of its own.
    expect(pure).not.toContain("←")
    for (let i = 0; i < 40; i += 4) expect(pure.split(`(TsLean.JsString.ofUtf16 "s${i + 1}")`), `s${i + 1}`).toHaveLength(2)
    expect(textOf(mod, "few").match(/\{ a := n, /g)).toHaveLength(8)
    expect(textOf(mod, "tagged").match(/\{ b := /g)).toHaveLength(1)
    // One option is no list, and a value without one is itself.
    expect(moduleText(mod).join("\n")).not.toContain("=> o) []")
    expect(textOf(mod, "tagged")).toContain("c := (_root_.Option.getD (if ")
  })
})

/* What the front end does not give today, or gives in no fixed number: TSIR by hand. */

const OPTS = { k: "ref", decl: tid("Opts") } as TsirType
const DECL = { k: "record", id: tid("Opts"), name: "Opts", exact: true, fields: [{ name: "a", type: NUM, optional: false }, { name: "b", type: NUM, optional: true }, { name: "c", type: STR, optional: true }] }
const props = (fields: Readonly<Record<string, TsirExpr>>): ObjectSource => ({ k: "props", fields: Object.entries(fields).map(([name, value]) => ({ name, value })) })
const taken = (test: TsirExpr, fields: Readonly<Record<string, TsirExpr>>): ObjectSource => ({ k: "when", test, then: [props(fields)], else: [] })
const merge = (...sources: readonly ObjectSource[]): TsirExpr => e("spreadMerge", OPTS, { sources })
const handMade = (...functions: readonly ReturnType<typeof fn>[]): TsirModule => moduleOf(HAND, { types: [...TYPES, DECL as never], functions: [fn("bump", C, NUM, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"] }), ...functions] })

describe("an object literal with many conditional spreads, by hand (T-P6-274)", () => {
  it.each([["pure", (i: number) => lit(i)], ["with lines", () => B("s")]] as const)("its text grows with the number of conditionals: values that are %s", (_, value) => {
    const size = (n: number): number => {
      const mod = handMade(fn("f", [["p", BOOL]], OPTS, [let_("s", COUNTER, counterOf(0)), ret(merge(props({ a: lit(0) }), ...upTo(n - 1).map((i) => taken(local("p", BOOL), { b: value(i) }))))]))
      return textOf(mod, "f").length
    }
    const [eight, sixteen, thirtyTwo] = [size(8), size(16), size(32)]
    // As much for each eight more.
    expect(sixteen - eight).toBeLessThan(1.1 * eight)
    expect(thirtyTwo - sixteen).toBeLessThan(2.2 * (sixteen - eight))
  })

  it.each([[8, 8], [9, 1]])("a literal with %i ways through its conditionals is written %i times", (ways, literals) => {
    const [p, q, r] = ["p", "q", "r"].map((x) => local(x, BOOL)) as [TsirExpr, TsirExpr, TsirExpr]
    // One conditional in a branch of another is three ways, whichever branch it is.
    const inner = [taken(q, { b: lit(1) })]
    const sources: readonly ObjectSource[] = ways === 9 ? [{ k: "when", test: p, then: inner, else: [] }, { k: "when", test: r, then: [], else: inner }] : [p, q, r].map((test) => taken(test, { b: lit(1) }))
    const text = textOf(handMade(fn("f", [["p", BOOL], ["q", BOOL], ["r", BOOL]], OPTS, [ret(merge(props({ a: lit(0) }), ...sources))])), "f")
    expect(text.match(/\{ a := /g)).toHaveLength(literals)
  })

  it("each `let` of a spread record holds the ones after it: no more than 32 of them, in branches too", () => {
    const sources = upTo(39).map((): ObjectSource => ({ k: "when", test: local("p", BOOL), then: [{ k: "spread", value: local("o", OPTS) }], else: [] }))
    const text = textOf(handMade(fn("f", [["p", BOOL], ["o", OPTS]], OPTS, [ret(merge(props({ a: lit(0) }), ...sources))])), "f")
    expect(text.match(/let spread_/g)).toHaveLength(32)
  })

  it("a conditional reads a local before a later source writes it", { timeout: 900000 }, async () => {
    const [p, q, r] = ["p", "q", "r"].map((x) => local(x, BOOL)) as [TsirExpr, TsirExpr, TsirExpr]
    const one = strictEq(cn("s"), lit(1))
    const bump: Readonly<Record<string, TsirExpr>> = { b: B("s") }
    const nested: ObjectSource = { k: "when", test: q, then: [taken(r, bump)], else: [] }
    const start = [props({ a: lit(0) }), taken(p, bump), taken(one, { c: lit("one") })]
    const order = (name: string, ...sources: readonly ObjectSource[]) => fn(name, [["p", BOOL], ["q", BOOL], ["r", BOOL]], OPTS, [let_("s", COUNTER, counterOf(0)), ret(merge(...start, ...sources))])
    // What writes last is a branch, a conditional in a branch, and a source that is no conditional.
    const mod = handMade(order("branch", nested, taken(one, { a: lit(7) }), taken(p, bump)), order("inner", taken(q, { c: lit("q") }), taken(one, { a: lit(7) }), nested), order("plain", taken(q, { a: lit(8) }), taken(one, { a: lit(7) }), props(bump)))
    type Counted = { n: number }
    const bumped = (x: Counted): { b: number } => ({ b: (x.n = x.n + 1) })
    const inNode: Readonly<Record<string, (a: boolean, b: boolean, c: boolean) => unknown>> = {
      branch: (a: boolean, b: boolean, c: boolean, s: Counted = { n: 0 }) => ({ a: 0, ...(a ? bumped(s) : {}), ...(s.n === 1 ? { c: "one" } : {}), ...(b ? { ...(c ? bumped(s) : {}) } : {}), ...(s.n === 1 ? { a: 7 } : {}), ...(a ? bumped(s) : {}) }),
      inner: (a: boolean, b: boolean, c: boolean, s: Counted = { n: 0 }) => ({ a: 0, ...(a ? bumped(s) : {}), ...(s.n === 1 ? { c: "one" } : {}), ...(b ? { c: "q" } : {}), ...(s.n === 1 ? { a: 7 } : {}), ...(b ? { ...(c ? bumped(s) : {}) } : {}) }),
      plain: (a: boolean, b: boolean, _: boolean, s: Counted = { n: 0 }) => ({ a: 0, ...(a ? bumped(s) : {}), ...(s.n === 1 ? { c: "one" } : {}), ...(b ? { a: 8 } : {}), ...(s.n === 1 ? { a: 7 } : {}), ...bumped(s) }),
    }
    const rows = Object.keys(inNode).flatMap((name) => BITS.flatMap((a) => BITS.flatMap((b) => BITS.map((c) => guard(mod, name, [a, b, c], inNode[name]!(a, b, c))))))
    const outcome = await lean(probe(mod, rows), { name: "ConditionalOrder" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})
