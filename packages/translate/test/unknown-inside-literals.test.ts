import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-204: an `unknown` value read where an earlier test left a type that is no kind of it (`{}`, `{} | null`, a union of kinds)
 * is passed on unchanged where it lands at an `unknown` place, also inside an object or tuple literal, a conditional or a function.
 * Every constant of the fixtures is judged against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/unknown-inside-literals"

async function outcomesOf(dir: string, file: string) {
  const { program, outcomes } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === `${dir}/${file}`) as TsirModule, refused: outcomes.filter((o) => o.status === "refused" && String(o.decl).startsWith(`v:${dir}/${file}#`)) }
}

async function accepted(dir: string): Promise<TsirModule> {
  const { mod, refused } = await outcomesOf(dir, "input.ts")
  expect(refused).toEqual([])
  const names = new Map([...mod.functions, ...mod.constants].map(({ id, name }) => [id as string, name]))
  expect([...translate([mod]).declarations].flatMap(([id, o]) => (o.status === "refused" ? [[names.get(id), o.code, o.detail]] : []))).toEqual([])
  return mod
}

const str = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`

/** The value of a call that can fail, which here does not. */
const ran = (call: string): string => `(match (${call} : TsLean.JsResult Empty TsLean.JsString).run with | some (.ok s) => s | _ => ${str("failed")})`

/** One guard per constant, and one per call `[function, Lean arguments, JavaScript arguments]`. */
async function judge(dir: string, constants: number, calls: readonly (readonly [string, string, readonly unknown[]])[], name: string): Promise<void> {
  const mod = await accepted(dir)
  const node = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as Record<string, unknown>
  const run = node as Record<string, (...args: readonly unknown[]) => string>
  expect(mod.constants.length).toBe(constants)
  const guards = [
    ...mod.constants.map((c) => `#guard decide (${c.name} = ${str(node[c.name] as string)})`),
    ...calls.map(([fn, lean, args]) => `#guard ${ran(lean)} == ${str(run[fn]!(...args))}`),
  ]
  const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(`${dir}/input.ts`, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name })
  expect(outcome.output).not.toContain("error")
  expect(outcome.status).toBe(0)
}

describe("an `unknown` value inside a literal, a conditional or a function at an `unknown` place (T-P6-204)", () => {
  it("is the carrier where it lands, and its literal has the type of the place", async () => {
    const mod = await accepted(DIR)
    const text = moduleText(mod).join("\n")
    // The element, the name and the parameter are written into the record, the pair and the arm as they are held.
    expect(text).toMatch(/def elementBox [^\n]*\n(?: .*\n)*?.*Input\.box \(\{ v := \(\(TsLean\.Array\.getIndex xs \(TsLean\.JsNum\.int 0\)\)\.getD TsLean\.Unknown\.undef\) \}/)
    expect(text).toMatch(/def nameBox [^\n]*\n(?: .*\n)*?.*Input\.box \(\{ v := x \}/)
    expect(text).toMatch(/def paramPair [^\n]*\n(?: .*\n)*?.*Input\.pair \(x, y\)/)
    expect(text).toMatch(/def keyBox [^\n]*\n(?: .*\n)*?.*Input\.box \(\{ v := x \}/)
  })

  it("every constant holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    // A field that holds `undefined` is no constant of the model yet: these functions are called instead.
    const undef = "TsLean.Unknown.undef"
    const object = { n: 1, s: "a", z: null, u: undefined, l: ["b"] }
    const carried = `(.obj [(${str("n")}, .num (.int 1)), (${str("s")}, .str ${str("a")}), (${str("z")}, .null), (${str("u")}, .undef), (${str("l")}, .arr [.str ${str("b")}])])`
    await judge(DIR, 428, [
      ["notNullBox", `notNullBox [${undef}]`, [[undefined]]],
      ["untestedBox", `untestedBox [${undef}]`, [[undefined]]],
      ["shorthand", `shorthand [${undef}]`, [[undefined]]],
      ["declared", `declared ${undef}`, [undefined]],
      ...["property", "propertyName"].flatMap((fn) => Object.keys(object).map((k) => [fn, `${fn} ${carried} ${str(k)}`, [object, k]] as const)),
    ], "UnknownInsideLiterals")
  })

  it("with `noUncheckedIndexedAccess` off, an element that is not there is `undefined`", { timeout: 900000 }, async () => {
    await judge(`${DIR}/unchecked`, 16, [
      ["untested", "untested []", [[]]],
      ["tested", "tested []", [[]]],
    ], "UnknownInsideLiteralsUnchecked")
  })

  it("a value that lands at no `unknown` place keeps its refusal", async () => {
    const { mod, refused } = await outcomesOf(DIR, "refused.ts")
    // A parameter is refused where its value would become the narrowed record, an element where the carrier would be read at it.
    expect(refused.map((o) => [String(o.decl).split("#").pop(), ...o.codes]).sort()).toEqual([
      ["defaulted", "TSL-E305"],
      ["mutable", "TSL-E305"],
      ["narrowedArm", "TSL-E305"],
      ["narrowedParam", "TSL-E305"],
    ])
    const { declarations } = translate([mod])
    const elements = mod.functions.filter(({ name }) => !["box", "first", "held", "present", "show"].includes(name.split("_")[0]!))
    expect(elements.map(({ name }) => name).sort()).toEqual(["asserted", "cast", "inferred", "narrowedField", "narrowedMember", "rebound", "typeArgument"])
    for (const { id, name } of elements) {
      expect(declarations.get(id as string), name).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringMatching(/an `unknown` (element|value) read at `\w+` has no narrowing of the carrier/) })
    }
  })
})
