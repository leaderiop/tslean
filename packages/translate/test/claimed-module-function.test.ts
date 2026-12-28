import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../src/translation.ts"
import { holdsVoid } from "../src/void-values.ts"
import { HEADER, REPO, lean, provedNames } from "./support/lean-probe.ts"
import { expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-262: what a function of the module is, and what it gives, is of the type its own declaration says. A type predicate may claim
 * another one of it, and so may the type of the constant it initialises: the value is taken to that type where it is read or called, by
 * a check of what is claimed (`expr/claims.ts#claimedResult`), by a conversion of what the constant only says less of (`expr/claims.ts#widening`), or
 * it is refused. Each module is elaborated by the real compiler, and its values are those of Node. */

const DIR = "packages/translate/test/fixtures/claimed-module-function"
const INPUT = `${DIR}/input.ts`
const OTHER = `${DIR}/other.ts`
const REFUSED = `${DIR}/refused.ts`
const VOIDS = `${DIR}/void.ts`

const fixture = async (...paths: readonly string[]): Promise<readonly TsirModule[]> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted").map((o) => o.decl)).toEqual([])
  return program.modules.filter((m) => paths.includes(m.path))
}

/** The modules as emitted, without their imports, after the externals they call, the imported one first. */
const textOf = (modules: readonly TsirModule[], translation: Translation): string => {
  expect(translation.projectRefusals).toEqual([])
  const own = [...modules].sort((a, b) => Number(b.path === OTHER) - Number(a.path === OTHER)).map((m) => translation.files[translation.modules.get(m.path)!.file]!)
  return [HEADER(modules), ...[translation.files["TsLeanCorpus/External.lean"] ?? "", ...own].map((text) => text.split("\n").filter((l) => !l.startsWith("import ")).join("\n"))].join("\n")
}

const refusalsOf = (translation: Translation, path: string): ReadonlyMap<string, DeclarationOutcome> =>
  new Map([...translation.declarations].filter(([id, d]) => id.startsWith(`v:${path}#`) && d.status !== "emitted").map(([id, d]) => [id.split("#")[1]!, d]))

const guard = (name: string, n: number, expected: number | "model failure"): string => {
  const arm = expected === "model failure" ? "some (.error (.model .unsupported)) => true" : `some (.ok v) => v == ${numberTerm(expected)}`
  return `#guard (match (${name} ${numberTerm(n)} : TsLean.JsResult TsLean.TslValue _).run with | ${arm} | _ => false)`
}

it("a value holds a `void` through every name of its type", () => {
  const span = { file: "a.ts", start: 0, end: 0, line: 1, column: 1 }
  const alias = (id: string, target: TsirType): TsirTypeDecl => ({ id, name: id, exported: false, span, k: "alias", target }) as unknown as TsirTypeDecl
  const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
  const decls = new Map([alias("Voids", list({ k: "void" })), alias("Nums", list({ k: "num" }))].map((d) => [d.id, d]))
  const ref = (decl: string): TsirType => ({ k: "ref", decl }) as unknown as TsirType
  expect([ref("Voids"), list(ref("Voids")), ref("Nums"), list(ref("Nums"))].map((t) => holdsVoid(t, decls))).toEqual([true, true, false, false])
})

