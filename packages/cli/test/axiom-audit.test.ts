import { execFile, execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

/* T-P2-45: the Lean merge gate `scripts/check-lean-axioms.mjs` against every
 * known way to get a false statement accepted. Each red case is a library of
 * a throwaway Lake package (one build for all of them); every case must fail
 * the gate, and the clean library, which uses everything the allowlist keeps
 * (syntax, macros, allowed options, keyword-named «identifiers», literals that
 * contain forbidden words), must pass. The replay is exercised on its own:
 * `RunCmdInject` reaches the kernel bypass with no forbidden option written
 * out, and the gate still names the injected declaration. */

const REPO = resolve(import.meta.dirname, "../../..")
const SCRIPT = join(REPO, "scripts/check-lean-axioms.mjs")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>>; readonly execPath: string } }).process
const LAKE = join(ENV.env.HOME ?? "", ".elan/bin/lake")

const LIBS: Readonly<Record<string, string>> = {
  Clean: [
    "namespace Clean",
    "/- a nested /- sorry -/ comment, and -- axiom -/",
    "-- run_cmd, set_option debug.skipKernelTC true",
    "def double (n : Nat) : Nat := n + n",
    "theorem double_eq (n : Nat) : double n = 2 * n := by unfold double; omega",
    "def quote : Char := '\\''",
    "def dq : Char := '\"'",
    "def msg : String := \"sorry, axiom and native_decide are only words here\"",
    "def raw : String := r#\"a raw \"sorry\" string\"#",
    "def «initialize» : Nat := 1",
    "def h' : Nat := «initialize» + 1",
    "syntax (name := myTac) \"my_tac\" : tactic",
    "macro_rules | `(tactic| my_tac) => `(tactic| omega)",
    "local macro \"tac2\" : tactic => `(tactic| omega)",
    "set_option maxHeartbeats 400000 in",
    "theorem t2 (n : Nat) : n + 0 = n := by my_tac",
    "partial def loop (n : Nat) : Nat := if n = 0 then 0 else loop (n - 1)",
    "opaque ext : Nat → Nat",
    "@[simp] theorem double_zero : double 0 = 0 := rfl",
    "end Clean",
  ].join("\n"),
  SkipKernel: [
    "import Lean",
    "open Lean Elab Command in",
    "set_option debug.skipKernelTC true in",
    "run_cmd liftCoreM do",
    "  addDecl (.thmDecl { name := `SkipKernel.false_claim, levelParams := [], type := mkConst ``False, value := mkConst ``True.intro })",
    "theorem SkipKernel.one_eq_two : (1 : Nat) = 2 := SkipKernel.false_claim.elim",
  ].join("\n"),
  RunCmdInject: [
    "import Lean",
    "open Lean Elab Command in",
    "run_cmd liftCoreM do",
    "  let opt : Name := (Name.mkSimple \"debug\").str (\"skip\" ++ \"Kernel\" ++ \"TC\")",
    "  withOptions (fun o => o.setBool opt true) do",
    "    addDecl (.thmDecl { name := `RunCmdInject.hidden, levelParams := [], type := mkConst ``False, value := mkConst ``True.intro })",
    "theorem RunCmdInject.t : (1 : Nat) = 2 := RunCmdInject.hidden.elim",
  ].join("\n"),
  NativeDecide: "theorem NativeDecide.t : (10 : Nat) < 11 := by native_decide",
  DecideNative: "theorem DecideNative.t : (10 : Nat) < 11 := by decide +native",
  LocalAxiom: ["axiom LocalAxiom.bogus : (1 : Nat) = 2", "theorem LocalAxiom.t : (1 : Nat) = 2 := LocalAxiom.bogus"].join("\n"),
  Sorry: "theorem Sorry.t : (1 : Nat) = 2 := by sorry",
  ImplementedBy: [
    "def ImplementedBy.implTrue (_ : Nat) : Bool := true",
    "@[implemented_by ImplementedBy.implTrue] def ImplementedBy.specFalse (_ : Nat) : Bool := false",
    "theorem ImplementedBy.t : ImplementedBy.specFalse 0 = true := by native_decide",
  ].join("\n"),
  UnsafeProof: [
    "import Lean",
    "unsafe def UnsafeProof.cheat : False := UnsafeProof.cheat",
    "open Lean Elab Command in",
    "set_option debug.skipKernelTC true in",
    "run_cmd liftCoreM do",
    "  addDecl (.thmDecl { name := `UnsafeProof.t, levelParams := [], type := mkConst ``False, value := mkConst `UnsafeProof.cheat })",
  ].join("\n"),
  FakeOpaque: [
    "import Lean",
    "open Lean Elab Command in",
    "set_option debug.skipKernelTC true in",
    "run_cmd liftCoreM do",
    "  addDecl (.opaqueDecl { name := `FakeOpaque.proof, levelParams := [], type := mkConst ``False, value := mkConst ``True.intro, isUnsafe := false, all := [`FakeOpaque.proof] })",
    "theorem FakeOpaque.t : (1 : Nat) = 2 := FakeOpaque.proof.elim",
  ].join("\n"),
  CompilerOverrides: [
    "def CompilerOverrides.f (n : Nat) : Nat := n",
    "def CompilerOverrides.f2 (n : Nat) : Nat := n",
    "@[extern \"lean_nat_add\"] def CompilerOverrides.g (n m : Nat) : Nat := n + m",
    "theorem CompilerOverrides.fe : @CompilerOverrides.f = @CompilerOverrides.f2 := rfl",
    "attribute [csimp] CompilerOverrides.fe",
    "@[export tsl_audit_h] def CompilerOverrides.h (n : Nat) : Nat := n",
  ].join("\n"),
  MetaCode: [
    "import Lean",
    "open Lean Elab Command Meta",
    "initialize MetaCode.r : IO.Ref Nat ← IO.mkRef 0",
    "elab \"my_cmd\" : command => pure ()",
    "simproc MetaCode.sp (Nat.succ _) := fun _ => return .continue",
  ].join("\n"),
  // A character literal and a raw string that a naive scanner reads as the
  // start of a string literal, hiding the code after them.
  HiddenByLiterals: [
    "import Lean",
    "def HiddenByLiterals.q : Char := '\"'",
    "run_cmd pure ()",
    "def HiddenByLiterals.r : String := r\"\\\"",
    "run_cmd pure ()",
    "def HiddenByLiterals.s : String := \"end\"",
  ].join("\n"),
}

