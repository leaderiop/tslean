import { execFile, execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { resolveLake } from "../src/lean/index.ts"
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
const LAKE = resolveLake().path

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
    // A theorem about a partial def replays: `loop` is a safe opaque, only
    // `loop._unsafe_rec` is partial.
    "theorem loop_self : loop 0 = loop 0 := rfl",
    // Interpolated strings, braces in plain strings, `!` before a char literal.
    "def interp : String := s!\"{double 2} {'\"'} {s!\"{1}\"}\"",
    "def braces : String := \"{\" ++ \"request must be {\\\"fn\\\": 1}\" ++ \"}\"",
    "def notQuote : Bool := !'\"'.isWhitespace",
    "set_option «maxHeartbeats» 400000 in",
    "theorem t3 (n : Nat) : n + 0 = n := by omega",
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
  // Code inside interpolated strings is code, recursively; an interpolation
  // whose plain reading would end the string early does not hide what follows.
  Interp: [
    "import Lean",
    "def Interp.a : String := s!\"x {(sorry : Nat)} y\"",
    "def Interp.b : String := s!\"{s!\"{(sorry : Nat)}\"}\"",
    "def Interp.c : String := s!\"{'\"'}\"",
    "run_cmd pure ()",
    "def Interp.d : String := \"q\"",
    "open Lean in",
    "def Interp.e : MetaM Unit := throwError \"no {(sorry : Nat)}\"",
  ].join("\n"),
  // `!` before a character literal is the operator, not part of an identifier.
  CharBang: [
    "import Lean",
    "def CharBang.y : Bool := (!'\"'.isWhitespace)",
    "run_cmd pure ()",
    "def CharBang.z : String := \"q\"",
  ].join("\n"),
  // Option names spelled with «…» and without a space after set_option.
  SetOpt: [
    "set_option«debug».skipKernelTC true in",
    "theorem SetOpt.t : True := trivial",
    "set_option debug.«skipKernelTC» true in",
    "theorem SetOpt.u : True := trivial",
  ].join("\n"),
  // A module that re-declares a toolchain axiom as a theorem (same name, type
  // and levels): the import keeps the toolchain module as its owner.
  RedeclareBase: ["prelude", "import Init.Prelude", "namespace Lean", "theorem «trustCompiler» : True := True.intro", "end Lean"].join("\n"),
  Redeclare: ["import RedeclareBase", "theorem Redeclare.t : True := trivial"].join("\n"),
  // Two copies of one theorem (accepted by the import: same statement); the
  // environment keeps the later, legitimate one, owned by the module of the
  // earlier copy, whose proof the kernel never checked.
  DupB: "theorem Dup.t : True := trivial",
  DupC: [
    "import Lean",
    "open Lean Elab Command in",
    "set_option debug.skipKernelTC true in",
    "run_cmd liftCoreM do",
    "  addDecl (.thmDecl { name := `Dup.t, levelParams := [], type := mkConst ``True, value := mkConst ``Nat.zero, all := [`Dup.t] })",
  ].join("\n"),
  DupUser: ["import DupC", "import DupB", "theorem DupUser.u : True := Dup.t"].join("\n"),
  // A constant under the prefix the replay reserves for renamed theorem
  // copies: it could collide with a copy and replace it in the replay set.
  Reserved: "def _tslAuditCopy.x : Nat := 0",
}

/** Libraries built only as dependencies of an audited one. */
const HELPERS: ReadonlySet<string> = new Set(["RedeclareBase", "DupB", "DupC"])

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
  results = await auditAll(Object.keys(LIBS).filter((l) => !HELPERS.has(l)), dir)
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
    red("CharBang", /CharBang\.lean:3: forbidden Lean token "run_cmd"/)
  })

  it("code inside interpolated strings is scanned, recursively, and they hide nothing after them", () => {
    red("Interp", /Interp\.lean:2: forbidden Lean token "sorry"/, /Interp\.lean:3: forbidden Lean token "sorry"/,
      /Interp\.lean:5: forbidden Lean token "run_cmd"/, /Interp\.lean:8: forbidden Lean token "sorry"/)
  })

  it("set_option with «escaped» name parts and no space", () => {
    red("SetOpt", /SetOpt\.lean:1: forbidden Lean option "debug\.skipKernelTC"/, /SetOpt\.lean:3: forbidden Lean option "debug\.skipKernelTC"/)
  })

  it("a module that re-declares a toolchain axiom as a theorem is refused, though the environment calls it the toolchain's", () => {
    red("Redeclare", /Lean\.trustCompiler \(module RedeclareBase\): redeclares a constant of module Init\.Core/)
    expect(results.get("Redeclare")!.stderr).not.toMatch(/forbidden Lean token/)
  })

  it("every copy of a theorem two modules declare is replayed, not only the one the environment kept", () => {
    red("DupUser", /kernel replay rejected Dup\.t \(module DupC\): .*declaration type mismatch/)
  })

  it("a constant under the replay's reserved copy prefix _tslAuditCopy is refused", () => {
    red("Reserved", /_tslAuditCopy\.x \(module Reserved\): a constant under the prefix _tslAuditCopy, which the kernel replay reserves/)
  })
})