describe("a function of the module, read or called at another type than it is declared with (T-P6-262)", () => {
  it("gives Node's value, and a false claim is a model failure, in the real Lean compiler", { timeout: 900000 }, async () => {
    const modules = await fixture(INPUT, OTHER)
    const node = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, number | ((n: number) => number)>
    const translation = translate(modules)
    expect([...translation.declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const functions = Object.entries(node).filter(([name, v]) => typeof v === "function" && !name.startsWith("constant")) as [string, (n: number) => number][]
    expect([functions.length, functions.filter(([name]) => name.startsWith("lied")).length]).toEqual([68, 23])
    const guards = functions.flatMap(([name, f]) => [1, 2, 3].map((n) => guard(name, n, name.startsWith("lied") && n === 1 ? "model failure" : f(n))))
    const constants = Object.entries(node).filter(([, v]) => typeof v === "number").map(([name, v]) => `#guard ${name} == ${numberTerm(v)}`)
    expect(constants).toHaveLength(4)
    const text = [textOf(modules, translation), `open ${namespacePrefix(INPUT, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...text, ...guards, ...constants].join("\n"), { name: "ClaimedModuleFunction", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: a guard of another value fails.
    const rejected = await lean([...text, guard("called", 1, 0)].join("\n"), { name: "ClaimedModuleFunctionControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused where the model has no value for what the type says, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const modules = await fixture(REFUSED)
    const translation = translate(modules)
    const refused = refusalsOf(translation, REFUSED)
    const [VOID, FIELD, USE] = [["TSL-E500", "a value of type `void` is read"], ["TSL-E500", "and that record declares no `"], ["TSL-E500", "it reads its parameters, and gives its result, at the types it declares"]] as const
    const reasons: Readonly<Record<string, readonly [string, string]>> = {
      voidNamed: VOID,
      fieldRead: FIELD, fieldPassed: FIELD, functionPassed: FIELD, claimedField: FIELD, variantField: FIELD, parameterField: USE,
      claimedPassed: USE, claimedNamed: USE,
      // The reference run of a constant judges the result as the emission checks it.
      liedConstant: ["TSL-E502", "calling `numOf` at 46:56 (a result of a type it does not have)"],
      claimedParameter: ["TSL-E512", "undef → num has no conversion"],
    }
    expect([...refused.keys()].sort()).toEqual(Object.keys(reasons).sort())
    for (const [name, d] of refused) expect(d, name).toMatchObject({ code: reasons[name]![0], detail: expect.stringContaining(reasons[name]![1]) })
    expect([...translation.declarations.keys()].filter((id) => id.includes("#kept"))).toHaveLength(9)
    const outcome = await lean(textOf(modules, translation), { name: "ClaimedModuleFunctionRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a `void` may be any value: it is dropped or held, and a function that reads one is refused, unless it is known to be `undefined`", { timeout: 900000 }, async () => {
    const modules = await fixture(OTHER, VOIDS)
    const translation = translate(modules)
    const refused = refusalsOf(translation, VOIDS)
    const { functions, constants } = modules.find((m) => m.path === VOIDS)!
    const names = [...functions, ...constants].map((d) => d.name).filter((name) => /^(read|kept)/.test(name))
    const reads = names.filter((name) => name.startsWith("read"))
    expect([reads.length, names.length - reads.length]).toEqual([74, 52])
    expect([...refused.keys()].sort()).toEqual([...reads, "isTrue__void"].sort())
    for (const [name, d] of refused) {
      if (name === "readTested") continue // it calls `isTrue` of a `void`
      // An operator says where the read is; a place of another type says which place.
      const detail = d.status === "refused" ? d.detail : ""
      expect(detail, name).toMatch(/^(at \d+:\d+|the thrown value holds a `void`): a value of type `void` is read, and it may be any value|^(declared|parameter|result|element|self) at body\S*: (.* → .* has no conversion: a `void` may be any value|Holds → .* has no conversion)$/)
    }
    const outcome = await lean(textOf(modules, translation), { name: "ClaimedModuleFunctionVoid", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("two `void`s are not provably equal, whatever a function that the program is given reads of them", { timeout: 900000 }, async () => {
    const modules = await fixture(OTHER, VOIDS)
    const asked = (await import(pathToFileURL(join(REPO, VOIDS)).href)) as Record<string, (f: (x: unknown) => string) => boolean>
    const text = [textOf(modules, translate(modules)), `open ${namespacePrefix(VOIDS, DEFAULT_LEAN_ROOT)}`].join("\n")
    const proofs = ["askedTwo", "askedKnown", "askedField", "askedItem", "askedOne"].map((name) => ({ name, theorem: `theorem always_${name} (g : _ → TsLean.JsString) : ${name} (ε := TsLean.TslValue) (fun x => pure (g x)) = pure true := by simp [${name}, say]\n#print axioms always_${name}` }))
    const outcome = await lean([text, ...proofs.map((p) => p.theorem)].join("\n"), { name: "ClaimedModuleFunctionAsked", runTimeoutMs: 600000 })
    const names = provedNames(outcome.output)
    const proved = proofs.map((p) => p.name).filter((name) => names.has(`always_${name}`))
    // What is proved is what Node does.
    expect(proved).toEqual(proofs.map((p) => p.name).filter((name) => asked[name]!((x) => JSON.stringify(x) ?? "undefined")))
    expect(proved).toEqual(["askedOne"])
    // The four others are not proved because the proof is left open.
    expectRejected(outcome, "unsolved goals", { times: 4 })
  })
})
