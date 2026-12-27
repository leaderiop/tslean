/** The Lean side of `ts-lean verify` (T-P2-10): one metaprogram, run with
 * `lake env lean` against the BUILT libraries, that reads the elaborated
 * environment instead of guessing from source text.
 *
 * - `TSL_KERNEL`: every listed theorem and everything it depends on outside
 *   the Lean toolchain (the proof library, `TsLean`, the corpus) is REPLAYED
 *   through the kernel (`Lean.Kernel.Environment.replay`) into an environment
 *   holding only the toolchain's modules. A declaration added without kernel
 *   checking (`set_option debug.skipKernelTC true`, a raw `addDecl` in a
 *   `run_cmd`) is in the built environment with no axiom to show for it;
 *   only the replay catches it.
 * - `TSL_THEOREM`: every user-written theorem declared in the proof library's
 *   modules (auto-generated ones — `brecOn`, equation lemmas — have no
 *   declaration range and are skipped), with the axioms the kernel says it
 *   depends on (`collectAxioms`, what `#print axioms` prints), its hypotheses
 *   (each Prop binder, classified: EXTERNAL when it constrains an opaque
 *   constant — it reaches one through the proof library's own declarations,
 *   or it is closed (mentions none of the statement's inputs) and a corpus
 *   declaration it names reaches one; otherwise a PREMISE of the statement),
 *   the corpus constants its statement is about, its location, and its
 *   statement. "The proof library's own declarations" are found by MODULE,
 *   not by name, so private and non-namespaced ones count, and they are
 *   followed through definitions, inductive types, structures and classes
 *   (their constructors), never theorems.
 * - `TSL_DECL`: per corpus Lean declaration named by the source maps: does it
 *   exist in the built environment, the corpus declarations its definition
 *   reaches (the dependency closure through the generated root, `TsLeanCorpus`
 *   for the corpus, and `TsLean`), and
 *   whether a model fault (`TsLean.JsFault.model`) or an opaque constant is
 *   reachable (a syntactic over-approximation: "none" means no path exists).
 * - `TSL_HYP`: where each external-hypothesis definition is declared. */

import { KERNEL_AUDIT_LEAN } from "./kernel-audit.ts"
import type { LeanToolchain } from "./toolchain.ts"

const lit = (s: string): string => JSON.stringify(s)

/** The metaprogram for a proof library (`null`: none, so no theorem is
 * listed and the kernel replay has nothing to check) over the translated
 * declarations `corpusNames`, all under the root namespace `root` (the
 * generated library's name: `TsLeanCorpus` for the corpus, T-P2-43).
 * `imports` are the modules read: the whole library, or those of it that were
 * built (T-P6-317). */