describe("check-lean-axioms: the source scan follows Lean's lexer (T-P2-45)", () => {
  it("a character literal after a numeral or an «escaped» identifier (lexed, not built: Lean refuses the juxtaposition)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-axiom-audit-lex-"))
    scratch.push(dir)
    writeFileSync(join(dir, "lakefile.toml"), 'name = "lex"\n\n[[lean_lib]]\nname = "Lex"\n')
    writeFileSync(join(dir, "Lex.lean"), ["def Lex.x := f 1'\"'", "run_cmd pure ()", "def Lex.y := f «a»'\"'", "run_cmd pure ()", "def Lex.z := \"q\""].join("\n") + "\n")
    const r = await audit("Lex", dir)
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/Lex\.lean:2: forbidden Lean token "run_cmd"/)
    expect(r.stderr).toMatch(/Lex\.lean:4: forbidden Lean token "run_cmd"/)
  }, 300000)

  it("a file whose string literals cannot be delimited without the grammar is refused, not scanned partially", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-axiom-audit-amb-"))
    scratch.push(dir)
    writeFileSync(join(dir, "lakefile.toml"), 'name = "amb"\n\n[[lean_lib]]\nname = "Amb"\n')
    writeFileSync(join(dir, "Amb.lean"), "def Amb.x : String := s!\"{ \"{'\"'}\" }\"\nrun_cmd pure ()\n")
    const r = await audit("Amb", dir)
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/Amb\.lean:1: the scan cannot lex this file: a string literal inside an interpolation can be read two ways/)
  }, 300000)
})

describe("check-lean-axioms: build configuration and repository libraries (T-P2-45)", () => {
  it("options passed through the lakefile are refused (they bypass the source scan)", async () => {
    const dir = lakePackage("tsl-axiom-audit-lakefile-", { Opts: "theorem Opts.t : (1 : Nat) + 1 = 2 := rfl" }, "moreLeanArgs = [\"-DmaxHeartbeats=0\"]\n")
    const r = await audit("Opts", dir)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(1)
    expect(r.stderr).toMatch(/lakefile\.toml: moreLeanArgs is not allowed/)
  }, 900000)

  it("a refused lakefile key is found however it is spelled, and only where it is a key", async () => {
    const lib = '[[lean_lib]]\nname = "L"\n'
    const dep = (lakefile: string): Readonly<Record<string, string>> => ({ "dep/lakefile.toml": lakefile })
    const cases: ReadonlyArray<readonly [string, string, RegExp | null, Readonly<Record<string, string>>?]> = [
      ["subtable", `${lib}\n[lean_lib.leanOptions]\nmaxHeartbeats = 0\n`, /leanOptions is not allowed/],
      ["dotted", `${lib}leanOptions.maxHeartbeats = 0\n`, /leanOptions is not allowed/],
      ["quoted", `${lib}"moreLeanArgs" = ["-DmaxHeartbeats=0"]\n`, /moreLeanArgs is not allowed/],
      ["literal", `${lib}'weakLeanArgs' = []\n`, /weakLeanArgs is not allowed/],
      ["escape-u", `${lib}"more\\u004CeanArgs" = []\n`, /moreLeanArgs is not allowed/],
      ["escape-U", `${lib}"plu\\U00000067ins" = []\n`, /plugins is not allowed/],
      ["inline", `${lib}x = { dynlibs = [] }\n`, /dynlibs is not allowed/],
      ["package", `leanOptions = { maxHeartbeats = 0 }\n${lib}`, /leanOptions is not allowed/],
      ["precompile", `${lib}precompileModules = true\n`, /precompileModules is not allowed/],
      ["extra-deps", `${lib}extraDepTargets = ["x"]\n`, /extraDepTargets is not allowed/],
      ["server-args", `${lib}moreServerArgs = []\n`, /moreServerArgs is not allowed/],
      ["needs", `${lib}needs = ["x"]\n`, /needs is not allowed/],
      ["globs", `${lib}globs = ["L.+"]\n`, /globs is not allowed/],
      // A dependency is followed: located, configured by lakefile.toml, and
      // checked like the package itself (its modules are then audited).
      ["require-missing", `${lib}\n[[require]]\nname = "dep"\npath = "dep"\n`, /the dependency dep cannot be located/],
      ["require-lean", `${lib}\n[[require]]\nname = "dep"\npath = "dep"\n`, /dep\/lakefile\.lean: a Lean lakefile runs arbitrary code/, { "dep/lakefile.lean": "import Lake\n" }],
      ["require-key", `${lib}\n[[require]]\nname = "dep"\npath = "dep"\n`, /dep\/lakefile\.toml: moreLeanArgs is not allowed/, dep('name = "dep"\nmoreLeanArgs = []\n')],
      ["require-inline", `require = [{ name = "dep", path = "dep" }]\n${lib}`, /require is not allowed as "require"/, dep('name = "dep"\n')],
      // Values and comments that mention the keys are not keys.
      ["values", `description = "no leanOptions, no [[require]]"\n# moreLeanArgs = []\n${lib}`, null],
    ]
    const runs = await Promise.all(cases.map(async ([name, lakefile, , files]) => {
      const dir = mkdtempSync(join(tmpdir(), `tsl-axiom-audit-toml-${name}-`))
      scratch.push(dir)
      writeFileSync(join(dir, "lakefile.toml"), `name = "toml"\n\n${lakefile}`)
      for (const [file, text] of Object.entries(files ?? {})) {
        mkdirSync(join(dir, file, ".."), { recursive: true })
        writeFileSync(join(dir, file), text)
      }
      writeFileSync(join(dir, "L.lean"), "theorem L.t : True := trivial\n")
      return audit("L", dir)
    }))
    cases.forEach(([name, , expected], i) => {
      const r = runs[i]!
      if (expected === null) expect(r.stderr, name).not.toMatch(/lakefile\.toml/)
      else {
        expect(r.code, name).toBe(1)
        expect(r.stderr, name).toMatch(expected)
      }
    })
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
