import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { reportOf, runVerify, validateReport } from "../src/commands/verify.ts"
import type { ReportFailure, ReportStep } from "../src/commands/verify.ts"
import { LeanToolchainError, LeanToolchainMissing, LeanToolchainTimeout, WORKSPACE_LAKEFILE_HEADER, emptyWorkspace, prepareProofs, prepareWorkspace, proofsWorkspace } from "../src/lean/index.ts"
import { UnrecordedLeanCall, decodeScenario, encodeScenario, materializeScenario, recordedToolchain } from "../src/lean/recording.ts"
import type { LeanRun, LeanToolchain, WorkspaceSpec } from "../src/lean/index.ts"
import { CORPUS, PROJECT_LEAN_ROOT, projectLayout } from "../src/pipeline/layout.ts"
import { declarationsBehind, indexMaps, lakeFailures, typesByShape } from "../src/pipeline/locate.ts"
import { runSteps, skipped, step } from "../src/pipeline/steps.ts"
import type { StepOutcome } from "../src/pipeline/steps.ts"
import { corpusTarget, projectTarget } from "../src/pipeline/target.ts"
import type { VerifyTarget } from "../src/pipeline/target.ts"
import { EMPTY_MANIFEST, runVerifyPipeline } from "../src/pipeline/verify.ts"
import { DRIVERS } from "./fixtures/lean/drivers.ts"
import type { VerifyPipelineResult } from "./fixtures/lean/drivers.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

/* T-PIPE-04: the one verify pipeline, at its interface. No Lean is touched:
 * the Lean steps replay recorded scenarios (T-PIPE-03) and everything else
 * runs for real (the TypeScript checker, the translator, the file system).
 * The corpus digest run and the real project runs are `verify.test.ts`. */

const REPO = resolve(import.meta.dirname, "../../..")
const SCENARIO_DIR = join(REPO, "packages/cli/test/fixtures/lean")

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})
const temp = (prefix = "tsl-pipeline-"): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  scratch.push(dir)
  return dir
}
const write = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}
const exists = (path: string): boolean => {
  try {
    return readdirSync(join(path, "..")).includes(path.split("/").pop()!)
  } catch {
    return false
  }
}

/** A toolchain that fails the test if the pipeline touches Lean. */
const NO_LEAN: LeanToolchain = {
  id: "no-lean",
  build: () => {
    throw new Error("the pipeline asked for lake build")
  },
  elaborate: () => {
    throw new Error("the pipeline asked for lean in the project")
  },
  inspect: () => {
    throw new Error("the pipeline asked for lean")
  },
  version: () => {
    throw new Error("the pipeline asked for the Lean version")
  },
}

const TSCONFIG = JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] })

/* ---------------- layout ---------------- */

describe("projectLayout: the one tsconfig → project derivation", () => {
  it("is the tsconfig's own directory, with the tsconfig named relative to it, whatever the tsconfig is called", () => {
    for (const [path, dir, tsconfig] of [
      ["/work/app/tsconfig.json", "/work/app", "tsconfig.json"],
      ["/work/app/tsconfig.src.json", "/work/app", "tsconfig.src.json"],
      ["/work/app/packages/core/tsconfig.build.json", "/work/app/packages/core", "tsconfig.build.json"],
    ] as const) {
      const p = projectLayout(path)
      expect([p.dir, p.tsconfig], path).toEqual([dir, tsconfig])
      expect(p.layout, path).toEqual({ tsconfig, sourceRoot: ".", scope: ".", leanRoot: PROJECT_LEAN_ROOT, provenance: null })
    }
    expect(projectLayout("/work/app/tsconfig.json", "Mine").layout.leanRoot).toBe("Mine")
  })

  it("resolves a relative path against the working directory", () => {
    const p = projectLayout(CORPUS.tsconfig)
    expect(p.dir).toBe(resolve(CORPUS.sourceRoot))
    expect(p.tsconfig).toBe("tsconfig.json")
  })

  it("states the repository corpus once: its report layout agrees with its parts", () => {
    expect(CORPUS.layout).toEqual({ tsconfig: CORPUS.tsconfig, sourceRoot: CORPUS.sourceRoot, scope: CORPUS.scope, leanRoot: CORPUS.leanRoot, provenance: CORPUS.provenance })
    expect(CORPUS.scope).toBe(`${CORPUS.sourceRoot}/${CORPUS.scopePrefix.replace(/\/$/, "")}`)
    expect(CORPUS.tsconfig).toBe(CORPUS.source)
  })
})

/* ---------------- the workspace ---------------- */

describe("prepareWorkspace: the generated Lake workspace (T-P2-43, T-P2-58)", () => {
  /** A repository stand-in: its lean-toolchain is all `prepareWorkspace` reads from it. */
  const repoDir = (): string => {
    const dir = temp("tsl-pipeline-repo-")
    writeFileSync(join(dir, "lean-toolchain"), "leanprover/lean4:v0.0.0\n")
    return dir
  }
  const spec = (repository: string, over: Partial<WorkspaceSpec> = {}): WorkspaceSpec => ({ repository, packageName: "effect-lean", root: "TsLeanProject", oracle: null, ...over })
  const manifest = (dir: string): string => join(dir, "lake-manifest.json")
  const lakeManifest = (packageDir: string): string =>
    JSON.stringify({ version: "1.2.0", packagesDir: ".lake/packages", packages: [{ type: "path", scope: "", name: "«effect-lean»", manifestFile: "lake-manifest.json", inherited: false, dir: packageDir, configFile: "lakefile.toml" }], name: "«tsl-verify-tsleanproject»", lakeDir: ".lake", fixedToolchain: false })

  it("writes the lakefile and the toolchain into a new directory", () => {
    const repo = repoDir()
    const dir = join(temp(), "ws")
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    expect(readFileSync(join(dir, "lean-toolchain"), "utf8")).toBe("leanprover/lean4:v0.0.0\n")
    expect(readFileSync(join(dir, "lakefile.toml"), "utf8")).toBe([
      "# Generated by `ts-lean verify --project` (T-P2-43); do not edit.",
      'name = "tsl-verify-tsleanproject"',
      "enableArtifactCache = false",
      "",
      "[[require]]",
      'name = "effect-lean"',
      `path = ${JSON.stringify(repo)}`,
      "",
      "[[lean_lib]]",
      'name = "TsLeanProject"',
      'srcDir = "."',
      "",
    ].join("\n"))
  })

  it("names a proof library by its directory relative to the workspace", () => {
    const repo = repoDir()
    const base = temp()
    const dir = join(base, "ws")
    mkdirSync(join(base, "proofs"))
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    const own = readFileSync(join(dir, "lakefile.toml"), "utf8")
    prepareProofs(dir, spec(repo), "Mine", join(base, "proofs"))
    // It is a package of its own: the generated one does not name it.
    expect(readFileSync(join(dir, "lakefile.toml"), "utf8")).toBe(own)
    expect(readFileSync(join(proofsWorkspace(dir), "lakefile.toml"), "utf8")).toBe([
      "# Generated by `ts-lean verify --project` (T-P6-472); do not edit.",
      'name = "Mine"',
      "enableArtifactCache = false",
      "",
      "[[require]]",
      'name = "tsl-verify-tsleanproject"',
      `path = ${JSON.stringify(dir)}`,
      "",
      "[[require]]",
      'name = "effect-lean"',
      `path = ${JSON.stringify(repo)}`,
      "",
      "[[lean_lib]]",
      'name = "Mine"',
      'srcDir = "../../proofs"',
      "",
    ].join("\n"))
    // A second run begins with nothing of the first.
    writeFileSync(join(proofsWorkspace(dir), "left"), "")
    prepareProofs(dir, spec(repo), "Mine", join(base, "proofs"))
    expect(readdirSync(proofsWorkspace(dir)).sort()).toEqual(["lake-manifest.json", "lakefile.toml", "lean-toolchain"])
  })

  it("writes the tsl-oracle executable stanza (T-RUN-04) after the libraries, with the header and requirement unchanged; none without an oracle", () => {
    const repo = repoDir()
    const base = temp()
    const dir = join(base, "ws")
    expect(prepareWorkspace(dir, spec(repo, { oracle: { exe: "tsl-oracle", root: "TsLeanProject.Oracle" } }))).toBeNull()
    expect(readFileSync(join(dir, "lakefile.toml"), "utf8")).toBe([
      "# Generated by `ts-lean verify --project` (T-P2-43); do not edit.",
      'name = "tsl-verify-tsleanproject"',
      "enableArtifactCache = false",
      "",
      "[[require]]",
      'name = "effect-lean"',
      `path = ${JSON.stringify(repo)}`,
      "",
      "[[lean_lib]]",
      'name = "TsLeanProject"',
      'srcDir = "."',
      "",
      "[[lean_exe]]",
      'name = "tsl-oracle"',
      'root = "TsLeanProject.Oracle"',
      "",
    ].join("\n"))
    // A workspace without an oracle has no executable stanza at all.
    const plain = join(base, "ws3")
    expect(prepareWorkspace(plain, spec(repo))).toBeNull()
    expect(readFileSync(join(plain, "lakefile.toml"), "utf8")).not.toContain("lean_exe")
  })

  it("the guards are unchanged by an oracle: a foreign lakefile.toml is still refused, nothing written", () => {
    const repo = repoDir()
    const dir = join(temp(), "ws")
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "lakefile.toml"), 'name = "mine"\n')
    expect(prepareWorkspace(dir, spec(repo, { oracle: { exe: "tsl-oracle", root: "TsLeanProject.Oracle" } }))?.problem).toMatch(/its lakefile\.toml would be overwritten/)
    expect(readFileSync(join(dir, "lakefile.toml"), "utf8")).toBe('name = "mine"\n')
  })

  it("removes a manifest that pins the repository at another directory (T-P2-58), then writes", () => {
    const repo = repoDir()
    const dir = temp()
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    writeFileSync(manifest(dir), lakeManifest("/elsewhere/effect-lean"))
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    expect(exists(manifest(dir))).toBe(false)
    expect(readFileSync(join(dir, "lakefile.toml"), "utf8")).toContain(`path = ${JSON.stringify(repo)}`)
  })

  it("keeps a manifest that pins the repository", () => {
    const repo = repoDir()
    const dir = temp()
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    writeFileSync(manifest(dir), lakeManifest(repo))
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    expect(readFileSync(manifest(dir), "utf8")).toBe(lakeManifest(repo))
  })

  it("keeps a manifest that does not pin the repository at all (Lake extends it)", () => {
    const repo = repoDir()
    const dir = temp()
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    const text = JSON.stringify({ version: "1.2.0", packages: [], name: "x" })
    writeFileSync(manifest(dir), text)
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    expect(readFileSync(manifest(dir), "utf8")).toBe(text)
  })

  it("removes a manifest that does not parse or is not a manifest", () => {
    const repo = repoDir()
    const dir = temp()
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    for (const junk of ["{not json", "[]", JSON.stringify({ version: "1.2.0" })]) {
      writeFileSync(manifest(dir), junk)
      expect(prepareWorkspace(dir, spec(repo)), junk).toBeNull()
      expect(exists(manifest(dir)), junk).toBe(false)
    }
  })

  it("follows a symlinked spelling of the same repository directory", () => {
    const repo = repoDir()
    const dir = temp()
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    // A path with a `.` segment is another spelling of the same directory.
    writeFileSync(manifest(dir), lakeManifest(`${repo}/./`))
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
    expect(exists(manifest(dir))).toBe(true)
  })

  it("refuses a foreign lakefile.toml: a problem, nothing written, nothing removed", () => {
    const repo = repoDir()
    const dir = temp()
    write(dir, { "lakefile.toml": 'name = "mine"\n', "lake-manifest.json": lakeManifest("/elsewhere/effect-lean") })
    const result = prepareWorkspace(dir, spec(repo))
    expect(result?.problem).toMatch(/is not a workspace ts-lean verify generated: its lakefile\.toml would be overwritten/)
    expect(readFileSync(join(dir, "lakefile.toml"), "utf8")).toBe('name = "mine"\n')
    expect(exists(manifest(dir))).toBe(true)
    expect(exists(join(dir, "lean-toolchain"))).toBe(false)
  })

  it("refuses a lakefile.lean (Lake would run it): a problem, nothing written", () => {
    const repo = repoDir()
    const dir = temp()
    write(dir, { "lakefile.lean": "import Lake\n" })
    expect(prepareWorkspace(dir, spec(repo))?.problem).toMatch(/has a lakefile\.lean, which Lake would run/)
    expect(readdirSync(dir)).toEqual(["lakefile.lean"])
  })

  it("refuses a foreign lean-toolchain, and accepts one equal to the repository's", () => {
    const repo = repoDir()
    const dir = temp()
    write(dir, { "lean-toolchain": "leanprover/lean4:v9.9.9\n" })
    expect(prepareWorkspace(dir, spec(repo))?.problem).toMatch(/its lean-toolchain would be overwritten/)
    expect(readFileSync(join(dir, "lean-toolchain"), "utf8")).toBe("leanprover/lean4:v9.9.9\n")
    write(dir, { "lean-toolchain": "leanprover/lean4:v0.0.0\n" })
    expect(prepareWorkspace(dir, spec(repo))).toBeNull()
  })
})

