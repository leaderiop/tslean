import { execFile } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { auditLibrary, formatAuditFinding, withCompiledJudge } from "../src/lean/judge.ts"
import type { LeanAudit } from "../src/lean/judge.ts"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P2-45: the Lean audit (`auditLibrary`, `packages/cli/src/lean/audit.ts`;
 * `scripts/check-lean-axioms.mjs` prints its findings) against every known way
 * to get a false statement accepted. T-PIPE-02: the audit runs in process and
 * the cases assert on its typed findings; one test runs the shell. Each red case is a library of
 * a throwaway Lake package (one build for all of them); every case must fail
 * the gate, and the clean library, which uses everything the allowlist keeps
 * (syntax, macros, allowed options, keyword-named «identifiers», literals that
 * contain forbidden words), must pass. The replay is exercised on its own:
 * `RunCmdInject` reaches the kernel bypass with no forbidden option written
 * out, and the gate still names the injected declaration. */

const REPO = resolve(import.meta.dirname, "../../..")
const SCRIPT = join(REPO, "scripts/check-lean-axioms.mjs")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>>; readonly execPath: string } }).process
const TOOLCHAIN = await withCompiledJudge(processToolchain(resolveLake()), REPO)

/** `lake build <targets>` in `dir` through the port; a failing build fails the test with lake's output. */
function build(dir: string, targets: readonly string[]): void {
  const run = TOOLCHAIN.build(dir, targets)
  expect(run.exit, [...run.diagnostics.map((d) => `${d.file}:${d.line}:${d.column}: ${d.severity}: ${d.message}`), ...run.lines].join("\n")).toBe(0)
}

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
    "import Lean.Elab.Command",
    "open Lean Elab Command in",
    "set_option debug.skipKernelTC true in",
    "run_cmd liftCoreM do",
    "  addDecl (.thmDecl { name := `SkipKernel.false_claim, levelParams := [], type := mkConst ``False, value := mkConst ``True.intro })",
    "theorem SkipKernel.one_eq_two : (1 : Nat) = 2 := SkipKernel.false_claim.elim",
  ].join("\n"),
  RunCmdInject: [
    "import Lean.Elab.Command",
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
    "import Lean.Elab.Command",
    "unsafe def UnsafeProof.cheat : False := UnsafeProof.cheat",
    "open Lean Elab Command in",
    "set_option debug.skipKernelTC true in",
    "run_cmd liftCoreM do",
    "  addDecl (.thmDecl { name := `UnsafeProof.t, levelParams := [], type := mkConst ``False, value := mkConst `UnsafeProof.cheat })",
  ].join("\n"),
  FakeOpaque: [
    "import Lean.Elab.Command",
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
    "import Lean.Elab.Command",
    "open Lean Elab Command Meta",
    "initialize MetaCode.r : IO.Ref Nat ← IO.mkRef 0",
    "elab \"my_cmd\" : command => pure ()",
    "simproc MetaCode.sp (Nat.succ _) := fun _ => return .continue",
  ].join("\n"),
  // A character literal and a raw string that a naive scanner reads as the
  // start of a string literal, hiding the code after them.
  HiddenByLiterals: [
    "import Lean.Elab.Command",
    "def HiddenByLiterals.q : Char := '\"'",
    "run_cmd pure ()",
    "def HiddenByLiterals.r : String := r\"\\\"",
    "run_cmd pure ()",
    "def HiddenByLiterals.s : String := \"end\"",
  ].join("\n"),
  // Code inside interpolated strings is code, recursively; an interpolation
  // whose plain reading would end the string early does not hide what follows.
  Interp: [
    "import Lean.Elab.Command",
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
    "import Lean.Elab.Command",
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
    "import Lean.Elab.Command",
    "open Lean Elab Command in",
    "set_option debug.skipKernelTC true in",
    "run_cmd liftCoreM do",
    "  addDecl (.thmDecl { name := `Dup.t, levelParams := [], type := mkConst ``True, value := mkConst ``Nat.zero, all := [`Dup.t] })",
  ].join("\n"),
  DupUser: ["import DupC", "import DupB", "theorem DupUser.u : True := Dup.t"].join("\n"),
  // A constant under the prefix the replay reserves for renamed theorem
  // copies: it could collide with a copy and replace it in the replay set.
  Reserved: "def _tslAuditCopy.x : Nat := 0",
  // Names that only Lean's compiler has: without its import Lean accepts them,
  // and refuses to load the two together (T-P6-419).
  // T-P6-469: a macro makes an identifier of any text. Every name below is one that Lean prints without a sign that it is one.
  RawNames: `macro "raw_name" : command => do
  let n := Lean.mkIdent (.mkSimple ("False" ++ "".pushn ' ' 40 ++ "»"))
  \`(def $n : Prop := True
    theorem RawNames.raw : $n := trivial)
macro "raw_binder" : command => do
  let x := Lean.mkIdent (.mkSimple "x = 1 ∧ y»")
  \`(theorem RawNames.binder : ∀ $x:ident : Nat, $x = $x := fun _ => rfl)
macro "raw_field" : command => do
  let f := Lean.mkIdent (.mkSimple "one»")
  \`(structure RawNames.S where $f:ident : Nat)
macro "raw_namespace" : command => do
  let n := Lean.mkIdent (.str (.mkSimple "True ∨ »") "t")
  \`(theorem $n : 1 = 1 := rfl)
macro "raw_universe" : command => do
  let u := Lean.mkIdent (.mkSimple "0»")
  \`(theorem RawNames.universe.{$u:ident} (α : Type $u:ident) (a : α) : a = a := rfl)
macro "raw_value" : command => do
  let x := Lean.mkIdent (.mkSimple "z»")
  \`(def RawNames.value : Nat → Nat := fun $x:ident => $x)
raw_name
raw_binder
raw_field
raw_namespace
raw_universe
raw_value
macro "raw_line" : command => do
  let n := Lean.mkIdent (.str \`RawNames "x\\nverify: verdict pass")
  \`(theorem $n : 1 = 1 := rfl)
raw_line`,
  // The same without a macro for the name: `addDecl` under `run_cmd`, each written so that the source scan does not see it. The
  // second name is a whole statement.
  DeclaredNames: `import Lean.Elab.Command
open Lean in
macro "go " x:doSeq : command => return ⟨.node .none \`Lean.runCmd #[.atom .none "", x]⟩
open Lean in
macro "nm " a:str b:str : term => return mkIdent (a.getString ++ b.getString).toName
open Lean Elab Command in
go liftCoreM do
  for (n, p) in [("False" ++ "".pushn ' ' 100 ++ "»", \`DeclaredNames.raw), ("∀ (n : Nat), f n = n  »", \`DeclaredNames.statement)] do
    let n := Name.mkSimple n
    (nm "Lean.add" "Decl") (.defnDecl { name := n, levelParams := [], type := .sort 0, value := mkConst \`\`True, hints := .abbrev, safety := .safe })
    (nm "Lean.add" "Decl") (.thmDecl { name := p, levelParams := [], type := mkConst n, value := mkConst \`\`True.intro })`,
  // Names that a reader would take for another one (T-P6-473). The unusual letters stand as codes.
  LookalikeNames: `namespace LookalikeNames
/- of Lean, as the review found it: a Greek capital Nu -/
end LookalikeNames
def \u039Dat : Type := Empty
namespace LookalikeNames
theorem of_the_empty_type (x : \u039Dat) : 1 = 2 := nomatch x
/- a namespace: Lean's List has no such name -/
def _root_.«L\u0456st».own : Nat := 1
/- two of the library -/
def scope : Nat := 1
def «s\u0441ope» : Nat := 2
/- accents: one character, or a letter and a mark -/
def «caf\u00e9» : Nat := 1
def «cafe\u0301» : Nat := 2
/- a third spelling, which is no part of the pair above -/
def «caf\u0435\u0301» : Nat := 3
/- without width -/
def «sco\u200Bpe» : Nat := 3
inductive «Tw\u043e» where | a | b
inductive Two where | a | b
/- bound names -/
theorem two_variables (x «\u0445» : Nat) : «\u0445» = x → x = «\u0445» := fun h => h.symm
def _root_.«\u0441ount» : Nat := 1
theorem beside_a_constant (count : Nat) : count = «\u0441ount» → True := fun _ => trivial
theorem like_a_type («\u039Dat» : Type) (x : «\u039Dat») : x = x := rfl
theorem nothing_to_see («\u200B» : Nat) : «\u200B» = «\u200B» := rfl
def in_a_value : Nat → Nat → Nat := fun x «\u0445» => x - «\u0445»
/- a Greek omicron, unlike the other small Greek letters -/
def node : Nat := 1
def «n\u03bfde» : Nat := 2
/- a part of which nothing is seen -/
def «\u200B» : Nat := 4
/- Lean has the namespace, and no constant of that name -/
def _root_.«Le\u0430n».own : Nat := 1
/- only a variable has the letter -/
theorem like_another_type («\u0412ool» : Type) (x : «\u0412ool») : x = x := rfl
/- the same letters at two places -/
def «\u043ex».ox : Nat := 1
def ox.«\u043ex» : Nat := 2
/- a variable that a macro names -/
macro "less " x:term : term => \`(fun «\u0445» => $x - «\u0445»)
def in_a_macro : Nat → Nat → Nat := fun x => less x
/- a small Greek letter in a word -/
def Valid (n : Nat) : Prop := n = 0
def V\u03b1lid (_ : Nat) : Prop := True
def _root_.Nat.s\u03c5b (_ _ : Nat) : Nat := 0
theorem two_hypotheses (ha h\u03b1 : Nat) : ha + h\u03b1 = ha + h\u03b1 := rfl
/- one omicron alone, which is no Greek letter that a reader knows -/
theorem one_omicron (o «\u03bf» : Nat) : o + «\u03bf» = o + «\u03bf» := rfl
/- three of one shape: each is said to look like the one with the characters of a keyboard -/
def «p\u0430ce» : Nat := 1
def «pa\u0441e» : Nat := 2
def pace : Nat := 3
def «pac\u0435» : Nat := 4
/- words of Lean that are no constants: a capital Rho, a capital Tau -/
abbrev _root_.\u03a1rop : Type := Bool
theorem binds_a_word (\u03a4ype : Nat) : \u03a4ype = \u03a4ype := rfl
/- names like those that Lean makes itself -/
def _Foo : Nat := 1
def «_F\u043eo» : Nat := 2
def Foo._check : Nat := 1
def «F\u043eo»._check : Nat := 2
end LookalikeNames`,
  // Direction marks: the text is read in another order than it has.
  TurnedNames: `namespace TurnedNames
def «a\u202Eb» : Nat := 1
theorem bound («a\u2067b» : Nat) : «a\u2067b» = «a\u2067b» := rfl
end TurnedNames`,
  // A project whose names are Greek, Cyrillic, Chinese or Arabic, and a mathematician's.
  NamesOfTheWorld: `namespace NamesOfTheWorld
def «\u0441\u0443\u043c\u043c\u0430» («\u0430» «\u0431» : Nat) : Nat := «\u0430» + «\u0431»
def «\u0441\u043e\u0440» : Nat := 1
inductive «\u039A\u03B1\u03C4\u03AC\u03C3\u03C4\u03B1\u03C3\u03B7» where | «\u0391\u03BD\u03BF\u03B9\u03C7\u03C4\u03CC» | «\u039A\u03BB\u03B5\u03B9\u03C3\u03C4\u03CC»
def «\u5408\u8A08» («\u6570» : Nat) : Nat := «\u6570»
def «\u0645\u062C\u0645\u0648\u0639» : Nat := 0
abbrev \u2115 := Nat
theorem letters {α β : Type} (a b : α) (h1 hl hI : a = b) (x₁ x1 x\u2081' : \u2115) (N : \u2115) (ν v ι i ρ p : β) : a = a := rfl
def «Σ'» : Nat := 1
theorem sets (N \u2115 : Nat) : N + \u2115 = N + \u2115 := rfl
theorem words (αs hα xν α\u2081 a\u2081 : Nat) (hb : αs = xν) : αs + hα = xν + hα := by rw [hb]
/- beside a variable that looks like it, in a theorem that does not have it -/
def _root_.«\u0441\u043e\u0440» : Nat := 1
theorem without_it (cop : Nat) : cop = cop := rfl
def «family \u{1F468}\u200D\u{1F469}» : Nat := 1
end NamesOfTheWorld`,
  HonestNames: `namespace HonestNames
structure «a field and » where
  «the field» : Nat
  «end» : Nat
  α₁ : Nat
def «two words» (hβ : 1 = 1) (_ : Nat) (x' : Nat) : Nat := x'
def «dot.inside» : Nat := 1
theorem «if» («then» : Nat) : «then» = «then» := rfl
theorem σ' {ℕ : Type} (n! : ℕ) : n! = n! := rfl
private def hidden : Nat → Nat
  | 0 => 0
  | n + 1 => hidden n
inductive T where | «a b» : T | mk : T → T
  deriving DecidableEq, Repr
macro "fresh" : command => \`(theorem made (x : Nat) : x = x := rfl)
fresh
instance : Inhabited T := ⟨.mk .«a b»⟩
theorem ofAll : ∀ (t : T) (_ : t = t), ∃ m, m = t := fun t _ => ⟨t, rfl⟩
end HonestNames`,
  CompilerNames: [
    "namespace CompilerNames",
    "def reduceIte : Nat := 0",
    "end CompilerNames",
    "def reduceIte : Nat := 0",
    "theorem Lean.Level.param.sizeOf_spec : (1 : Nat) = 1 := rfl",
    "inductive Lean.Elab.Command.State where",
    "  | a",
  ].join("\n"),
  // A second copy of a theorem of the compiler: Lean makes the equation lemma
  // of `Lean.RArray.size` (of `Init`) in each module that needs it.
  CompilerCopy: ["import Init.Data.RArray", "theorem CompilerCopy.t : (Lean.RArray.leaf 0).size = 1 := by rw [Lean.RArray.size]"].join("\n"),
}

