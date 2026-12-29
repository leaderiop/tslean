import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { LeanToolchainError, LeanToolchainTimeout, processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanInspection, LeanProgram, LeanToolchain } from "../src/lean/index.ts"
import { JUDGE, auditAndIntrospect, verdictProgram, auditLibrary, introspect, introspectionProgram, kernelAuditProgram, withCompiledJudge, workspaceMarks } from "../src/lean/judge.ts"
import type { LeanAudit } from "../src/lean/judge.ts"
import type { SourceMapEntry } from "@ts-lean/translate"
import { step } from "../src/pipeline/steps.ts"
import { corpusTarget } from "../src/pipeline/target.ts"
import type { VerifyTarget } from "../src/pipeline/target.ts"
import { EMPTY_MANIFEST, runVerifyPipeline } from "../src/pipeline/verify.ts"
import type { VerifyEvidence } from "../src/pipeline/verify.ts"

/* T-P6-424: one `verify` replays each declaration once. One Lean run audits the libraries and reads the theorems; whatever it
 * finds, or does not say, leads to the separate runs, which say which library is to blame. */

const REPO = resolve(import.meta.dirname, "../../..")
const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})
function lakePackage(sources: Readonly<Record<string, string>>): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-verdict-")))
  scratch.push(dir)
  writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  writeFileSync(join(dir, "lakefile.toml"), `name = "tslverdict"\n\n${Object.keys(sources).map((name) => `[[lean_lib]]\nname = "${name}"\n`).join("\n")}`)
  for (const [name, source] of Object.entries(sources)) writeFileSync(join(dir, `${name}.lean`), `${source}\n`)
  return dir
}

/** The three Lean steps on the libraries `gen` and `proofs` of the package at `dir`; `refused` and `translated`: declarations of the one module, whose Lean is `gen`. */
function targetOf(dir: string, gen: string, proofs: string | null, refused: readonly string[] = [], translated: readonly string[] = []): VerifyTarget {
  const base = corpusTarget(dir, { lakeRoot: dir, proofs: proofs ?? "none" })
  const libs = proofs === null ? [gen] : [gen, proofs]
  // Each generated library here has the function `f`, and a proof counts only where its names have an owner (T-P6-635).
  const owned = refused.length === 0 ? ["f"] : translated
  return {
    ...base,
    layout: { ...base.layout, leanRoot: gen },
    translateNeedsExtract: false,
    extract: async () => step("extract", "pass", "fixed", [], { tsirDir: "/unused" }),
    translate: () => step("translate", "pass", "fixed", [], { manifest: EMPTY_MANIFEST, modules: [],
      maps: [{ version: "tsl-map/1", module: "m.ts", entries: owned.map((name): SourceMapEntry => ({ tsirId: `v:m.ts#${name}`, lean: `${gen}.${name}`, kind: "function", leanLine: 1, ts: null, spanSource: null })), refused: refused.map((name) => ({ tsirId: `v:m.ts#${name}`, reporter: "front", codes: ["TSL-E001"], ts: null })) }],
      leanModules: new Map([["m.ts", gen]]), leanImports: new Map(), operations: new Map(), declarationsAt: null }),
    builds: [{ cwd: dir, targets: libs }],
    audits: libs.map((lib) => ({ cwd: dir, lib })),
    proofs,
  }
}

/** Which program a call runs, and on which libraries. */
function kindOf(program: LeanProgram): string {
  const named = (text: string | undefined): string => [...(text ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]).join("+")
  if (program.name === "introspection") return program.name
  return `${program.name} ${named(/let libs := #\[(.*)\]/.exec(program.text)?.[1])}`
}

const kernelOk = (evidence: VerifyEvidence): boolean => evidence.introspection !== null && !("failure" in evidence.introspection) && evidence.introspection.kernel.ok
const SEPARATE = ["verdict Gen+Prf", "introspection", "audit Gen", "audit Prf"]

