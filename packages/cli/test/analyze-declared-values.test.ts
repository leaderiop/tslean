import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { generateCases } from "@ts-lean/drt"
import { valuePlaceKey, type DeclaredLeaf } from "@ts-lean/tsir"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { removeScratch, runCli, tempDir } from "./support/verify-run.ts"

/* T-P6-678: `analyze` says REFUTED only with values that a caller can pass. The TSIR says `num` for `1 | 2` and `str` for a template type, and a
 * `requires` above a constructor is in no TSIR. */

const PROJECT = join(import.meta.dirname, "fixtures/analyze-declared-values/tsconfig.json")
removeScratch()
const recorded = recordings(import.meta.url)

interface Row {
  readonly module: string
  readonly fn: string
  readonly query?: string
  readonly verdict: string
  readonly reason?: string
  readonly input?: unknown
  readonly made?: readonly { readonly call?: string }[]
}

let kept: { readonly rows: readonly Row[]; readonly stdout: string } | undefined
const analyzed = () => {
  if (kept !== undefined) return kept
  const out = join(tempDir("tsl-declared-values-"), "a.json")
  const run = runCli(["analyze", "--project", PROJECT, "--lean-replay", "off", "--out", out])
  expect(run.code, `${run.stdout}${run.stderr}`).toBe(0)
  return (kept = { rows: (JSON.parse(readFileSync(out, "utf8")) as { readonly functions: readonly Row[] }).functions, stdout: run.stdout })
}
const rowsOf = (module: string): readonly Row[] => analyzed().rows.filter((r) => r.module === `src/${module}.ts`)
const row = (module: string, fn: string, query: string): Row => rowsOf(module).find((r) => r.fn === fn && r.query === query)!
const int = (n: number) => ({ int: String(n) })
const rec = (fields: Readonly<Record<string, unknown>>) => ({ rec: Object.entries(fields) })

