import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"
import { scalarTerm } from "./support/value-printer.ts"

/** T-P6-279: a required property whose type is one string or one boolean is a constant of the type, and no field of its record. Every
 * use of the record says it: in a module with no union, beside a file with one that nothing imports, with two constants, and in the
 * instances of a generic function.
 *
 * `packages/front/test/member-of-an-undeclared-union.test.ts` says which record a type has. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/constants-of-a-type"

const functionsOf = (name: string): readonly string[] =>
  [...readFileSync(join(REPO, DIR, `${name}.ts`), "utf8").matchAll(/^export function (\w+)\(n: number\): (?:number|boolean) /gm)].map((m) => m[1]!)

describe("the constants of a type (T-P6-279)", () => {
  it("every use of a record with constants agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const names = ["uses", "two", "generic", "places", "reads", "texts", "twenty", "sixty"]
    const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, names, Object.fromEntries(names.map((name) => [name, functionsOf(name)])))
    expect(ran).toHaveLength(87)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })

  it("a constant that a type predicate says is read where the stored value has it, and is never made up", { timeout: 600000 }, async () => {
    const path = `${DIR}/claims.ts`
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.claims.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const mod = program.modules.find((m) => m.path === path)!
    const names = functionsOf("claims")
    const { declarations } = translate(program.modules)
    const refused = names.filter((fn) => fn.startsWith("r")).sort()
    expect(refused).toEqual(["r1", "r10", "r2", "r3", "r4", "r5", "r6", "r7", "r8", "r9"])
    expect([...declarations].filter(([, d]) => d.status === "refused").map(([id, d]) => [id, d.status === "refused" ? d.code : ""])).toEqual(refused.map((fn) => [`v:${path}#${fn}`, "TSL-E500"]))
    const node = (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, (n: number) => number | boolean>
    const guards = names.filter((fn) => !refused.includes(fn)).flatMap((fn) => [0, 1, 2, 30].map((n) => {
      // The predicate is true of 2 and 30, and what it says is false there of the values of the `f`: a model failure.
      const value = node[fn]!(n)
      const outcome = fn.startsWith("f") && n > 1 ? "| some (.error (.model .unsupported)) => true" : `| some (.ok v) => v == ${scalarTerm(value)}`
      return `#guard (match (${fn} (ε := Empty) (TsLean.JsNum.int ${n})).run with ${outcome} | _ => false)`
    }))
    expect(guards).toHaveLength(64)
    const probe = await lean(`${[HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")}\n`)
    expect(probe.output).not.toContain("error")
    expect(probe.status).toBe(0)
  })

  it("no text of the program is in the id of a declaration, whatever a constant holds (T-P6-279)", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === `${DIR}/texts.ts`)!
    for (const { id, name } of mod.types) {
      expect(id, name).toBe(`t:${mod.path}#${name}`)
      expect(name).toMatch(/^[\w$]+(?:-[0-9a-f]{12})?$|^Box__lit\("%23a"\)$/)
      expect(name.length, name).toBeLessThanOrEqual("Record".length + 64 + 13)
    }
    // Each constant is said once, with its kind and to its last character: one name is one list.
    const said = mod.types.flatMap((t) => (t.k === "record" ? [JSON.stringify([t.fields, t.constants])] : []))
    expect(new Set(said).size).toBe(said.length)
    const held = mod.types.flatMap((t) => (t.k === "record" ? t.constants ?? [] : [])).filter((c) => c.name === "q").map((c) => c.value)
    for (const value of [true, "true", "", "\u{1F600}", "a\nb\r\n\t-/ -- «x»"]) expect(held.filter((own) => own === value), String(value)).toHaveLength(1)
    // The text of a lone surrogate is the source's, not the U+FFFD of the checker.
    expect(held).toEqual(expect.arrayContaining(["\uD800", "\uD801"]))
  })

  it("the text of a record grows with its constants, not with their square", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { files, modules } = translate(program.modules)
    const size = (name: string): readonly [number, number] => {
      const file = modules.get(`${DIR}/${name}.ts`)!.file
      const all = Object.keys(files).filter((other) => other.startsWith(file.replace(/\.lean$/, "")))
      return [all.reduce((sum, other) => sum + files[other]!.length, 0), JSON.stringify(program.modules.find((m) => m.path === `${DIR}/${name}.ts`)).length]
    }
    const [[twenty, tsir20], [sixty, tsir60]] = [size("twenty"), size("sixty")]
    expect(twenty).toBeGreaterThan(1000)
    expect(sixty).toBeLessThan(3 * twenty)
    expect(tsir60).toBeLessThan(3 * tsir20)
  })

  it("`JSON.stringify` of an object literal is the function of the model, not an unknown one", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { files, modules } = translate(program.modules)
    const text = files[modules.get(`${DIR}/uses.ts`)!.file]!
    expect(text.match(/Json\.stringify/g)?.length).toBeGreaterThanOrEqual(2)
    expect(text).not.toMatch(/opaque/)
  })
})