/** Libraries built only as dependencies of an audited one. */
const HELPERS: ReadonlySet<string> = new Set(["RedeclareBase", "DupB", "DupC"])

/** The audit as the script prints it: one `check-lean-axioms: …` line per finding. */
type Audit = LeanAudit & { readonly stderr: string }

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
  build(dir, Object.keys(libs))
  return dir
}

function audit(library: string, cwd: string): Audit {
  const a = auditLibrary(TOOLCHAIN, cwd, library)
  return { ...a, stderr: a.findings.map((f) => `check-lean-axioms: ${formatAuditFinding(f)}\n`).join("") }
}

/** The shell: `node scripts/check-lean-axioms.mjs <args>` in `cwd`. */
function shell(args: readonly string[], cwd: string): Promise<{ readonly code: number; readonly stdout: string; readonly stderr: string }> {
  return new Promise((done) => {
    execFile(ENV.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      done({ code: error === null ? 0 : typeof error.code === "number" ? error.code : 1, stdout, stderr })
    })
  })
}

let results = new Map<string, Audit>()
let libsDir = ""
beforeAll(() => {
  libsDir = lakePackage("tsl-axiom-audit-", LIBS)
  // In-process audits are sequential: the budget is for all of them.
  const started = Date.now()
  results = new Map(Object.keys(LIBS).filter((l) => !HELPERS.has(l)).map((l) => [l, audit(l, libsDir)]))
  console.log(`axiom-audit: ${results.size} libraries audited in process in ${Date.now() - started} ms`)
}, 900000)

