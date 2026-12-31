import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { introspect, withCompiledJudge } from "../src/lean/judge.ts"
import type { IntrospectedDecl, Introspection } from "../src/lean/judge.ts"

/* T-P2-157: the `ts-lean verify` dependency closure (`closure` in
 * `packages/cli/src/lean/introspect.ts`) follows a Lean match auxiliary (the
 * matcher `<decl>.match_N`, and the sparse `casesOn` `<decl>._sparseCasesOn_N`
 * its body uses) but never records it as a dependency. Lean generates one per
 * match shape and reuses it: `g` below uses `Mc.f.match_1`, and
 * `verify.ts` maps a `<decl>.<suffix>` name to `<decl>`, so recording the
 * matcher made `g` depend on `f` (T-P0-76's `lengthOf` -> `containsValue`).
 * Real Lean, against a throwaway Lake package built once: the root namespace
 * `Mc` plays the generated corpus root. */

const REPO = resolve(import.meta.dirname, "../../..")
const TOOLCHAIN = await withCompiledJudge(processToolchain(resolveLake()), REPO)

const SOURCE = [
  "namespace Mc",
  "inductive V where",
  "  | arr (xs : List Nat)",
  "  | num (n : Nat)",
  "  | str (s : String)",
  "def f (v : V) : Nat := match v with",
  "  | .arr xs => xs.length",
  "  | _ => 0",
  // The same match shape: Lean reuses `Mc.f.match_1`.
  "def g (v : V) : Nat := match v with",
  "  | .arr xs => xs.sum",
  "  | _ => 1",
  // A real call: `f` is a dependency of `h`.
  "def h (v : V) : Nat := f v + 1",
  // A real call inside an alternative of the shared matcher: the alternative is
  // an argument at the use site, so `f` stays a dependency of `k`.
  "def k (v : V) : Nat := match v with",
  "  | .arr _ => f v",
  "  | _ => 2",
  // Types as the generated library has them (T-P6-458), and what is no name of a shape.
  "structure Shapes.Shape_n where",
  "  n : Nat",
  "structure Shapes.Shape_f (ε : Type) where",
  "  run : Nat → Except ε Nat",
  "abbrev Record_A := Mc.Shapes.Shape_n",
  "abbrev Record_F (ε : Type) := Mc.Shapes.Shape_f ε",
  "abbrev Many := List Mc.Shapes.Shape_n",
  "abbrev Own := Mc.V",
  "def one : Mc.Record_A := ⟨1⟩",
  "end Mc",
].join("\n")

/** The type of `Shapes.lean` that each is a name of. */
const SHAPES = [["Mc.Record_A", "Mc.Shapes.Shape_n"], ["Mc.Record_F", "Mc.Shapes.Shape_f"], ["Mc.Many", undefined], ["Mc.Own", undefined], ["Mc.one", undefined]] as const

const scratch: string[] = []
let result: Introspection
let usesShared: string

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-matcher-deps-"))
  scratch.push(dir)
  writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  writeFileSync(join(dir, "lakefile.toml"), 'name = "tslmatcher"\n\n[[lean_lib]]\nname = "Mc"\n')
  writeFileSync(join(dir, "Mc.lean"), `${SOURCE}\n`)
  const built = TOOLCHAIN.build(dir, ["Mc"])
  expect(built.exit, [...built.diagnostics.map((d) => d.message), ...built.lines].join("\n")).toBe(0)
  const run = introspect(TOOLCHAIN, dir, { proofs: null, corpusNames: ["Mc.f", "Mc.g", "Mc.h", "Mc.k", ...SHAPES.map(([name]) => name)], root: "Mc" })
  if ("failure" in run) throw new Error(run.failure)
  result = run
  // The premise of the test: `g` and `k` really reuse `f`'s matcher.
  const probe = TOOLCHAIN.elaborate(dir, {
    name: "probe",
    file: "Probe.lean",
    text: [
      "import Mc",
      "import Lean.Elab.Command",
      "open Lean Meta",
      "run_meta do",
      "  let env ← getEnv",
      "  for n in [`Mc.g, `Mc.k] do",
      "    let some (.defnInfo d) := env.find? n | throwError \"no {n}\"",
      "    logInfo m!\"TSL_PROBE {n} {d.value.getUsedConstants.contains `Mc.f.match_1} {isMatcherCore env `Mc.f.match_1}\"",
      "  let some (.defnInfo m) := env.find? `Mc.f.match_1 | throwError \"no matcher\"",
      "  logInfo m!\"TSL_PROBE matcher {m.value.getUsedConstants.contains `Mc.f._sparseCasesOn_1} {isSparseCasesOn env `Mc.f._sparseCasesOn_1}\"",
    ].join("\n"),
  })
  usesShared = [...probe.diagnostics.map((d) => d.message), ...probe.lines].filter((l) => l.includes("TSL_PROBE")).join("\n")
}, 600_000)

afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const decl = (lean: string): IntrospectedDecl => {
  const d = result.decls.find((x) => x.lean === lean)
  if (d === undefined) throw new Error(`no TSL_DECL for ${lean}`)
  return d
}

describe("verify dependency closure: a shared Lean matcher is not a dependency (T-P2-157)", () => {
  it("the fixture's premise holds: g and k use the matcher Lean generated for f", () => {
    expect(usesShared).toContain("TSL_PROBE Mc.g true true")
    expect(usesShared).toContain("TSL_PROBE Mc.k true true")
    // The matcher's body uses a sparse `casesOn` that also carries `f`'s name.
    expect(usesShared).toContain("TSL_PROBE matcher true true")
  })

  it("neither declaration sharing the matcher lists the other, nor any match auxiliary", () => {
    for (const name of ["Mc.f", "Mc.g"]) {
      const d = decl(name)
      expect(d.present).toBe(true)
      expect(d.deps).not.toContain("Mc.f.match_1")
      expect(d.deps).not.toContain("Mc.f._sparseCasesOn_1")
      expect((d.deps ?? []).filter((x) => x === "Mc.f" || x === "Mc.g" || x.startsWith("Mc.f.") || x.startsWith("Mc.g."))).toEqual([])
    }
  })

  it("the matcher is followed: what it reaches in the corpus stays a dependency", () => {
    // `Mc.V.casesOn` is reached only through the matcher and its sparse `casesOn`.
    expect(decl("Mc.g").deps).toContain("Mc.V.casesOn")
    expect(decl("Mc.f").deps).toContain("Mc.V.casesOn")
  })

  it("a real dependency is kept: a direct call, and a call in an alternative of the shared matcher", () => {
    expect(decl("Mc.h").deps).toContain("Mc.f")
    expect(decl("Mc.k").deps).toContain("Mc.f")
    expect(decl("Mc.k").deps).not.toContain("Mc.f.match_1")
  })
})

describe("which declaration of `Shapes.lean` a type is a name of (T-P6-458)", () => {
  it.each(SHAPES)("%s: %s", (name, shape) => {
    expect(decl(name).shape).toBe(shape)
  })
})
