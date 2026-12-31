import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { REPO } from "./support/lean-probe.ts"
import { answers } from "./support/union-answers.ts"

/** T-P6-325: five declarations that were refused although they do no harm. Each function without parameters of the fixture runs in Node and, translated, in
 * the real Lean compiler. The folder of the fixture is the root of the repository here, so `shapes.ts` has the name that the generated Lean has for itself. What
 * stays refused is in packages/front/test/small-declarations.test.ts. */

const ROOT = join(REPO, "packages/translate/test/fixtures/small-declarations")
/** Of a module that another imports the text comes first. */
const FILES = [
  "constructors.ts", "anonymous.ts", "lib/anonymous.ts", "anonymous-beside.ts", "anonymous-overloads.ts", "calls-anonymous.ts", "local-types.ts", "lets.ts", "reads-lets.ts",
  "shapes.ts", "oracle.ts", "external.ts", "lib/oracle.ts", "type.ts", "reads-files.ts",
]
/** Not extracted, and nothing of the fixture reads it. */
const REFUSED = ["v:lets.ts#later"]

const asked = (module: TsirModule): readonly string[] => module.functions.filter((f) => f.exported && f.params.length === 0).map((f) => f.name)

describe("five harmless declarations (T-P6-325)", () => {
  it("each extracts, and Lean gives Node's value", { timeout: 900000 }, async () => {
    const { program, outcomes } = await extractTypeValid(join(ROOT, "tsconfig.json"), { repoRoot: ROOT })
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl)).toEqual(REFUSED)
    expect(program.modules.map((m) => m.path).sort()).toEqual([...FILES].sort())
    const modules = FILES.map((file) => program.modules.find((m) => m.path === file)!)
    const names = new Map(modules.map((m) => [m.path as string, asked(m)]))
    const found = await answers(modules, names, ROOT, "SmallDeclarations")
    expect([...found].filter(([, answer]) => answer !== "=")).toEqual([])
    expect(found.size).toBe([...names.values()].flat().length)
  })

  it("no file has the name of another, nor of one that the translator makes", async () => {
    const { program } = await extractTypeValid(join(ROOT, "tsconfig.json"), { repoRoot: ROOT })
    const { files, modules, projectRefusals, root } = translate(program.modules)
    expect(projectRefusals).toEqual([])
    const lean = (path: string): string => modules.get(path)!.lean.slice(root.length + 1)
    expect(["shapes.ts", "oracle.ts", "external.ts", "lib/oracle.ts", "type.ts"].map(lean)).toEqual(["Shapes_", "Oracle_", "External_", "Lib.Oracle_", "Type_"])
    const names = Object.keys(files).map((file) => file.toLowerCase())
    expect(new Set(names).size).toBe(names.length)
    for (const made of ["Shapes", "External", "Oracle", "Shapes_", "Shapes_/Oracle", "Oracle_/Oracle"]) expect(Object.keys(files)).toContain(`${root}/${made}.lean`)
  })
})