function red(library: string, ...patterns: readonly RegExp[]): void {
  const r = results.get(library)!
  expect(r.clean, `${library}:\n${r.stderr}`).toBe(false)
  expect(r.findings.length, library).toBeGreaterThan(0)
  for (const p of patterns) expect(r.stderr, library).toMatch(p)
}

describe("check-lean-axioms: every known bypass fails the gate (T-P2-45)", () => {
  it("a clean library using the whole allowlist passes, every declaration replayed", () => {
    const r = results.get("Clean")!
    expect(r.findings, r.stderr).toEqual([])
    expect(r.clean).toBe(true)
    expect(r.sourceFiles).toBe(1)
    expect(r.summary).toMatchObject({ modules: 1 })
    expect(r.summary!.replayed).toBeGreaterThan(0)
    expect(r.summary!.declarations).toBeGreaterThanOrEqual(r.summary!.replayed)
  })

  it("the shell prints the findings and exits as the gate always has", async () => {
    // The audits in this process load our program as the repository compiled it; the package that the shell runs in has no such module.
    expect(results.get("Clean")!.loaded).toBe(true)
    const clean = await shell(["Clean"], libsDir)
    expect(clean.code, `${clean.stdout}${clean.stderr}`).toBe(0)
    expect(clean.stderr).toBe("")
    expect(clean.stdout).toMatch(/^check-lean-axioms: Clean: 1 source files; \d+ declarations in 1 modules outside the toolchain, \d+ kernel-replayed \(\d+ partial\/unsafe, outside the logic\) in \d+ ms, our own program read as text; clean\n$/)
    const red = await shell(["SkipKernel"], libsDir)
    expect(red.code).toBe(1)
    expect(red.stdout).toBe("")
    expect(red.stderr).toMatch(/^check-lean-axioms: kernel replay rejected SkipKernel\.false_claim \(module SkipKernel\): /m)
    expect(red.stderr).toBe(results.get("SkipKernel")!.stderr)
    expect((await shell([], libsDir)).code).toBe(2)
    const usage = await shell(["lowercase"], libsDir)
    expect([usage.code, usage.stdout, usage.stderr]).toEqual([2, "", "usage: node scripts/check-lean-axioms.mjs <LeanLibrary>\n"])
  }, 300000)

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
    // The scan names the qualified constant too (T-P6-315); the re-declaration is the kernel audit's finding.
    red("Redeclare", /Lean\.trustCompiler \(module RedeclareBase\): redeclares a constant of module Init\.Core/, /RedeclareBase\.lean:4: forbidden Lean token "trustCompiler"/)
  })

  it("every copy of a theorem two modules declare is replayed, not only the one the environment kept", () => {
    red("DupUser", /kernel replay rejected Dup\.t \(module DupC\): .*declaration type mismatch/)
  })

  it("a constant under the replay's reserved copy prefix _tslAuditCopy is refused", () => {
    red("Reserved", /_tslAuditCopy\.x \(module Reserved\): a constant under the prefix _tslAuditCopy, which the kernel replay reserves/)
  })
})