describe("the values of a counterexample (T-P6-678)", { timeout: 300_000 }, () => {
  it("a claim that holds for every value of the declared type is not REFUTED, wherever the type stands", () => {
    const names = ["parameter", "named", "optional", "field", "element", "argument", "template", "long", "made", "madeOf", "madeText", "chosen"]
    expect(new Set(rowsOf("right").filter((r) => names.includes(r.fn)).map((r) => r.fn))).toEqual(new Set(names))
    expect(rowsOf("right").filter((r) => r.verdict === "REFUTED")).toEqual([])
    for (const fn of ["parameter", "named", "field", "element", "argument", "template"]) expect(row("right", fn, "spec"), fn).toMatchObject({ verdict: "BOUNDED" })
    // The bound on the length of a text covers the shortest one of the type: with less, the claim would hold of no text at all.
    expect(row("right", "long", "spec")).toMatchObject({ verdict: "BOUNDED" })
  })

  it("a claim that a value of the declared type breaks is REFUTED with one", () => {
    const inputs: Readonly<Record<string, unknown>> = {
      parameter: { n: int(1) }, named: { n: expect.toSatisfy((n) => n.int === "1" || n.int === "2") }, field: { item: rec({ size: int(1), name: "" }) }, element: { list: { arr: expect.arrayContaining([int(1)]) } }, argument: { box: rec({ held: int(8) }) },
      template: { s: "x" }, numbered: { s: expect.stringMatching(/^v\d$/) }, long: { s: "a text of sixteen" }, made: { y: rec({ n: int(1), kept: int(7) }) }, madeText: { y: rec({ s: "x", kept: int(7) }) }, sized: { y: rec({ n: int(30), kept: "" }) },
    }
    for (const [fn, input] of Object.entries(inputs)) expect(row("wrong", fn, "spec"), fn).toMatchObject({ verdict: "REFUTED", input })
    expect(row("wrong", "made", "spec").made).toMatchObject([{ call: "new Made(1)" }])
    expect(row("wrong", "madeText", "spec").made).toMatchObject([{ call: 'new Text("x")' }])
    expect(row("wrong", "sized", "spec").made).toMatchObject([{ call: "new Sized(3)" }])
  })

  it("an instance of a generic function has the values that any of its calls can pass, in every order of the calls", () => {
    for (const fn of ["big__num", "last__num"]) expect(row("wrong", fn, "no-fail"), fn).toMatchObject({ verdict: "REFUTED" })
    expect(row("right", "each__num", "no-fail")).toMatchObject({ verdict: "BOUNDED" })
  })

  it("where nobody can say which values a caller can pass, the row is unconfirmed and says so", () => {
    const reasons: Readonly<Record<string, string>> = {
      capitals: "whether a caller can pass it is not known: ts-lean does not know which values its type has", narrow: "the TSIR has one type for several here", wide: "the TSIR has one type for several here",
    }
    for (const [fn, reason] of Object.entries(reasons)) expect(row("unread", fn, "spec"), fn).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining(reason) })
    // No argument of the constructor is known to be of its type, so none is tried.
    expect(row("unread", "capital", "spec")).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining("`Capital`") })
  })

  it("no call breaks a `requires` that was not read, also inside another call, and the row names the member that was not called", () => {
    for (const [fn, member] of [["low", "Low.constructor"], ["pair", "Low.constructor"], ["of", "Of.of"]] as const) for (const query of ["spec", "no-fail"]) {
      expect(row("unread", fn, query), fn).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining(`\`${member}\` was not called, since ts-lean did not read its \`//@ requires\``) })
    }
    expect(row("unread", "next", "no-fail")).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining("`next` has a `//@ requires` that ts-lean did not read") })
    for (const [fn, member] of [["whole", "Whole.constructor"], ["behind", "Behind.constructor"]] as const) expect(row("unread", fn, "spec"), fn).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining(`\`${member}\` was not called, since`) })
    for (const fn of ["after", "block", "signed"]) for (const query of ["spec", "no-fail"]) expect(row("unread", fn, query), `${fn} ${query}`).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining(`\`${fn}\` has a \`//@ requires\` that ts-lean did not read`) })
    // An `ensures` alone allows every input.
    const promised = row("unread", "promised", "spec")
    expect(promised.verdict).toBe("REFUTED")
    // Whichever value the solver takes, it breaks `__result >= 1`.
    const given = /^new Promised\((.+)\)$/.exec(promised.made![0]!.call!)?.[1]
    expect(given).toBeDefined()
    expect(Number(given) >= 1, given).toBe(false)
    expect(analyzed().stdout).toContain("To compare them, repair the annotation that is named below")
  })

  it("an object is made only by a call that the contract of the constructor or the static method allows (T-P6-681)", () => {
    for (const fn of ["low", "of", "pair"]) expect(row("contracts", fn, "spec"), fn).toMatchObject({ verdict: "unconfirmed" })
    expect(row("contracts", "never", "spec")).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining("`Never.constructor` was not called, since its `//@ requires` allows none of the arguments that ts-lean tried") })
    for (const [fn, call] of [["lowWrong", /^new Low\((.*)\)$/], ["ofWrong", /^Of\.of\((.*)\)$/]] as const) {
      const { verdict, made } = row("contracts", fn, "spec")
      expect(verdict, fn).toBe("REFUTED")
      expect(Number(call.exec(made![0]!.call!)?.[1]), fn).toBeGreaterThan(5)
    }
    // The bound itself is tried, where the value of the model is no allowed one: `farWrong` is broken by an `n` of -100 or less, or NaN, and the constructor
    // takes none of these. Only 100 is allowed and gives such an object, whatever the solver answers.
    expect(row("contracts", "farWrong", "spec")).toMatchObject({ verdict: "REFUTED", made: [{ call: "new Far(100)" }] })
    expect(row("contracts", "Of.twice", "spec")).toMatchObject({ verdict: "REFUTED", input: { self: int(0) } })
  })

  it("a contract that nobody reads leaves the function that it can be meant for without a counterexample, wherever it stands (T-P6-681)", () => {
    for (const [file, fns] of [["places", ["inner", "constBelow", "constInArrow"]], ["anywhere", ["amount", "other"]]] as const) for (const fn of fns) {
      expect(row(file, fn, "no-fail"), fn).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining(`\`${fn}\` has a \`//@ requires\` that ts-lean did not read`) })
    }
    // Each of those contracts is shown to be of another function.
    expect(row("places", "free", "no-fail")).toMatchObject({ verdict: "REFUTED" })
  })

  it("a `requires` in the words of a comment leaves its function without a counterexample too, and the report names it (T-P6-697)", () => {
    const comment = (text: string, line: number) => `has a comment \`@requires ${text}\` on line ${String(line)} that ts-lean did not read, so which inputs it allows is not known`
    for (const [fn, text, line] of [["documented", "n >= 1", 4], ["remarked", "n >= 1", 7], ["prose", "a positive number", 10], ["below", "n >= 1", 13], ["beside", "n >= 1", 17], ["another", "n >= 15", 20]] as const) {
      expect(row("said", fn, "no-fail"), fn).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining(`\`${fn}\` ${comment(text, line)}`) })
    }
    expect(row("said", "levelOf", "spec")).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining("`Level.constructor` was not called, since ts-lean did not read its comment `@requires at >= 1` on line 36") })
    expect(row("said", "madeOf", "spec")).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining("`Made.of` was not called, since it can run `Made.checked`, whose comment `@requires at >= 1` on line 39 such a call can break") })
    // A promise and the name of a module forbid no input.
    for (const fn of ["promised", "moduleNamed"]) expect(row("said", fn, "no-fail"), fn).toMatchObject({ verdict: "REFUTED" })
    // Prose above an annotation that is read forbids no more than that.
    expect(row("said", "settled", "spec")).toMatchObject({ verdict: "REFUTED" })
    expect(analyzed().stdout.split("\n").filter((line) => /src\/(?:said|declared)\./.test(line) && line.startsWith("spec annotation: ")).map((line) => line.split(" ").slice(2, 4).join(" "))).toEqual([
      "src/declared.d.ts:3:1 TSL-E261", "src/said.ts:4:5 TSL-E264", "src/said.ts:7:4 TSL-E264", "src/said.ts:10:5 TSL-E264", "src/said.ts:13:4 TSL-E264", "src/said.ts:17:30 TSL-E264", "src/said.ts:20:5 TSL-E264", "src/said.ts:29:5 TSL-E264", "src/said.ts:36:7 TSL-E264", "src/said.ts:39:7 TSL-E264",
    ])
  })

  it("no object is made by a call that can break a contract inside it (T-P6-681)", () => {
    for (const [fn, maker, runs] of [["viaBroken", "Broken.of", "Broken.constructor"], ["viaHidden", "Hidden.of", "Hidden.checked"], ["viaUnsure", "Unsure.of", "Unsure.constructor"], ["viaAround", "Hidden.of", "Hidden.checked"]] as const) {
      expect(row("inside", fn, "spec"), fn).toMatchObject({ verdict: "unconfirmed", reason: expect.stringContaining(`\`${maker}\` was not called, since it can run \`${runs}\`, whose \`//@ requires\` such a call can break`) })
    }
    expect(row("inside", "viaOpen", "spec")).toMatchObject({ verdict: "REFUTED", made: [{ call: expect.stringMatching(/^Open\.of\(/) }] })
  })

  it("the comparison with Node draws them too, for a function and for a member with the arguments of the constructor", async () => {
    const { program } = await recorded(PROJECT, { root: dirname(PROJECT) })
    // As the front end gives them (packages/front/test/declared-values.test.ts).
    const place = (owner: string, param: number, ...values: number[]): [string, DeclaredLeaf] => [valuePlaceKey({ owner: `v:src/right.ts#${owner}`, path: [param] }), { k: "values", values }]
    const declaredValues = new Map([place("parameter", 0, 1, 2), place("Gauge.constructor", 0, 1, 2), place("Gauge.scaled", 1, 3, 4)])
    const drawn = (view: Parameters<typeof corpusFunctions>[2], key: string): readonly ReadonlySet<unknown>[] => {
      const { functions, codec } = corpusFunctions(program.modules, dirname(PROJECT), view)
      const fn = functions.find((f) => f.key === key)!
      const cases = generateCases(fn, 1, 100, codec, undefined).map((c) => c.args.map((arg, i) => codec.decode(arg, fn.params[i]!)))
      return fn.params.map((_, i) => new Set(cases.map((args) => args[i])))
    }
    const declared = { effects: "run", declared: declaredValues } as const
    expect(drawn(declared, "v:src/right.ts#parameter")).toEqual([new Set([1, 2])])
    expect(drawn(declared, "v:src/right.ts#Gauge.scaled")).toEqual([new Set([1, 2]), new Set([3, 4])])
    expect(drawn({ effects: "run" }, "v:src/right.ts#parameter")[0]!.size).toBeGreaterThan(10)
  })
})