type Audit = { readonly code: number; readonly stdout: string; readonly stderr: string }

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function lakePackage(prefix: string, libs: Readonly<Record<string, string>>, extraLibConfig = ""): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  scratch.push(dir)
  writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  const stanzas = Object.keys(libs).map((name) => `[[lean_lib]]\nname = "${name}"\n${extraLibConfig}`).join("\n")
  writeFileSync(join(dir, "lakefile.toml"), `name = "tslaudit"\n\n${stanzas}`)
  for (const [name, source] of Object.entries(libs)) writeFileSync(join(dir, `${name}.lean`), `${source}\n`)
  execFileSync(LAKE, ["build", ...Object.keys(libs)], { cwd: dir, stdio: ["pipe", "pipe", "pipe"] })
  return dir
}

function audit(library: string, cwd: string): Promise<Audit> {
  return new Promise((done) => {
    execFile(ENV.execPath, [SCRIPT, library], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      done({ code: error === null ? 0 : typeof error.code === "number" ? error.code : 1, stdout, stderr })
    })
  })
}

async function auditAll(libraries: readonly string[], cwd: string, parallel = 4): Promise<Map<string, Audit>> {
  const out = new Map<string, Audit>()
  const queue = [...libraries]
  await Promise.all(Array.from({ length: parallel }, async () => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) out.set(next, await audit(next, cwd))
  }))
  return out
}

let results = new Map<string, Audit>()
beforeAll(async () => {
  const dir = lakePackage("tsl-axiom-audit-", LIBS)
  results = await auditAll(Object.keys(LIBS), dir)
}, 900000)

function red(library: string, ...patterns: readonly RegExp[]): void {
  const r = results.get(library)!
  expect(r.code, `${library}:\n${r.stdout}${r.stderr}`).toBe(1)
  expect(r.stdout).not.toMatch(/clean/)
  for (const p of patterns) expect(r.stderr, library).toMatch(p)
}