describe("emptyWorkspace: what Lake made in the generated workspace is of this run (T-P6-513)", () => {
  const ROOT = "TsLeanProject"
  const repo = (): string => {
    const dir = temp("tsl-pipeline-repo-")
    writeFileSync(join(dir, "lean-toolchain"), "leanprover/lean4:v0.0.0\n")
    return dir
  }
  const LAKES = { "lake-manifest.json": "{}", ".lake/build/lib/lean/TsLeanProject/Index.olean": "of another program", ".lake/package-overrides.json": "{}", ".lake/config/x/lakefile.olean": "" }
  /** What an earlier run left, or a project brought. */
  const FILLED = { "lakefile.toml": `${WORKSPACE_LAKEFILE_HEADER}\nname = "x"\n`, "lean-toolchain": "leanprover/lean4:v0.0.0\n", "tsir/manifest.json": "{}", "TsLeanProject.lean": "", "TsLeanProject/Lib/Index.lean": "", ...LAKES }
  const unchanged = (dir: string, files: Readonly<Record<string, string>>): void => {
    for (const [name, text] of Object.entries(files)) expect(readFileSync(join(dir, name), "utf8"), name).toBe(text)
  }

  it("removes the manifest and the folder of Lake, with the compiled files, and nothing else", () => {
    const dir = temp()
    write(dir, FILLED)
    expect(emptyWorkspace(dir, repo(), ROOT)).toBeNull()
    expect(readdirSync(dir).sort()).toEqual(["TsLeanProject", "TsLeanProject.lean", "lakefile.toml", "lean-toolchain", "tsir"])
    const { "tsir/manifest.json": manifest, "TsLeanProject/Lib/Index.lean": index } = FILLED
    unchanged(dir, { "tsir/manifest.json": manifest, "TsLeanProject/Lib/Index.lean": index })
    // New, empty, or left by a run that ended before its build.
    const early = temp()
    write(early, { "tsir/manifest.json": "{}", "TsLeanProject.lean": "" })
    for (const each of [join(temp(), "ws"), temp(), early]) expect(emptyWorkspace(each, repo(), ROOT)).toBeNull()
  })

  it("refuses a link in the place of what is generated, in Lake's folder, and as the workspace: nothing is removed", () => {
    const users = temp()
    const theirs = { "kept.lean": "the user's", "lakefile.toml": FILLED["lakefile.toml"], ".lake/kept.txt": "" }
    write(users, theirs)
    const link = join(temp(), "ws")
    symlinkSync(users, link)
    expect(emptyWorkspace(link, repo(), ROOT)?.problem).toMatch(/: it is a link or a file;/)
    for (const [name, problem] of [[".lake", /: \.lake in it is no folder;/], ["tsir", /: tsir in it is no folder;/], [ROOT, /: TsLeanProject in it is no folder;/], ["TsLeanProject.lean", /: TsLeanProject\.lean in it is no file;/], ["lake-manifest.json", /: lake-manifest\.json in it is no file;/], [".lake/build/lib/Evil", /: \.lake\/build\/lib\/Evil in it is a link;/]] as const) {
      const dir = temp()
      write(dir, { "lakefile.toml": FILLED["lakefile.toml"], ...(name.startsWith(".lake/") ? { ".lake/build/lib/a.olean": "" } : {}) })
      symlinkSync(users, join(dir, name))
      expect(emptyWorkspace(dir, repo(), ROOT)?.problem, name).toMatch(problem)
      unchanged(join(dir, name), theirs)
    }
  })

  it("refuses a folder that has something neither verify nor Lake puts there, and names it: nothing is removed", () => {
    const cases: readonly (readonly [Readonly<Record<string, string>>, string, RegExp])[] = [
      [{ ...FILLED, "notes.md": "" }, ROOT, /: it has notes\.md, which is not generated for the namespace TsLeanProject;/],
      // A name that every object of JavaScript has is no name of ours.
      [{ ...FILLED, "constructor/notes.md": "" }, ROOT, /: it has constructor, which is not generated for the namespace TsLeanProject;/],
      [FILLED, "Other", /: it has TsLeanProject(?:\.lean)?, which is not generated for the namespace Other;/],
      [{ ".lake/package-overrides.json": "{}" }, ROOT, /: it has \.lake and no lakefile\.toml;/],
      [{ "lake-manifest.json": "{}" }, ROOT, /: it has lake-manifest\.json and no lakefile\.toml;/],
      [{ ...FILLED, "lakefile.toml": 'name = "mine"\n' }, ROOT, /its lakefile\.toml would be overwritten/],
      [{ ...FILLED, "lakefile.lean": "import Lake\n" }, ROOT, /has a lakefile\.lean/],
    ]
    for (const [files, root, problem] of cases) {
      const dir = temp()
      write(dir, files)
      expect(emptyWorkspace(dir, repo(), root)?.problem).toMatch(problem)
      unchanged(dir, files)
    }
  })
})

/* ---------------- the steps and the skip rule ---------------- */

describe("runSteps: the skip rule, once", () => {
  const ok = <T>(name: StepOutcome<T>["step"], value: T): StepOutcome<T> => step(name, "pass", `${name} ok`, [], value)
  const plan = (over: Partial<Parameters<typeof runSteps<string, string, string>>[0]>) => ({
    translateNeedsExtract: true,
    extract: async () => ok("extract", "tsir"),
    translate: () => ok("translate", "lean"),
    build: () => ok("build", "built"),
    audit: () => ok("audit", "audited" as unknown),
    theorems: () => ok("theorems", "theorems" as unknown),
    ...over,
  })
  const summary = (steps: readonly StepOutcome<unknown>[]): string[] => steps.map((s) => `${s.step}:${s.status}`)

  it("runs all five in order when nothing fails", async () => {
    expect(summary(await runSteps(plan({})))).toEqual(["extract:pass", "translate:pass", "build:pass", "audit:pass", "theorems:pass"])
  })

  it("project: a refused extraction skips translate, build, audit and theorems, and none of them runs", async () => {
    const calls: string[] = []
    const steps = await runSteps(plan({
      extract: async () => step<string>("extract", "fail", "refused"),
      translate: () => (calls.push("translate"), ok("translate", "lean")),
      build: () => (calls.push("build"), ok("build", "built")),
    }))
    expect(calls).toEqual([])
    expect(steps.map((s) => [s.step, s.status, s.detail])).toEqual([
      ["extract", "fail", "refused"],
      ["translate", "skipped", "skipped: the project was refused, so it has no TSIR"],
      ["build", "skipped", "skipped: the project was refused"],
      ["audit", "skipped", "skipped: the project was refused"],
      ["theorems", "skipped", "skipped: the project was refused"],
    ])
  })

  it("project: a translation that did not complete skips build, audit and theorems with its own reason", async () => {
    const steps = await runSteps(plan({ translate: () => step<string>("translate", "fail", "TSIR refused: x") }))
    expect(steps.map((s) => [s.step, s.status, s.detail])).toEqual([
      ["extract", "pass", "extract ok"],
      ["translate", "fail", "TSIR refused: x"],
      ["build", "skipped", "skipped: the translation did not complete"],
      ["audit", "skipped", "skipped: the translation did not complete"],
      ["theorems", "skipped", "skipped: the translation did not complete"],
    ])
  })

  it("corpus: translate runs whatever extraction did; with no decodable TSIR the three Lean steps are skipped with the corpus' messages", async () => {
    let translated = 0
    const steps = await runSteps(plan({
      translateNeedsExtract: false,
      extract: async () => step<string>("extract", "fail", "refused"),
      translate: (extracted) => (translated += 1, extracted === null ? step<string>("translate", "fail", "TSIR refused: y") : ok("translate", "lean")),
    }))
    expect(translated).toBe(1)
    expect(steps.map((s) => [s.step, s.status, s.detail])).toEqual([
      ["extract", "fail", "refused"],
      ["translate", "fail", "TSIR refused: y"],
      ["build", "skipped", "skipped: no decodable TSIR, so no declaration could be located"],
      ["audit", "skipped", "skipped: the build did not pass"],
      ["theorems", "skipped", "skipped: the build did not pass, so no theorem can be read from the environment"],
    ])
  })

  it("corpus: a translation that failed but left a value still builds (the report says it failed)", async () => {
    const steps = await runSteps(plan({ translateNeedsExtract: false, translate: () => step("translate", "fail", "STALE", [], "lean") }))
    expect(summary(steps)).toEqual(["extract:pass", "translate:fail", "build:pass", "audit:pass", "theorems:pass"])
  })

  it("a build that did not pass skips audit and theorems, and neither runs", async () => {
    const calls: string[] = []
    const steps = await runSteps(plan({
      build: () => step<string>("build", "fail", "lake build X: 1 error(s)"),
      audit: () => (calls.push("audit"), ok("audit", null)),
      theorems: () => (calls.push("theorems"), ok("theorems", null)),
    }))
    expect(calls).toEqual([])
    expect(steps.map((s) => [s.step, s.status, s.detail])).toEqual([
      ["extract", "pass", "extract ok"],
      ["translate", "pass", "translate ok"],
      ["build", "fail", "lake build X: 1 error(s)"],
      ["audit", "skipped", "skipped: the build did not pass"],
      ["theorems", "skipped", "skipped: the build did not pass, so no theorem can be read from the environment"],
    ])
  })

  it("a build step that failed skips audit and theorems even if it carries a value", async () => {
    const calls: string[] = []
    const steps = await runSteps(plan({
      build: () => step("build", "fail", "lake build X: 1 error(s)", [], "built"),
      audit: () => (calls.push("audit"), ok("audit", null)),
      theorems: () => (calls.push("theorems"), ok("theorems", null)),
    }))
    expect(calls).toEqual([])
    expect(summary(steps)).toEqual(["extract:pass", "translate:pass", "build:fail", "audit:skipped", "theorems:skipped"])
  })

  it("audit runs before theorems, and both after the build", async () => {
    const order: string[] = []
    await runSteps(plan({
      build: () => (order.push("build"), ok("build", "built")),
      audit: () => (order.push("audit"), ok("audit", null)),
      theorems: () => (order.push("theorems"), ok("theorems", null)),
    }))
    expect(order).toEqual(["build", "audit", "theorems"])
  })

  it("skipped() states its reason after `skipped: `", () => {
    expect(skipped("build", "why")).toMatchObject({ step: "build", status: "skipped", detail: "skipped: why", failures: [], value: null })
  })
})