export function introspectionProgram(proofLib: string | null, corpusNames: readonly string[], root = "TsLeanCorpus", imports: readonly string[] = [root]): string {
  return `${[...(proofLib === null ? [] : [proofLib]), ...imports].map((m) => `import ${m}`).join("\n")}
import Lean
${KERNEL_AUDIT_LEAN}
open Lean Meta Elab Command

namespace TslVerifyIntrospect
open TslKernelAudit (sortNames moduleOf)

def proofLib? : Option Name := ${proofLib === null ? "none" : `some ${lit(proofLib)}.toName`}
def corpusPrefix : Name := ${lit(root)}.toName
def libPrefix : Name := \`TsLean
def modelFault : Name := \`TsLean.JsFault.model

/-- Declared in a module of the proof library (private declarations and
declarations outside the library's namespace included); nothing without one. -/
def inProofLib (env : Environment) (n : Name) : Bool :=
  match proofLib?, moduleOf env n with
  | some lib, some m => lib.isPrefixOf m
  | _, _ => false

/-- Corpus constants and opaque constants (outside the toolchain) reached from
\`roots\`, following the proof library's own definitions, inductive types and
constructors (never theorems) transitively. -/
partial def reach (env : Environment) (untrusted : Name → Bool) (roots : Array Name) : Array Name × Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut corpus : NameSet := {}
  let mut opaques : NameSet := {}
  let mut work := roots.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      let ci? := env.find? n
      match ci? with
      | some (.opaqueInfo _) | some (.axiomInfo _) => if untrusted n then opaques := opaques.insert n
      | _ => pure ()
      -- A corpus constant is one the generated library declares: a proof
      -- library's own constant named under the root (\`<Root>.M.f.fake\`) is
      -- followed like any of its definitions, never taken for \`f\`.
      if corpusPrefix.isPrefixOf n && !inProofLib env n then
        corpus := corpus.insert n
        continue
      if !inProofLib env n then continue
      match ci? with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ d.type.getUsedConstants.toList ++ work
      | some (.inductInfo i) => work := i.ctors ++ i.type.getUsedConstants.toList ++ work
      | some (.ctorInfo c) => work := c.type.getUsedConstants.toList ++ work
      | some (.opaqueInfo o) => work := o.type.getUsedConstants.toList ++ work
      | _ => pure ()
  return (sortNames corpus.toList.toArray, sortNames opaques.toList.toArray)

/-- A match auxiliary Lean shares between declarations: a matcher
(\`<decl>.match_N\`) or the sparse \`casesOn\` a matcher's body uses
(\`<decl>._sparseCasesOn_N\`). Lean caches both by shape and reuses them, so
the declaration whose name they carry (the first that needed one) is not a
dependency of another that reuses it (T-P2-157). \`closure\` follows them and
does not record them: a matcher's motive and alternatives are arguments at the
use site, so the caller's own value still names every corpus constant they
use, and what the auxiliary's body reaches (the matched type's \`casesOn\`)
is still recorded. -/
def sharedAux (env : Environment) (n : Name) : Bool :=
  isMatcherCore env n || isSparseCasesOn env n

/-- The dependency closure of a corpus declaration through the corpus and the
library: corpus declarations reached (a \`sharedAux\` is followed, not
listed), whether \`JsFault.model\` is reached, and the opaque constants reached. -/
partial def closure (env : Environment) (root : Name) : Array Name × Bool × Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut deps : NameSet := {}
  let mut opaques : NameSet := {}
  let mut fault := false
  let mut work := [root]
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      if n == modelFault then fault := true
      if !(corpusPrefix.isPrefixOf n || libPrefix.isPrefixOf n) then continue
      if corpusPrefix.isPrefixOf n && n != root && !sharedAux env n then deps := deps.insert n
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ d.type.getUsedConstants.toList ++ work
      | some (.opaqueInfo _) => opaques := opaques.insert n
      | some (.axiomInfo _) => opaques := opaques.insert n
      | some (.inductInfo i) => work := i.ctors ++ work
      | some (.ctorInfo c) => work := c.type.getUsedConstants.toList ++ work
      | _ => pure ()
  return (sortNames deps.toList.toArray, fault, sortNames opaques.toList.toArray)

def strs (xs : Array Name) : Json := Json.arr (xs.map (Json.str ·.toString))

def dedup (xs : Array Name) : Array Name := sortNames (xs.foldl (·.insert ·) ({} : NameSet)).toList.toArray

def run : CommandElabM Unit := do
  let env ← getEnv
  let trusted ← TslKernelAudit.toolchainModules env
  -- Constants outside the toolchain as their own modules declare them (a
  -- re-declaration of a toolchain constant, and a constant under the replay's
  -- reserved copy prefix, are refused below: kernel-audit.ts).
  let out := TslKernelAudit.outsideDecls env trusted
  let untrusted (n : Name) : Bool := out.contains n
  let mut names : Array Name := #[]
  for (n, ci) in env.constants.toList do
    if inProofLib env n && !n.isInternalDetail then
      if let .thmInfo _ := ci then
        if (← findDeclarationRanges? n).isSome then names := names.push n
  names := sortNames names
  -- Kernel replay of the theorems and of everything they depend on outside
  -- the toolchain, into an environment holding only the toolchain (the one
  -- implementation shared with check-lean-axioms: kernel-audit.ts).
  let consts := TslKernelAudit.closureOutside out names.toList
  let shadowed ← TslKernelAudit.shadowedModules env trusted
  let err? ← if !shadowed.isEmpty then
      pure (some s!"modules outside the toolchain carry toolchain module names: {shadowed}")
    else if !out.redeclared.isEmpty || !out.reserved.isEmpty then
      pure (some (String.intercalate "; " (out.redeclared.toList.map TslKernelAudit.redeclaredMessage ++
        out.reserved.toList.map TslKernelAudit.reservedMessage)))
    else TslKernelAudit.replay trusted consts
  let kernel := match err? with
    | none => Json.mkObj [("ok", Json.bool true), ("checked", toJson consts.size), ("error", Json.null)]
    | some err => Json.mkObj [("ok", Json.bool false), ("checked", toJson consts.size), ("error", Json.str (String.ofList (err.toList.take 2000)))]
  logInfo m!"TSL_KERNEL {kernel.compress}"
  let mut hypDefs : NameSet := {}
  for n in names do
    let some ci := env.find? n | continue
    let some ranges ← findDeclarationRanges? n | continue
    let axioms ← collectAxioms n
    let mod := (moduleOf env n).map (·.toString) |>.getD ""
    let hyps ← liftTermElabM <| forallTelescope ci.type fun xs _ => do
      let mut acc : Array (Json × Option Name) := #[]
      let mut inputs : Array FVarId := #[]
      for x in xs do
        let t ← inferType x
        if ← isProp t then
          let (corpusHit, direct) := reach env untrusted t.getUsedConstants
          let closed := !t.hasAnyFVar (fun fv => inputs.contains fv)
          let viaCorpus := if closed then corpusHit.foldl (fun acc c => acc ++ (closure env c).2.2) #[] else #[]
          let externals := dedup (direct ++ viaCorpus)
          let head := match t.getAppFn.constName? with
            | some h => if inProofLib env h then some h else none
            | none => none
          let kind := if externals.isEmpty then "premise" else "external"
          let pp := toString (← ppExpr t)
          acc := acc.push (Json.mkObj [
            ("binder", Json.str (← x.fvarId!.getUserName).eraseMacroScopes.toString),
            ("kind", Json.str kind),
            ("constant", match head with | some h => Json.str h.toString | none => Json.null),
            ("externals", strs externals),
            ("type", Json.str pp)], if externals.isEmpty then none else head)
        else if !(← isType x) then
          inputs := inputs.push x.fvarId!
      return acc
    for (_, h) in hyps do
      if let some h := h then hypDefs := hypDefs.insert h
    let stmt := toString (← liftTermElabM <| ppExpr ci.type)
    let j := Json.mkObj [
      ("name", Json.str n.toString), ("module", Json.str mod), ("line", toJson ranges.range.pos.line),
      ("axioms", Json.arr (((axioms.map toString).qsort (· < ·)).map Json.str)),
      ("hypotheses", Json.arr (hyps.map (·.1))),
      ("about", strs (reach env untrusted ci.type.getUsedConstants).1),
      ("statement", Json.str stmt)]
    logInfo m!"TSL_THEOREM {j.compress}"
  for h in sortNames hypDefs.toList.toArray do
    let line ← match ← findDeclarationRanges? h with
      | some r => pure r.range.pos.line
      | none => pure 0
    let mod := (moduleOf env h).map (·.toString) |>.getD ""
    let externals := (reach env untrusted #[h]).2
    logInfo m!"TSL_HYP {(Json.mkObj [("constant", Json.str h.toString), ("module", Json.str mod), ("line", toJson line), ("externals", strs externals)]).compress}"
  let corpusNames : Array String := #[${corpusNames.map(lit).join(", ")}]
  for s in corpusNames do
    let n := s.toName
    if !env.contains n then
      logInfo m!"TSL_DECL {(Json.mkObj [("lean", Json.str s), ("present", Json.bool false)]).compress}"
      continue
    let (deps, fault, opaques) := closure env n
    logInfo m!"TSL_DECL {(Json.mkObj [("lean", Json.str s), ("present", Json.bool true), ("deps", strs deps), ("fault", Json.bool fault), ("opaques", strs opaques)]).compress}"

elab "#tsl_verify_introspect" : command => run

end TslVerifyIntrospect

#tsl_verify_introspect
`
}