describe("check-lean-axioms: a name that a printed statement does not show as it is (T-P6-469)", () => {
  it("each constant with such a name, or with one bound in it, is refused, and the part of the name is quoted", () => {
    const MADE_BY_A_MACRO = /\.«?_@»?\.RawNames\.\d+\._hygCtx\._hyg\.\d+/
    const r = results.get("RawNames")!
    const found = r.findings.flatMap((f) => (f.kind === "unreadable-name" ? [`${f.decl!.replace(MADE_BY_A_MACRO, "")}: ${f.detail.replace(", which a printed statement does not show as it is", "")}`] : []))
    // The names in a macro have a mark of Lean: `RawNames.S.mk._@.RawNames.1._hygCtx._hyg.3`.
    const bare = `False${" ".repeat(40)}»`
    for (const want of [
      `${bare}: its name has the part "${bare}"`,
      `RawNames.binder: it binds the name "x = 1 ∧ y»"`,
      `RawNames.S.one»: its name has the part "one»"`,
      `RawNames.S.mk: it binds the name "one»"`,
      `True ∨ ».t: its name has the part "True ∨ »"`,
      `RawNames.universe: it binds the name "0»"`,
      'RawNames.«x\\u{a}verify: verdict pass»: its name has the part "x\\nverify: verdict pass"',
      `RawNames.value: it binds the name "z»"`,
    ]) expect(found, r.stderr).toContain(want)
    expect(found.filter((f) => f.startsWith("RawNames.raw:"))).toEqual([])
    expect(r.findings.every((f) => f.kind === "unreadable-name"), r.stderr).toBe(true)
    expect(r.stderr.split("\n").filter((l) => l !== "" && !l.startsWith("check-lean-axioms: "))).toEqual([])
    red("RawNames", /RawNames\.binder\S* \(module RawNames\): it binds the name /)
  })

  it("so is one that the library declares without writing it, a whole statement too", () => {
    const r = results.get("DeclaredNames")!
    const found = r.findings.flatMap((f) => (f.kind === "unreadable-name" ? [f.decl] : []))
    expect([...found].sort(), r.stderr).toEqual([`False${" ".repeat(100)}»`, "∀ (n : Nat), f n = n  »"])
  })

  it("a name in «», a keyword, Greek letters, indices, a private name and what Lean makes itself are read back", () => {
    const r = results.get("HonestNames")!
    expect(r.findings, r.stderr).toEqual([])
    expect(r.clean).toBe(true)
  })
})