/** The project target of `tsconfig` in `workspace`. */
const target = (tsconfig: string, workspace: string) => {
  const t = projectTarget(REPO, tsconfig, { workspace, namespace: PROJECT_LEAN_ROOT, proofs: null })
  if ("problem" in t) throw new Error(t.problem)
  return t
}

describe("runVerifyPipeline on the real extraction and translation (no Lean)", () => {
  const project = (files: Readonly<Record<string, string>>): { readonly dir: string; readonly tsconfig: string } => {
    const dir = temp("tsl-pipeline-project-")
    write(dir, { "tsconfig.json": TSCONFIG, ...files })
    return { dir, tsconfig: join(dir, "tsconfig.json") }
  }

  it("a run empties the workspace once, when it extracted: what a build of this run compiled is there for the next one (T-P6-513)", async () => {
    const p = project({ "index.ts": "export const one = (): number => 1\n" })
    const workspace = join(temp(), "ws")
    const t = target(p.tsconfig, workspace)
    const compiled = join(workspace, ".lake/build/lib/lean/TsLeanProject/Index.olean")
    write(workspace, { "lakefile.toml": `${WORKSPACE_LAKEFILE_HEADER}\nname = "x"\n`, ".lake/build/lib/lean/TsLeanProject/Index.olean": "of another program" })
    expect((await t.extract()).status).toBe("pass")
    expect(exists(compiled)).toBe(false)
    write(workspace, { ".lake/build/lib/lean/TsLeanProject/Index.olean": "of this run" })
    expect(t.prepare()).toBeNull()
    expect(readFileSync(compiled, "utf8")).toBe("of this run")
  })

  it("a refused project: extract fails with the located diagnostic, the other four are skipped, refused is true, Lean is never asked, nothing is written", async () => {
    const p = project({ "index.ts": 'export const broken: number = "not a number"\n' })
    const workspace = join(temp(), "ws")
    const t = target(p.tsconfig, workspace)
    const evidence = await runVerifyPipeline(t, { toolchain: NO_LEAN })
    expect(evidence.refused).toBe(true)
    expect(evidence.steps.map((s) => [s.step, s.status])).toEqual([["extract", "fail"], ["translate", "skipped"], ["build", "skipped"], ["audit", "skipped"], ["theorems", "skipped"]])
    expect(evidence.steps[0]!.detail).toBe("project refused: 1 error diagnostic(s)")
    expect(evidence.steps[0]!.failures.map((f) => f.message)).toEqual([expect.stringMatching(/^index\.ts:1:14: TSL-E001 Ill-typed file: TS2322: /)])
    expect(evidence.steps.slice(1).map((s) => s.detail)).toEqual([
      "skipped: the project was refused, so it has no TSIR",
      "skipped: the project was refused",
      "skipped: the project was refused",
      "skipped: the project was refused",
    ])
    expect(evidence.introspection).toBeNull()
    expect(evidence.audits).toEqual([])
    expect(evidence.modules).toEqual([])
    expect(exists(workspace)).toBe(false)
    // The report of a refused project is valid, fails, and names no absolute path.
    const report = reportOf(REPO, t, evidence)
    expect(validateReport(report)).toEqual([])
    expect(report.verdict).toBe("fail")
    expect(JSON.stringify(report)).not.toContain(p.dir)
  })

  it("a project without strict is refused (TSL-E002) the same way", async () => {
    const dir = temp("tsl-pipeline-project-")
    write(dir, { "tsconfig.json": JSON.stringify({ compilerOptions: { target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }), "index.ts": "export const a = 1\n" })
    const evidence = await runVerifyPipeline(target(join(dir, "tsconfig.json"), join(temp(), "ws")), { toolchain: NO_LEAN })
    expect(evidence.refused).toBe(true)
    expect(evidence.steps[0]!.failures.map((f) => f.message).join("\n")).toMatch(/TSL-E002/)
  })

  it("a well-typed project: extract and translate pass and write the workspace; the build is asked of Lean in the workspace", async () => {
    const p = project({ "index.ts": "export function double(n: number): number {\n  return n * 2\n}\n" })
    const workspace = join(temp(), "ws")
    const asked: string[] = []
    const stop: LeanToolchain = { ...NO_LEAN, build: (cwd, targets) => (asked.push(`${cwd} ${targets.join(",")}`), { exit: 1, diagnostics: [], lines: ["error: stop"] }) }
    const evidence = await runVerifyPipeline(target(p.tsconfig, workspace), { toolchain: stop })
    expect(evidence.refused).toBe(false)
    expect(evidence.steps.map((s) => [s.step, s.status])).toEqual([["extract", "pass"], ["translate", "pass"], ["build", "fail"], ["audit", "skipped"], ["theorems", "skipped"]])
    // The library, then its modules one by one (T-P6-317): this lake names none as failed and builds none.
    expect(asked).toEqual([`${workspace} TsLeanProject`, `${workspace} TsLeanProject.External,TsLeanProject.Shapes,TsLeanProject.Index`])
    expect(evidence.moduleBuilds).toBeNull()
    expect(evidence.introspection).toBeNull()
    expect(readFileSync(join(workspace, "lakefile.toml"), "utf8")).toContain(`path = ${JSON.stringify(REPO)}`)
    expect(exists(join(workspace, "TsLeanProject.lean"))).toBe(true)
    expect(JSON.parse(readFileSync(join(workspace, "tsir/manifest.json"), "utf8"))).toMatchObject({ modules: ["index.ts"], scope: "." })
    expect(evidence.manifest.modules).toEqual(["index.ts"])
    expect([...evidence.leanModules]).toEqual([["index.ts", "TsLeanProject.Index"]])
    // No absolute path in any detail or failure message.
    for (const s of evidence.steps) expect(JSON.stringify([s.detail, s.failures]), s.step).not.toContain(workspace)
  })

  it("a workspace that cannot be prepared after translation fails the build step with the problem, and Lean is never asked", async () => {
    const p = project({ "index.ts": "export const a: number = 1\n" })
    const workspace = join(temp(), "ws")
    const t = target(p.tsconfig, workspace)
    // A lakefile.lean appearing after the target was made (a race with another process).
    const racing = { ...t, extract: async () => {
      const r = await t.extract()
      write(workspace, { "lakefile.lean": "import Lake\n" })
      return r
    } }
    const evidence = await runVerifyPipeline(racing, { toolchain: NO_LEAN })
    expect(evidence.steps.map((s) => [s.step, s.status])).toEqual([["extract", "pass"], ["translate", "pass"], ["build", "fail"], ["audit", "skipped"], ["theorems", "skipped"]])
    expect(evidence.steps[2]!.detail).toMatch(/has a lakefile\.lean, which Lake would run/)
    expect(evidence.steps[2]!.failures).toHaveLength(1)
  })

  it("a corpus target whose goldens cannot be decoded skips build, audit and theorems, and Lean is never asked", async () => {
    // A well-typed corpus-shaped root with no committed goldens at all.
    const root = temp("tsl-pipeline-corpus-")
    write(root, { "fixtures/tsconfig.json": TSCONFIG, "fixtures/apps/a.ts": "export const a: number = 1\n" })
    const evidence = await runVerifyPipeline(corpusTarget(root, { lakeRoot: root, proofs: "TsLeanProofs" }), { toolchain: NO_LEAN })
    expect(evidence.refused).toBe(false)
    expect(evidence.steps.map((s) => [s.step, s.status])).toEqual([["extract", "fail"], ["translate", "fail"], ["build", "skipped"], ["audit", "skipped"], ["theorems", "skipped"]])
    expect(evidence.steps[0]!.detail).toMatch(/^fixtures\/tsconfig\.json: 1 modules in fixtures\/apps, 1 declaration outcomes \(0 refused\); committed goldens STALE$/)
    expect(evidence.steps[0]!.failures.map((f) => f.message)).toContain("missing TSIR golden fixtures/golden/tsir/manifest.json")
    expect(evidence.steps[1]!.detail).toMatch(/^TSIR refused: /)
    expect(evidence.steps.slice(2).map((s) => s.detail)).toEqual([
      "skipped: no decodable TSIR, so no declaration could be located",
      "skipped: the build did not pass",
      "skipped: the build did not pass, so no theorem can be read from the environment",
    ])
    expect(evidence.modules).toEqual([])
  })

  it("a corpus target that is refused (ill-typed) and has no goldens is the exit-2 refusal", async () => {
    const root = temp("tsl-pipeline-corpus-")
    write(root, { "fixtures/tsconfig.json": TSCONFIG, "fixtures/apps/a.ts": 'export const a: number = "x"\n' })
    const evidence = await runVerifyPipeline(corpusTarget(root, { lakeRoot: root, proofs: "TsLeanProofs" }), { toolchain: NO_LEAN })
    expect(evidence.refused).toBe(true)
    expect(evidence.steps[0]!.detail).toBe("project refused: 1 error diagnostic(s)")
    expect(evidence.steps[0]!.failures.map((f) => f.message)).toEqual([expect.stringMatching(/^fixtures\/apps\/a\.ts:1:14: TSL-E001 /)])
  })

  it("a corpus whose source is refused but whose committed goldens decode is not the exit-2 refusal: it is checked on", async () => {
    // The real corpus' goldens, a source that no longer type-checks.
    const root = temp("tsl-pipeline-corpus-")
    write(root, { "fixtures/tsconfig.json": TSCONFIG, "fixtures/apps/a.ts": 'export const a: number = "x"\n' })
    const real = corpusTarget(root, { lakeRoot: root, proofs: "TsLeanProofs" })
    const decoded = corpusTarget(REPO, { lakeRoot: REPO, proofs: "TsLeanProofs" }).translate(null, new Map())
    expect(decoded.value).not.toBeNull()
    const stop: LeanToolchain = { ...NO_LEAN, build: () => ({ exit: 1, diagnostics: [], lines: ["error: stop"] }) }
    const evidence = await runVerifyPipeline({ ...real, translate: () => decoded }, { toolchain: stop })
    expect(evidence.steps[0]!.status).toBe("fail")
    expect(evidence.steps[0]!.detail).toBe("project refused: 1 error diagnostic(s)")
    expect(evidence.steps[2]!.status).toBe("fail")
    expect(evidence.refused).toBe(false)
  }, 60000)

  it("a proof library in another Lake root that names another toolchain is refused before anything is built", () => {
    const [root, lakeRoot] = [temp("tsl-pipeline-root-"), temp("tsl-pipeline-lake-")]
    write(root, { "lean-toolchain": "leanprover/lean4:v4.34.0\n" })
    write(lakeRoot, { "lean-toolchain": "leanprover/lean4:v4.34.0" })
    const target = corpusTarget(root, { lakeRoot, proofs: "P" })
    expect(target.prepare()).toBeNull()
    write(lakeRoot, { "lean-toolchain": "leanprover/lean4:v4.20.0\n" })
    expect(target.prepare()!.problem).toContain('names "leanprover/lean4:v4.20.0", and')
  })

  it("the corpus target builds in the repository, and in the Lake root of the proofs when that is another directory", () => {
    const same = corpusTarget("/repo", { lakeRoot: "/repo", proofs: "P" })
    expect(same.builds).toEqual([{ cwd: "/repo", targets: ["TsLeanCorpus"] }, { cwd: "/repo", targets: ["P"] }]) // the proofs run their own code: after the library
    expect(same.audits).toEqual([{ cwd: "/repo", lib: "TsLeanCorpus" }, { cwd: "/repo", lib: "P" }])
    const other = corpusTarget("/repo", { lakeRoot: "/proofs", proofs: "P" })
    expect(other.builds).toEqual([{ cwd: "/repo", targets: ["TsLeanCorpus"] }, { cwd: "/proofs", targets: ["P"] }])
    expect(other.audits).toEqual([{ cwd: "/repo", lib: "TsLeanCorpus" }, { cwd: "/proofs", lib: "P" }])
    expect(other.workspace).toBe("/proofs")
    expect(other.translateNeedsExtract).toBe(false)
    expect(other.layout).toBe(CORPUS.layout)
    expect(other.prepare()).toBeNull()
  })
})

describe("runVerifyPipeline: what Lean gave up on (T-P6-448)", () => {
  /** A toolchain that builds with `build`, and offers a wall: without one the proofs of others are not built (T-P6-472). */
  const walled = (build: LeanToolchain["build"]): LeanToolchain => ({
    ...NO_LEAN,
    build,
    buildAsync: (workspace, targets) => Promise.resolve(build(workspace, targets)),
    openWall: () => ({ start: () => ({ path: "", args: [], env: {} }), rules: "", close: () => undefined }),
    inspect: () => ({ exit: 1, diagnostics: [], lines: ["no Lean here"], report: null }),
  })
  const HEARTBEATS = "(deterministic) timeout at `whnf`, maximum number of heartbeats (200000) has been reached"
  const SOURCE = "export function first(n: number): number { return n + 1 }\nexport function caller(n: number): number { return first(n) }\nexport function rest(n: number): number { return n + 2 }\n"

  /** Runs verify on SOURCE with a Lean that says `said` at `first` whenever the module has it; `builds` are the module's texts, each once. */
  const verified = async (said: string, source = SOURCE) => {
    const root = temp("tsl-pipeline-gave-up-")
    write(root, { "tsconfig.json": TSCONFIG, "src/a.ts": source })
    const workspace = join(root, "ws")
    const builds: string[] = []
    /** The programs that read the names. */
    const asked: string[] = []
    const toolchain: LeanToolchain = {
      ...NO_LEAN,
      build: () => {
        const text = readFileSync(join(workspace, "TsLeanProject/Src/A.lean"), "utf8")
        if (!builds.includes(text)) builds.push(text)
        const at = text.split("\n").findIndex((l) => l.startsWith("def first "))
        return at < 0
          ? { exit: 0, diagnostics: [], lines: [] }
          : { exit: 1, diagnostics: [{ severity: "error", file: "TsLeanProject/Src/A.lean", line: at + 2, column: 4, message: `${said}\nUse set_option` }], lines: [] }
      },
      inspect: (_ws, program) => {
        if (program.name !== "audit") asked.push(program.text)
        return { exit: 1, diagnostics: [], lines: ["no Lean here"], report: null }
      },
    }
    const evidence = await runVerifyPipeline(target(join(root, "tsconfig.json"), workspace), { toolchain })
    return { evidence, builds, asked, refused: evidence.maps.flatMap((m) => m.refused).map((r) => [r.tsirId, ...r.codes]) }
  }

  it("is refused with what uses it, and the program is built once more without them", async () => {
    const { evidence, builds, refused } = await verified(HEARTBEATS)
    expect(builds).toHaveLength(2)
    expect(refused).toEqual([["v:src/a.ts#caller", "TSL-E507"], ["v:src/a.ts#first", "TSL-E500"]])
    expect(builds[1]).toMatch(/^-- TSL-E500: function first: is one that Lean gave up on \(\(deterministic\) timeout at `whnf`, maximum number of heartbeats \(200000\) has been reached\)/m)
    expect(builds[1]).toMatch(/^def rest /m)
    expect(evidence.steps[1]!.detail).toContain("1 declarations translated, 2 refused by the translator")
    expect(evidence.steps[2]!.detail).toBe("lake build TsLeanProject: ok")
  })

  it("Lean is asked about each name that was refused, by whichever part: the front end, the translator, Lean itself (T-P6-567)", async () => {
    const { evidence, asked } = await verified(HEARTBEATS, `${SOURCE}function low(n: number): number { if (n > 1) throw new Error("x"); return n }
export const over: number = low(2)
export function wide(o: { readonly a: number }, k: string): boolean { return k in o }
`)
    const by = evidence.maps.flatMap((m) => m.refused).map((r) => [r.tsirId, r.reporter, ...r.codes])
    expect(by).toContainEqual(["v:src/a.ts#wide", "front", expect.any(String)])
    expect(by).toContainEqual(["v:src/a.ts#over", "translator", "TSL-E502"])
    expect(by).toContainEqual(["v:src/a.ts#first", "translator", "TSL-E500"])
    expect(asked.length).toBeGreaterThan(0)
    for (const text of asked) expect(text).toContain(`refused := [${["caller", "first", "over", "wide"].map((n) => `"TsLeanProject.Src.A.${n}"`).join(", ")}] }`)
  })

  it.each([
    ["the depth of the elaborator", "maximum recursion depth has been reached"],
    ["the work of the kernel", "(kernel) deterministic timeout"],
    ["the work, said after what Lean was at", `failed to synthesize\n  BEq Nat\n${HEARTBEATS}`],
  ])("the other limits that Lean counts: %s", async (_, said) => {
    expect((await verified(said)).refused.map(([id]) => id)).toEqual(["v:src/a.ts#caller", "v:src/a.ts#first"])
  })

  it.each([
    ["an error of the text", "Unknown identifier `x`"],
    ["a proof that Lean rejects", "Type mismatch"],
    ["the kernel's stack, which is the machine's", "(kernel) deep recursion detected"],
    ["a time in seconds", "timeout after 600 s"],
  ])("%s is no refusal: the build fails with it", async (_, said) => {
    const { evidence, builds, refused } = await verified(said)
    expect(refused).toEqual([])
    expect(builds).toHaveLength(1)
    expect(evidence.steps[2]!.status).toBe("fail")
    expect(evidence.steps[2]!.failures[0]!.message).toBe(said)
  })

  it("a proof library that prints the line at a place of the generated module refuses nothing: its code can print what it likes", async () => {
    const root = temp("tsl-pipeline-gave-up-proofs-")
    write(root, { "tsconfig.json": TSCONFIG, "src/a.ts": SOURCE, "proofs/P.lean": "import TsLeanProject.Src.A\n" })
    const workspace = join(root, "ws")
    const verify = projectTarget(REPO, join(root, "tsconfig.json"), { workspace, namespace: PROJECT_LEAN_ROOT, proofs: { lib: "P", dir: join(root, "proofs") } })
    if ("problem" in verify) throw new Error(verify.problem)
    const asked: string[] = []
    const toolchain = walled((_, targets) => {
        asked.push(...targets)
        const at = readFileSync(join(workspace, "TsLeanProject/Src/A.lean"), "utf8").split("\n").findIndex((l) => l.startsWith("def first "))
        if (at < 0 || !targets.includes("P")) return { exit: 0, diagnostics: [], lines: [] }
        return { exit: 1, diagnostics: [{ severity: "error", file: "TsLeanProject/Src/A.lean", line: at + 2, column: 4, message: HEARTBEATS }], lines: [] }
    })
    const evidence = await runVerifyPipeline(verify, { toolchain })
    expect(asked).toEqual([PROJECT_LEAN_ROOT, "P"])
    expect(evidence.maps.flatMap((m) => m.refused)).toEqual([])
    expect(evidence.steps[2]!.status).toBe("fail")
    expect(evidence.steps[2]!.failures[0]!.message).toBe(HEARTBEATS)
  })

  it("the proof library is built once, after the build that leaves out what Lean gave up on: its code writes no file that build finds", async () => {
    const root = temp("tsl-pipeline-gave-up-order-")
    write(root, { "tsconfig.json": TSCONFIG, "src/a.ts": SOURCE, "proofs/P.lean": "import TsLeanProject.Src.A\n" })
    const workspace = join(root, "ws")
    const verify = projectTarget(REPO, join(root, "tsconfig.json"), { workspace, namespace: PROJECT_LEAN_ROOT, proofs: { lib: "P", dir: join(root, "proofs") } })
    if ("problem" in verify) throw new Error(verify.problem)
    /** Each build: is it one of the proof library, and does the generated module still have `first`? */
    const asked: { readonly proofs: boolean; readonly first: boolean }[] = []
    const toolchain = walled((_, targets) => {
        const at = readFileSync(join(workspace, "TsLeanProject/Src/A.lean"), "utf8").split("\n").findIndex((l) => l.startsWith("def first "))
        const proofs = targets.includes("P")
        asked.push({ proofs, first: at >= 0 })
        if (at < 0 || proofs) return { exit: 0, diagnostics: [], lines: [] }
        return { exit: 1, diagnostics: [{ severity: "error", file: "TsLeanProject/Src/A.lean", line: at + 2, column: 4, message: HEARTBEATS }], lines: [] }
    })
    await runVerifyPipeline(verify, { toolchain })
    expect(asked.filter((b) => b.proofs)).toEqual([{ proofs: true, first: false }])
    expect(asked[0]).toEqual({ proofs: false, first: true })
    expect(asked.at(-1)).toEqual({ proofs: true, first: false })
  })

  it.each([
    ["TsLeanProject.Src.A.first", true],
    ["first", true],
    ["irst", false],
    ["TsLeanProject.Src.B.first", false],
  ])("a proof that names `%s`: whether it says that the declaration was refused", (name, says) => {
    const refused = [{ tsirId: "v:src/a.ts#first", reporter: "translator" as const, codes: ["TSL-E500"], ts: { file: "src/a.ts", start: 0, end: 9, line: 4, column: 1 }, message: "WHY" }]
    const map = { module: "src/a.ts", entries: [], refused } as unknown as ModuleSourceMap
    const message = `Unknown identifier \`${name}\``
    const build: LeanRun = { exit: 1, diagnostics: [{ severity: "error", file: "TsLeanProject/Src/A.lean", line: 1, column: 1, message }], lines: [] }
    const [failure] = lakeFailures(build, "/ws", indexMaps([map], new Map([["src/a.ts", "TsLeanProject.Src.A"]])), { tsconfig: "tsconfig.json", sourceRoot: ".", scope: ".", leanRoot: PROJECT_LEAN_ROOT, provenance: null })
    expect(failure).toMatchObject(says
      ? { message: `${message}: v:src/a.ts#first was refused (TSL-E500), so it is not in Lean and nothing about it is proven: WHY`, ts: [{ decl: "v:src/a.ts#first", line: 4 }] }
      : { message, ts: [] })
  })

  it.each([
    ["the system killed Lean", ["error: Lean exited with code 137"], /Lean exited with code 137: it was killed, .* memory .* is used up$/],
    ["Lean says it", ["info: stderr:", "INTERNAL PANIC: out of memory", "error: Lean exited with code 1"], /Lean ran out of memory/],
  ])("a build that ran out of memory is no refusal, and says so: %s", async (_, said, message) => {
    const root = temp("tsl-pipeline-gave-up-")
    write(root, { "tsconfig.json": TSCONFIG, "src/a.ts": SOURCE })
    const run: LeanRun = { exit: 1, diagnostics: [], lines: ["✖ [3/9] Building TsLeanProject.Src.A (9s)", ...said, "Some required targets logged failures:", "- TsLeanProject.Src.A", "error: build failed"] }
    const toolchain: LeanToolchain = { ...NO_LEAN, build: () => run, inspect: () => ({ exit: 1, diagnostics: [], lines: ["no Lean here"], report: null }) }
    const evidence = await runVerifyPipeline(target(join(root, "tsconfig.json"), join(root, "ws")), { toolchain })
    expect(evidence.maps.flatMap((m) => m.refused)).toEqual([])
    expect(evidence.steps[2]!.status).toBe("fail")
    expect(evidence.steps[2]!.failures[0]!.message).toMatch(message)
  })

  it("a build that ran out of its time is no refusal", async () => {
    const root = temp("tsl-pipeline-gave-up-")
    write(root, { "tsconfig.json": TSCONFIG, "src/a.ts": SOURCE })
    let builds = 0
    const slow = (): never => {
      builds += 1
      throw new LeanToolchainTimeout(1000, ["lake", "build"])
    }
    const evidence = await runVerifyPipeline(target(join(root, "tsconfig.json"), join(root, "ws")), { toolchain: { ...NO_LEAN, build: slow } })
    expect(builds).toBe(1)
    expect(evidence.maps.flatMap((m) => m.refused)).toEqual([])
    expect(evidence.steps[2]!.failures[0]!.message).toMatch(/timed out after 1s/)
  })
})

/* T-PIPE-08: two behaviours of runVerifyPipeline that no test failed for
 * (the T-PIPE-04 reviewer's survivors M1 and M6). An in-memory toolchain, no
 * Lean; the extraction and translation steps are fixed values (the seam is the
 * VerifyTarget interface). */

/** A passing extract and translate over nothing: the three Lean steps run on `base`'s builds, audits and paths. */
const withFixedFront = (base: VerifyTarget, over: Partial<VerifyTarget>): VerifyTarget => ({
  ...base,
  translateNeedsExtract: false,
  extract: async () => step("extract", "pass", "fixed", [], { tsirDir: "/unused" }),
  translate: () => step("translate", "pass", "fixed", [], { manifest: EMPTY_MANIFEST, modules: [], maps: [], leanModules: new Map(), leanImports: new Map(), operations: new Map(), declarationsAt: null }),
  ...over,
})

const run = (exit: number, messages: readonly string[] = [], lines: readonly string[] = []): LeanRun => ({
  exit,
  diagnostics: messages.map((message, i) => ({ severity: "error" as const, file: `Foo${i}.lean`, line: 3, column: 1, message })),
  lines,
})

describe("runVerifyPipeline: no absolute directory in any step detail or failure message (T-PIPE-08, mutants M1-M4)", () => {
  /** build passes; introspection fails and the audit's tool throws, each naming `paths`. */
  const pathy = (dirs: { readonly ws: string; readonly project: string; readonly repo: string }, auditDir: string): { readonly target: VerifyTarget; readonly toolchain: LeanToolchain } => {
    const named = (what: string): string => `${dirs.ws}/Foo.lean:3:1 ${what} ${dirs.project}/src/a.ts ${dirs.repo}/lean/B.lean W-other/x`
    const base = corpusTarget(dirs.repo, { lakeRoot: dirs.repo, proofs: "Lib" })
    const target = withFixedFront(base, {
      workspace: dirs.ws,
      builds: [{ cwd: dirs.ws, targets: ["Root"] }],
      audits: [{ cwd: auditDir, lib: "Lib" }],
      proofs: null,
      pathsToRelativize: [dirs.ws, dirs.project, dirs.repo],
    })
    const toolchain: LeanToolchain = {
      ...NO_LEAN,
      id: "memory",
      build: () => run(0),
      inspect: (_cwd, program) => {
        if (program.name === "audit") throw new LeanToolchainError(named("audit tool"), ["lake", "env", "lean"])
        return { ...run(1, [], [named("introspection")]), report: null }
      },
    }
    return { target, toolchain }
  }
  const auditDirectory = (): string => {
    const dir = temp("tsl-pipeline-audit-")
    write(dir, { "lakefile.toml": 'name = "audit"\n\n[[lean_lib]]\nname = "Lib"\n', "Lib.lean": "def x := 1\n" })
    return dir
  }
  const failing = (dirs: { readonly ws: string; readonly project: string; readonly repo: string }): LeanToolchain => ({
    ...NO_LEAN,
    build: () => run(1, [`${dirs.ws}/Foo.lean:3:1: error: unknown ${dirs.project}/src/a.ts and ${dirs.repo}/lean/B.lean (W-other/x)`]),
  })

  it("a failing build's message is made relative to the workspace, the project and the repository; a longer directory name is kept", async () => {
    const dirs = { ws: temp("tsl-pipeline-ws-"), project: temp("tsl-pipeline-proj-"), repo: temp("tsl-pipeline-repo-") }
    const { target } = pathy(dirs, auditDirectory())
    const evidence = await runVerifyPipeline(target, { toolchain: failing(dirs) })
    const build = evidence.steps[2]!
    expect(build.status).toBe("fail")
    expect(build.failures.map((f) => f.message)).toEqual(["Foo.lean:3:1: error: unknown src/a.ts and lean/B.lean (W-other/x)"])
    expect(build.detail).toBe("lake build Root: 1 error(s)")
    for (const s of evidence.steps) for (const d of Object.values(dirs)) expect(JSON.stringify([s.detail, s.failures]), `${s.step} ${d}`).not.toContain(`${d}/`)
  })

  it("a build failure with no diagnostics (the output tail) is relativized too", async () => {
    const dirs = { ws: temp("tsl-pipeline-ws-"), project: temp("tsl-pipeline-proj-"), repo: temp("tsl-pipeline-repo-") }
    const { target } = pathy(dirs, auditDirectory())
    const tc: LeanToolchain = { ...NO_LEAN, build: () => run(1, [], [`error: no ${dirs.ws}/lakefile.toml`, `see ${dirs.repo}/x`]) }
    const evidence = await runVerifyPipeline(target, { toolchain: tc })
    expect(evidence.steps[2]!.failures.map((f) => f.message)).toEqual(["error: no lakefile.toml | see x"])
  })

  it("the theorems detail and the audit failure are relativized as well", async () => {
    const dirs = { ws: temp("tsl-pipeline-ws-"), project: temp("tsl-pipeline-proj-"), repo: temp("tsl-pipeline-repo-") }
    const { target, toolchain } = pathy(dirs, auditDirectory())
    const evidence = await runVerifyPipeline(target, { toolchain })
    expect(evidence.steps.map((s) => [s.step, s.status])).toEqual([["extract", "pass"], ["translate", "pass"], ["build", "pass"], ["audit", "fail"], ["theorems", "fail"]])
    expect(evidence.steps[3]!.failures.map((f) => f.message)).toEqual(["Foo.lean:3:1 audit tool src/a.ts lean/B.lean W-other/x (lake env lean)"])
    expect(evidence.steps[4]!.detail).toBe("introspection failed: Foo.lean:3:1 introspection src/a.ts lean/B.lean W-other/x")
    for (const s of evidence.steps) for (const d of Object.values(dirs)) expect(JSON.stringify([s.detail, s.failures]), `${s.step} ${d}`).not.toContain(`${d}/`)
  })

  it("a workspace inside the repository is stripped as the workspace: the deeper directory first", async () => {
    const repo = temp("tsl-pipeline-repo-")
    const ws = join(repo, ".ws")
    const dirs = { ws, project: temp("tsl-pipeline-proj-"), repo }
    const { target, toolchain } = pathy(dirs, auditDirectory())
    const evidence = await runVerifyPipeline(target, { toolchain: failing(dirs) })
    // `repo/.ws/Foo.lean` loses `repo/.ws/` as one prefix, not `repo/` first (that would leave `.ws/Foo.lean`).
    expect(evidence.steps[2]!.failures.map((f) => f.message)).toEqual(["Foo.lean:3:1: error: unknown src/a.ts and lean/B.lean (W-other/x)"])
    const ok = await runVerifyPipeline(target, { toolchain })
    expect(ok.steps[4]!.detail).toBe("introspection failed: Foo.lean:3:1 introspection src/a.ts lean/B.lean W-other/x")
    // The order does not depend on how the target lists the directories.
    const reversed = await runVerifyPipeline({ ...target, pathsToRelativize: [repo, dirs.project, ws] }, { toolchain: failing(dirs) })
    expect(reversed.steps[2]!.failures.map((f) => f.message)).toEqual(["Foo.lean:3:1: error: unknown src/a.ts and lean/B.lean (W-other/x)"])
  })

  it("only `<dir>/` is removed: a directory that merely starts with the same characters is kept", async () => {
    const parent = temp("tsl-pipeline-ws-")
    const dirs = { ws: join(parent, "w"), project: join(parent, "p"), repo: join(parent, "r") }
    const { target } = pathy(dirs, auditDirectory())
    const tc: LeanToolchain = { ...NO_LEAN, build: () => run(1, [`${dirs.ws}-other/x ${dirs.ws}/y ${dirs.ws}`]) }
    const evidence = await runVerifyPipeline(target, { toolchain: tc })
    expect(evidence.steps[2]!.failures.map((f) => f.message)).toEqual([`${dirs.ws}-other/x y ${dirs.ws}`])
  })

  it("a directory listed twice is stripped once (pinned on an input where a second pass would strip again)", async () => {
    const dir = temp("tsl-pipeline-dup-")
    const cut = 4
    // `A + dir/ + B` where `A + B` is `dir/`: removing the inner `dir/` leaves a new `dir/`, which a second pass would remove.
    const text = `${dir.slice(0, cut)}${dir}/${`${dir}/`.slice(cut)}`
    const base = corpusTarget(dir, { lakeRoot: dir, proofs: "Lib" })
    const target = withFixedFront(base, { builds: [{ cwd: dir, targets: ["Root"] }], pathsToRelativize: [dir, dir] })
    const evidence = await runVerifyPipeline(target, { toolchain: { ...NO_LEAN, build: () => run(1, [text]) } })
    expect(evidence.steps[2]!.failures.map((f) => f.message)).toEqual([`${dir}/`])
  })

  it("projectTarget lists the workspace, the project and the repository to strip", () => {
    const p = temp("tsl-pipeline-project-")
    write(p, { "tsconfig.json": TSCONFIG })
    const workspace = join(temp(), "ws")
    const t = projectTarget(REPO, join(p, "tsconfig.json"), { workspace, namespace: PROJECT_LEAN_ROOT, proofs: null })
    if ("problem" in t) throw new Error(t.problem)
    expect(t.pathsToRelativize).toEqual([workspace, p, REPO])
  })
})

describe("runVerifyPipeline: every build of the target counts (T-PIPE-08, mutants M5-M9)", () => {
  /** A corpus target whose Lake root is another directory: two builds. */
  const twoBuilds = () => {
    const root = temp("tsl-pipeline-corpus-")
    const lakeRoot = temp("tsl-pipeline-lake-")
    const target = withFixedFront(corpusTarget(root, { lakeRoot, proofs: "Proofs" }), {})
    expect(target.builds).toEqual([{ cwd: root, targets: ["TsLeanCorpus"] }, { cwd: lakeRoot, targets: ["Proofs"] }])
    return { root, lakeRoot, target }
  }
  /** Records every call; `build` answers per call index, Lean is otherwise unavailable. */
  const recording = (answers: readonly LeanRun[]) => {
    const calls: string[] = []
    const toolchain: LeanToolchain = {
      ...NO_LEAN,
      id: "memory",
      build: (cwd, targets) => {
        calls.push(`build ${cwd} ${targets.join(",")}`)
        const r = answers[calls.filter((c) => c.startsWith("build ")).length - 1]
        if (r === undefined) throw new Error("an unexpected build")
        return r
      },
      inspect: (cwd, program) => {
        calls.push(`inspect ${cwd} ${program.name}`)
        return { ...run(1, [], ["stop"]), report: null }
      },
    }
    return { calls, toolchain }
  }
  const messages = (steps: readonly StepOutcome<unknown>[]): readonly string[] => steps[2]!.failures.map((f) => f.message)
  const statuses = (steps: readonly StepOutcome<unknown>[]): readonly string[] => steps.map((s) => `${s.step}:${s.status}`)

  it("the first build passes and the second fails: the build step fails with the second's failures, and nothing after it runs", async () => {
    const { root, lakeRoot, target } = twoBuilds()
    const { calls, toolchain } = recording([run(0), run(1, ["proof library broke"])])
    const evidence = await runVerifyPipeline(target, { toolchain })
    expect(statuses(evidence.steps)).toEqual(["extract:pass", "translate:pass", "build:fail", "audit:skipped", "theorems:skipped"])
    expect(messages(evidence.steps)).toEqual(["proof library broke"])
    expect(evidence.steps[2]!.detail).toBe("lake build TsLeanCorpus Proofs: 1 error(s)")
    expect(evidence.introspection).toBeNull()
    expect(calls).toEqual([`build ${root} TsLeanCorpus`, `build ${lakeRoot} Proofs`])
    expect(calls.some((c) => c.startsWith("inspect"))).toBe(false)
  })

  it("the first build fails and the second passes: the build step fails with the first's failures; the second still ran", async () => {
    const { root, lakeRoot, target } = twoBuilds()
    const { calls, toolchain } = recording([run(1, ["corpus broke"]), run(0)])
    const evidence = await runVerifyPipeline(target, { toolchain })
    expect(statuses(evidence.steps).slice(2)).toEqual(["build:fail", "audit:skipped", "theorems:skipped"])
    expect(messages(evidence.steps)).toEqual(["corpus broke"])
    expect(calls).toEqual([`build ${root} TsLeanCorpus`, `build ${lakeRoot} Proofs`])
  })

  it("both fail: the failures of both, the first's then the second's", async () => {
    const { target } = twoBuilds()
    const { calls, toolchain } = recording([run(1, ["corpus broke", "corpus broke again"]), run(1, ["proof library broke"])])
    const evidence = await runVerifyPipeline(target, { toolchain })
    expect(statuses(evidence.steps).slice(2)).toEqual(["build:fail", "audit:skipped", "theorems:skipped"])
    expect(messages(evidence.steps)).toEqual(["corpus broke", "corpus broke again", "proof library broke"])
    expect(evidence.steps[2]!.detail).toBe("lake build TsLeanCorpus Proofs: 3 error(s)")
    expect(calls).toHaveLength(2)
  })

  it("both pass: both were built in order, in their directories; the step passes and introspection runs in the Lake root", async () => {
    const { root, lakeRoot, target } = twoBuilds()
    const { calls, toolchain } = recording([run(0), run(0)])
    const evidence = await runVerifyPipeline(target, { toolchain })
    expect(evidence.steps[2]!.status).toBe("pass")
    expect(evidence.steps[2]!.detail).toBe("lake build TsLeanCorpus Proofs: ok")
    expect(evidence.steps[2]!.failures).toEqual([])
    expect(calls.slice(0, 3)).toEqual([`build ${root} TsLeanCorpus`, `build ${lakeRoot} Proofs`, `inspect ${lakeRoot} introspection`])
  })

  describe("the compiled files of TsLean, which Lean opens for the audit (T-P6-474)", () => {
    /** One generated module, which was built; `proofs`: the answer of the other build. */
    const asked = async (own: LeanToolchain["ownLibrary"], proofs: LeanRun) => {
      const { target } = twoBuilds()
      const { calls, toolchain } = recording([run(0), proofs])
      const translated = await target.translate(null, new Map())
      const one = { ...target, translate: () => ({ ...translated, value: { ...translated.value!, leanModules: new Map([["m.ts", "TsLeanCorpus.M"]]), leanImports: new Map([["TsLeanCorpus.M", []]]) } }) }
      const { steps, ownLibrary } = await runVerifyPipeline(one, { toolchain: { ...toolchain, ownLibrary: own! } })
      return { steps, ownLibrary, inspected: calls.filter((c) => c.startsWith("inspect")).length }
    }
    const another = async () => ({ problem: "it is another one" })
    const broken = run(1, ["proof library broke"])

    it("are not the ones of its sources: the build step fails, and Lean is asked nothing", async () => {
      const { steps, inspected } = await asked(another, run(0))
      expect([steps[2]!.status, messages(steps), inspected]).toEqual(["fail", ["it is another one"], 0])
    })

    it("could not be compared: that is a failure too, with its reason", async () => {
      const { steps, inspected } = await asked(() => Promise.reject(new LeanToolchainError("no space", ["lake"])), run(0))
      expect([steps[2]!.status, messages(steps), inspected]).toEqual(["fail", [expect.stringContaining("no space")], 0])
    })

    it("nor when the proofs do not build either: what is said of the modules that do would come from it", async () => {
      expect((await asked(async () => ({ is: "committed" }), broken)).inspected).toBeGreaterThan(0)
      const { steps, inspected } = await asked(another, broken)
      expect([steps[2]!.status, messages(steps), inspected]).toEqual(["fail", ["proof library broke", "it is another one"], 0])
    })

    it("have no hash, or were built a second time: the run says it, and says nothing otherwise", async () => {
      const known = async (is: "committed" | "built again" | "changed") => (await asked(async () => ({ is }), run(0))).ownLibrary
      expect([await known("committed"), await known("changed"), await known("built again")]).toEqual([null, "changed", "built again"])
    })
  })
})

describe("projectTarget: usage problems are WorkspaceProblems, nothing written", () => {
  const problem = (tsconfig: string, over: Partial<Parameters<typeof projectTarget>[2]> = {}, root = REPO): string => {
    const t = projectTarget(root, tsconfig, { workspace: join(temp(), "ws"), namespace: PROJECT_LEAN_ROOT, proofs: null, ...over })
    if (!("problem" in t)) throw new Error("expected a problem")
    return t.problem
  }
  const tsconfig = (): string => {
    const dir = temp("tsl-pipeline-usage-")
    write(dir, { "tsconfig.json": TSCONFIG })
    return join(dir, "tsconfig.json")
  }

  it("a root namespace or proof library named like a library of the repository, with or without case, or each other", () => {
    expect(problem(tsconfig(), { namespace: "TsLeanCorpus" })).toMatch(/--namespace TsLeanCorpus is a library of/)
    expect(problem(tsconfig(), { namespace: "TsLeanproofs" })).toMatch(/--namespace TsLeanproofs is a library of/)
    expect(problem(tsconfig(), { proofs: { lib: "TsLeanProofs", dir: "." } })).toMatch(/--proofs TsLeanProofs is a library of/)
    expect(problem(tsconfig(), { proofs: { lib: "TsleanProject", dir: "." } })).toMatch(/--proofs TsleanProject is the root namespace/)
  })

  it("a proof directory without the library's file", () => {
    expect(problem(tsconfig(), { proofs: { lib: "Mine", dir: temp() } })).toMatch(/--proof-dir .* has no Mine\.lean/)
  })

  it("a proof directory in the workspace, which a run makes anew, also through a link", () => {
    const ws = temp()
    write(ws, { "lakefile.toml": `${WORKSPACE_LAKEFILE_HEADER}\n`, "TsLeanProject/Mine.lean": "" })
    const link = join(temp(), "proofs")
    symlinkSync(join(ws, "TsLeanProject"), link)
    for (const dir of [join(ws, "TsLeanProject"), link]) expect(problem(tsconfig(), { workspace: ws, proofs: { lib: "Mine", dir } })).toMatch(/is in the workspace .* which each run makes anew/)
  })

  it("a workspace that would contain the project, or is not one verify generated", () => {
    const t = tsconfig()
    const dir = join(t, "..")
    expect(problem(t, { workspace: dir })).toMatch(/would contain the project/)
    expect(problem(t, { workspace: join(dir, "..") })).toMatch(/would contain the project/)
    const ws = temp()
    write(ws, { "lakefile.lean": "import Lake\n" })
    expect(problem(t, { workspace: ws })).toMatch(/has a lakefile\.lean/)
    const filled = temp()
    write(filled, { "notes.md": "" })
    expect(problem(t, { workspace: filled })).toMatch(/it has notes\.md/)
  })

  it("a root that is not this repository", () => {
    const empty = temp()
    expect(problem(tsconfig(), {}, empty)).toMatch(/has no lakefile\.toml/)
    write(empty, { "lakefile.toml": 'name = "other"\n' })
    expect(problem(tsconfig(), {}, empty)).toMatch(/does not declare the TsLean library/)
  })
})

/* ---------------- the recorded project scenarios ---------------- */

describe("the verify-pipeline scenarios, through runVerifyPipeline and the report assembler", () => {
  type Report = {
    verdict: string
    steps: ReportStep[]
    theorems: { name: string; status: string; kernelChecked: boolean; axioms: string[]; about: string[]; assumptions: string[]; boundaries: string[]; hypotheses: { kind: string; register: string | null; externals: string[] }[] }[]
    declarations: { id: string; build: string; theorems: { name: string; status: string }[] }[]
  }
  async function replayPipeline(name: string) {
    const scenario = decodeScenario(readFileSync(join(SCENARIO_DIR, `${name}.scenario.json`), "utf8"))
    const dir = temp("tsl-pipeline-scenario-")
    materializeScenario(scenario, dir, { repo: REPO })
    const tc = recordedToolchain(scenario, dir, { repo: REPO })
    const { target, evidence } = (await DRIVERS["verify-pipeline"]!(tc, dir, scenario.args)) as VerifyPipelineResult
    const report = reportOf(REPO, target, evidence) as unknown as Report
    expect(validateReport(report), name).toEqual([])
    expect(JSON.stringify(report), name).not.toContain(dir)
    expect(JSON.stringify(report), name).not.toContain(REPO)
    return { scenario, target, evidence, report }
  }
  const statuses = (r: Report): string[] => r.steps.map((s) => s.status)
  const lineOf = (text: string, pattern: RegExp): number => text.split("\n").findIndex((l) => pattern.test(l)) + 1
  const failures = (r: Report, step: string): ReportFailure[] => [...r.steps.find((s) => s.step === step)!.failures]

  it("project-broken-proof: the build fails, with a failure located at the TypeScript declaration the proof is about", async () => {
    const { scenario, report, evidence } = await replayPipeline("project-broken-proof")
    expect(statuses(report)).toEqual(["pass", "pass", "fail", "skipped", "skipped"])
    expect(report.verdict).toBe("fail")
    const [failure, ...rest] = failures(report, "build")
    expect(rest).toEqual([])
    expect(failure).toMatchObject({
      lean: { file: "../proofs/ProjProofs.lean", line: lineOf(scenario.files["proofs/ProjProofs.lean"]!, /^\s+rfl$/), column: 2 },
      theorem: "double_two_wrong",
      ts: [{ decl: "v:index.ts#double", file: "index.ts", line: lineOf(scenario.files["project/index.ts"]!, /export function double/), column: 1 }],
    })
    // Nothing downstream of a failed build is claimed; the module the proof is about was built all the same (T-P6-317).
    expect(report.theorems).toEqual([])
    expect(report.declarations.map((d) => [d.id, d.build])).toEqual([["v:index.ts#double", "built"]])
    expect(evidence.introspection).toMatchObject({ theorems: [] })
    expect(evidence.audits).toEqual([])
    expect(scenario.calls.map((c) => c.op)).toEqual(["build", "build", "inspect"])
  })

  it("project-sorry: the build passes; the audit fails at the proof file's line; the theorem is UNPROVEN; the others are not PROVEN either", async () => {
    const { scenario, report, evidence } = await replayPipeline("project-sorry")
    const proof = scenario.files["proofs/ProjProofs.lean"]!
    expect(statuses(report)).toEqual(["pass", "pass", "pass", "fail", "fail"])
    const token = failures(report, "audit").find((f) => f.message === 'forbidden Lean token "sorry"' && f.theorem === "double_two_claimed")!
    expect(token.lean).toMatchObject({ file: "../proofs/ProjProofs.lean", line: lineOf(proof, /^\s+sorry$/) })
    expect(token.ts).toEqual([{ decl: "v:index.ts#double", file: "index.ts", line: 1, column: 1 }])
    const claimed = report.theorems.find((t) => t.name === "ProjProofs.double_two_claimed")!
    expect(claimed.status).toBe("UNPROVEN")
    expect(claimed.axioms).toContain("sorryAx")
    expect(claimed.about).toEqual(["v:index.ts#double"])
    expect(report.theorems.find((t) => t.name === "ProjProofs.int_add_comm_ok")).toMatchObject({ status: "UNPROVEN", reason: "nothing is established: the step audit failed", about: [] })
    expect(report.declarations.find((d) => d.id === "v:index.ts#double")!.theorems).toEqual([{ name: "ProjProofs.double_two_claimed", status: "UNPROVEN" }])
    for (const name of ["by_axiom", "by_native", "by_decide_native", "by_implemented_by", "by_decidable_hack", "uses_bad"]) {
      expect(report.theorems.find((t) => t.name === `ProjProofs.${name}`)?.status, name).toBe("UNPROVEN")
    }
    // The theorems step names the located theorem; the audits ran in the workspace.
    expect(failures(report, "theorems").find((f) => f.theorem === "ProjProofs.double_two_claimed")!.ts).toEqual([{ decl: "v:index.ts#double", file: "index.ts", line: 1, column: 1 }])
    expect(evidence.audits.map((a) => a.clean)).toEqual([true, false])
  })

  it("project-skip-kernel: the kernel replay finding is in the audit and nothing is PROVEN", async () => {
    const { report, evidence } = await replayPipeline("project-skip-kernel")
    expect(statuses(report)).toEqual(["pass", "pass", "pass", "fail", "fail"])
    const audit = failures(report, "audit").map((f) => f.message)
    expect(audit).toContainEqual(expect.stringMatching(/^kernel replay rejected ProjProofs\.false_claim \(module ProjProofs\): while replaying declaration 'ProjProofs\.false_claim'/))
    expect(failures(report, "audit").find((f) => /forbidden Lean option "debug\.skipKernelTC"/.test(f.message))?.lean).toMatchObject({ file: "../proofs/ProjProofs.lean" })
    expect(report.steps.find((s) => s.step === "theorems")!.detail).toMatch(/kernel replay FAILED$/)
    expect(failures(report, "theorems")[0]!.message).toMatch(/^kernel replay failed, so no theorem is PROVEN: while replaying declaration 'ProjProofs\.false_claim'/)
    // T-CLAIM-02: the failed replay is ONE failure; no theorem is blamed for it one by one, and the
    // detail counts every theorem UNPROVEN (the judgement under the real replay).
    expect(failures(report, "theorems").filter((f) => f.theorem !== null)).toEqual([])
    expect(report.steps.find((s) => s.step === "theorems")!.detail).toContain(`${report.theorems.length} theorems in ProjProofs, 0 PROVEN, ${report.theorems.length} UNPROVEN`)
    expect(report.theorems.map((t) => t.status)).not.toContain("PROVEN")
    expect(report.theorems.find((t) => t.name === "ProjProofs.double_two_42")).toMatchObject({ status: "UNPROVEN", kernelChecked: false })
    expect(evidence.introspection !== null && !("failure" in evidence.introspection) && evidence.introspection.kernel.ok).toBe(false)
  })

  it("project-external-hypothesis: a hypothesis constraining an opaque external is registered as h:…, external, and among the theorem's assumptions", async () => {
    const { report } = await replayPipeline("project-external-hypothesis")
    expect(statuses(report)).toEqual(["pass", "pass", "pass", "pass", "pass"])
    expect(report.verdict).toBe("pass")
    const every = "TsLeanProject.External.ext_es_Number_prototype_toLocaleString_c421318a"
    const thm = (name: string) => report.theorems.find((t) => t.name === `ProjProofs.${name}`)!
    for (const name of ["via_def", "via_private_def", "via_project_function", "via_structure", "via_class"]) {
      const t = thm(name)
      expect(t.hypotheses.map((h) => [h.kind, h.externals]), name).toEqual([["external", [every]]])
      expect(t.hypotheses[0]!.register, name).toMatch(/^h:/)
      expect(t.assumptions.filter((a) => a.startsWith("h:")), name).toEqual([t.hypotheses[0]!.register])
    }
    expect(thm("via_local_opaque").hypotheses.map((h) => [h.kind, h.externals])).toEqual([["external", ["ProjProofs.jsOracle"]]])
    // A precondition on an input through the same function says what the external answers for it: an assumption (T-P6-454).
    expect(thm("input_premise").hypotheses.map((h) => [h.kind, h.externals])).toEqual([["external", [every]]])
    expect(thm("input_premise").assumptions.filter((a) => a.startsWith("h:"))).toEqual([thm("input_premise").hypotheses[0]!.register])
    // Attribution follows the proof library's own declarations: a private wrapper is about the TS declaration.
    expect(thm("about_private_wrapper").about).toEqual(["v:index.ts#clamp"])
    expect(thm("about_private_wrapper").boundaries).toEqual(["model-fault", "stop-unseen", "not-compared"]) // two calls are equal (T-P6-593); a project has no DRT report (T-P6-411)
    expect(thm("via_project_function").about).toEqual(["v:index.ts#clamp"])
    // A theorem about a hypothesis' external alone is about no TS declaration (no fake PROVEN-about attribution).
    expect(thm("via_def").about).toEqual([])
    expect(report.declarations.find((d) => d.id === "v:index.ts#clamp")!.theorems.map((t) => t.name)).toEqual(["ProjProofs.about_private_wrapper", "ProjProofs.input_premise", "ProjProofs.via_project_function"])
  })

  it("project-introspection-failure: the theorems step fails with the introspection's failure and claims nothing", async () => {
    const { scenario, report, evidence } = await replayPipeline("project-introspection-failure")
    expect(statuses(report)).toEqual(["pass", "pass", "pass", "pass", "fail"])
    expect(report.verdict).toBe("fail")
    expect(report.steps[4]!.detail).toMatch(/^introspection failed: .*environment already contains 'TsLeanProject\.Index\.double'/)
    expect(report.steps[4]!.failures).toEqual([])
    expect(evidence.introspection).toEqual({ failure: expect.stringContaining("already contains") })
    expect(report.theorems).toEqual([])
    // The failing call is the introspection program, located in it.
    const call = scenario.calls.find((c) => c.op === "inspect" && c.program.name === "introspection")!
    if (call.op !== "inspect") throw new Error("unreachable")
    expect(call.result.exit).not.toBe(0)
    expect(call.result.diagnostics[0]).toMatchObject({ file: "<introspection>/Introspect.lean", severity: "error", message: expect.stringContaining("already contains") })
  })

  it("a scenario replays exactly its calls: the pipeline asking for one more is refused", async () => {
    const scenario = decodeScenario(readFileSync(join(SCENARIO_DIR, "project-broken-proof.scenario.json"), "utf8"))
    const dir = temp("tsl-pipeline-scenario-")
    materializeScenario(scenario, dir, { repo: REPO })
    const tc = recordedToolchain(scenario, dir, { repo: REPO })
    await DRIVERS["verify-pipeline"]!(tc, dir, scenario.args)
    expect(() => tc.build(join(dir, "workspace"), ["TsLeanProject"])).toThrow(UnrecordedLeanCall)
  })

  it("the scenario format records a workspace inside the scenario directory, never an absolute or escaping one", () => {
    const doc = JSON.parse(encodeScenario(decodeScenario(readFileSync(join(SCENARIO_DIR, "project-broken-proof.scenario.json"), "utf8")))) as { calls: Record<string, unknown>[] }
    expect(doc.calls[0]).toMatchObject({ workspace: "workspace" })
    for (const bad of ["/tmp/x", "../x", "a/../b", "a//b", "./a", "a/", "{{repo}}/x"]) {
      expect(() => decodeScenario(JSON.stringify({ ...doc, calls: [{ ...doc.calls[0], workspace: bad }] })), bad).toThrow(/workspace/)
    }
  })
})

/* ---------------- the CLI entry ---------------- */

describe("runVerify: a missing or mismatched toolchain is a usage-class exit", () => {
  it("exits 2 and writes no report when the toolchain cannot be had (corpus and project)", async () => {
    const out = temp()
    const project = temp("tsl-pipeline-project-")
    write(project, { "tsconfig.json": TSCONFIG, "index.ts": "export const a: number = 1\n" })
    const missing = (): LeanToolchain => {
      throw new LeanToolchainMissing(["TSL_LAKE (unset)"])
    }
    const errors: string[] = []
    const realError = console.error
    console.error = (...args: unknown[]) => void errors.push(args.join(" "))
    try {
      expect(await runVerify(["--gate", "--report", join(out, "corpus.json")], { toolchain: missing })).toBe(2)
      expect(await runVerify(["--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "project.json")], { toolchain: missing })).toBe(2)
    } finally {
      console.error = realError
    }
    expect(errors.filter((e) => e.startsWith("verify: the Lean toolchain is missing"))).toHaveLength(2)
    expect(readdirSync(out)).toEqual([])
  })
})

/* ---------------- structure: one extraction, one corpus ---------------- */

describe("structure: type-valid extraction is the only extraction, and the corpus is stated once", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : []))
  const SRC = join(REPO, "packages/cli/src")
  const rel = (file: string): string => file.slice(SRC.length + 1)
  /** `text` without its comments. */
  const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")
  /** The import statements of `text`, `import … from "…"`, and what it takes from an `await import("…")`; comments removed. */
  const imports = (text: string): { readonly names: string; readonly from: string }[] =>
    [/import\s+(?:type\s+)?((?:(?!\bimport\b)[\s\S])*?)\s+from\s+["']([^"']+)["']/g, /const\s+(\{[^}]*\})\s*=\s*await\s+import\(\s*["']([^"']+)["']\s*\)/g].flatMap((form) =>
      [...withoutComments(text).matchAll(form)].map((m) => ({ names: m[1]!, from: m[2]! })),
    )

  it("only pipeline/extract.ts imports the front's extraction, and it is the type-valid door, in packages/cli/src", () => {
    // T-PIPE-07: the check moved into the front (`extractTypeValid`); the CLI door wraps it and maps its error. No file of
    // packages/cli/src imports the untyped `extractProgram` (scripts/check-extract-callers.mjs pins the rest of the repo).
    expect(walk(SRC).filter((f) => imports(readFileSync(f, "utf8")).some((i) => /\bextractProgram\b/.test(i.names))).map(rel)).toEqual([])
    const importers = walk(SRC)
      .filter((f) => imports(readFileSync(f, "utf8")).some((i) => i.from === "@ts-lean/front" && /\bextractTypeValid\b/.test(i.names)))
      .map(rel)
    expect(importers).toEqual(["pipeline/extract.ts"])
  })

  it("the door loads the front end when it extracts, not when it is imported (T-P6-370)", () => {
    // Every command and every test of a report reaches the door through the pipeline: a load at the top would tie them all to
    // the front end. `writeProgram` (front/src/write.ts) is the one part of it a command imports, and it loads no compiler.
    // `compiler-runs.ts` says how the compiler is started, and loads its API as little (T-P6-867).
    const value = (text: string): readonly string[] => [...withoutComments(text).matchAll(/^import\s+(?!type\b)[^;"']*?["']([^"']+)["']/gm)].map((m) => m[1]!)
    const loads = walk(SRC).flatMap((f) => value(readFileSync(f, "utf8")).filter((from) => from.startsWith("@ts-lean/front")).map((from) => `${rel(f)}: ${from}`))
    expect(loads).toEqual([
      "commands/extract.ts: @ts-lean/front/write.ts",
      ...["against-node", "emitted-form", "own-calls"].map((name) => `pipeline/${name}.ts: @ts-lean/front/compiler-runs.ts`),
    ])
  })

  it("every command that extracts imports extractTypeValid from pipeline/extract.ts", () => {
    // A user is any file whose code (comments aside) names `extractTypeValid`: a call, or a reference such as the
    // default of `runExtract`'s `ExtractDeps` seam (T-P6-39), which a call-only pattern would miss.
    const users = walk(SRC).filter((f) => /\bextractTypeValid\b/.test(withoutComments(readFileSync(f, "utf8")))).map(rel).sort()
    expect(users).toEqual(["commands/analyze.ts", "commands/extract.ts", "pipeline/against-node.ts", "pipeline/extract.ts", "pipeline/target.ts"])
    for (const f of users.filter((u) => u !== "pipeline/extract.ts")) {
      const from = imports(readFileSync(join(SRC, f), "utf8")).filter((i) => /\bextractTypeValid\b/.test(i.names)).map((i) => i.from)
      expect(from.length, f).toBe(1)
      expect(from[0], f).toMatch(/\/pipeline\/extract\.ts$|^\.\/extract\.ts$/)
    }
  })

  it("scripts/gen-tsir-goldens.mjs extracts type-valid, like verify's step 1", () => {
    const script = readFileSync(join(REPO, "scripts/gen-tsir-goldens.mjs"), "utf8")
    const found = imports(script)
    expect(found.filter((i) => /\bextractTypeValid\b/.test(i.names)).map((i) => i.from)).toEqual(["../packages/cli/src/pipeline/extract.ts"])
    expect(found.filter((i) => /\bextractProgram\b/.test(i.names))).toEqual([])
    expect(script).toMatch(/await extractTypeValid\(/)
  })

  it("scripts/gen-tsir-goldens.mjs refuses an ill-typed corpus: exit 1, the located diagnostic, no golden written (a well-typed one writes them)", () => {
    const run = (cwd: string) => runCommand(process.execPath, ["--experimental-strip-types", join(REPO, "scripts/gen-tsir-goldens.mjs")], { cwd })
    const corpus = (body: string): string => {
      const dir = temp("tsl-gen-goldens-")
      write(dir, { "fixtures/tsconfig.json": TSCONFIG, "fixtures/apps/x.ts": body })
      return dir
    }
    const bad = corpus('export const broken: number = "not a number"\n')
    const refused = run(bad)
    expect(refused.code, refused.stderr).toBe(1)
    expect(refused.stderr).toMatch(/gen-tsir-goldens: project refused: 1 error diagnostic/)
    expect(refused.stderr).toMatch(/fixtures\/apps\/x\.ts:1:\d+: TSL-E001/)
    expect(exists(join(bad, "fixtures/golden"))).toBe(false)
    const good = corpus("export function double(n: number): number {\n  return n * 2\n}\n")
    const written = run(good)
    expect(written.code, written.stderr).toBe(0)
    expect(exists(join(good, "fixtures/golden/tsir"))).toBe(true)
  })

  it("the corpus' paths and prefix are written in pipeline/layout.ts only (cli sources and the two generators)", () => {
    const files = [...walk(SRC).map((f) => [rel(f), f] as const), ["scripts/gen-tsir-goldens.mjs", join(REPO, "scripts/gen-tsir-goldens.mjs")] as const, ["scripts/gen-corpus-lean.mjs", join(REPO, "scripts/gen-corpus-lean.mjs")] as const]
    const restating = files.filter(([, f]) => /"fixtures\/golden\/tsir"|"apps\/"/.test(readFileSync(f, "utf8"))).map(([name]) => name)
    expect(restating).toEqual(["pipeline/layout.ts"])
  })
})

describe("the declarations behind the constants of a statement, where equal types share one of `Shapes.lean` (T-P6-458)", () => {
  const entry = (tsirId: string, lean: string) => ({ tsirId, lean, kind: "type", leanLine: 1, ts: null })
  const maps = [
    { module: "a.ts", refused: [], entries: [entry("t:a.ts#Node", "R.A.Record_Node"), entry("v:a.ts#size", "R.A.size")] },
    { module: "b.ts", refused: [], entries: [entry("t:b.ts#Tree", "R.B.Record_Tree"), entry("t:b.ts#Same", "R.B.Record_Same"), entry("t:b.ts#Other", "R.B.Record_Other")] },
    { module: "c.ts", refused: [], entries: [entry("v:c.ts#use", "R.C.use")] },
  ] as unknown as ModuleSourceMap[]
  const index = indexMaps(maps, new Map([["a.ts", "R.A"], ["b.ts", "R.B"], ["c.ts", "R.C"]]))
  const shape = "R.Shapes.Shape_n"
  const types = typesByShape(index, [
    ...["R.A.Record_Node", "R.B.Record_Tree", "R.B.Record_Same", "R.Gone.Record_X"].map((lean) => ({ lean, present: true, shape })),
    { lean: "R.B.Record_Other", present: true, shape: "R.Shapes.Shape_no" },
    { lean: "R.A.size", present: true },
  ])
  it.each([
    ["the type is named itself", ["R.A.Record_Node"], undefined, ["t:a.ts#Node"]],
    ["another name says the module", [shape, "R.A.size"], undefined, ["t:a.ts#Node", "v:a.ts#size"]],
    ["two of the module are equal", [shape, "R.B.Record_Other"], undefined, ["t:b.ts#Other", "t:b.ts#Same", "t:b.ts#Tree"]],
    ["the source of the definition refers to one, whatever the other names say", [shape, "R.A.size"], ["t:b.ts#Tree"], ["t:b.ts#Tree", "v:a.ts#size"]],
    ["the source refers to two of two modules", [shape], ["t:a.ts#Node", "t:b.ts#Tree", "v:c.ts#use"], ["t:a.ts#Node", "t:b.ts#Tree"]],
    ["the source refers to none", [shape, "R.A.size"], ["v:c.ts#use"], ["t:a.ts#Node", "t:b.ts#Same", "t:b.ts#Tree", "v:a.ts#size"]],
    ["Lean names it itself, and the source refers to another", [shape, "R.A.Record_Node"], ["t:b.ts#Same"], ["t:a.ts#Node", "t:b.ts#Same"]],
    ["no name says a module that has one", [shape, "R.C.use"], undefined, ["t:a.ts#Node", "t:b.ts#Same", "t:b.ts#Tree", "v:c.ts#use"]],
    ["a member of the type", [`${shape}.mk`, "R.A.size.eq_1"], undefined, ["t:a.ts#Node", "v:a.ts#size"]],
    ["a type of the library that no declaration is a name of", ["R.Shapes.Shape_x", "R.Shapes"], undefined, []],
  ])("%s", (_, names, reached, ids) => {
    expect(declarationsBehind(index, types, names, reached === undefined ? undefined : () => new Set(reached)).map((e) => e.tsirId).sort()).toEqual(ids)
  })
})
