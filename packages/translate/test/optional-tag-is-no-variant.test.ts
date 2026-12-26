import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-337: a record whose tag may be absent was the variant of a union, so `x._tag ?? "none"` was `"A"` in Lean where Node gives `"none"`;
 * and a variant converted to a record whose tag may be absent, or is a text or a nil, was given `none` for the tag it has. Each function of
 * the fixture runs in Node and in the real Lean. `packages/front/test/optional-tag-is-no-variant.test.ts` pins the records. */

const DIR = "packages/front/test/fixtures/optional-tag-is-no-variant"
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

type Exports = Readonly<Record<string, unknown>>

const moduleOf = async (path: string): Promise<TsirModule> => (await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })).program.modules.find((m) => m.path === path)!
const nodeExports = async (path: string): Promise<Exports> => (await import(pathToFileURL(join(REPO, path)).href)) as Exports

/** The exported functions of a text. */
const functionsOf = (mod: TsirModule, node: Exports): readonly string[] =>
  mod.functions.filter((f) => typeof node[f.name] === "function" && f.params.length === 1 && f.params[0]!.type.k === "str").map((f) => f.name)

const text = (v: unknown): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
const linesOf = (mod: TsirModule, guards: readonly string[]): string => [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n") + "\n"
const valueGuard = (fn: string, arg: string, value: unknown): string => `#guard (match (${fn} (ε := Empty) ${text(arg)}).run with | some (.ok v) => v == ${text(value)} | _ => false) -- ${fn}(${arg})`
const failGuard = (fn: string, arg: string): string => `#guard (match (${fn} (ε := Empty) ${text(arg)}).run with | some (.error (.model .unsupported)) => true | _ => false) -- ${fn}(${arg})`

describe("a record whose tag may be absent, and a variant that lands in one (T-P6-337)", () => {
  it("is Node's value in Lean, with the tag and without it", { timeout: 900000 }, async () => {
    const mod = await moduleOf(INPUT)
    const node = await nodeExports(INPUT)
    const functions = functionsOf(mod, node)
    expect(functions).toHaveLength(31)
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const run = (fn: string, arg: string): unknown => (node[fn] as (t: string) => unknown)(arg)
    // Each function that makes the record gives two values: the tag, and what stands for none.
    for (const fn of functions) if (!fn.startsWith("variant")) expect(run(fn, "A"), fn).not.toBe(run(fn, "Q"))
    const guards = functions.flatMap((fn) => ["A", "Q"].map((arg) => (fn === "castOut" && arg === "Q" ? failGuard(fn, arg) : valueGuard(fn, arg, run(fn, arg)))))
    // The cast is false: the value is the other variant.
    expect(run("castOut", "Q")).toBe("B")
    for (const name of ["constant", "constantVariant"]) guards.push(`#guard ${name} == ${text(node[name])}`)
    expect([node["constant"], node["constantVariant"]]).toEqual(["none", "A"])
    const outcome = await lean(linesOf(mod, guards), { name: "OptionalTagIsNoVariant" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects the tag where Node gives none, and none where Node gives the tag", { timeout: 900000 }, async () => {
    const mod = await moduleOf(INPUT)
    const wrong = [valueGuard("copied", "Q", "A"), valueGuard("inputParam", "Q", "A"), valueGuard("variantOrText", "Q", "none"), failGuard("castOut", "A")]
    const outcome = await lean(linesOf(mod, wrong), { name: "OptionalTagIsNoVariantControl" })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("cast to a union names no variant of it, nor does a record whose tag is in another field: refused, where the same cast of a record with the tag is emitted", async () => {
    const { declarations } = translate([await moduleOf(REFUSED)])
    for (const fn of ["castHeld", "castPassed", "castOther"]) expect(declarations.get(`v:${REFUSED}#${fn}`), fn).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect(declarations.get(`v:${REFUSED}#castTagged`)).toMatchObject({ status: "emitted" })
  })
})