describe("the audits and the introspection come from one run only when it is whole and found nothing (no Lean)", () => {
  type Answer = (whole: readonly string[], dir: string) => LeanInspection
  const answer = (report: readonly string[] | null, exit = 0): LeanInspection => ({ exit, diagnostics: [], lines: [], report })
  const summary = (lib: string): string => `TSL_AUDIT_SUMMARY ${JSON.stringify({ modules: 1, declarations: 1, replayed: 1, skipped: 0, replayMs: 1, moduleNames: [lib] })}`
  const KERNEL = 'TSL_KERNEL {"ok":true,"checked":2,"error":null}'
  const THEOREM = 'TSL_THEOREM {"name":"t","module":"Prf","line":1,"axioms":[],"hypotheses":[],"about":[],"reaches":[],"statement":"True"}'
  async function verify(verdict: Answer = (whole) => answer(whole), change: (target: VerifyTarget) => VerifyTarget = (t) => t, introspection: readonly string[] = [KERNEL, THEOREM], audited: readonly string[] = [], readsText: (kind: string) => boolean = () => true) {
    const alone: LeanToolchain["inspect"] = (_ws, program) => (program.name === "audit" ? answer([...audited, summary(kindOf(program).slice("audit ".length))]) : answer(introspection))
    const dir = lakePackage({ Gen: "", Prf: "import Gen" })
    const compiled = join(dir, ".lake/build/lib/lean")
    mkdirSync(compiled, { recursive: true })
    for (const lib of ["Gen", "Prf"]) writeFileSync(join(compiled, `${lib}.olean`), "")
    const calls: string[] = []
    const none = (): never => {
      throw new Error("no such call")
    }
    const toolchain: LeanToolchain = {
      id: "memory",
      build: () => ({ exit: 0, diagnostics: [], lines: [] }),
      version: () => "Lean",
      elaborate: none,
      inspect: (ws, program) => {
        calls.push(kindOf(program))
        const run = program.name === "verdict" ? verdict([summary("Gen"), summary("Prf"), KERNEL, THEOREM], dir) : alone(ws, program)
        // As the process does it: only a program that names our library can have it loaded.
        return program.library === undefined || readsText(kindOf(program)) ? run : { ...run, loaded: true }
      },
    }
    const evidence = await runVerifyPipeline(change(targetOf(dir, "Gen", "Prf")), { toolchain })
    return { evidence, calls }
  }

  it("a clean run is the only one, and the report reads as before", async () => {
    const { evidence, calls } = await verify()
    expect(calls).toEqual(["verdict Gen+Prf"])
    expect(evidence.steps.map((s) => s.status)).toEqual(["pass", "pass", "pass", "pass", "pass"])
    expect(evidence.steps[3]!.detail).toBe("check-lean-axioms Gen Prf: clean")
    expect(evidence.steps[4]!.detail).toBe("1 theorems in Prf, 1 PROVEN, 0 UNPROVEN; kernel replay of 2 declarations ok")
    expect(evidence.audits.map((a) => [a.library, a.clean, a.summary?.moduleNames, a.sourceFiles])).toEqual([["Gen", true, ["Gen"], 1], ["Prf", true, ["Prf"], 1]])
  })

  it("without a proof library too", async () => {
    const { evidence, calls } = await verify((whole) => answer([whole[0]!, whole[2]!]), (t) => ({ ...t, audits: t.audits.slice(0, 1), proofs: null }))
    expect(calls).toEqual(["verdict Gen"])
    expect(evidence.steps.map((s) => s.status)).toEqual(["pass", "pass", "pass", "pass", "pass"])
  })

  it.each<readonly [string, (target: VerifyTarget) => VerifyTarget]>([
    ["in another package", (t) => ({ ...t, audits: t.audits.map((a, i) => (i === 0 ? a : { ...a, cwd: `${a.cwd}/.` })) })],
    ["of another list", (t) => ({ ...t, audits: [...t.audits].reverse() })],
  ])("a target with audits %s is not asked in one run", async (_, change) => {
    const { evidence, calls } = await verify(undefined, change)
    expect(calls[0]).toBe("introspection")
    expect(calls).toHaveLength(3)
    expect(evidence.audits.every((a) => a.clean)).toBe(true)
  })

  const stopped = (error: Error) => (): LeanInspection => {
    throw error
  }
  const put = (file: string, text: string): Answer => (whole, dir) => {
    writeFileSync(join(dir, file), text)
    return answer(whole)
  }
  const AXIOM = 'TSL_AUDIT {"kind":"axiom","decl":"Prf.a","module":"Prf","detail":"d"}'
  it.each<readonly [string, Answer]>([
    ["a finding, at which the program ends", () => answer([AXIOM])],
    ["a finding, and all the rest", (whole) => answer([AXIOM, ...whole])],
    ["a crash", (whole) => answer(whole, 1)],
    ["a report that is not whole", () => answer(null)],
    ["a report with nothing in it", () => answer([])],
    ["a timeout", stopped(new LeanToolchainTimeout(1000, ["lake"]))],
    ["a kill (no memory)", stopped(new LeanToolchainError("lake was terminated by SIGKILL", ["lake"]))],
    ["no summary of one library", (whole) => answer(whole.slice(1))],
    ["no word of the kernel", (whole) => answer(whole.filter((l) => l !== KERNEL))],
    ["a refusal of the kernel", (whole) => answer(whole.map((l) => (l === KERNEL ? 'TSL_KERNEL {"ok":false,"checked":2,"error":"e"}' : l)))],
  ])("%s: the introspection and each audit run alone", async (_, verdict) => {
    const { evidence, calls } = await verify(verdict)
    expect(calls).toEqual(SEPARATE)
    expect(kernelOk(evidence)).toBe(true)
    expect(evidence.audits.map((a) => a.clean)).toEqual([true, true])
  })

  it.each<readonly [string, Answer, readonly string[], "compiled" | "text", readonly (true | undefined)[]]>([
    ["the one run loads it", (whole) => answer(whole), [], "compiled", [true, true]],
    ["the one run reads the text", (whole) => answer(whole), ["verdict Gen+Prf"], "text", [undefined, undefined]],
    ["each of the separate runs loads it", () => answer(null), [], "compiled", [true, true]],
    ["the introspection alone reads the text", () => answer(null), ["introspection"], "text", [true, true]],
    ["the first audit alone reads the text", () => answer(null), ["audit Gen"], "text", [undefined, true]],
    ["the last audit alone reads the text", () => answer(null), ["audit Prf"], "text", [true, undefined]],
  ])("our own program, %s: the evidence and the record of each library say it (T-P6-614)", async (_, verdict, asText, program, records) => {
    const { evidence, calls } = await verify(verdict, undefined, undefined, undefined, (kind) => asText.includes(kind))
    expect(calls).toEqual(verdict([], "").report === null ? SEPARATE : SEPARATE.slice(0, 1))
    expect(evidence.auditProgram).toBe(program)
    expect(evidence.audits.map((a) => a.loaded)).toEqual(records)
  })

  it.each<readonly [string, Answer, readonly boolean[]]>([
    ["a refused token in a source", put("Prf.lean", "import Gen\nset_option debug.skipKernelTC true\n"), [true, false]],
    ["a source that is missing", (whole, dir) => (rmSync(join(dir, "Prf.lean")), answer(whole)), [true, false]],
    ["a lakefile that nobody can read", put("lakefile.toml", "name = "), [false, false]],
    ["a second lakefile", put("lakefile.lean", ""), [false, false]],
  ])("%s, which the Lean program does not see: the audits run alone and blame the library", async (_, verdict, clean) => {
    const { evidence, calls } = await verify(verdict)
    expect(calls.slice(0, 2)).toEqual(SEPARATE.slice(0, 2))
    expect(evidence.audits.map((a) => a.clean)).toEqual(clean)
    expect(evidence.steps[3]!.status).toBe("fail")
  })

  const pair = (decl: string, module: string): string => `TSL_AUDIT ${JSON.stringify({ kind: "lookalike-name", decl, module, detail: "its name looks like the name X" })}`
  it.each<readonly [string, Answer, ((target: VerifyTarget) => VerifyTarget) | undefined, readonly string[]]>([
    ["finds them", () => answer([pair("Prf.a", "Prf"), pair("Gen.b", "Gen")]), undefined, SEPARATE],
    ["gives no report", () => answer(null), undefined, SEPARATE],
    ["is not asked", (whole) => answer(whole), (t) => ({ ...t, audits: t.audits.map((a, i) => (i === 0 ? { ...a, cwd: `${a.cwd}/.` } : a)) }), SEPARATE.slice(1)],
  ])("names that look alike, when the one run %s: the introspection has them, and the library with the name is to blame (T-P6-473)", async (_, verdict, change, asked) => {
    const { evidence, calls } = await verify(verdict, change, [KERNEL, pair("Prf.a", "Prf"), pair("Gen.b", "Gen"), THEOREM])
    expect(calls).toEqual(asked)
    expect(evidence.audits.map((a) => [a.clean, a.findings.map((f) => ("decl" in f ? f.decl : f.kind))])).toEqual([[false, ["Gen.b"]], [false, ["Prf.a"]]])
    expect(evidence.steps[3]!.status).toBe("fail")
    expect(evidence.steps[3]!.failures.map((f) => f.message)).toEqual(["Gen.b (module Gen): its name looks like the name X", "Prf.a (module Prf): its name looks like the name X"])
  })

  it("a pair of the generated library, which the audit of the proofs has too: the step says it once (T-P6-567)", async () => {
    const both = [pair("Gen.b", "Gen"), pair("Gen.b", "Gen").replace("name X", "name Y")]
    const { evidence } = await verify(() => answer(both), (t) => t, [KERNEL, THEOREM], both)
    expect(evidence.audits.map((a) => a.findings.length)).toEqual([2, 2])
    expect(evidence.steps[3]!.failures.map((f) => f.message)).toEqual(["Gen.b (module Gen): its name looks like the name X", "Gen.b (module Gen): its name looks like the name Y"])
  })

  it("a name that looks like a refused one, beside another finding about it: the introspection alone has it, and it is said (T-P6-567)", async () => {
    const refused = pair("Gen.b", "Gen").replace("lookalike-name", "lookalike-refused").replace("name X", "name Z")
    const { evidence } = await verify(() => answer([refused]), (t) => t, [KERNEL, pair("Gen.b", "Gen"), refused, THEOREM], [pair("Gen.b", "Gen")])
    expect(evidence.steps[3]!.failures.map((f) => f.message)).toEqual(["Gen.b (module Gen): its name looks like the name X", "Gen.b (module Gen): its name looks like the name Z"])
  })

  it("another line in the report is an error of ours", async () => {
    await expect(verify((whole) => answer([...whole, "TSL_AUDITED {}"]))).rejects.toThrow("none of its own")
  })
})