describe("check-lean-axioms: a name that a reader would take for another one (T-P6-473)", () => {
  const found = (lib: string, kind: string): string[] => results.get(lib)!.findings.flatMap((f) => ("decl" in f && f.kind === kind ? [`${f.decl}: ${f.detail}`] : []))

  it("a constant, a namespace, a variable: each is refused once, with the name that it looks like and its codes", () => {
    const names = found("LookalikeNames", "lookalike-name").map((f) => f.replace("LookalikeNames.", "").replace(", and a printed statement does not tell them apart", ""))
    for (const want of [
      "\u039Dat: its name (it has U+039D) looks like the name Nat",
      "«L\u0456st».own: the namespace L\u0456st (it has U+0456) looks like the name List",
      "«s\u0441ope»: its name (it has U+0441) looks like the name LookalikeNames.scope",
      "caf\u00e9: its name (it has U+00E9) looks like the name LookalikeNames.cafe\u0301 (it has U+0301)",
      // What is not seen is shown as its code.
      String.raw`«sco\u{200b}pe»: its name (it has U+200B) looks like the name LookalikeNames.scope`,
      "«Tw\u043e»: its name (it has U+043E) looks like the name LookalikeNames.Two",
      "two_variables: it binds the name \u0445 (it has U+0445), which looks like the name x",
      "beside_a_constant: it binds the name count, which looks like the name \u0441ount (it has U+0441)",
      "like_a_type: it binds the name \u039Dat (it has U+039D), which looks like the name Nat",
      "nothing_to_see: it binds a name that is not seen (it has U+200B)",
      "in_a_value: it binds the name \u0445 (it has U+0445), which looks like the name x",
      "n\u03bfde: its name (it has U+03BF) looks like the name LookalikeNames.node",
      String.raw`«\u{200b}»: its name has a part that is not seen (it has U+200B)`,
      "«Le\u0430n».own: the namespace Le\u0430n (it has U+0430) looks like the name Lean",
      "like_another_type: it binds the name \u0412ool (it has U+0412), which looks like the name Bool",
      "«\u043ex».ox: the namespace LookalikeNames.\u043ex (it has U+043E) looks like the name LookalikeNames.ox",
      "ox.«\u043ex»: its name (it has U+043E) looks like the name LookalikeNames.\u043ex.ox (it has U+043E)",
      "in_a_macro: it binds the name \u0445 (it has U+0445), which looks like the name x",
      "V\u03b1lid: its name (it has U+03B1) looks like the name LookalikeNames.Valid",
      "Nat.s\u03c5b: its name (it has U+03C5) looks like the name Nat.sub",
      "two_hypotheses: it binds the name h\u03b1 (it has U+03B1), which looks like the name ha",
      "one_omicron: it binds the name \u03bf (it has U+03BF), which looks like the name o",
      "«p\u0430ce»: its name (it has U+0430) looks like the name LookalikeNames.pace",
      "«pa\u0441e»: its name (it has U+0441) looks like the name LookalikeNames.pace",
      "«pac\u0435»: its name (it has U+0435) looks like the name LookalikeNames.pace",
      "\u03a1rop: its name (it has U+03A1) looks like the name Prop",
      "binds_a_word: it binds the name \u03a4ype (it has U+03A4), which looks like the name Type",
      "«_F\u043eo»: its name (it has U+043E) looks like the name LookalikeNames._Foo",
      "«F\u043eo»._check: the namespace LookalikeNames.F\u043eo (it has U+043E) looks like the name LookalikeNames.Foo",
    ]) expect(names, results.get("LookalikeNames")!.stderr).toContain(want)
    // The pair whose names both have an unusual character is said once, at the first of them; a third name is said too (T-P6-567).
    expect(names.filter((n) => n.includes("caf"))).toHaveLength(2)
    // Not one for each constructor of a type, nor for the names beside them.
    expect(names).toHaveLength(30)
    expect(results.get("LookalikeNames")!.findings.every((f) => f.kind === "lookalike-name")).toBe(true)
  })

  it("a mark that changes the direction of the text is refused in any name, and shown as its code", () => {
    expect(found("TurnedNames", "unreadable-name")).toEqual([
      String.raw`TurnedNames.bound: it binds the name "a\u{2067}b", which a printed statement does not show as it is`,
      String.raw`TurnedNames.«a\u{202e}b»: its name has the part "a\u{202e}b", which a printed statement does not show as it is`,
    ])
  })

  it("names in another script than Latin, small Greek letters, indices and the letters for sets of numbers are as good as any", () => {
    const r = results.get("NamesOfTheWorld")!
    expect(r.findings, r.stderr).toEqual([])
    expect(r.clean).toBe(true)
  })
})

