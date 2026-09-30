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
 *   reaches (the dependency closure through `TsLeanCorpus`/`TsLean`), and
 *   whether a model fault (`TsLean.JsFault.model`) or an opaque constant is
 *   reachable (a syntactic over-approximation: "none" means no path exists).
 * - `TSL_HYP`: where each external-hypothesis definition is declared. */

const lit = (s: string): string => JSON.stringify(s)

export function introspectionProgram(proofLib: string, corpusNames: readonly string[]): string {
  return `import ${proofLib}
import TsLeanCorpus
import Lean

open Lean Meta Elab Command

namespace TslVerifyIntrospect

def proofLib : Name := ${lit(proofLib)}.toName
def corpusPrefix : Name := \`TsLeanCorpus
def libPrefix : Name := \`TsLean
def modelFault : Name := \`TsLean.JsFault.model

def sortNames (xs : Array Name) : Array Name := xs.qsort (·.toString < ·.toString)

def moduleOf (env : Environment) (n : Name) : Option Name :=
  (env.getModuleIdxFor? n).map fun i => env.header.moduleNames[i.toNat]!

/-- Declared in a module of the proof library (private declarations and
declarations outside the library's namespace included). -/
def inProofLib (env : Environment) (n : Name) : Bool :=
  match moduleOf env n with
  | some m => proofLib.isPrefixOf m
  | none => false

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
      if corpusPrefix.isPrefixOf n then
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

/-- The dependency closure of a corpus declaration through the corpus and the
library: corpus declarations reached, whether \`JsFault.model\` is reached,
and the opaque constants reached. -/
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
      if corpusPrefix.isPrefixOf n && n != root then deps := deps.insert n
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

/-- The modules of the Lean toolchain (their \`.olean\` is under the running
\`lean\`'s \`lib/lean\`): trusted, never replayed. -/
def toolchainModules (env : Environment) : IO NameSet := do
  let sysroot := (← IO.appDir).parent.getD "."
  let libDir ← IO.FS.realPath (sysroot / "lib" / "lean")
  let pre := libDir.toString ++ System.FilePath.pathSeparator.toString
  let mut out : NameSet := {}
  for m in env.header.moduleNames do
    let path ← IO.FS.realPath (← findOLean m)
    if path.toString.startsWith pre then out := out.insert m
  return out

def run : CommandElabM Unit := do
  let env ← getEnv
  let trusted ← toolchainModules env
  let untrusted (n : Name) : Bool := match moduleOf env n with
    | some m => !trusted.contains m
    | none => false
  let mut names : Array Name := #[]
  for (n, ci) in env.constants.toList do
    if inProofLib env n && !n.isInternalDetail then
      if let .thmInfo _ := ci then
        if (← findDeclarationRanges? n).isSome then names := names.push n
  names := sortNames names
  -- Kernel replay of the theorems and of everything they depend on outside
  -- the toolchain, into an environment holding only the toolchain.
  let mut consts : Std.HashMap Name ConstantInfo := {}
  let mut seen : NameSet := {}
  let mut work := names.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      if !untrusted n then continue
      let some ci := env.find? n | continue
      consts := consts.insert n ci
      let mut more := ci.getUsedConstantsAsSet.toList
      match ci with
      | .inductInfo i => more := i.all ++ i.ctors ++ more
      | .ctorInfo c => more := c.induct :: more
      | .recInfo r => more := r.all ++ more
      | _ => pure ()
      work := more ++ work
  let base ← importModules (trusted.toList.toArray.qsort (·.toString < ·.toString) |>.map ({ module := · })) {} (loadExts := false)
  let kernel ← match ← (base.toKernelEnv.replay consts).toBaseIO with
    | .ok _ => pure (Json.mkObj [("ok", Json.bool true), ("checked", toJson consts.size), ("error", Json.null)])
    | .error err => pure (Json.mkObj [("ok", Json.bool false), ("checked", toJson consts.size), ("error", Json.str (toString ((toString err).take 2000)))])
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
