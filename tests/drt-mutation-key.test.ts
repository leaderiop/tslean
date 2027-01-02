import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { APP_PATH, MODULE, PROGRAM_SOURCES, appCorpus } from "../packages/cli/test/support/drt-post-state-program.ts"
import * as program from "../packages/cli/test/support/drt-post-state-program.ts"
import { TsirModule } from "../packages/tsir/src/index.ts"
import { DEFAULT_OUT, MUTANT_LEAN, checkFresh, corpusFiles, enumerateMutants, leanCorpus, main, scopeOf } from "../scripts/drt-mutation.mjs"
import type { KeyedReport, Mutant } from "../scripts/drt-mutation.mjs"
import { runGoldens } from "../scripts/lib/drt-goldens.mjs"
import { drtRun } from "../scripts/lib/drt-mutant-run.mjs"
import { HARNESS_ENTRIES, codeClosure, mutantKeys, setHash } from "../scripts/lib/drt-mutation-key.mjs"
import type { MutantKey } from "../scripts/lib/drt-mutation-key.mjs"
import { run as step86 } from "../scripts/check-steps/86-drt-mutation-fresh.mjs"

/* T-P6-402 (D-35): each result of the DRT mutation report has a key over all it depends on.
 *
 * The first part plants one change at a time in a copy of the repository and compares the keys of all the mutants of the
 * real corpus with those of before: for each kind of input a change that must make exactly the right mutants stale, and
 * one that must make none stale. The second runs `main()` with the build and the gate stubbed: a run repeats exactly the
 * stale ones and writes the bytes a complete run writes. Nothing is built. */

const REPO = resolve(import.meta.dirname, "..")
/** What makes the command of the compiler (T-P6-867): the JavaScript that runs for a CommonJS project follows from it. */
const COMMANDS = ["packages/front/src/compiler-options.ts", "packages/front/src/compiler-runs.ts", "packages/front/src/tsapi/compiler-program.ts"]
/** The scripts among the code that runs a mutant. All of scripts/lib made this file run after a change of any script (T-P6-622). */
const LIBRARIES = codeClosure({ text: (rel: string) => (existsSync(join(REPO, rel)) ? readFileSync(join(REPO, rel), "utf8") : null) }, HARNESS_ENTRIES).files.filter((file: string) => file.startsWith("scripts/"))
const scratch: string[] = []
// Each case computes the keys of 600 mutants or runs `main()`; a busy machine takes long for it.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
const tempDir = (name: string): string => {
  const dir = mkdtempSync(join(tmpdir(), name))
  scratch.push(dir)
  return dir
}
afterEach(() => vi.restoreAllMocks())
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})
const write = (root: string, rel: string, text: string): void => {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  writeFileSync(join(root, rel), text)
}