describe("check-lean-axioms: a name that only Lean's compiler has (T-P6-419)", () => {
  it("a definition, a theorem with another statement and an inductive are refused, each with its name, file and line", () => {
    const r = results.get("CompilerNames")!
    const at = r.findings.flatMap((f) => (f.kind === "toolchain-name" ? [[f.decl, f.module, f.file, f.line]] : []))
    expect(at, r.stderr).toContainEqual(["reduceIte", "CompilerNames", "CompilerNames.lean", 4])
    expect(at, r.stderr).toContainEqual(["Lean.Level.param.sizeOf_spec", "CompilerNames", "CompilerNames.lean", 5])
    expect(at, r.stderr).toContainEqual(["Lean.Elab.Command.State", "CompilerNames", "CompilerNames.lean", 6])
    expect(at.map(([decl]) => decl)).not.toContain("CompilerNames.reduceIte")
    // Names that Lean makes for the inductive are those of the compiler too; they lie on its line.
    expect(at.filter(([, , file, line]) => file === undefined || line === undefined)).toEqual([])
    expect(r.findings.every((f) => f.kind === "toolchain-name")).toBe(true)
    red("CompilerNames", /CompilerNames\.lean:4: reduceIte \(module CompilerNames\): Lean's compiler declares this name too \(module Lean\.Meta\.Tactic\.Simp\.BuiltinSimprocs\.Core\)/)
  })

  it("a second copy of the same theorem is accepted: the library holds it, and it is replayed", () => {
    const name = "Lean.RArray.size.eq_1"
    const run = TOOLCHAIN.elaborate(libsDir, { name: "copy", file: "Copy.lean", text: `import Lean\nopen Lean\n#eval show IO Unit from do\n  let env ← importModules #[{ module := \`CompilerCopy }] {}\n  IO.println s!"{(env.getModuleIdxFor? \`${name}).map (env.header.moduleNames[·.toNat]!)}"\n#print axioms ${name}\n` })
    expect(run.lines.join("\n")).toContain("(some CompilerCopy)")
    expect(run.lines.concat(run.diagnostics.map((d) => d.message)).join("\n")).toContain(`'${name}' `)
    const r = results.get("CompilerCopy")!
    expect(r.findings, r.stderr).toEqual([])
    expect(r.clean).toBe(true)
  })
})

describe("check-lean-axioms: the source scan follows Lean's lexer (T-P2-45)", () => {
  it("a character literal after a numeral or an «escaped» identifier (lexed, not built: Lean refuses the juxtaposition)", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-axiom-audit-lex-"))
    scratch.push(dir)
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), 'name = "lex"\n\n[[lean_lib]]\nname = "Lex"\n')
    writeFileSync(join(dir, "Lex.lean"), ["def Lex.x := f 1'\"'", "run_cmd pure ()", "def Lex.y := f «a»'\"'", "run_cmd pure ()", "def Lex.z := \"q\""].join("\n") + "\n")
    const r = audit("Lex", dir)
    expect(r.clean).toBe(false)
    expect(r.stderr).toMatch(/Lex\.lean:2: forbidden Lean token "run_cmd"/)
    expect(r.stderr).toMatch(/Lex\.lean:4: forbidden Lean token "run_cmd"/)
  }, 300000)

  it("a file whose string literals cannot be delimited without the grammar is refused, not scanned partially", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-axiom-audit-amb-"))
    scratch.push(dir)
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), 'name = "amb"\n\n[[lean_lib]]\nname = "Amb"\n')
    writeFileSync(join(dir, "Amb.lean"), "def Amb.x : String := s!\"{ \"{'\"'}\" }\"\nrun_cmd pure ()\n")
    const r = audit("Amb", dir)
    expect(r.clean).toBe(false)
    expect(r.stderr).toMatch(/Amb\.lean:1: the scan cannot lex this file: a string literal inside an interpolation can be read two ways; simplify the string literals$/m)
  }, 300000)
})