export interface IntrospectedHypothesis {
  readonly binder: string
  readonly kind: "premise" | "external"
  readonly constant: string | null
  readonly externals: readonly string[]
  readonly type: string
}

export interface IntrospectedTheorem {
  readonly name: string
  readonly module: string
  readonly line: number
  readonly axioms: readonly string[]
  readonly hypotheses: readonly IntrospectedHypothesis[]
  readonly about: readonly string[]
  readonly statement: string
}

export interface IntrospectedDecl {
  readonly lean: string
  readonly present: boolean
  readonly deps?: readonly string[]
  readonly fault?: boolean
  readonly opaques?: readonly string[]
}

export interface IntrospectedHypDef {
  readonly constant: string
  readonly module: string
  readonly line: number
  readonly externals: readonly string[]
}

/** The kernel replay of the theorems' dependency closure (`ok` false, with
 * the kernel's error, when a declaration was rejected or the replay did not
 * report: then no theorem is kernel-checked). */
export interface IntrospectedKernel {
  readonly ok: boolean
  readonly checked: number
  readonly error: string | null
}

export interface Introspection {
  readonly kernel: IntrospectedKernel
  readonly theorems: readonly IntrospectedTheorem[]
  readonly decls: readonly IntrospectedDecl[]
  readonly hypotheses: readonly IntrospectedHypDef[]
}

