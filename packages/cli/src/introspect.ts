/** The Lean side of `ts-lean verify` (T-P2-10): one metaprogram, run with
 * `lake env lean` against the BUILT libraries, that reads the elaborated
 * environment instead of guessing from source text.
 *
 * - `TSL_THEOREM`: every user-written theorem of the proof library (auto-
 *   generated ones — `brecOn`, equation lemmas — have no declaration range
 *   and are skipped), with the axioms the kernel says it depends on
 *   (`collectAxioms`, what `#print axioms` prints), its hypotheses (each
 *   Prop binder, classified: EXTERNAL when its type, with the proof
 *   library's own definitions unfolded, constrains an opaque external of
 *   `TsLeanCorpus.External`; otherwise a PREMISE of the statement), the
 *   corpus constants its statement is about (through the proof library's
 *   definitions, transitively), its location, and its statement.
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

def proofPrefix : Name := ${lit(proofLib)}.toName
def corpusPrefix : Name := \`TsLeanCorpus
def externalPrefix : Name := \`TsLeanCorpus.External
def libPrefix : Name := \`TsLean
def modelFault : Name := \`TsLean.JsFault.model

def sortNames (xs : Array Name) : Array Name := xs.qsort (·.toString < ·.toString)

/-- Corpus constants reached from \`roots\`, unfolding the proof library's own
definitions (never theorems) transitively. -/
partial def aboutConsts (env : Environment) (roots : Array Name) : Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut out : NameSet := {}
  let mut work := roots.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      if corpusPrefix.isPrefixOf n then
        out := out.insert n
      else if proofPrefix.isPrefixOf n then
        if let some (.defnInfo d) := env.find? n then
          work := d.value.getUsedConstants.toList ++ d.type.getUsedConstants.toList ++ work
  return sortNames out.toList.toArray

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

def run : CommandElabM Unit := do
  let env ← getEnv
  let mut names : Array Name := #[]
  for (n, ci) in env.constants.toList do
    if proofPrefix.isPrefixOf n && !n.isInternalDetail then
      if let .thmInfo _ := ci then names := names.push n
  let mut hypDefs : NameSet := {}
  for n in sortNames names do
    let some ci := env.find? n | continue
    let some ranges ← findDeclarationRanges? n | continue
    let axioms ← collectAxioms n
    let mod := match env.getModuleIdxFor? n with
      | some i => (env.header.moduleNames[i.toNat]!).toString
      | none => ""
    let hyps ← liftTermElabM <| forallTelescope ci.type fun xs _ => do
      let mut acc : Array (Json × Option Name) := #[]
      for x in xs do
        let t ← inferType x
        if ← isProp t then
          let externals := (aboutConsts env t.getUsedConstants).filter (externalPrefix.isPrefixOf ·)
          let head := match t.getAppFn.constName? with
            | some h => if proofPrefix.isPrefixOf h then some h else none
            | none => none
          let kind := if externals.isEmpty then "premise" else "external"
          let pp := toString (← ppExpr t)
          acc := acc.push (Json.mkObj [
            ("binder", Json.str (← x.fvarId!.getUserName).eraseMacroScopes.toString),
            ("kind", Json.str kind),
            ("constant", match head with | some h => Json.str h.toString | none => Json.null),
            ("externals", strs externals),
            ("type", Json.str pp)], if externals.isEmpty then none else head)
      return acc
    for (_, h) in hyps do
      if let some h := h then hypDefs := hypDefs.insert h
    let stmt := toString (← liftTermElabM <| ppExpr ci.type)
    let j := Json.mkObj [
      ("name", Json.str n.toString), ("module", Json.str mod), ("line", toJson ranges.range.pos.line),
      ("axioms", Json.arr (((axioms.map toString).qsort (· < ·)).map Json.str)),
      ("hypotheses", Json.arr (hyps.map (·.1))),
      ("about", strs (aboutConsts env ci.type.getUsedConstants)),
      ("statement", Json.str stmt)]
    logInfo m!"TSL_THEOREM {j.compress}"
  for h in sortNames hypDefs.toList.toArray do
    let line ← match ← findDeclarationRanges? h with
      | some r => pure r.range.pos.line
      | none => pure 0
    let mod := match env.getModuleIdxFor? h with
      | some i => (env.header.moduleNames[i.toNat]!).toString
      | none => ""
    let externals := match env.find? h with
      | some (.defnInfo d) => (aboutConsts env (d.value.getUsedConstants ++ d.type.getUsedConstants)).filter (externalPrefix.isPrefixOf ·)
      | _ => #[]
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

export interface Introspection {
  readonly theorems: readonly IntrospectedTheorem[]
  readonly decls: readonly IntrospectedDecl[]
  readonly hypotheses: readonly IntrospectedHypDef[]
}

/** Parse the metaprogram's `TSL_*` info lines (one JSON object each). */
export function parseIntrospection(output: string): Introspection {
  const theorems: IntrospectedTheorem[] = []
  const decls: IntrospectedDecl[] = []
  const hypotheses: IntrospectedHypDef[] = []
  for (const line of output.split(/\r?\n/)) {
    for (const [marker, into] of [["TSL_THEOREM ", theorems], ["TSL_DECL ", decls], ["TSL_HYP ", hypotheses]] as const) {
      const at = line.indexOf(marker)
      if (at >= 0) (into as unknown[]).push(JSON.parse(line.slice(at + marker.length)))
    }
  }
  return { theorems, decls, hypotheses }
}