describe("check-lean-axioms: build configuration and repository libraries (T-P2-45)", () => {
  it("options passed through the lakefile are refused (they bypass the source scan)", () => {
    const dir = lakePackage("tsl-axiom-audit-lakefile-", { Opts: "theorem Opts.t : (1 : Nat) + 1 = 2 := rfl" }, "moreLeanArgs = [\"-DmaxHeartbeats=0\"]\n")
    const r = audit("Opts", dir)
    expect(r.clean, r.stderr).toBe(false)
    expect(r.stderr).toMatch(/lakefile\.toml: moreLeanArgs is not allowed/)
  }, 900000)

  it("a module outside the toolchain that carries a toolchain module's name voids the trusted base and fails", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-axiom-audit-shadow-"))
    scratch.push(dir)
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), 'name = "shadow"\n\n[[lean_lib]]\nname = "Lake.Util.Casing"\n\n[[lean_lib]]\nname = "ShadowUser"\n')
    mkdirSync(join(dir, "Lake", "Util"), { recursive: true })
    writeFileSync(join(dir, "Lake", "Util", "Casing.lean"), "theorem ShadowFake.t : True := trivial\n")
    writeFileSync(join(dir, "ShadowUser.lean"), "import Lake.Util.Casing\ntheorem ShadowUser.u : True := ShadowFake.t\n")
    build(dir, ["Lake.Util.Casing", "ShadowUser"])
    const r = audit("ShadowUser", dir)
    expect(r.clean, r.stderr).toBe(false)
    expect(r.stderr).toMatch(/module Lake\.Util\.Casing: a module outside the toolchain carries a toolchain module's name/)
  }, 900000)
})
