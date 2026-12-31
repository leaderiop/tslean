import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { claimInvariants } from "../src/claims.ts"
import { evidenceContext, assembleReport, validateReport } from "../src/commands/verify.ts"
import { LeanToolchainError, processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanRun, LeanToolchain } from "../src/lean/index.ts"
import { notCopied } from "../src/lean/package-copy.ts"
import { failedTargets, indexMaps, lakeFailures } from "../src/pipeline/locate.ts"
import { generatedGraph, moduleBuilds, moduleBuildsDetail } from "../src/pipeline/module-builds.ts"
import { step } from "../src/pipeline/steps.ts"
import type { StepOutcome } from "../src/pipeline/steps.ts"
import { corpusTarget } from "../src/pipeline/target.ts"
import type { TranslatedLean, VerifyTarget } from "../src/pipeline/target.ts"
import { runVerifyPipeline } from "../src/pipeline/verify.ts"
import { combineTslC3, tslC3, tslC3Line } from "../src/tsl-c3.ts"
import type { C3Declaration } from "../src/tsl-c3.ts"
import { REPO, removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { textFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-317: one module Lean rejects, and the modules that import it, are not built; every other module keeps its
 * result. The rejected text is written into the generated workspace just before `lake build`, so the tests do not
 * depend on a translator defect that a later task repairs. */

removeScratch()

const FILES = {
  "good.ts": "export function good(n: number): number {\n  return n + 1\n}\n",
  "bad.ts": "export function first(n: number): number {\n  return n\n}\n\nexport function bad(n: number): number {\n  return n * 2\n}\n",
  "user.ts": 'import { bad } from "./bad"\n\nexport function user(n: number): number {\n  return bad(n)\n}\n',
  "far.ts": 'import { user } from "./user"\n\nexport function far(n: number): number {\n  return user(n)\n}\n',
  "other.ts": 'import { good } from "./good"\n\nexport function other(n: number): number {\n  return good(n)\n}\n',
} as const

/** `verify --project` on {@link FILES}; `spoil` edits the generated workspace before the first `lake build`. */
async function verify(spoil: (workspace: string) => void, options: { readonly dir?: string; readonly wrap?: (real: LeanToolchain) => LeanToolchain; readonly proofs?: string } = {}) {
  const real = processToolchain(resolveLake())
  const base = options.wrap?.(real) ?? real
  const builds: string[][] = []
  const toolchain: LeanToolchain = {
    ...base,
    buildAsync: async (workspace, targets, o) => {
      if (builds.length === 0) spoil(workspace)
      builds.push([...targets])
      return base.buildAsync!(workspace, targets, o)
    },
  }
  const dir = options.dir ?? tempDir("tsl-module-isolation-")
  const project = tsProject(FILES)
  const report = join(dir, "report.json")
  let proofs: string[] = []
  if (options.proofs !== undefined) {
    const proofDir = tempDir("tsl-module-isolation-proofs-")
    writeFileSync(join(proofDir, "IsoProofs.lean"), options.proofs)
    proofs = ["--proofs", "IsoProofs", "--proof-dir", proofDir]
  }
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", report, ...proofs], toolchain)
  const text = textFrom(run, report)
  return { ...run, dir, builds, report: JSON.parse(text) as Omit<Report, "declarations"> & { declarations: (Report["declarations"][number] & { modelFault: string; deps: string[] })[] } }
}

const buildsOf = (r: Pick<Report, "declarations">): Record<string, string> => Object.fromEntries(r.declarations.map((d) => [d.id, d.build]))
/** Lean rejects a line of the Lean text of `bad`: its `2` becomes a text. */
const breakBad = (workspace: string): void => {
  const file = join(workspace, "TsLeanProject/Bad.lean")
  const text = readFileSync(file, "utf8")
  const spoiled = text.replace("JsNum.int 2", 'JsNum.int "2"')
  if (spoiled === text) throw new Error("no 2 in the Lean text of bad")
  writeFileSync(file, spoiled)
}

describe("ts-lean verify: a module Lean rejects (T-P6-317)", { timeout: 300000 }, () => {
  it("reports it and its importers as not built, and every other module as built with its facts", async () => {
    const r = await verify(breakBad)
    expect(r.code).toBe(1)
    expect(r.report.verdict).toBe("fail")
    expect(buildsOf(r.report)).toEqual({
      "v:bad.ts#bad": "not-built",
      "v:bad.ts#first": "not-built",
      "v:far.ts#far": "not-built",
      "v:good.ts#good": "built",
      "v:other.ts#other": "built",
      "v:user.ts#user": "not-built",
    })
    const other = r.report.declarations.find((d) => d.id === "v:other.ts#other")!
    expect(other.deps).toEqual(["v:good.ts#good"])
    expect(other.modelFault).toBe("possible")
    expect(r.report.declarations.find((d) => d.id === "v:bad.ts#bad")!.modelFault).toBe("not-determined")
    // What was not judged says so in its line: that it has no place is no answer (T-P6-429).
    const lineOf = (id: string): string => r.stdout.split("\n").find((l) => l.startsWith(`  ${id}: `))!
    expect(lineOf("v:bad.ts#bad")).toContain(" · may stop: not determined")
    expect(lineOf("v:other.ts#other")).toContain(" · may stop: line 4 good (")
    // The rejected module is named, with Lean's error at the TypeScript line.
    const build = r.report.steps[2]!
    expect(build.status).toBe("fail")
    expect(build.detail).toBe("lake build TsLeanProject: 1 error(s); 4 of 7 generated modules built; Lean rejected TsLeanProject.Bad; not built because of an import: TsLeanProject.Far, TsLeanProject.User")
    expect(build.failures).toHaveLength(1)
    expect(build.failures[0]).toMatchObject({ message: expect.stringMatching(/mismatch/), lean: { file: "TsLeanProject/Bad.lean" }, ts: [{ decl: "v:bad.ts#bad", file: "bad.ts", line: 5 }] })
    expect(r.report.steps.slice(3).map((s) => s.status)).toEqual(["skipped", "skipped"])
    expect(r.report.theorems).toEqual([])
    // The score counts the built modules and lists the others.
    expect(r.stdout).toContain("verify: TSL-C3 (H-15): 2/6 declarations end to end (33.33 %)")
    expect(r.stdout).toContain("; not built by Lean, so not counted: bad.ts, far.ts, user.ts")
    // `built` is lake's answer for exactly those modules.
    expect(r.builds).toEqual([["TsLeanProject"], ["TsLeanProject.Good", "TsLeanProject.External", "TsLeanProject.Shapes", "TsLeanProject.Other"].sort()].map((t, i) => (i === 0 ? t : expect.arrayContaining(t))))
    expect(r.builds[1]).toHaveLength(4)
    expect(validateReport(r.report)).toEqual([])

    // A workspace that once built the module still says it is not built: an old `.olean` is no answer.
    const mended = await verify(() => {}, { dir: r.dir })
    expect(mended.code).toBe(0)
    expect(Object.values(buildsOf(mended.report)).every((b) => b === "built")).toBe(true)
    expect(mended.builds).toEqual([["TsLeanProject"]])
    const again = await verify(breakBad, { dir: r.dir })
    expect(buildsOf(again.report)).toEqual(buildsOf(r.report))
  })

  it("a proof that does not check leaves every module built, and no theorem claimed", async () => {
    const r = await verify(() => {}, { proofs: "import TsLeanProject.Good\n\nnamespace IsoProofs\nopen TsLean TsLeanProject.Good\n\ntheorem fine : 1 = 1 := rfl\n\ntheorem wrong : good (ε := Empty) (JsNum.int 2) = pure (JsNum.int 5) := by\n  rfl\n\nend IsoProofs\n" })
    expect(r.code).toBe(1)
    expect(new Set(Object.values(buildsOf(r.report)))).toEqual(new Set(["built"]))
    expect(r.report.steps[2]!.detail).toBe("lake build TsLeanProject IsoProofs (the code of the proofs ran behind a wall): 1 error(s); 7 of 7 generated modules built")
    expect(r.report.steps[2]!.failures[0]).toMatchObject({ ts: [{ decl: "v:good.ts#good" }] })
    expect(r.report.theorems).toEqual([])
    expect(r.stdout).toContain("TSL-C3 (H-15): 6/6 declarations end to end")
  })

  it("a built module the introspection cannot read is not determined, and the failure is reported", async () => {
    const r = await verify(breakBad, { wrap: (real) => ({ ...real, inspect: () => ({ exit: 1, diagnostics: [], lines: ["boom"], report: null }) }) })
    expect(buildsOf(r.report)).toMatchObject({ "v:good.ts#good": "not-determined", "v:bad.ts#bad": "not-built", "v:user.ts#user": "not-built" })
    expect(r.report.steps[2]!.failures.map((f) => f.message)).toEqual([expect.stringMatching(/mismatch/), "introspection of the built modules failed: boom"])
  })

  it("a lake that cannot answer per module leaves every declaration not determined", async () => {
    let n = 0
    const r = await verify(breakBad, {
      wrap: (real) => ({
        ...real,
        buildAsync: async (w, t, o) => {
          n += 1
          if (n > 1) throw new LeanToolchainError("lake is gone", ["lake"])
          return real.buildAsync!(w, t, o)
        },
      }),
    })
    expect(new Set(Object.values(buildsOf(r.report)))).toEqual(new Set(["not-determined"]))
    expect(r.report.steps[2]!.failures.map((f) => f.message)).toEqual([expect.stringMatching(/mismatch/), expect.stringMatching(/^lake build TsLeanProject\..* could not run: lake is gone/)])
  })
})

const run = (exit: number, files: readonly string[] = [], lines: readonly string[] = []): LeanRun => ({
  exit,
  diagnostics: files.map((file) => ({ file, line: 1, column: 1, severity: "error" as const, message: "no" })),
  lines,
})
const listed = (...targets: readonly string[]): readonly string[] => ["Some required targets logged failures:", ...targets.map((t) => `- ${t}`), "error: build failed"]

describe("moduleBuilds: which modules a failed build left built (T-P6-317)", () => {
  const graph = generatedGraph("R", [
    { lean: "R.A", imports: ["TsLean", "R.External", "R.Shapes"] },
    { lean: "R.B", imports: ["TsLean", "R.External", "R.Shapes", "R.A"] },
    { lean: "R.C", imports: ["TsLean", "R.External", "R.Shapes"] },
    { lean: "R.D", imports: ["TsLean", "R.External", "R.C"] },
  ])
  /** `answers` for the further runs, in order; the targets asked are kept. */
  const ask = async (first: LeanRun, answers: readonly (LeanRun | null)[]) => {
    const asked: string[][] = []
    const failures: LeanRun[] = []
    const status = await moduleBuilds(graph, "R", first, async (targets) => {
      asked.push([...targets].sort())
      const a = answers[asked.length - 1]
      if (a === undefined) throw new Error("one lake build too many")
      return a
    }, (r) => failures.push(r))
    return { status: status === null ? null : Object.fromEntries(status), asked, failures: failures.length }
  }

  it("the graph holds the generated modules and the ones they share, never the library", () => {
    expect([...graph.keys()].sort()).toEqual(["R.A", "R.B", "R.C", "R.D", "R.External", "R.Shapes"])
    expect(graph.get("R.B")).toEqual(["R.External", "R.Shapes", "R.A"])
    expect(generatedGraph("R", []).size).toBe(0)
    expect([...generatedGraph("R", [{ lean: "R.A", imports: ["Rx.B", "R"] }]).keys()]).toEqual(["R.A"])
  })

  it("a located error rejects its module; the rest is asked of lake", async () => {
    const r = await ask(run(1, ["lean/R/A.lean"]), [run(0)])
    expect(r.status).toEqual({ "R.A": "rejected", "R.B": "blocked", "R.C": "built", "R.D": "built", "R.External": "built", "R.Shapes": "built" })
    expect(r.asked).toEqual([["R.C", "R.D", "R.External", "R.Shapes"]])
  })

  it("a module lake lists without a located error (Lean crashed) is rejected too", async () => {
    const r = await ask(run(1, ["R/A.lean"], listed("R.A", "R.C")), [run(0)])
    expect(r.status).toMatchObject({ "R.A": "rejected", "R.C": "rejected", "R.D": "blocked" })
  })

  it("a warning rejects nothing", async () => {
    const warned: LeanRun = { exit: 1, diagnostics: [{ file: "R/C.lean", line: 1, column: 1, severity: "warning", message: "w" }], lines: listed("R.A") }
    expect((await ask(warned, [run(0)])).status).toMatchObject({ "R.A": "rejected", "R.C": "built" })
  })

  it("a module only a further run rejects is taken out, and its failure is handed on", async () => {
    const r = await ask(run(1, ["R/A.lean"]), [run(1, ["R/C.lean"]), run(0)])
    expect(r.status).toEqual({ "R.A": "rejected", "R.B": "blocked", "R.C": "rejected", "R.D": "blocked", "R.External": "built", "R.Shapes": "built" })
    expect(r.asked).toHaveLength(2)
    expect(r.failures).toBe(1)
  })

  it("a shared module that is rejected blocks every module, and lake is not asked for what is left when nothing is", async () => {
    const r = await ask(run(1, ["R/External.lean", "R/Shapes.lean"]), [])
    expect(r.status).toEqual({ "R.A": "blocked", "R.B": "blocked", "R.C": "blocked", "R.D": "blocked", "R.External": "rejected", "R.Shapes": "rejected" })
    expect(r.asked).toEqual([])
  })

  it("a failure outside the program: all built when lake builds them, no answer when it does not", async () => {
    expect(new Set(Object.values((await ask(run(1, ["Proofs.lean"], listed("Proofs")), [run(0)])).status!))).toEqual(new Set(["built"]))
    expect((await ask(run(1, [], listed("TsLean.Value")), [run(1, [], listed("TsLean.Value"))])).status).toBeNull()
    expect((await ask(run(1, ["R/A.lean"]), [null])).status).toBeNull()
    // A failure only of a module outside the program is no reason to ask the same build again.
    expect((await ask(run(1, ["R/A.lean"]), [run(1, [], listed("TsLean.Value"))])).asked).toHaveLength(1)
  })

  it("the detail counts and names the modules", () => {
    expect(moduleBuildsDetail(new Map([["R.B", "blocked"], ["R.A", "rejected"], ["R.C", "built"], ["R.0", "rejected"]]))).toBe("; 1 of 4 generated modules built; Lean rejected R.0, R.A; not built because of an import: R.B")
    expect(moduleBuildsDetail(new Map([["R.C", "built"]]))).toBe("; 1 of 1 generated modules built")
  })
})

describe("runVerifyPipeline: the build of the generated library decides, and only it (T-P6-317)", () => {
  /** The committed corpus' translation, and a Lake root of its own for the proofs: two builds. */
  const setting = () => {
    const base = corpusTarget(REPO, { lakeRoot: "/proofs", proofs: "Proofs" })
    const translated = base.translate(null, new Map()) as StepOutcome<TranslatedLean>
    const target: VerifyTarget = { ...base, extract: async () => step("extract", "pass", "fixed", [], { tsirDir: "/unused" }), translate: () => translated }
    const leaf = [...translated.value!.leanImports.keys()].find((m) => m.startsWith("TsLeanCorpus.Apps.") && ![...translated.value!.leanImports.values()].some((i) => i.includes(m)))!
    return { target, translated: translated.value!, leaf }
  }
  const lean = (answers: readonly LeanRun[]) => {
    const programs: string[] = []
    let n = 0
    const toolchain: LeanToolchain = {
      id: "memory",
      build: () => answers[n++]!,
      elaborate: () => { throw new Error("not used") },
      inspect: (_w, program) => {
        programs.push(program.text)
        return { exit: 0, diagnostics: [], lines: [], report: ['TSL_KERNEL {"ok":true,"checked":0,"error":null}'] }
      },
      version: () => "",
    }
    return { toolchain, programs, calls: () => n }
  }
  const fileOf = (module: string): string => `lean/${module.split(".").join("/")}.lean`

  it("a passing build of the proofs does not make a rejected module built; a failure a further run repeats is reported once", async () => {
    const { target, translated, leaf } = setting()
    const other = [...translated.leanImports.keys()].find((m) => m.startsWith("TsLeanCorpus.Apps.") && m !== leaf && !translated.leanImports.get(leaf)!.includes(m))!
    const both = run(1, [fileOf(leaf), fileOf(other)])
    const { toolchain, programs, calls } = lean([run(1, [fileOf(leaf)]), both, run(0), run(0)])
    const evidence = await runVerifyPipeline(target, { toolchain })
    expect(calls()).toBe(4)
    expect(evidence.moduleBuilds!.get(leaf)).toBe("rejected")
    expect(evidence.moduleBuilds!.get(other)).toBe("rejected")
    expect(evidence.steps[2]!.failures.map((f) => f.lean!.file)).toEqual([fileOf(leaf), fileOf(other)])
    // Only the built modules are read, and only their declarations are asked about.
    expect(programs).toHaveLength(1)
    const imports = [.../TslInspect\.libraries #\[([^\]]*)\]/.exec(programs[0]!)![1]!.matchAll(/"([^"]+)"\.toName/g)].map((m) => m[1]!)
    expect(imports).not.toContain("TsLeanCorpus")
    expect(imports).not.toContain(leaf)
    expect(imports.length).toBeGreaterThan(5)
    const map = translated.maps.find((m) => translated.leanModules.get(m.module) === leaf)!
    expect(map.entries.length).toBeGreaterThan(0)
    for (const e of map.entries) expect(programs[0]).not.toContain(JSON.stringify(e.lean))
  }, 60000)

  it("the assembler calls nothing built on a failed build without an answer per module, and everything it finds on a passing one", async () => {
    const { target, translated } = setting()
    const { toolchain } = lean([run(0), run(0)])
    const evidence = await runVerifyPipeline(target, { toolchain })
    expect(new Set(evidence.moduleBuilds!.values())).toEqual(new Set(["built"]))
    const names = translated.maps.flatMap((m) => m.entries.map((e) => e.lean))
    const intro = { kernel: { ok: true, checked: 0, error: null }, theorems: [], hypotheses: [], decls: names.map((l) => ({ lean: l, present: true })), lookalikes: [] }
    const { moduleBuilds: _, ...ctx } = evidenceContext(REPO, target, { ...evidence, introspection: intro })
    const builds = (status: "pass" | "fail"): Set<string> => {
      const steps = evidence.steps.map((s) => ({ step: s.step, status: s.step === "build" ? status : s.status, detail: s.detail, failures: s.failures }))
      return new Set((assembleReport(ctx, steps) as Report).declarations.filter((d) => d.translation.status === "translated").map((d) => d.build))
    }
    expect(builds("pass")).toEqual(new Set(["built"]))
    expect(builds("fail")).toEqual(new Set(["not-determined"]))
  }, 60000)
})

describe("lakeFailures: a failed target without a located error is named (T-P6-317)", () => {
  const layout = { tsconfig: "tsconfig.json", sourceRoot: ".", scope: ".", leanRoot: "R", provenance: null }
  const failures = (r: LeanRun): readonly string[] => lakeFailures(r, "/nowhere", indexMaps([], new Map()), layout).map((f) => f.message)
  const crash = ["✖ [3/9] Building R.C (1.2s)", "trace: .> lean", "error: Lean exited with code 134", "✖ [4/9] Building R.A", "error: other", ...listed("R.A", "R.C")]

  it("beside the located errors of another module", () => {
    expect(failures(run(1, ["R/A.lean"], crash))).toEqual(["no", "R.C was not built: Lean exited with code 134"])
    expect(failures(run(1, ["lean/R/A.lean", "R/C.lean"], crash))).toEqual(["no", "no"])
    // `XR/A.lean` is another file.
    expect(failures(run(1, ["XR/A.lean", "R/C.lean"], crash))).toEqual(["no", "no", "R.A was not built: other"])
  })

  // Recorded from `lake build` with 28 levels of pairs, under a limit of the run's memory and under one of the process's.
  const killed = ["✖ [3/9] Building R.C (99s)", "trace: .> lean", "error: Lean exited with code 137"]
  const panicked = ["✖ [3/9] Building R.C (81s)", "trace: .> lean", "info: stderr:", "INTERNAL PANIC: out of memory", "error: Lean exited with code 1"]
  const KILLED = "R.C was not built: Lean exited with code 137: it was killed, as the system does when the memory of the machine or of the run is used up"
  const PANICKED = "R.C was not built: Lean ran out of memory (INTERNAL PANIC: out of memory) | Lean exited with code 1"

  it.each([["the system killed Lean", killed, KILLED], ["Lean says it", panicked, PANICKED]])("no memory is named, also beside an error of the same module: %s (T-P6-448)", (_, lines, said) => {
    expect(failures(run(1, [], [...lines, ...listed("R.C")]))).toEqual([said])
    expect(failures(run(1, ["R/C.lean"], [...lines, ...listed("R.C")]))).toEqual(["no", said])
    // Of another module's job nothing is said here.
    expect(failures(run(1, [], [...lines, "✖ [4/9] Building R.A", "error: other", ...listed("R.A")]))).toEqual(["R.A was not built: other"])
  })

  it("a proof module whose path ends in that of a generated one does not hide its crash", () => {
    expect(failures(run(1, ["../proofs/P/R/C.lean"], [...crash, "- P.R.C"].filter((l) => l !== "error: build failed")))).toEqual(["no", "R.A was not built: other", "R.C was not built: Lean exited with code 134"])
  })

  // As Lake said it when two builds wrote into one library at once (T-P6-701).
  it("a compiled file that somebody else took away is no word about the project, and a file of the sources is", () => {
    const gone = (file: string): readonly string[] => failures(run(1, [], ["✖ [3/9] Building R.A", "error: no such file or directory (error code: 2)", `  file: ${file}`, ...listed("R.A")]))
    const said = gone("/r/.lake/build/lib/lean/R/A.olean")
    expect(said).toEqual(["R.A was not built: a compiled file was gone while Lake worked with it (error code: 2): /r/.lake/build/lib/lean/R/A.olean. Another program, most likely another build, wrote into that folder at the same time. This says nothing about the project: run it again when the other one has ended"])
    expect(notCopied(said)).toBeNull()
    expect(gone("/r/R/A.lean")).toEqual(["R.A was not built: no such file or directory (error code: 2)"])
  })

  it("with no reason, and with no list at all (the output's tail)", () => {
    expect(failures(run(1, [], listed("R.A")))).toEqual(["R.A was not built: lake gives no reason"])
    expect(failures(run(1, [], ["error: no lakefile"]))).toEqual(["error: no lakefile"])
    expect(failedTargets(run(1, [], ["- R.A"]))).toEqual([])
    expect(failedTargets(run(1, [], [...listed("R.A"), "- R.B"])).map((t) => t.target)).toEqual(["R.A"])
  })
})

describe("TSL-C3 lists the modules Lean did not build (T-P6-317)", () => {
  const row = (id: string, build: string, extraction: C3Declaration["extraction"] = "extracted", translation = "translated"): C3Declaration => ({ id, extraction, translation, build })

  it("each once, sorted, and only for a translated declaration; none: no key and no text", () => {
    const c = tslC3([row("v:z.ts#a", "not-built"), row("t:z.ts#T", "not-built", "typeOnly"), row("v:b.ts#f", "not-built"), row("v:a.ts#g", "built"), row("v:q.ts#r", "not-built", "refused")])
    expect(c.notBuilt).toEqual(["b.ts", "z.ts"])
    expect(c.endToEnd).toBe(1)
    expect(tslC3Line(c)).toMatch(/type declarations refused; not built by Lean, so not counted: b\.ts, z\.ts$/)
    const clean = tslC3([row("v:a.ts#g", "built"), row("v:a.ts#h", "not-determined")])
    expect("notBuilt" in clean).toBe(false)
    expect(tslC3Line(clean)).toMatch(/type declarations refused$/)
    expect(combineTslC3([clean, c, c]).notBuilt).toEqual(["b.ts", "z.ts"])
    expect("notBuilt" in combineTslC3([clean])).toBe(false)
  })
})

describe("claim invariants: a document cannot call a rejected module built (T-P6-317)", () => {
  const decl = (id: string, module: string, build: string, theorems: unknown[] = []) => ({ id, module, build, translation: { status: "translated", lean: `R.${module.slice(0, 1).toUpperCase()}.${id.split("#")[1]}` }, theorems })
  const doc = (declarations: unknown[], failures: unknown[], status = "fail") => ({ format: "tsl-report/1", verdict: "fail", steps: [{ step: "build", status, detail: "", failures }], declarations, theorems: [], assumptions: [] })
  const about = (d: unknown): readonly string[] => claimInvariants(d).filter((v) => /\.build: |theorems of a built/.test(v))
  const failure = (file: string, ...decls: readonly string[]) => ({ message: "no", lean: { file, line: 1, column: 1 }, theorem: null, ts: decls.map((d) => ({ decl: d, file: "a.ts", line: 1, column: 1 })) })

  it("rows of one module agree", () => {
    expect(about(doc([decl("v:a.ts#f", "a.ts", "not-built"), decl("v:a.ts#g", "a.ts", "built"), decl("v:b.ts#h", "b.ts", "built")], []))).toEqual(['declarations[1].build: "built" but declarations[0] of the same module is not-built'])
    expect(about(doc([decl("v:a.ts#f", "a.ts", "missing"), decl("v:a.ts#g", "a.ts", "not-built")], []))).toEqual(['declarations[0].build: "missing" but declarations[1] of the same module is not-built'])
  })

  it("a failure located in the module's Lean file contradicts built; one in a proof file does not", () => {
    const rows = [decl("v:a.ts#f", "a.ts", "built"), decl("v:a.ts#g", "a.ts", "built"), decl("v:b.ts#h", "b.ts", "built")]
    for (const file of ["R/A.lean", "lean/R/A.lean"]) expect(about(doc(rows, [failure(file, "v:a.ts#f")]))).toEqual([0, 1].map((i) => `declarations[${i}].build: "built" but the build failed in its module (${file})`))
    for (const file of ["Proofs.lean", "proof/XR/A.lean"]) expect(about(doc(rows, [failure(file, "v:a.ts#f")]))).toEqual([])
  })

  it("theorems need a passing build", () => {
    const rows = [decl("v:a.ts#f", "a.ts", "built", [{ name: "t", status: "PROVEN" }])]
    expect(about(doc(rows, []))).toEqual(["declarations[0].theorems: theorems of a built environment but the recorded verify step build is fail"])
    expect(about(doc(rows, [], "pass"))).toEqual([])
  })
})
