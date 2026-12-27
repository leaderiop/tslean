import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { type Translation, translate } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-295: every module declared its own `inductive` for a union it reads, so a record with a field of a union was
 * another Lean type in each module: a value that an imported function gives, or an imported function that is passed on, did
 * not have the type its place asks for, and Lean rejected a program the pipeline had reported as extracted.
 *
 * A union now has one declaration in the program (`Shapes.lean`), as a record has. The fixture has a function per position
 * a union can cross modules in; each is run in Node and `#guard`ed in the emitted program. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/unnamed-union-across-modules"
const path = (name: string): string => `${DIR}/${name}.ts`
const ORDER = ["shared", "user", "twins"].map(path)
const ARGS = [0, 1, 2, 30]

async function fixture(): Promise<readonly TsirModule[]> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl} ${o.codes.join(",")}`)).toEqual([])
  return program.modules
}

/** The files of the modules as one Lean text, a module after the ones it imports. */
const programText = (modules: readonly TsirModule[], translation: Translation): string =>
  [HEADER(modules), ...ORDER.map((p) => translation.files[translation.modules.get(p)!.file]!).map((file) => file.slice(file.indexOf("namespace ")))].join("\n")

const num = (v: number): string => `(TsLean.JsNum.int (${v}))`
const guardFor = (ref: string, arg: number, node: unknown): string =>
  `#guard (match (${ref} (ε := Empty) ${num(arg)}).run with | some (.ok v) => ${typeof node === "boolean" ? `v == ${node}` : `decide (v = ${num(node as number)})`} | _ => false)`

/** The abbreviations of the module `p`: its name of a type with the declaration of `Shapes.lean` the name is. */
const abbreviations = (translation: Translation, p: string): ReadonlyMap<string, string> =>
  new Map([...translation.files[translation.modules.get(p)!.file]!.matchAll(/^abbrev (\S+) := (TsLeanCorpus\.Shapes\.\S+)$/gm)].map((m) => [m[1]!, m[2]!]))

describe("a union is one Lean type in a program (T-P6-295)", () => {
  it("every function of the callers agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const translation = translate(modules)
    expect([...translation.declarations.values()].filter((d) => d.status === "refused")).toEqual([])
    const guards: string[] = []
    for (const p of [path("user"), path("twins")]) {
      const node = (await import(pathToFileURL(join(REPO, p)).href)) as Record<string, (n: number) => unknown>
      expect(Object.keys(node).sort()).toEqual(modules.find((m) => m.path === p)!.functions.map((f) => f.name).sort())
      for (const [name, fn] of Object.entries(node)) {
        const ref = (translation.declarations.get(`v:${p}#${name}`) as { readonly lean: string }).lean
        guards.push(...ARGS.map((arg) => guardFor(ref, arg, fn(arg))))
      }
    }
    expect(guards).toHaveLength(22 * ARGS.length)
    const result = await lean(`${programText(modules, translation)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong answer is rejected by the same probe", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const translation = translate(modules)
    const ref = (translation.declarations.get(`v:${path("user")}#inferred`) as { readonly lean: string }).lean
    const result = await lean(`${programText(modules, translation)}\n${guardFor(ref, 2, 7)}\n`)
    expect(result.status).not.toBe(0)
    expect(result.output.match(/error/g)).toHaveLength(1)
  })

  it("the types that agree in structure are one shape, whatever their names and order; another tag field is another", async () => {
    const translation = translate(await fixture())
    const [shared, user, twins] = ORDER.map((p) => abbreviations(translation, p)) as [ReadonlyMap<string, string>, ReadonlyMap<string, string>, ReadonlyMap<string, string>]
    const unions = (of: ReadonlyMap<string, string>): readonly string[] => [...new Set([...of.values()].map((shape) => shape.slice(shape.lastIndexOf(".") + 1)).filter((name) => !name.startsWith("Shape_")))].sort()
    // `Tagged` and `TaggedByKind` have the tags `a` and `b`, in two fields.
    const seven = ["Sum_string_boolean", "Sum_string_number", "Sum_string_record", "Union_a_b", "Union_a_b", "Union_c_d", "Union_leaf_list"].map((stem) => expect.stringMatching(new RegExp(`^${stem}_[0-9a-f]{8}$`)))
    expect(unions(shared)).toEqual(seven)
    // `nested` gives literals whose fields have other types than the variants have: the tag of each of their records.
    const alone = ["Union_leaf", "Union_list"].map((stem) => expect.stringMatching(new RegExp(`^${stem}_[0-9a-f]{8}$`)))
    expect(unions(user).filter((name) => !unions(shared).includes(name))).toEqual(alone)
    expect(unions(user).filter((name) => unions(shared).includes(name))).toEqual(unions(shared))
    expect([...translation.files["TsLeanCorpus/Shapes.lean"]!.matchAll(/^inductive (\S+) where$/gm)].map((m) => m[1]!).sort()).toEqual(unions(user))
    for (const type of ["Record_Slot", "Record_Chosen", "Union_Choice", "Union_Other"]) expect([...shared.values()], type).toContain(twins.get(type))
    // No module declares a structure or an inductive of its own.
    for (const p of ORDER) expect(translation.files[translation.modules.get(p)!.file]!).not.toMatch(/^\s*(?:structure|inductive|mutual)\b/m)
  })
})