/** Parse the metaprogram's `TSL_*` info lines (one JSON object each). */
export function parseIntrospection(output: string): Introspection {
  const theorems: IntrospectedTheorem[] = []
  const decls: IntrospectedDecl[] = []
  const hypotheses: IntrospectedHypDef[] = []
  const kernels: IntrospectedKernel[] = []
  for (const line of output.split(/\r?\n/)) {
    for (const [marker, into] of [["TSL_THEOREM ", theorems], ["TSL_DECL ", decls], ["TSL_HYP ", hypotheses], ["TSL_KERNEL ", kernels]] as const) {
      const at = line.indexOf(marker)
      if (at >= 0) (into as unknown[]).push(JSON.parse(line.slice(at + marker.length)))
    }
  }
  // Exactly one replay result, or none is claimed.
  const kernel: IntrospectedKernel = kernels.length === 1 ? kernels[0]! : { ok: false, checked: 0, error: `expected one kernel replay result, got ${kernels.length}` }
  return { kernel, theorems, decls, hypotheses }
}

/** The introspection did not run to completion: the last lines of what Lean printed. */
export interface IntrospectionFailure {
  readonly failure: string
}

export interface IntrospectionRequest {
  /** The proof library (`null`: none). */
  readonly proofs: string | null
  /** The Lean names of the translated declarations. */
  readonly corpusNames: readonly string[]
  /** The generated library's root namespace. */
  readonly root: string
  /** The modules of the generated library to read (default: all of it, through its root module). */
  readonly imports?: readonly string[]
}

/** Run the introspection metaprogram against the BUILT libraries of
 * `workspace` (`{ name: "introspection", file: "Introspect.lean" }`). The
 * markers are `logInfo` output, so they arrive as diagnostics messages (and,
 * when Lean prints an info message with no header, as lines): both streams
 * are read. A failing run is `{ failure }` (the last five output lines). */
export function introspect(tc: LeanToolchain, workspace: string, request: IntrospectionRequest): Introspection | IntrospectionFailure {
  const run = tc.elaborate(workspace, { name: "introspection", file: "Introspect.lean", text: introspectionProgram(request.proofs, request.corpusNames, request.root, request.imports) })
  const text = [...run.diagnostics.map((d) => d.message), ...run.lines].join("\n")
  if (run.exit === 0) return parseIntrospection(text)
  return { failure: text.trim().split("\n").slice(-5).join(" | ") }
}
