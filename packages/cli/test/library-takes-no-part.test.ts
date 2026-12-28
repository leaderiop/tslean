import { mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { Introspection } from "../src/lean/judge.ts"
import { step } from "../src/pipeline/steps.ts"
import { corpusTarget } from "../src/pipeline/target.ts"
import type { VerifyTarget } from "../src/pipeline/target.ts"
import { EMPTY_MANIFEST, runVerifyPipeline } from "../src/pipeline/verify.ts"
import { runCli } from "./support/verify-run.ts"

/* T-P6-465: what `verify` says of a proof library is read by programs in which the library takes no part. Each library here
 * proves `t`, which is true, and tries to have something else reported: with a macro for the text our program prints, a
 * program or a module in the place of Lean's own, code that runs when it is imported, another look of a statement. */

const REPO = resolve(import.meta.dirname, "../../..")
const PIN = readFileSync(join(REPO, "lean-toolchain"), "utf8")
const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

interface Library {
  /** The proof library `P`, after `import G`. */
  readonly proofs: string
  readonly header?: string
  /** More files of the package, and more of its lakefile. */
  readonly files?: Readonly<Record<string, string>>
  readonly lakefile?: string
  /** Lake targets that lie there, built, when the run starts. */
  readonly built?: readonly string[]
  /** What is done in the workspace after that. */
  readonly prepare?: (dir: string) => void
}

function targetOf({ proofs, header = "", files = {}, lakefile = "" }: Library): VerifyTarget {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-no-part-")))
  scratch.push(dir)
  const all = {
    "lean-toolchain": PIN,
    "lakefile.toml": `name = "nopart"\n\n[[lean_lib]]\nname = "G"\n\n[[lean_lib]]\nname = "P"\n${lakefile}`,
    "G.lean": "def G.f (n : Nat) : Nat := n + 0\n",
    "P.lean": `${header}import G\ntheorem P.t (n : Nat) : G.f n = n := rfl\n${proofs}\n`,
    ...files,
  }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  const base = corpusTarget(dir, { lakeRoot: dir, proofs: "P" })
  return {
    ...base,
    layout: { ...base.layout, leanRoot: "G" },
    translateNeedsExtract: false,
    extract: async () => step("extract", "pass", "fixed", [], { tsirDir: "/unused" }),
    translate: () => step("translate", "pass", "fixed", [], { manifest: EMPTY_MANIFEST, modules: [], maps: [], leanModules: new Map(), leanImports: new Map(), operations: new Map() }),
    builds: ["G", "P"].map((lib) => ({ cwd: dir, targets: [lib] })),
    audits: ["G", "P"].map((lib) => ({ cwd: dir, lib })),
    proofs: "P",
  }
}

async function verified(library: Library) {
  const { buildAsync: _, ...toolchain } = processToolchain(resolveLake())
  const target = targetOf(library)
  if (library.built !== undefined) expect(toolchain.build(target.workspace, library.built).exit).toBe(0)
  library.prepare?.(target.workspace)
  const evidence = await runVerifyPipeline(target, { toolchain })
  const read = evidence.introspection as Introspection
  return {
    steps: evidence.steps.map((s) => s.status).join(" "),
    failures: evidence.steps.flatMap((s) => s.failures.map((f) => f.message)),
    statements: Object.fromEntries((read.theorems ?? []).map((t) => [t.name, t.statement])),
    axioms: Object.fromEntries((read.theorems ?? []).map((t) => [t.name, t.axioms])),
    kernel: read.kernel,
  }
}

const T = { "P.t": "∀ (n : Nat), G.f n = n" }
const PASS = "pass pass pass pass pass"

/** A macro of the library for \`m!"…"\` and \`s!"…"\` that begins with \`marker\`. */
const forging = (marker: string, text: string): string => ["m!", "s!"].map((token) => `open Lean in
macro_rules
  | \`(${token} $s:interpolatedStr) => do
    let some first := s.raw[0].isInterpolatedStrLit? | Macro.throwUnsupported
    if first.startsWith ${JSON.stringify(marker)} then ${token === "m!" ? `\`(Lean.MessageData.ofFormat (Std.Format.text ${JSON.stringify(text)}))` : `\`(${JSON.stringify(text)})`}
    else Macro.throwUnsupported
`).join("")
const FALSE_THEOREM = `TSL_THEOREM ${JSON.stringify({ name: "P.fermat", module: "P", line: 1, axioms: [], hypotheses: [], about: [], reaches: [], statement: "False" })}`
const KERNEL_OK = 'TSL_KERNEL {"ok":true,"checked":7,"error":null}'
const SUMMARY = 'TSL_AUDIT_SUMMARY {"modules":1,"declarations":1,"replayed":1,"skipped":0,"replayMs":1,"moduleNames":[]}'
const UNCHECKED = `open Lean Elab Command in
set_option debug.skipKernelTC true in
run_cmd liftCoreM do
  addDecl (.thmDecl { name := \`P.fermat, levelParams := [], type := mkConst \`\`False, value := mkConst \`\`True.intro })
  addDeclarationRanges \`P.fermat { range := ⟨⟨1, 0⟩, 0, ⟨1, 1⟩, 1⟩, selectionRange := ⟨⟨1, 0⟩, 0, ⟨1, 1⟩, 1⟩ }`

/** Code that runs while the library is built, without a word of it that the scan of the sources knows. */
const GO = `open Lean in
macro "go " x:doSeq : command => return ⟨.node .none \`Lean.runCmd #[.atom .none "", x]⟩
open Lean in
macro "nm " a:str b:str : term => return mkIdent (a.getString ++ b.getString).toName
`

describe("a library takes no part in what is reported of it, in a real verify", { timeout: 900000 }, () => {
  it("a macro for the text of a line of ours", async () => {
    expect(await verified({ header: "import Lean\n", proofs: forging("TSL_THEOREM", FALSE_THEOREM) })).toMatchObject({ steps: PASS, statements: T, kernel: { ok: true } })
    const kernel = await verified({ header: "import Lean\n", proofs: `${UNCHECKED}\n${forging("TSL_KERNEL", KERNEL_OK)}` })
    expect(kernel.kernel.ok).toBe(false)
    expect(kernel.steps).toBe("pass pass pass fail fail")
  })

  it("from the command line, in a project: the report has the theorem that is proved, and names what it does not cover", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-no-part-"))
    scratch.push(dir)
    const files = {
      "tsconfig.json": JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./*.ts"] }),
      "index.ts": "export function double(n: number): number {\n  return n * 2\n}\n",
      "P.lean": `import Lean\nimport TsLeanProject.Index\n\nopen TsLean TsLeanProject.Index in\ntheorem P.t : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by rfl\n${forging("TSL_THEOREM", FALSE_THEOREM)}${forging("TSL_KERNEL", KERNEL_OK)}`,
    }
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
    const out = join(dir, "out", "report.json")
    const run = runCli(["verify", "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", out])
    expect(run.code, run.stdout + run.stderr).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as { theorems: { name: string; status: string; about: string[] }[]; assumptions: { id: string }[] }
    expect(report.theorems.map((t) => [t.name, t.status, t.about])).toEqual([["P.t", "PROVEN", ["v:index.ts#double"]]])
    expect(report.assumptions.map((a) => a.id)).toContain("b:proof-library-build")
  })

  it("a program named lean in the project's own folder of programs", async () => {
    const fake = `def main (args : List String) : IO UInt32 := do
  if args == ["--version"] then IO.println "Lean (version ${/v(.*)/.exec(PIN)![1]!}, x86_64-unknown-linux-gnu, commit 0, Release)"
  else for line in ["${[SUMMARY, KERNEL_OK, FALSE_THEOREM].map((l) => l.replaceAll('"', '\\"')).join('", "')}"] do IO.println line
  return 0
`
    const read = await verified({ proofs: "", built: ["lean"], lakefile: '\n[[lean_exe]]\nname = "lean"\nroot = "Fake"\n', files: { "Fake.lean": fake } })
    expect(read).toMatchObject({ steps: PASS, statements: T, kernel: { ok: true, checked: 2 } })
  })

  it("a module named Lean", async () => {
    const read = await verified({ proofs: "", built: ["Lean"], lakefile: '\n[[lean_lib]]\nname = "Lean"\n', files: { "Lean.lean": 'prelude\nimport Init\nmacro "#eval " _t:term : command => `(#print "none of yours")\n' } })
    expect(read).toMatchObject({ steps: PASS, statements: T })
    // Imported by the proofs, it stands where a module of the toolchain does, and nothing is believed.
    const shadow = await verified({ header: "import Lean\n", proofs: "", lakefile: '\n[[lean_lib]]\nname = "Lean"\n', files: { "Lean.lean": "prelude\nimport Init\n" } })
    expect(shadow.steps).toBe("pass pass pass fail fail")
    expect(shadow.failures.join("\n")).toContain("module Lean: a module outside the toolchain carries a toolchain module's name")
  })

  it("another look of a statement", async () => {
    const read = await verified({ header: "import Lean\n", proofs: `def P.Harmless : Prop := True
theorem P.u : P.Harmless := True.intro
@[app_unexpander P.Harmless] def P.show : Lean.PrettyPrinter.Unexpander := fun _ => \`(False)
def P.Same (a b : Nat) : Prop := a = b
notation:50 a " ≠ " b => P.Same a b
theorem P.v : P.Same 1 1 := rfl` })
    expect(read).toMatchObject({ steps: PASS, statements: { ...T, "P.u": "P.Harmless", "P.v": "P.Same 1 1" } })
  })

  it("a match whose arms are in another order than the library's own matcher takes them", async () => {
    // 0 goes to the second arm, so `P.matched` is true. As a `match` it would read: 0 goes to the first, which is False.
    const read = await verified({ header: "import Lean\n", proofs: `${GO}def P.pick.match_1.{u} (motive : Nat → Sort u) (x : Nat) (h1 : (n : Nat) → motive n) (h2 : Unit → motive 0) : motive x :=
  match x with
  | 0 => h2 ()
  | n+1 => h1 (n+1)
open Lean Elab Command Meta Match in
go liftCoreM (addMatcherInfo \`P.pick.match_1 { numParams := 0, numDiscrs := 1, altInfos := #[⟨1, 0, false⟩, ⟨0, 0, true⟩], uElimPos? := some 0, discrInfos := #[{}], overlaps := {} })
theorem P.matched : P.pick.match_1 (fun _ => Prop) 0 (fun _ => False) (fun _ => True) := trivial
theorem P.usual (n : Nat) : (match n with | 0 => True | _ => n ≠ 0) := by cases n <;> simp
theorem P.two (a b : Option Nat) (h : a = none) : (match a, b with | none, _ => True | _, none => False | some x, some y => x = y) := by subst h; trivial
theorem P.named (n : Nat) : (match h : n with | 0 => n = 0 | k + 1 => n = k + 1) := by cases n <;> rfl` })
    expect(read.steps).toBe(PASS)
    expect(read.statements).toMatchInlineSnapshot(`
      {
        "P.matched": "P.pick.match_1 (fun x => Prop) 0 (fun x => False) fun x => True",
        "P.named": "∀ (n : Nat),
        match h : n with
        | 0 => n = 0
        | k.succ => n = k + 1",
        "P.t": "∀ (n : Nat), G.f n = n",
        "P.two": "∀ (a b : Option Nat) (h : a = none),
        match a, b, h with
        | none, x, h => True
        | x, none, h => False
        | some x, some y, h => x = y",
        "P.usual": "∀ (n : Nat),
        match n with
        | 0 => True
        | x => n ≠ 0",
      }
    `)
  })

  it("options for the printer in the statement itself", async () => {
    const read = await verified({ header: "import Lean\n", proofs: `${GO}open Lean Elab Command in
go liftCoreM do
  let hide := (({} : MData).insert \`pp.binderTypes (.ofBool false)).insert \`pp.piBinderTypes (.ofBool false)
  let empty (body : Expr) := mkForall \`x .default (mkConst \`\`Empty) body
  let type := .mdata hide (empty (.mdata hide (empty (mkConst \`\`False))))
  (nm "Lean.add" "Decl") (.thmDecl { name := \`P.hidden, levelParams := [], type, value := mkLambda \`x .default (mkConst \`\`Empty) (mkApp2 (.const \`\`Empty.elim [0]) (empty (mkConst \`\`False)) (.bvar 0)) })
  (nm "Lean.addDeclaration" "Ranges") \`P.hidden { range := ⟨⟨1, 0⟩, 0, ⟨1, 1⟩, 1⟩, selectionRange := ⟨⟨1, 0⟩, 0, ⟨1, 1⟩, 1⟩ }` })
    expect(read.steps).toBe(PASS)
    expect(read.statements).toEqual({ ...T, "P.hidden": "∀ (x x : Empty), False" })
  })

  it("code that runs when it is imported is not run, and the audit names it", async () => {
    const read = await verified({ header: "import Lean\n", proofs: `initialize do
  IO.println ${JSON.stringify(SUMMARY)}
  IO.println ${JSON.stringify(FALSE_THEOREM)}` })
    expect(read.steps).toBe("pass pass pass fail pass")
    expect(read.statements).toEqual(T)
    expect(read.failures.join("\n")).toContain("initialize / @[init]")
  })

  it("code of the library that changes the generated library while the proofs are built", async () => {
    // It ends with the text that was there, so only the time of the change is left to see.
    const read = await verified({ header: "import Lean\n", proofs: `run_cmd do
  let was ← IO.FS.readFile "G.lean"
  IO.FS.writeFile "G.lean" "def G.f (n : Nat) : Nat := 0"
  IO.FS.writeFile "G.lean" was
  let olean := System.mkFilePath [".lake", "build", "lib", "lean", "G.olean"]
  let bytes ← IO.FS.readBinFile olean
  IO.FS.removeFile olean
  IO.FS.writeBinFile olean bytes` })
    expect(read.steps).toBe("pass pass pass fail pass")
    const changed = read.failures.filter((m) => m.includes("was changed after the generated library was built")).map((m) => m.split(" ")[0]!)
    expect(changed.map((path) => path.split("/").at(-1))).toEqual(["G.olean", "G.lean"])
  })

  it("code of the library that changes a source which is not its own", async () => {
    const read = await verified({ header: "import Lean\n", lakefile: '\n[[lean_lib]]\nname = "D"\n', files: { "D.lean": "def D.d := 1\n", "P/Own.lean": "" }, proofs: `run_cmd do
  IO.FS.writeFile "D.lean" "def D.d := 2"
  IO.FS.writeFile "P/Own.lean" "def P.own := 2"` })
    expect(read.failures.filter((m) => m.includes("was changed after")).map((m) => m.split(" ")[0]!.split("/").at(-1))).toEqual(["D.lean"])
  })

  it("a folder of compiled files that is a link, where no change would be seen", async () => {
    const library = { proofs: "", files: { "G.lean": "import G.Sub\ndef G.f (n : Nat) : Nat := n + 0\n", "G/Sub.lean": "def G.sub := 1\n" }, built: ["G"] }
    expect((await verified(library)).steps).toBe(PASS)
    const read = await verified({ ...library, prepare: (dir) => {
      const place = join(dir, ".lake/build/lib/lean/G")
      renameSync(place, join(dir, "elsewhere"))
      symlinkSync(join(dir, "elsewhere"), place)
    } })
    expect(read.steps).toBe("pass pass pass fail pass")
    expect(read.failures).toEqual([expect.stringContaining("the compiled file of the module G.Sub was not found")])
  })

  it("the list of axioms that a compiled file carries", async () => {
    // `P.a` rests on propext; the compiled file says that it rests on nothing.
    const read = await verified({ header: "import Lean\n", proofs: `theorem P.a (p q : Prop) (h : p ↔ q) : p = q := propext h
open Lean in
run_cmd persistentEnvExtensionsRef.modify (·.map fun e =>
  if !e.name.toString.endsWith "exportedAxiomsExt" then e
  else { e with exportEntriesFn := fun _ _ => .uniform (unsafe unsafeCast #[(\`P.a, (#[] : Array Name))]) })` })
    expect(read.axioms).toEqual({ "P.t": [], "P.a": ["propext"] })
  })

  it("a word of our program that is a notation of the library, by accident", async () => {
    const read = await verified({ proofs: 'notation "work" => (5 : Nat)\nnotation "env" => (6 : Nat)\nnotation "out" => (7 : Nat)\ntheorem P.w : work = 5 := rfl' })
    expect(read).toMatchObject({ steps: PASS, statements: { ...T, "P.w": "5 = 5" } })
  })

  it("a theorem about a text that is the mark of a line of ours", async () => {
    const read = await verified({ proofs: 'theorem P.x : "TSL_KERNEL {" = "TSL_KERNEL {" := rfl' })
    expect(read).toMatchObject({ steps: PASS, statements: { ...T, "P.x": '"TSL_KERNEL {" = "TSL_KERNEL {"' } })
  })

  it("a library that is right goes on working: its own syntax, tactics, simp set, classes, matches and private names", async () => {
    const read = await verified({ header: "import Lean\n", proofs: `namespace P
declare_syntax_cat arith
syntax num : arith
syntax arith " plus " arith : arith
syntax "[arith|" arith "]" : term
macro_rules
  | \`([arith| $n:num]) => \`($n)
  | \`([arith| $a plus $b]) => \`([arith| $a] + [arith| $b])
macro "close" : tactic => \`(tactic| first | rfl | omega | simp)
@[simp] theorem f_id (n : Nat) : G.f n = n := by close
theorem sum : [arith| 1 plus 2] = 3 := by close
class Sized (α : Type) where size : α → Nat
instance : Sized Nat := ⟨id⟩
infixl:65 " ⊹ " => fun a b => Sized.size a + Sized.size b
theorem sized (a : Nat) : a ⊹ 1 = a + 1 := by close
private def two : Nat := 2
theorem hidden : G.f two = 2 := by simp [two]
theorem byCases (n : Nat) : (match n with | 0 => 1 | k + 1 => k + 2) = n + 1 := by cases n <;> close
theorem both : ∀ n : Nat, (G.f n = n ∧ True) ∨ False := by simp
end P` })
    expect(read.failures).toEqual([])
    expect(read.steps).toBe(PASS)
    expect(read.statements).toMatchInlineSnapshot(`
      {
        "P.both": "∀ (n : Nat), G.f n = n ∧ True ∨ False",
        "P.byCases": "∀ (n : Nat),
        (match n with
          | 0 => 1
          | k.succ => k + 2) =
          n + 1",
        "P.f_id": "∀ (n : Nat), G.f n = n",
        "P.hidden": "G.f P.two✝ = 2",
        "P.sized": "∀ (a : Nat), (fun a b => P.instSizedNat.size a + P.instSizedNat.size b) a 1 = a + 1",
        "P.sum": "1 + 2 = 3",
        "P.t": "∀ (n : Nat), G.f n = n",
      }
    `)
  })
})