describe("the key of a result (T-P6-402): a planted change makes exactly the mutants stale that depend on it", () => {
  let root = ""
  const settings = { profile: "pr" as const, seed: 7, cases: 200 }
  type Part = "mutation" | "program" | "shared"
  interface Options { readonly settings?: typeof settings; readonly node?: string; readonly mutantLean?: string; readonly escalated?: boolean }
  const keysNow = (options: Options = {}): { mutants: readonly Mutant[]; keys: Map<string, MutantKey> } => {
    const { lean, all } = enumerateMutants(root, corpusFiles(root))
    const keys = mutantKeys({ repo: root, root, corpus: lean, scope: scopeOf(lean), prog: program, mutantLean: options.mutantLean ?? MUTANT_LEAN, settings: options.settings ?? settings })
    return { mutants: all, keys: new Map(all.map((m) => [m.id, keys.keyOf(m, { escalated: options.escalated ?? false, node: options.node ?? "v0" })])) }
  }
  let mutants: readonly Mutant[] = []
  let before = new Map<string, MutantKey>()
  let unchanged: ReturnType<typeof scopeOf> = () => ({ modules: [], declarations: null })
  beforeAll(() => {
    root = tempDir("tsl-drt-key-")
    for (const path of ["lean", "lean-toolchain", "lakefile.toml", "lake-manifest.json", "pnpm-lock.yaml", "fixtures/apps", "fixtures/golden/tsir", "fixtures/tsconfig.json", ...LIBRARIES, "packages/translate/src/index.ts",
      ...["cli", "drt", "tsir"].flatMap((p) => [`packages/${p}/src`, `packages/${p}/package.json`]), "packages/cli/test/support", "packages/front/package.json", ...COMMANDS, ...PROGRAM_SOURCES]) cpSync(join(REPO, path), join(root, path), { recursive: true })
    ;({ mutants, keys: before } = keysNow())
    unchanged = scopeOf(leanCorpus(corpusFiles(root)))
  })

  /** Which mutants the change of `rel` makes stale, and by which part of the key; the file is restored. */
  const plant = (rel: string, change: (text: string) => string, options: Options = {}): Map<string, Part> => {
    const file = join(root, rel)
    const original = readFileSync(file, "utf8")
    const changed = change(original)
    expect(changed, `the planted change of ${rel} changes nothing`).not.toBe(original)
    const base = Object.keys(options).length === 0 ? before : keysNow(options).keys
    writeFileSync(file, changed)
    try {
      return compare(base, keysNow(options).keys)
    } finally {
      writeFileSync(file, original)
    }
  }
  const compare = (a: ReadonlyMap<string, MutantKey>, b: ReadonlyMap<string, MutantKey>): Map<string, Part> => {
    const stale = new Map<string, Part>()
    for (const [id, key] of b) {
      const part = (["mutation", "program", "shared"] as const).find((p) => a.get(id)?.[p] !== key[p])
      if (part !== undefined) stale.set(id, part)
    }
    return stale
  }
  const append = (text: string) => (s: string): string => `${s}${text}`
  const ids = (p: (m: Mutant) => boolean): string[] => mutants.filter(p).map((m) => m.id).sort()
  const staleIds = (stale: ReadonlyMap<string, Part>, part: Part): string[] => [...stale].filter(([, p]) => p === part).map(([id]) => id).sort()
  /** The mutants whose run covers module `app` or one that imports it (read from the generated Lean, not from the keys). */
  const covering = (lean: string): string[] => {
    const dir = join(root, "lean/TsLeanCorpus/Apps")
    const files = readdirSync(dir).filter((f) => f.endsWith(".lean")).map((f) => ({ name: f.slice(0, -5), text: readFileSync(join(dir, f), "utf8") }))
    const reached = new Set([lean])
    for (const name of reached) for (const f of files) if (f.text.includes(`import TsLeanCorpus.Apps.${name}\n`)) reached.add(f.name)
    const sources = files.filter((f) => reached.has(f.name)).map((f) => /^-- generated from (\S+)/m.exec(f.text)![1])
    return ids((m) => !("program" in m && m.program === "synthetic") && unchanged(m).modules.some((x) => sources.includes(x)))
  }
  const synthetic = (m: Mutant): boolean => "program" in m && m.program === "synthetic"
  const everyId = (): string[] => ids(() => true)

  it("a corpus module: the mutants of it and of the modules that import it", () => {
    const stale = plant("lean/TsLeanCorpus/Apps/PermissionSupport.lean", append("\n-- planted\n"))
    const expected = covering("PermissionSupport")
    expect(expected.some((id) => id.startsWith("apps/iterative-role-names.ts#"))).toBe(true)
    expect(expected.length).toBeLessThan(mutants.length / 4)
    expect([...stale.keys()].sort()).toEqual(expected)
  })

  it("the oracle of a corpus module: its mutants, not those of another module", () => {
    const stale = plant("lean/TsLeanCorpus/Apps/LabelLattice/Oracle.lean", append("\n-- planted\n"))
    expect(staleIds(stale, "program")).toEqual(covering("LabelLattice"))
    expect(stale.size).toBe(covering("LabelLattice").length)
  })

  it("the source map beside a corpus module: none", () => {
    expect(plant("lean/TsLeanCorpus/Apps/LabelLattice.sourcemap.json", append("\n")).size).toBe(0)
  })

  it("the line of one module in the linking root: its mutants; the rest of the root: every mutant of the corpus", () => {
    const line = plant("lean/TsLeanCorpus/Oracle.lean", (s) => s.replace("  ++ TsLeanCorpus.Oracle.Apps.LabelLattice.table\n", ""))
    expect(staleIds(line, "program")).toEqual(covering("LabelLattice"))
    expect(line.size).toBe(covering("LabelLattice").length)
    const other = plant("lean/TsLeanCorpus/Oracle.lean", (s) => s.replace("Apps.LabelLattice.table\n", "Apps.LabelLattice.table.reverse\n"))
    expect(staleIds(other, "program")).toEqual(covering("LabelLattice"))
    const frame = plant("lean/TsLeanCorpus/Oracle.lean", (s) => s.replace("table.lookup fn", "(table.lookup fn)"))
    expect(staleIds(frame, "shared")).toEqual(ids((m) => !synthetic(m)))
  })

  it("Shapes.lean: every mutant that runs a module of the corpus, none of the synthetic program, which does not import it", () => {
    const stale = plant("lean/TsLeanCorpus/Shapes.lean", append("\n-- planted\n"))
    // A definition of the library that no module uses has a mutant with no run.
    const run = ids((m) => !synthetic(m) && !(m.kind === "model" && m.edits.length === 0))
    expect(staleIds(stale, "shared")).toEqual(run)
    expect(stale.size).toBe(run.length)
  })

  it("a module of the library that the oracles import: all; its tests and examples, which nothing imports: none", () => {
    expect(staleIds(plant("lean/TsLean/Num.lean", append("\n-- planted\n")), "shared")).toEqual(everyId())
    expect(staleIds(plant("lean/TsLean/Lib/DateZone.lean", append("\n-- planted\n")), "shared")).toEqual(everyId())
    expect(plant("lean/TsLean/Tests/GridNum.lean", append("\n-- planted\n")).size).toBe(0)
    expect(plant("lean/TsLean/Examples/Loop.lean", append("\n-- planted\n")).size).toBe(0)
  })

  it("the Lean version and the lake file: all", () => {
    expect(staleIds(plant("lean-toolchain", () => "leanprover/lean4:v4.99.0\n"), "shared")).toEqual(everyId())
    expect(staleIds(plant("lakefile.toml", append("\n# planted\n")), "shared")).toEqual(everyId())
    expect(staleIds(plant("lake-manifest.json", append("\n")), "shared")).toEqual(everyId())
  })

  it.each([
    ["the runner of a mutant", "scripts/lib/drt-mutant-run.mjs"],
    ["the comparison of the two sides", "packages/drt/src/compare.ts"],
    ["the generator of the cases", "packages/drt/src/arbitrary.ts"],
    ["the value codec", "packages/tsir/src/value.ts"],
    ["the drt command", "packages/cli/src/commands/drt.ts"],
  ])("%s: all", (_what, rel) => {
    expect(staleIds(plant(rel, append("\n// planted\n")), "shared")).toEqual(everyId())
  })

  it("the module that runs the synthetic program: its mutants alone", () => {
    const stale = plant("packages/cli/test/support/drt-post-state-program.ts", append("\n// planted\n"))
    expect(staleIds(stale, "shared")).toEqual(ids(synthetic))
    expect(stale.size).toBe(ids(synthetic).length)
  })

  it("code that no result reads: another command, and the translator, whose table and Lean are in the key by value", () => {
    expect(plant("packages/cli/src/commands/verify.ts", append("\n// planted\n")).size).toBe(0)
    expect(plant("packages/translate/src/index.ts", append("\n// planted\n")).size).toBe(0)
  })

  it("the TypeScript of a module: its mutants and those of the modules that import it; a fixture no module imports: none", () => {
    const stale = plant("fixtures/apps/label-lattice.ts", append("\n// planted\n"))
    expect(staleIds(stale, "program")).toEqual(covering("LabelLattice"))
    const imported = plant("fixtures/apps/permission-support.ts", append("\n// planted\n"))
    expect([...imported.keys()].some((id) => id.startsWith("apps/iterative-role-names.ts#"))).toBe(true)
    write(root, "fixtures/apps/planted.ts", "export const planted = 1\n")
    expect(compare(before, keysNow().keys).size).toBe(0)
    rmSync(join(root, "fixtures/apps/planted.ts"))
  })

  const LATTICE = "apps__label-lattice.tsir.json"
  const goldens = "fixtures/golden/tsir"
  const edited = (change: (document: Record<string, unknown>) => object) => (text: string): string => JSON.stringify(change(JSON.parse(text) as Record<string, unknown>))

  /** The code of a module, one line further down. */
  const moveCode = edited((m) => ({ ...m, functions: JSON.parse(JSON.stringify(m.functions).replace(/"line":(\d+)/, (_, n: string) => `"line":${Number(n) + 1}`)) as unknown }))

  it("the TSIR of a module: its mutants; the same TSIR written another way: none", () => {
    const golden = "fixtures/golden/tsir/apps__label-lattice.tsir.json"
    const stale = plant(golden, moveCode)
    expect(staleIds(stale, "program")).toEqual(covering("LabelLattice"))
    expect(stale.size).toBe(covering("LabelLattice").length)
    expect(plant(golden, append("\n\n")).size).toBe(0)
    // A module whose declarations another one names.
    const named = plant("fixtures/golden/tsir/apps__permission-support.tsir.json", moveCode)
    expect([...named.keys()].some((id) => id.startsWith("apps/iterative-role-names.ts#"))).toBe(true)
  })

  it("one calculation reads each golden once, and takes no text that comes while it is under way (T-P6-569)", () => {
    const file = join(root, `${goldens}/${LATTICE}`)
    const original = readFileSync(file, "utf8")
    const { lean, all } = enumerateMutants(root, corpusFiles(root))
    const parse = vi.spyOn(JSON, "parse")
    try {
      const keys = mutantKeys({ repo: root, root, corpus: lean, scope: scopeOf(lean), prog: program, mutantLean: MUTANT_LEAN, settings })
      const keyOf = (m: Mutant): MutantKey => keys.keyOf(m, { escalated: false, node: "v0" })
      // First every mutant but those of the lattice, whose keys are asked for after the change.
      const lattice = (m: Mutant): boolean => m.id.startsWith("apps/label-lattice.ts#")
      const others = all.filter((m) => !lattice(m) && !synthetic(m) && !covering("LabelLattice").includes(m.id))
      const now = new Map(others.map((m) => [m.id, keyOf(m)]))
      expect(parse.mock.calls.filter(([text]) => text === original)).toHaveLength(1)
      writeFileSync(file, moveCode(original))
      for (const m of all) now.set(m.id, keyOf(m))
      expect(compare(before, now).size).toBe(0)
    } finally {
      writeFileSync(file, original)
    }
  })
  it("the assumptions of a module, and what the manifest says of the project: none; its versions are an input of every mutant of the corpus", () => {
    expect(plant(`${goldens}/${LATTICE}`, edited((m) => ({ ...m, assumptions: [] }))).size).toBe(0)
    expect(plant(`${goldens}/${LATTICE}`, edited((m) => ({ ...m, assumptions: [...(m.assumptions as object[]), { id: "a:planted", k: "realm", note: "planted" }] }))).size).toBe(0)
    expect(plant(`${goldens}/manifest.json`, edited((m) => ({ ...m, source: "planted", realmReliances: [] }))).size).toBe(0)
    const { lean, all } = enumerateMutants(root, corpusFiles(root))
    const keys = mutantKeys({ repo: root, root, corpus: lean, scope: scopeOf(lean), prog: program, mutantLean: MUTANT_LEAN, settings })
    const { goldenVersion, schemaVersion } = JSON.parse(readFileSync(join(root, goldens, "manifest.json"), "utf8")) as Record<string, string>
    for (const m of all.filter((x) => !synthetic(x))) expect(keys.inputs.shared[keys.keyOf(m, { escalated: false, node: "v0" }).shared]!["the versions of the TSIR"]).toBe(`${goldenVersion} ${schemaVersion}`)
  })

  it("the key is the digest of the text a run is given, which leaves out the assumptions that no run reads and no other field, one that the schema gets later included", () => {
    const { lean, all } = enumerateMutants(root, corpusFiles(root))
    const keys = mutantKeys({ repo: root, root, corpus: lean, scope: scopeOf(lean), prog: program, mutantLean: MUTANT_LEAN, settings })
    const mutant = all.find((m) => m.id.startsWith("apps/label-lattice.ts#"))!
    const digest = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 16)
    expect(keys.inputs.program[keys.keyOf(mutant, { escalated: false, node: "v0" }).program]!["TSIR of apps/label-lattice.ts"]).toBe(digest(runGoldens(join(root, goldens)).get(LATTICE)!))

    const dir = tempDir("tsl-drt-goldens-")
    const textOf = (document: object): string => {
      writeFileSync(join(dir, LATTICE), JSON.stringify(document))
      return runGoldens(dir).get(LATTICE)!
    }
    const module = JSON.parse(readFileSync(join(root, goldens, LATTICE), "utf8")) as Record<string, unknown>
    const fields = Object.keys((TsirModule as unknown as { readonly fields: object }).fields)
    expect(Object.keys(module).sort()).toEqual([...fields].sort())
    expect([...fields, "aFieldOfLater"].filter((field) => textOf({ ...module, [field]: field === "assumptions" ? [] : "planted" }) === textOf(module))).toEqual(["assumptions"])
    // An entry that says what no case may hand in decides cases, and so does the note of one for a function.
    const withEntry = (id: string, note: string): string => textOf({ ...module, assumptions: [{ id, k: "external", span: {}, note }] })
    expect(withEntry("a:realm.5", "one")).toBe(textOf(module))
    for (const id of ["a:own-keys.join.1", "a:prototype.join.1"]) {
      expect(withEntry(id, "one")).not.toBe(textOf(module))
      expect(withEntry(id, "one")).toBe(withEntry(id, "two"))
    }
    expect(withEntry("a:function-input.join.1", "one")).not.toBe(withEntry("a:function-input.join.1", "two"))
  })

  it("the gate is run on that text: the command reads the directory the run wrote", async () => {
    const repo = tempDir("tsl-drt-cli-")
    write(repo, "packages/cli/src/main.ts", 'import { writeFileSync } from "node:fs"\nwriteFileSync(`${process.argv[process.argv.indexOf("--out") + 1]}/pr.json`, JSON.stringify(process.argv))\n')
    const { report } = await drtRun(repo, "/root", "/scratch", ["apps/a.ts"], { profile: "pr", seed: null, cases: null, tsir: "/copy" })
    const argv = report as unknown as string[]
    expect(argv[argv.indexOf("--tsir") + 1]).toBe("/copy")
  })

  it("the declarations of a module as the gate sees them, here the schema an argument is drawn from: its mutants", () => {
    const stale = plant("fixtures/golden/tsir/manifest.json", (s) => {
      const manifest = JSON.parse(s) as { schemaDomains: { decl: string }[] }
      return JSON.stringify({ ...manifest, schemaDomains: manifest.schemaDomains.filter((d) => !d.decl.startsWith("v:apps/schema-union-widening.ts#")) })
    })
    const expected = covering("SchemaUnionWidening")
    expect(expected.length).toBeGreaterThan(0)
    expect([...stale.keys()].sort()).toEqual(expected)
  })

  it("two mutants have one edit in their keys only when they change the same place to the same text", () => {
    const edited = mutants.filter((m) => !(m.kind === "model" && m.edits.length === 0))
    const edits = new Set(edited.map((m) => (m.kind === "translator" ? `${m.file}:${m.line} ${m.mutated}` : JSON.stringify(m.edits))))
    expect(edits.size).toBeGreaterThan(500)
    expect(new Set(edited.map((m) => before.get(m.id)!.mutation)).size).toBe(edits.size)
  })

  it("the edit of a mutant: the module of buggy definitions reaches the mutants that import it", () => {
    const stale = compare(before, keysNow({ mutantLean: `${MUTANT_LEAN}\n-- planted\n` }).keys)
    expect(staleIds(stale, "mutation")).toEqual(ids((m) => "needsMutantModule" in m && m.needsMutantModule === true))
    expect(stale.size).toBeGreaterThan(0)
    expect(stale.size).toBeLessThan(mutants.length)
  })

  it("the packages the harness loads, with their own: all; another package of the lockfile: none", () => {
    const integrity = (name: string) => (s: string): string => s.replace(new RegExp(`(\\n  ${name}@[^\\n]*:\\n    resolution: \\{integrity: sha512-)`), "$1planted")
    expect(staleIds(plant("pnpm-lock.yaml", integrity("pure-rand")), "shared")).toEqual(everyId())
    expect(plant("pnpm-lock.yaml", integrity("argparse")).size).toBe(0)
  })

  it("the seed, the case count, the profile and the Node of the run: all", () => {
    for (const options of [{ settings: { ...settings, seed: 8 } }, { settings: { ...settings, cases: 201 } }, { node: "v1" }]) {
      expect(staleIds(compare(before, keysNow(options).keys), "shared")).toEqual(everyId())
    }
  })

  it("the size of the corpus, which decides the nightly case count: only a result that the nightly profile judged", () => {
    const rel = "fixtures/golden/tsir/manifest.json"
    const file = join(root, "fixtures/golden/tsir/apps__void-and-return-record.tsir.json")
    const text = readFileSync(file, "utf8")
    const without = (s: string): string => {
      const manifest = JSON.parse(s) as { modules: string[] }
      return JSON.stringify({ ...manifest, modules: manifest.modules.filter((m) => m !== "apps/void-and-return-record.ts") })
    }
    const lattice = ids((m) => m.id.startsWith("apps/label-lattice.ts#"))
    try {
      const escalated = keysNow({ escalated: true }).keys
      rmSync(file)
      const manifest = readFileSync(join(root, rel), "utf8")
      writeFileSync(join(root, rel), without(manifest))
      const plain = compare(before, keysNow().keys)
      const nightly = compare(escalated, keysNow({ escalated: true }).keys)
      writeFileSync(join(root, rel), manifest)
      expect(lattice.filter((id) => plain.has(id))).toEqual([])
      expect(lattice.filter((id) => nightly.get(id) === "program")).toEqual(lattice)
    } finally {
      writeFileSync(file, text)
    }
  })

  it("the harness is found by following imports: an import that leads nowhere is an error, and the places that load a module by a computed name are these", () => {
    const read = { text: (file: string): string | null => (existsSync(join(REPO, file)) ? readFileSync(join(REPO, file), "utf8") : null), hash: () => "" }
    const { files, packages } = codeClosure(read, HARNESS_ENTRIES)
    expect(() => codeClosure({ ...read, text: (f) => (f === "packages/drt/src/zones.ts" ? null : read.text(f)) }, HARNESS_ENTRIES)).toThrow("packages/drt/src/zones.ts")
    const small: Readonly<Record<string, string>> = { "a.mjs": 'const late = () => import("./b.mjs")\n', "b.mjs": "" }
    expect(codeClosure({ text: (f) => small[f] ?? null, hash: () => "" }, ["a.mjs"]).files).toEqual(["a.mjs", "b.mjs"])
    expect(files.filter((f) => /^packages\/(translate|front|smt)\//.test(f))).toEqual(COMMANDS)
    expect([...new Set(packages.map(([, name]) => name))].sort()).toEqual(["effect", "fast-check"])
    // Each loads the module under test (its TypeScript is in the key), `effect` as that module resolves it, the command
    // (an entry of the closure) or this file's own neighbour. `oracle-build.ts` loads none: it looks for the lakefile of the
    // repository above itself. `schema.ts` starts `schema-thread.ts`, an entry of the closure. A new one here must be followed or be in the key.
    expect(files.filter((f) => /\bimport\((?!\s*["'])|createRequire|import\.meta/.test(read.text(f)!))).toEqual([
      "packages/cli/src/commands/drt.ts", "packages/cli/src/main.ts", "packages/cli/src/pipeline/oracle-build.ts",
      "packages/drt/src/effect.ts", "packages/drt/src/schema-thread.ts", "packages/drt/src/schema.ts", "packages/drt/src/tsrunner.ts", "packages/drt/src/zones.ts",
      // It only finds the program of the compiler.
      "packages/front/src/tsapi/compiler-program.ts",
    ])
  })
})

describe("a run repeats exactly the stale mutants and writes what a complete run writes (T-P6-402)", () => {
  const OTHER = "lean/TsLeanCorpus/Apps/Other.lean"
  const other = (n: number): string => `import TsLean\n-- generated from apps/other.ts\ndef other (x : TsLean.JsNum) := do\n  let r ← TsLean.JsNum.add x (TsLean.JsNum.int ${n})\n  let s ← TsLean.JsNum.lt r (TsLean.JsNum.int 5)\n`
  /** The backward program as an app, a second module with no golden, and one library file. */
  const lightRoot = (): string => {
    const root = tempDir("tsl-drt-key-root-")
    const app = appCorpus()
    for (const [rel, text] of Object.entries(app.lean)) write(root, `lean/${rel}`, text)
    for (const [rel, text] of Object.entries(app.goldens)) write(root, `fixtures/golden/tsir/${rel}`, text)
    write(root, `fixtures/${APP_PATH}`, app.source)
    write(root, OTHER, other(1))
    write(root, "lean/TsLean.lean", "-- the library\n")
    for (const rel of PROGRAM_SOURCES) write(root, rel, readFileSync(join(REPO, rel), "utf8"))
    return root
  }
  const sources = (dir: string, modules: readonly string[] = [APP_PATH, "apps/other.ts"]): string[] => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".lean") ? [readFileSync(join(d, e.name), "utf8")] : []))
    return walk(join(dir, "lean/TsLeanCorpus/Apps")).filter((text) => modules.some((m) => text.includes(m)))
  }
  /** A gate whose answer depends on the text its modules were built from: a run on changed sources diverges, at a case that
   * the text decides. Some mutants of the second module are seen only by the nightly profile. `runs`: the PR runs on a changed tree. `during`: called at each of them. */
  const gate = (root: string, during: () => void = () => {}, blind = false) => {
    const plain = (modules: readonly string[]): string => sources(root, modules).join("\0")
    const state = { runs: 0, raw: false, copies: new Set<string>() }
    const drt = async (_repo: string, _root: string, dir: string, modules: readonly string[], args: { profile: string; tsir: string }) => {
      // Every run, that of the unmutated tree and the nightly ones too, is given the copy the keys are made of.
      state.copies.add(JSON.stringify([...runGoldens(args.tsir)]))
      state.raw ||= readdirSync(args.tsir).some((name) => readFileSync(join(args.tsir, name), "utf8") !== runGoldens(args.tsir).get(name))
      const text = sources(dir, modules).join("\0")
      const mutated = text !== plain(modules)
      if (mutated) {
        if (args.profile === "pr") state.runs += 1
        during()
      }
      const at = [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7)
      const keys = modules.flatMap((m) => (m === APP_PATH ? MODULE.functions.map((f) => `v:${APP_PATH}#${f.name}`) : [`v:${m}#other`]))
      const seen = !blind && mutated && (args.profile === "nightly" || modules.includes(APP_PATH) || at % 2 === 0)
      const divergences = seen ? keys.flatMap((key) => ["ok/ok", "post/ok", "post/throw"].map((kind) => ({ key, kind, status: "confirmed", caseIndex: at, occurrences: 1, input: [], minimal: null, detail: kind }))) : []
      const report = {
        format: "tsl-drt-report/2", modules: [], profile: args.profile, seed: 1592606800, casesPerFunction: 200, timeoutMs: 5000, verdict: seen ? "fail" : "pass",
        totals: { exported: keys.length, compared: keys.length, functions: keys.length, cases: 10, agree: 10, ok: 10, throw: 0, outOfModel: 0, outside: {}, divergences: divergences.length, flaky: 0, harness: 0 },
        functions: keys.map((key) => ({ key, seed: 1, cases: 10, distinctInputs: 10, ok: 10, throw: 0, outOfModel: 0, outside: {}, outOfModelRatio: 0, divergences: 0, harness: 0 })),
        notRun: [], warnings: [], blindSpots: [], divergences, harness: seen ? keys.map((key) => ({ key, caseIndex: at, input: [], detail: "short" })) : [],
      }
      return { code: 0, report, log: "" }
    }
    return { state, deps: { build: async () => ({ ok: true, log: "" }), drt } }
  }
  /** `main(argv)` on `root`: the exit code, how many mutants ran, and what was printed. */
  const runMain = async (root: string, argv: readonly string[], during?: () => void, { blind = false, register }: { readonly blind?: boolean; readonly register?: Readonly<Record<string, string>> } = {}) => {
    const { state, deps } = gate(root, during, blind)
    const lines: string[] = []
    const spies = (["log", "error"] as const).map((k) => vi.spyOn(console, k).mockImplementation((...a) => void lines.push(a.join(" "))))
    try {
      return { code: await main(["--root", root, "--jobs", "2", ...argv], register === undefined ? deps : { ...deps, register }), runs: state.runs, copies: state.copies, raw: state.raw, text: lines.join("\n") }
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
  }
  const read = (root: string, rel = DEFAULT_OUT): string => readFileSync(join(root, rel), "utf8")
  const reportOf = (root: string): KeyedReport => JSON.parse(read(root)) as KeyedReport
  const save = (root: string, report: KeyedReport): void => write(root, DEFAULT_OUT, `${JSON.stringify(report, null, 2)}\n`)
  const reachable = (r: KeyedReport): number => r.mutants.filter((m) => m.status !== "unreachable").length

  it("a complete run, then nothing to do, then one changed module: only its mutants run, and the bytes are those of --all", async () => {
    const root = lightRoot()
    const first = await runMain(root, [])
    expect(first.code).toBe(0)
    const r = reportOf(root)
    expect(first.runs).toBe(reachable(r))
    expect([...first.copies]).toEqual([JSON.stringify([...runGoldens(join(root, "fixtures/golden/tsir"))])])
    expect(first.raw).toBe(false)
    // A result of the nightly profile depends on the nightly case count, and says so.
    const nightly = r.mutants.filter((m) => m.profile === "nightly")
    expect(nightly.length).toBeGreaterThan(0)
    for (const m of r.mutants) expect("nightly case count" in r.inputs.program[m.key.program]!).toBe(nightly.includes(m))
    expect(checkFresh(root).code).toBe(0)

    const again = await runMain(root, [])
    expect({ code: again.code, runs: again.runs }).toEqual({ code: 0, runs: 0 })
    expect(reportOf(root)).toEqual(r)

    write(root, OTHER, other(2))
    const stale = checkFresh(root)
    expect(stale.code).toBe(1)
    expect(stale.message).toContain(OTHER)
    const partial = await runMain(root, [])
    const now = reportOf(root)
    const covers = now.mutants.filter((m) => m.modules?.includes("apps/other.ts") === true)
    expect(partial.runs).toBe(covers.length)
    expect(partial.runs).toBeGreaterThan(0)
    expect(partial.runs).toBeLessThan(first.runs)
    const all = await runMain(root, ["--all", "--out", "all.json"])
    expect(all.runs).toBe(first.runs)
    expect(read(root, "all.json")).toBe(read(root))
    expect((await runMain(root, ["--all"])).runs).toBe(first.runs)
    expect(read(root, "all.json")).toBe(read(root))
    expect(read(root)).not.toBe(`${JSON.stringify(r, null, 2)}\n`)
    expect(checkFresh(root).code).toBe(0)
  })

  it("a change that every result shares: --check-fresh and a run see all of them; under --scope program they are kept with their old key, and the check says so", async () => {
    const root = lightRoot()
    await runMain(root, [])
    const old = reportOf(root)
    write(root, "lean/TsLean.lean", "-- the library, changed\n")
    const strict = checkFresh(root)
    expect(strict.code).toBe(1)
    expect(strict.message).toContain(`${old.mutants.length} of ${old.mutants.length} results were measured before a change`)
    expect(strict.message).toContain("changed since: lean/TsLean.lean")
    const lenient = checkFresh(root, DEFAULT_OUT, undefined, { scope: "program" })
    expect(lenient.code).toBe(0)
    expect(lenient.message).not.toContain("is fresh")
    expect(lenient.message).toContain(`${old.mutants.length} of ${old.mutants.length} results were measured before a change`)
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    // The step says every status of the report and holds what was not compared to the ceiling (T-P6-411).
    const uncompared = old.mutants.filter((m) => m.status === "uncompared").length
    const uncaught = (status: string) => old.mutants.filter((m) => m.status === status).length
    const ceiling = (n: number) => write(root, ".reports/tsl/drt/ceilings.json", JSON.stringify({ format: "tsl-drt-ceilings/1", exportedFunctionsNotCompared: [], modulesWithNothingCompared: [], mutantsNotCompared: n, mutantsOutsideOnly: uncaught("outside-only"), mutantsUnreachable: uncaught("unreachable") }))
    ceiling(uncompared)
    expect(await step86({ root })).toBe(0)
    expect(log.mock.calls.join("\n")).toContain("changed since: lean/TsLean.lean")
    expect(log.mock.calls.join("\n")).toMatch(new RegExp(`drt-mutation: ${old.mutants.length} mutants: \\d+ killed.*, ${uncompared} not compared, .* over all`))
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    ceiling(uncompared + 1)
    expect(await step86({ root })).toBe(1)
    expect(error.mock.calls.join("\n")).toContain(`${uncompared} mutants not compared, fewer than the ${uncompared + 1}`)
    error.mockRestore()
    log.mockRestore()

    // One module changes too: only its results are repeated, and the report says for each what it was measured with.
    write(root, OTHER, other(2))
    expect(checkFresh(root, DEFAULT_OUT, undefined, { scope: "program" }).code).toBe(1)
    const partial = await runMain(root, ["--scope", "program"])
    const mixed = reportOf(root)
    const repeated = mixed.mutants.filter((m) => m.modules?.includes("apps/other.ts") === true)
    expect(partial.runs).toBe(repeated.length)
    expect(Object.keys(mixed.inputs.shared).length).toBeGreaterThan(Object.keys(old.inputs.shared).length)
    for (const m of mixed.mutants) {
      const was = old.mutants.find((x) => x.id === m.id)
      if (!repeated.includes(m)) expect(m).toEqual(was)
      else expect(m.key.shared).not.toBe(was?.key.shared)
    }
    expect(checkFresh(root, DEFAULT_OUT, undefined, { scope: "program" }).code).toBe(0)
    expect(checkFresh(root).code).toBe(1)
    // The report itself names the older ones, for a reader who opens it.
    const olderIds = mixed.mutants.filter((m) => !repeated.includes(m)).map((m) => m.id)
    expect(old.olderThanShared).toEqual({ results: 0, changed: [], mutants: [] })
    expect(mixed.olderThanShared).toEqual({ results: olderIds.length, changed: ["lean/TsLean.lean"], mutants: olderIds })
    expect(mixed.claim).toContain("not under those of the commit that holds this file")
    expect(partial.text).toContain(`${olderIds.length} result(s) are older than an input all results share`)
    const { olderThanShared: _older, ...silent } = mixed
    save(root, silent as KeyedReport)
    expect(checkFresh(root, DEFAULT_OUT, undefined, { scope: "program" }).code).toBe(2)
    save(root, mixed)

    const all = await runMain(root, [])
    expect(all.runs).toBe(reachable(mixed) - repeated.length)
    expect(reportOf(root).olderThanShared.results).toBe(0)
    expect(checkFresh(root).code).toBe(0)
  })

  it("a sample keeps nothing of the committed report unless --from names it", async () => {
    const root = lightRoot()
    await runMain(root, [])
    const sample = ["--only", "apps/other.ts#", "--out", "sample.json"]
    const plain = await runMain(root, sample)
    expect(plain.runs).toBeGreaterThan(0)
    const bytes = read(root, "sample.json")
    const from = await runMain(root, [...sample, "--from", DEFAULT_OUT])
    expect(from.runs).toBe(0)
    expect(read(root, "sample.json")).toBe(bytes)
    expect((await runMain(root, [...sample, "--from", "missing.json"])).code).toBe(2)
    // Other settings are other results.
    expect((await runMain(root, [...sample, "--from", DEFAULT_OUT, "--cases", "7"])).runs).toBe(plain.runs)
  })

  it("an error is no result: it is repeated although its key is current", async () => {
    const root = lightRoot()
    await runMain(root, [])
    const r = reportOf(root)
    const id = r.mutants.find((m) => m.status === "killed")!.id
    save(root, { ...r, mutants: r.mutants.map((m) => (m.id === id ? { ...m, status: "error" } : m)) })
    expect((await runMain(root, [])).runs).toBe(1)
    expect(reportOf(root)).toEqual(r)
  })

  it("a mutant whose build failed for a reason of the machine is an error, which the next run repeats; one that Lean refuses has no program and is kept", async () => {
    const root = lightRoot()
    const plain = sources(root).join("\0")
    const failing = (log: string) => ({ ...gate(root).deps, build: async (dir: string) => (sources(dir).join("\0") === plain ? { ok: true, log: "" } : { ok: false, log }) })
    const run = async (log: string): Promise<KeyedReport["mutants"]> => {
      vi.spyOn(console, "log").mockImplementation(() => {})
      await main(["--root", root, "--jobs", "2", "--all"], failing(log))
      vi.restoreAllMocks()
      return reportOf(root).mutants.filter((m) => m.id.startsWith("apps/other.ts#"))
    }
    for (const log of ["LeanToolchainError: lake was terminated by SIGKILL (lake build tsl-oracle)", "error: Lean exited with code 137", "error: no space left on device"]) {
      const mutants = await run(log)
      expect(mutants.length).toBeGreaterThan(0)
      expect(new Set(mutants.map((m) => m.status))).toEqual(new Set(["error"]))
    }
    expect((await runMain(root, [])).runs).toBeGreaterThan(0)
    expect(reportOf(root).mutants.some((m) => m.status === "error")).toBe(false)
    expect(new Set((await run(`warning: x\nerror: ${OTHER}:3:7: type mismatch`)).map((m) => m.status))).toEqual(new Set(["stillborn"]))
  })

  it("an input that changes while the run is under way: exit 2, the input is named and nothing is written", async () => {
    const root = lightRoot()
    const ran = await runMain(root, [], () => write(root, `fixtures/${APP_PATH}`, "// changed under the run\n"))
    expect(ran.code).toBe(2)
    expect(ran.text).toContain(`fixtures/${APP_PATH}`)
    expect(existsSync(join(root, DEFAULT_OUT))).toBe(false)
  })

  it("the nightly case count that changes during the run stops it when a result was judged under it", async () => {
    const root = lightRoot()
    const golden = Object.keys(appCorpus().goldens).find((f) => f !== "manifest.json")!
    const fewer = appCorpus((name) => name === "bump").goldens[golden]!
    const sample = ["--only", "apps/other.ts#", "--out", "sample.json"]
    const ran = await runMain(root, sample, () => write(root, `fixtures/golden/tsir/${golden}`, fewer))
    expect(ran.text).toContain("nightly case count")
    expect(ran.code).toBe(2)
    expect(existsSync(join(root, "sample.json"))).toBe(false)
  })

  it("a report whose keys and inputs do not belong together is refused", async () => {
    const root = lightRoot()
    await runMain(root, [])
    const r = reportOf(root)
    const [hash, inputs] = Object.entries(r.inputs.shared)[0]!
    save(root, { ...r, inputs: { ...r.inputs, shared: { ...r.inputs.shared, [hash]: { ...inputs, "lean/TsLean.lean": "0".repeat(16) } } } })
    expect(checkFresh(root).message).toContain("inputs.shared is not what the keys were made of")
    expect(checkFresh(root).code).toBe(1)
    const orphan = { "lean/TsLean.lean": "0".repeat(16) }
    save(root, { ...r, inputs: { ...r.inputs, shared: { ...r.inputs.shared, [setHash(orphan)]: orphan } } })
    expect(checkFresh(root).message).toContain("inputs.shared is not what the keys were made of")
    const { key: _key, ...bare } = r.mutants[0]!
    save(root, { ...r, mutants: [bare as KeyedReport["mutants"][number], ...r.mutants.slice(1)] })
    expect(checkFresh(root).code).toBe(2)
  })

  it("the register of equivalences is compared too, and a changed claim needs no run", async () => {
    const root = lightRoot()
    await runMain(root, [])
    const r = reportOf(root)
    const id = r.mutants.find((m) => m.status === "killed")!.id
    expect(checkFresh(root, DEFAULT_OUT, undefined, { claims: { [id]: "no input tells them apart" } }).message).toContain("1 equivalence claim(s) are not those of the register")
    expect(checkFresh(root, DEFAULT_OUT, undefined, { claims: { "no such mutant": "x" } }).message).toContain("the register gives 1")
    save(root, { ...r, mutants: r.mutants.map((m) => (m.id === id ? { ...m, equivalence: "gone from the register" } : m)) })
    expect(checkFresh(root).code).toBe(1)
    expect((await runMain(root, [])).runs).toBe(0)
    expect(checkFresh(root).code).toBe(0)
  })

  /** A run on a scratch root whose report has a survivor with the claim `had` in place of a killed mutant, where the register has `has`; `older`: under `--scope program`,
   * after a change of the library. `blind`: the gate sees no mutant. */
  const withSurvivor = async (had: string | null, has: string | null, { older = true, blind = false } = {}) => {
    const root = lightRoot()
    await runMain(root, [])
    const r = reportOf(root)
    const { id } = r.mutants.find((m) => m.status === "killed" && m.profile !== "nightly")!
    save(root, { ...r, mutants: r.mutants.map((m) => (m.id === id ? { ...m, status: "survived", equivalence: had } : m)) })
    if (older) write(root, "lean/TsLean.lean", "-- the library, changed\n")
    const run = await runMain(root, older ? ["--scope", "program"] : [], undefined, { blind, register: has === null ? {} : { [id]: has } })
    const now = reportOf(root)
    return { code: run.code, runs: run.runs, text: run.text, complete: now.mutants.length === r.mutants.length, now: now.mutants.find((m) => m.id === id)! }
  }
  const REPEATED = "1 mutant(s) repeated (1 that survived and whose claim came into the register or left it)"

  it.each([true, false])("a survivor whose claim has left the register is repeated, and the report has its new status; older than the library: %s (T-P6-683)", async (older) => {
    const { code, runs, text, complete, now } = await withSurvivor("no input tells them apart", null, { older })
    expect({ code, runs, complete }).toEqual({ code: 0, runs: 1, complete: true })
    expect(text).toContain(REPEATED)
    expect(now).toMatchObject({ status: "killed", equivalence: null })
  })

  it("one whose claim stands, in the same words or in others, is not repeated (T-P6-683)", async () => {
    for (const has of ["no input tells them apart", "other words"]) {
      const { code, runs, now } = await withSurvivor("no input tells them apart", has)
      expect({ code, runs }).toEqual({ code: 0, runs: 0 })
      expect(now).toMatchObject({ status: "survived", equivalence: has })
    }
  })

  it("one that survives again without a claim fails the run, and one that gets a claim only now is repeated before it is accepted (T-P6-683)", async () => {
    const again = await withSurvivor("no input tells them apart", null, { blind: true })
    expect({ code: again.code, complete: again.complete }).toEqual({ code: 1, complete: true })
    expect(again.text).toContain(REPEATED)
    expect(again.now).toMatchObject({ status: "survived", equivalence: null })
    const fresh = await withSurvivor(null, "no input tells them apart", { blind: true })
    expect(fresh.code).toBe(0)
    expect(fresh.text).toContain(REPEATED)
    expect(fresh.now).toMatchObject({ status: "survived", equivalence: "no input tells them apart" })
    // The gate sees this one: the new claim is false, and the run says so.
    const wrong = await withSurvivor(null, "no input tells them apart")
    expect(wrong.code).toBe(1)
    expect(wrong.now).toMatchObject({ status: "killed" })
  })

  it("no result is kept from a report without keys", async () => {
    const root = lightRoot()
    const first = await runMain(root, [])
    const { inputs: _inputs, ...r } = reportOf(root)
    write(root, DEFAULT_OUT, JSON.stringify({ ...r, format: "tsl-drt-mutation/0", corpus: "0".repeat(16), mutants: r.mutants.map(({ key: _key, ...m }) => m) }))
    expect((await runMain(root, [])).runs).toBe(first.runs)
  })
})