/* ---------------- the real Lean ---------------- */

const past = (name: string): string => [
  "open Lean Elab Command in",
  "set_option debug.skipKernelTC true in",
  "run_cmd liftCoreM do",
  `  addDecl (.thmDecl { name := \`${name}, levelParams := [], type := mkConst \`\`False, value := mkConst \`\`True.intro })`,
].join("\n")
const gen = (lib: string, more = "", header = ""): string => `${header}def ${lib}.f (n : Nat) : Nat := n + 0\n${more}`
const proof = (genLib: string, lib: string, more = "", header = ""): string => `import ${genLib}\n${header}theorem ${lib}.t (n : Nat) : ${genLib}.f n = n := rfl\n${more}`

/** By case: the source of the generated library and of the proof library; the declaration to blame, and in which. */
const PLANTED = {
  Axiom: ["axiom NAME : (1 : Nat) = 2", "", "axiom"],
  Kernel: [past("NAME"), "import Lean\n", "replay"],
  Sorry: ["theorem NAME : (1 : Nat) = 2 := sorry", "", "uses-axiom"],
} as const
const SOURCES: Record<string, string> = {
  GenClean: gen("GenClean"),
  PrfClean: proof("GenClean", "PrfClean"),
  GenSame: `${gen("GenSame")}def shared : Nat := 1\n`,
  // A name of one library beside a name of the other, in modules that no library imports together (T-P6-473).
  GenPair: gen("GenPair", "def pair : Nat := 1\n"),
  PrfPair: "def «p\u0430ir» : Nat := 2\ntheorem PrfPair.t : «p\u0430ir» = 2 := rfl\n",
  // Names like those that were refused (T-P6-567): of the generated library, of a namespace, of a theorem.
  GenOver: "def GenOver.«\u043ever» (n : Nat) : Nat := n\ndef GenOver.«L\u0456st».own : Nat := 1\ndef GenOver.List.own : Nat := 1\ndef GenOver.List.other : Nat := 1\ndef GenOver.plain : Nat := 1\ninductive GenOver.«Sm\u043ekey» where | a | b\n",
  PrfOver: "import GenOver\ntheorem GenOver.«sm\u0430ll» : GenOver.«\u043ever» 1 = 1 := rfl\ndef GenOver.twin (n : Nat) : Nat := n\ndef GenOver.space.own : Nat := 1\n",
  // The name of a constant of our own program, and that of our own module (T-P6-614).
  PrfOurs: proof("GenClean", "PrfOurs", "def TslInspect.plain : Nat := 1\ntheorem TslKernelAudit.audit : TslInspect.plain = 1 := rfl\n"),
  TsLeanJudge: proof("GenClean", "TsLeanJudge", "def J.T : Type := Prop\ndef J.H : J.T := False\ntheorem J.assumed (h : J.H) : (0 : Nat) = 1 := False.elim h\nattribute [irreducible] J.T\ntheorem J.matched (n : Nat) : (match n with | 0 => True | _ => n ≠ 0) := by cases n <;> simp\n"),
  PrfSame: "def shared : Nat := 2\ntheorem PrfSame.t : shared = 2 := rfl\n",
}
for (const [what, [text, header]] of Object.entries(PLANTED)) {
  const [g, p] = [`GenBad${what}`, `PrfOn${what}`]
  SOURCES[g] = gen(g, text.replace("NAME", `${g}.bad`), header)
  SOURCES[p] = proof(g, p)
  SOURCES[`PrfBad${what}`] = proof("GenClean", `PrfBad${what}`, text.replace("NAME", `PrfBad${what}.bad`), header)
}