describe("check-lean-axioms: every known bypass fails the gate (T-P2-45)", () => {
  it("a clean library using the whole allowlist passes, every declaration replayed", () => {
    const r = results.get("Clean")!
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    expect(r.stderr).toBe("")
    expect(r.stdout).toMatch(/^check-lean-axioms: Clean: 1 source files; \d+ declarations in 1 modules outside the toolchain, \d+ kernel-replayed \(\d+ partial\/unsafe, outside the logic\) in \d+ ms; clean$/m)
  })

  it("a theorem added with debug.skipKernelTC is rejected by the kernel replay, named with its module", () => {
    red("SkipKernel",
      /kernel replay rejected SkipKernel\.false_claim \(module SkipKernel\): while replaying declaration 'SkipKernel\.false_claim': \| \(kernel\) declaration type mismatch/,
      /SkipKernel\.lean:3: forbidden Lean option "debug\.skipKernelTC"/,
      /SkipKernel\.lean:4: forbidden Lean token "run_cmd"/,
      /SkipKernel\.lean:5: forbidden Lean token "addDecl"/)
  })

  it("a run_cmd that injects a declaration with no forbidden option in the text is still caught by the replay", () => {
    red("RunCmdInject", /kernel replay rejected RunCmdInject\.hidden \(module RunCmdInject\)/)
    expect(results.get("RunCmdInject")!.stderr).not.toMatch(/forbidden Lean option/)
  })

  it("native_decide and decide +native: the compiler-trust axiom they add fails the audit", () => {
    red("NativeDecide", /NativeDecide\.lean:1: forbidden Lean token "native_decide"/,
      /NativeDecide\.t depends on disallowed axiom NativeDecide\.t\._native\.native_decide\.ax_1_1/,
      /an axiom declared outside the Lean toolchain/)
    red("DecideNative", /DecideNative\.lean:1: forbidden Lean token "\+native"/, /DecideNative\.t depends on disallowed axiom/)
  })

  it("a local axiom and a sorry", () => {
    red("LocalAxiom", /LocalAxiom\.lean:1: forbidden Lean token "axiom"/,
      /LocalAxiom\.bogus \(module LocalAxiom\): an axiom declared outside the Lean toolchain/,
      /LocalAxiom\.t depends on disallowed axiom LocalAxiom\.bogus/)
    red("Sorry", /Sorry\.lean:1: forbidden Lean token "sorry"/, /Sorry\.t depends on disallowed axiom sorryAx/)
  })

  it("implemented_by with native evaluation", () => {
    red("ImplementedBy", /forbidden Lean attribute "implemented_by"/,
      /module ImplementedBy: Lean\.Compiler\.implementedByAttr \(1 entry\)/,
      /ImplementedBy\.t depends on disallowed axiom/)
  })

  it("an unsafe definition used as a proof: refused, and the proof is unknown to the replay", () => {
    red("UnsafeProof", /UnsafeProof\.cheat \(module UnsafeProof\): an unsafe constant outside the Lean toolchain/,
      /kernel replay rejected UnsafeProof\.t \(module UnsafeProof\): .*unknown constant 'UnsafeProof\.cheat'/,
      /UnsafeProof\.lean:2: forbidden Lean token "unsafe"/)
  })

  it("an opaque with a fake inhabitant used as a proof", () => {
    red("FakeOpaque", /kernel replay rejected FakeOpaque\.proof \(module FakeOpaque\): .*declaration type mismatch/)
  })

  it("extern, csimp and export: compiled code that is not the kernel definition", () => {
    red("CompilerOverrides", /module CompilerOverrides: Lean\.externAttr/, /module CompilerOverrides: Lean\.exportAttr/,
      /module CompilerOverrides: Lean\.Compiler\.CSimp\.ext/, /forbidden Lean attribute "csimp"/, /forbidden Lean attribute "export"/)
  })

  it("initialize, elab and simproc: user code run while elaborating or importing", () => {
    red("MetaCode", /module MetaCode: Lean\.regularInitAttr/, /module MetaCode: Lean\.Elab\.Command\.commandElabAttribute/,
      /module MetaCode: Lean\.Meta\.Simp\.simprocExtension/, /MetaCode\.lean:3: forbidden Lean token "initialize"/,
      /MetaCode\.lean:4: forbidden Lean token "elab"/, /MetaCode\.lean:5: forbidden Lean token "simproc"/)
  })

  it("a character literal or a raw string does not hide the code after it from the scan", () => {
    red("HiddenByLiterals", /HiddenByLiterals\.lean:3: forbidden Lean token "run_cmd"/, /HiddenByLiterals\.lean:5: forbidden Lean token "run_cmd"/)
  })
})

describe("check-lean-axioms: build configuration and repository libraries (T-P2-45)", () => {
  it("options passed through the lakefile are refused (they bypass the source scan)", async () => {
    const dir = lakePackage("tsl-axiom-audit-lakefile-", { Opts: "theorem Opts.t : (1 : Nat) + 1 = 2 := rfl" }, "moreLeanArgs = [\"-DmaxHeartbeats=0\"]\n")
    const r = await audit("Opts", dir)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(1)
    expect(r.stderr).toMatch(/lakefile\.toml: moreLeanArgs is not allowed/)
  }, 900000)

  it("a module outside the toolchain that carries a toolchain module's name voids the trusted base and fails", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-axiom-audit-shadow-"))
    scratch.push(dir)
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), 'name = "shadow"\n\n[[lean_lib]]\nname = "Lake.Util.Casing"\n\n[[lean_lib]]\nname = "ShadowUser"\n')
    mkdirSync(join(dir, "Lake", "Util"), { recursive: true })
    writeFileSync(join(dir, "Lake", "Util", "Casing.lean"), "theorem ShadowFake.t : True := trivial\n")
    writeFileSync(join(dir, "ShadowUser.lean"), "import Lake.Util.Casing\ntheorem ShadowUser.u : True := ShadowFake.t\n")
    execFileSync(LAKE, ["build", "Lake.Util.Casing", "ShadowUser"], { cwd: dir, stdio: ["pipe", "pipe", "pipe"] })
    const r = await audit("ShadowUser", dir)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(1)
    expect(r.stderr).toMatch(/module Lake\.Util\.Casing: a module outside the toolchain carries a toolchain module's name/)
  }, 900000)

  it("the repository's TsLean library passes: every declaration kernel-replayed", async () => {
    const r = await audit("TsLean", REPO)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    expect(r.stdout).toMatch(/^check-lean-axioms: TsLean: \d+ source files; \d+ declarations in \d+ modules outside the toolchain, \d+ kernel-replayed .*; clean$/m)
  }, 900000)
})
