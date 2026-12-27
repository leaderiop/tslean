import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { buildSourceMap, verifySourceMap } from "../src/sourcemap.ts"
import { translate } from "../src/translation.ts"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-413: two modules that import each other, where one side needs only a type of the other, are no cycle of values. The types of such
 * a module are in `Shapes.lean`, under the names they have in their module. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/types-of-a-module-cycle"
const at = (name: string): string => `${DIR}/${name}.ts`
/** Each after the ones that its Lean module imports. `fields`: a type of each of two modules in the other. `three`: a generic, a type that
 * another module exports again and one that only a field names, on a cycle of three modules. */
const ORDER = [
  "use", "leaf", "holder", "m", "top", "fields/use", "fields/m", "three/a", "three/c", "three/b", "three/barrel", "three/top",
  "classes/b", "classes/a", "classes/main", "quiet/b", "quiet/a", "zod/parse", "zod/types", "zod/errors", "zod/main",
]
const RUN = {
  leaf: ["leafy"], holder: ["held"], m: ["atSize"], top: ["top"], "fields/m": ["a", "all"], "three/a": ["inc"], "three/c": ["run"], "three/b": ["dbl", "viaC"], "three/top": ["all"],
  "classes/main": ["g", "gs", "gc", "gm"], "zod/main": ["run"], "quiet/a": ["step"],
}
const load = async () => (await recorded(`${DIR}/tsconfig.json`)).program.modules

describe("the types of modules that import each other (T-P6-413)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const modules = (await load()).filter((m) => ORDER.some((name) => m.path === at(name)))
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ORDER, RUN)
    expect(ran).toHaveLength(17)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })

  it("only the types that a cycle needs are moved, and each module imports what it still needs", async () => {
    const { root, files, modules, declarations } = translate(await load())
    const moved = [...declarations.values()].filter((d) => d.leanFile !== undefined)
    expect([...new Set(moved.map((d) => d.module))].sort()).toEqual(["even", "fields/m", "fields/use", "leaf", "m", "quiet/a", "three/a", "three/b", "three/c", "zod/errors", "zod/parse"].map(at))
    expect(new Set(moved.map((d) => `${d.kind} ${d.leanFile}`))).toEqual(new Set([`type ${root}/Shapes.lean`]))
    const imports = (name: string) => modules.get(at(name))!.imports.slice(4).map((m) => m.split(".").at(-1))
    expect(Object.fromEntries(["use", "leaf", "holder", "m", "top", "even", "odd"].map((name) => [name, imports(name)]))).toEqual({ use: [], leaf: [], holder: [], m: ["Holder", "Use"], top: ["M", "Use"], even: [], odd: [] })
    const shapes = files[`${root}/Shapes.lean`]!
    // After the shapes, each after the types it names.
    const opens = [`end ${root}.Shapes\n`, ...["leaf", "m"].map((name) => `namespace ${modules.get(at(name))!.lean}\n`)].map((line) => shapes.indexOf(line))
    expect(Math.min(...opens)).toBeGreaterThan(0)
    expect(opens).toEqual([...opens].sort((a, b) => a - b))
    expect(files[modules.get(at("m"))!.file]).toContain(`-- the types of ${at("m")} are in ${root}/Shapes.lean`)
  })

  it("of modules that call each other, only the functions that do are refused", async () => {
    const { declarations } = translate(await load())
    const refused = [...declarations.values()].flatMap((d) => (d.status === "refused" ? [`${d.id.split("#")[1]} ${d.code}`] : []))
    expect(refused).toEqual(["even TSL-E511", "odd TSL-E511"])
  })

  it("the source map says which file holds a type, and is checked there", async () => {
    const translation = translate(await load())
    const { lean: prefix, file } = translation.modules.get(at("m"))!
    const map = buildSourceMap(translation, at("m"), { refused: [] })
    const env = { prefix, leanFile: translation.files[file]!, readSource: (path: string) => readFileSync(join(REPO, path), "utf8") }
    expect(verifySourceMap(map, { ...env, readLean: (path) => translation.files[path] })).toEqual([])
    const types = map.entries.filter((e) => e.kind === "type").map((e) => e.lean)
    expect(types.length).toBeGreaterThan(1)
    expect(verifySourceMap(map, env)).toEqual(types.map((name) => expect.stringContaining(`${name}: Lean line`)))
  })

  it("a type that is refused is reported in the file that holds its refusal", () => {
    // `type J = readonly J[]`: the front end never gives such an alias.
    const span = { file: "a.ts", start: 0, end: 0, line: 1, column: 1 }
    const num = { k: "num" }
    const list = { k: "array", elem: { k: "ref", decl: "t:a.ts#J" }, readonly: true }
    const fn = (path: string, name: string, params: readonly unknown[], value: object) => ({
      id: `v:${path}#${name}`, name, exported: true, typeParams: [], params, result: num, throws: null, ownership: null, span, specs: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, body: [{ k: "return", span, value: { ...value, type: num, span } }],
    })
    const module = (path: string, types: readonly unknown[], functions: readonly unknown[]) => ({ path, types, functions, constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
    const one = { k: "lit", value: 1 }
    const translation = translate([
      module("a.ts", [{ k: "alias", id: "t:a.ts#J", name: "J", target: list }], [fn("a.ts", "f", [], { k: "call", callee: "v:b.ts#g", args: [] })]),
      module("b.ts", [], [fn("b.ts", "g", [], one), fn("b.ts", "h", [{ id: "l:j", name: "j", type: list }], one)]),
    ])
    const { lean: prefix, file } = translation.modules.get("a.ts")!
    const problems = (readLean?: (path: string) => string | undefined) =>
      verifySourceMap(buildSourceMap(translation, "a.ts", { refused: [] }), { prefix, leanFile: translation.files[file]!, readSource: () => "", ...(readLean === undefined ? {} : { readLean }) }).filter((p) => p.includes("does not hold"))
    expect(problems((path) => translation.files[path])).toEqual([])
    expect(problems()).toEqual([expect.stringContaining("refused t:a.ts#J: Lean line")])
  })
})