describe("the one run in the real Lean", { timeout: 900000 }, () => {
  /** With our programs as the repository compiles them; whether they say the same as text: `lean-judge-build.test.ts`. */
  let real: LeanToolchain
  let dir = ""
  const answers = new Map<string, LeanInspection>()
  /** Several rows ask Lean the same of the same libraries. The same program is run once, as long as no file of the package
   * has changed: compiled, source or setting (T-P6-569). */
  const lean: LeanToolchain = {
    ...processToolchain(resolveLake()),
    inspect(workspace, program) {
      const key = JSON.stringify([workspace, program, [...workspaceMarks(workspace)]])
      const run = answers.get(key) ?? real.inspect(workspace, program)
      answers.set(key, run)
      return run
    },
  }
  beforeAll(async () => {
    real = await withCompiledJudge(processToolchain(resolveLake()), REPO)
    dir = lakePackage(SOURCES)
    const run = lean.build(dir, Object.keys(SOURCES))
    expect(run.exit, [...run.diagnostics.map((d) => d.message), ...run.lines].join("\n")).toBe(0)
  }, 900000)
  async function verify(genLib: string, prfLib: string, change: (target: VerifyTarget) => VerifyTarget = (t) => t, refused: readonly string[] = [], translated: readonly string[] = []) {
    const calls: string[] = []
    const toolchain: LeanToolchain = { ...lean, inspect: (ws, p) => (calls.push(kindOf(p)), lean.inspect(ws, p)) }
    delete (toolchain as { buildAsync?: unknown }).buildAsync
    const evidence = await runVerifyPipeline(change(targetOf(dir, genLib, prfLib, refused, translated)), { toolchain })
    return { evidence, calls }
  }

  it("clean libraries: one run, and it says what the separate runs say", async () => {
    const { evidence, calls } = await verify("GenClean", "PrfClean")
    expect(calls).toEqual(["verdict GenClean+PrfClean"])
    expect(evidence.steps.map((s) => s.status)).toEqual(["pass", "pass", "pass", "pass", "pass"])
    expect(evidence.steps[4]!.detail).toBe("1 theorems in PrfClean, 1 PROVEN, 0 UNPROVEN; kernel replay of 2 declarations ok")
    expect(evidence.audits.map((a) => a.summary?.moduleNames)).toEqual([["GenClean"], ["GenClean", "PrfClean"]])
    expect(evidence.audits.map((a) => a.summary?.declarations)).toEqual([1, 2])
    // The program was loaded as the repository compiled it, and the record of each library says so (T-P6-614).
    expect(evidence.auditProgram).toBe("compiled")
    expect(evidence.audits.map((a) => a.loaded)).toEqual([true, true])
    const timeless = (audits: readonly LeanAudit[]) => audits.map((a) => ({ ...a, summary: { ...a.summary, replayMs: 0 } }))
    expect(timeless(evidence.audits)).toEqual(timeless(["GenClean", "PrfClean"].map((lib) => auditLibrary(lean, dir, lib))))
    expect(evidence.introspection).toEqual(introspect(lean, dir, { proofs: "PrfClean", corpusNames: ["GenClean.f"], root: "GenClean" }))
  })

  it.each(Object.entries(PLANTED).flatMap(([what, [, , kind]]) => [
    { what, where: "the generated library", libs: [`GenBad${what}`, `PrfOn${what}`] as const, kind, clean: [false, false] },
    { what, where: "the proof library", libs: ["GenClean", `PrfBad${what}`] as const, kind, clean: [true, false] },
  ]))("$what in $where: it is found and blamed there, and the other keeps its verdict", async ({ libs, kind, clean }) => {
    const [genLib, prfLib] = libs
    const module = clean[0]! ? prfLib : genLib
    expect(auditAndIntrospect(lean, dir, { root: genLib, proofs: prfLib, corpusNames: [] })).toBeNull()
    const { evidence, calls } = await verify(genLib, prfLib)
    expect(calls).toEqual([`verdict ${genLib}+${prfLib}`, "introspection", `audit ${genLib}`, `audit ${prfLib}`])
    // Each of the four runs had our program as the repository compiled it.
    expect(evidence.auditProgram).toBe("compiled")
    expect(evidence.audits.map((a) => a.clean)).toEqual(clean)
    for (const audit of evidence.audits.filter((a) => !a.clean)) {
      const found = audit.findings.filter((f) => f.kind === kind)
      expect(found.map((f) => ("module" in f ? [f.decl, f.module] : f))).toEqual([[`${module}.bad`, module]])
    }
    expect(evidence.steps[3]!.status).toBe("fail")
  })

  it.each([
    ["an axiom, found before the replay", "PrfBadAxiom", ["TSL_AUDIT"]],
    ["a declaration that the kernel refuses", "PrfBadKernel", ["TSL_AUDIT", "TSL_AUDIT_SUMMARY"]],
  ])("%s: the program ends there, and no theorem is read", (_, proofs, lines) => {
    const run = lean.inspect(dir, { name: "verdict", file: "Verdict.lean", text: verdictProgram({ root: "GenClean", proofs, corpusNames: [] }), library: JUDGE })
    expect(run.exit).toBe(0)
    expect([...new Set(run.report!.map((line) => line.split(" ")[0]!))]).toEqual(lines)
  })

  it("two names that look alike, one in each library and in modules that nothing imports together: each audit alone is clean, and the step fails (T-P6-473)", async () => {
    expect(["GenPair", "PrfPair"].map((lib) => auditLibrary(lean, dir, lib).clean)).toEqual([true, true])
    // With the one run, and with a proof library in another folder than the workspace, as `--lake-root` has it: then there is none.
    for (const change of [undefined, (t: VerifyTarget): VerifyTarget => ({ ...t, audits: t.audits.map((a, i) => (i === 0 ? { ...a, cwd: `${a.cwd}/.` } : a)) })]) {
      const { evidence, calls } = await verify("GenPair", "PrfPair", change)
      expect(calls.includes("verdict GenPair+PrfPair")).toBe(change === undefined)
      expect(evidence.audits.map((a) => a.clean)).toEqual([true, false])
      expect(evidence.steps[3]!.status).toBe("fail")
      expect(evidence.steps[3]!.failures.map((f) => f.message)).toEqual(["«p\u0430ir» (module PrfPair): its name (it has U+0430) looks like the name pair, and a printed statement does not tell them apart"])
    }
  })

  it("a name that looks like a refused one: it is named once with the other, and the step fails (T-P6-567)", async () => {
    const why = "and a printed statement does not tell them apart"
    const refused = ["over", "small", "List.run", "Smokey", "Smokey.a", "\u0440lain2", "\u201cq\\uD801\"\n\\"]
    const { evidence, calls } = await verify("GenOver", "PrfOver", (t) => t, refused)
    expect(calls).toEqual(["verdict GenOver+PrfOver", "introspection", "audit GenOver", "audit PrfOver"])
    const said = evidence.steps[3]!.failures.map((f) => f.message)
    expect(said).toContain(`GenOver.«\u043ever» (module GenOver): its name (it has U+043E) looks like the name GenOver.over, ${why}: GenOver.over was refused, so what is proven is not about it`)
    expect(said).toContain(`GenOver.«sm\u0430ll» (module PrfOver): its name (it has U+0430) looks like the name GenOver.small, ${why}: GenOver.small was refused, so what is proven is not about it`)
    // The pair of two translated names is said as before, and once.
    expect(said.filter((m) => m.includes("List"))).toEqual([expect.stringContaining("looks like the name GenOver.List")])
    // The namespace `List` is in Lean too, so the pair above is not said again for the refused `List.run`.
    // Of a type one line, not one more for the constructor that looks like a refused method.
    expect(said.filter((m) => m.includes("key"))).toEqual([expect.stringContaining("looks like the name GenOver.Smokey")])
    expect(said).toHaveLength(4)
    expect(evidence.steps[3]!.status).toBe("fail")
  })

  it("a constant of the proofs that has the very name of a refused one: it is named; not a namespace, nor a translated declaration beside a refused type (T-P6-567)", async () => {
    const { evidence } = await verify("GenOver", "PrfOver", (t) => t, ["twin", "space", "List.run", "plain"], ["plain"])
    const said = evidence.steps[3]!.failures.map((f) => f.message).filter((m) => m.includes("refused"))
    expect(said).toEqual(["GenOver.twin (module PrfOver): it has the name of a declaration of the program that was refused, so what is proven is not about that one"])
    expect(evidence.introspection !== null && "decls" in evidence.introspection && evidence.introspection.decls.map((d) => [d.lean, d.present])).toEqual([["GenOver.plain", true]])
  })

  it("a refused method: the class is no name of Lean, and a namespace that looks like it is said (T-P6-567)", async () => {
    const { evidence } = await verify("GenOver", "PrfOver", (t) => t, ["\u041bist.own", "Pl\u0430in.run", "Li\u0455t.run"])
    expect(evidence.steps[3]!.failures.map((f) => f.message).filter((m) => m.includes("refused"))).toEqual([
      expect.stringContaining("looks like the name GenOver.Li\u0455t (it has U+0455), and a printed statement does not tell them apart: the program has GenOver.Li\u0455t in the name GenOver.Li\u0455t.run, which was refused"),
      expect.stringContaining("looks like the name GenOver.Li\u0455t (it has U+0455)"),
    ])
  })

  it("Lean gives the same answer when it is asked again: a finding, and the one run of clean libraries (T-P6-569)", () => {
    const asked: LeanProgram[] = []
    const asking: LeanToolchain = { ...lean, inspect: (ws, p) => (asked.push(p), lean.inspect(ws, p)) }
    expect(auditLibrary(asking, dir, "PrfBadAxiom").clean).toBe(false)
    expect(auditAndIntrospect(asking, dir, { root: "GenClean", proofs: "PrfClean", corpusNames: [] })).not.toBeNull()
    expect(asked.map(kindOf)).toEqual(["audit PrfBadAxiom", "verdict GenClean+PrfClean"])
    const timeless = (run: LeanInspection): LeanInspection => ({ ...run, report: run.report!.map((line) => line.replace(/"replayMs":\d+/, '"replayMs":0')) })
    for (const program of asked) expect(timeless(real.inspect(dir, program))).toEqual(timeless(lean.inspect(dir, program)))
  })

  const asked = (root: string, proofs: string): string => verdictProgram({ root, proofs, corpusNames: ["GenOver.plain"], refused: [`${root}.over`] })
  const PAIRS = [["GenClean", "PrfClean"], ["GenPair", "PrfPair"], ["GenOver", "PrfOver"], ["GenSame", "PrfSame"], ["GenClean", "PrfOurs"], ["GenClean", "TsLeanJudge"], ["GenClean", "PrfBadAxiom"], ["GenClean", "PrfBadSorry"]] as const
  // All in one program: to read the text takes Lean eight seconds. The library that lies to the kernel imports all of Lean, which takes gigabytes, so it is alone.
  it.each([
    ["of clean libraries and of those that cheat", [...PAIRS.map(([root, proofs]) => asked(root, proofs)), introspectionProgram("PrfOver", ["GenOver.plain"], "GenOver", undefined, ["GenOver.over"]), kernelAuditProgram("PrfPair")], ["TSL_THEOREM", '"axiom"', '"uses-axiom"', '"lookalike-name"', '"lookalike-refused"', "TSL_AUDIT_SUMMARY", "failed: ", "match n with"]],
    ["of a library with a declaration that the kernel refuses", [asked("GenClean", "PrfBadKernel")], ['"replay"']],
  ] as const)("our program says the same compiled and as text, %s (T-P6-614)", (_, asking, kinds) => {
    // Each asks for a report of its own, and the report of a run is one: here they are written one after the other.
    const text = `open Lean in
def each (what : String) (report : String → IO Unit) (ask : (String → IO Unit) → CoreM Unit) : CoreM Unit := do
  report s!"== {what}"
  let own ← getEnv
  try ask report catch e => report s!"failed: {← e.toMessageData.toString}"
  setEnv own
#eval TslInspect.reporting fun report => do
${asking.map((program, i) => `  each "${i}" report ${/^#eval TslInspect\.reporting (fun report => do\n[\s\S]*)$/.exec(program)![1]!.trimEnd().replaceAll("\n", "\n  ")}`).join("\n")}
`
    const program = { name: "all", file: "All.lean", text, library: JUDGE }
    const [compiled, read] = [real, processToolchain(resolveLake())].map((tc) => tc.inspect(dir, program))
    expect(compiled).toMatchObject({ exit: 0, diagnostics: [], lines: [] })
    const timeless = (run: LeanInspection): readonly string[] => run.report!.map((line) => line.replace(/"replayMs":\d+/, '"replayMs":0'))
    expect(timeless(compiled!)).toEqual(timeless(read!))
    const said = compiled!.report!.join("\n")
    for (const kind of kinds) expect(said).toContain(kind)
    expect(compiled!.report!.filter((line) => line.startsWith("== "))).toHaveLength(asking.length)
    // A constant of a library with the name of one of ours is no name of Lean's.
    expect(said).not.toContain('"toolchain-name"')
  })

  it("the same name in both libraries: each is audited alone and is clean, and the introspection cannot load them together", async () => {
    const { evidence, calls } = await verify("GenSame", "PrfSame")
    expect(calls).toEqual(["verdict GenSame+PrfSame", "introspection", "audit GenSame", "audit PrfSame"])
    expect(evidence.audits.map((a) => a.clean)).toEqual([true, true])
    expect(evidence.steps.map((s) => s.status)).toEqual(["pass", "pass", "pass", "pass", "fail"])
    expect(evidence.steps[4]!.detail).toContain("shared")
  })
})
