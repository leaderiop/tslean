/** The Lean side of `ts-lean verify` (T-P2-10): one metaprogram, run with
 * `LeanToolchain.inspect` against the BUILT libraries, which it loads as data
 * (`inspect.ts`), that reads the elaborated environment instead of guessing from source text.
 *
 * - `TSL_KERNEL`: every listed theorem and everything it depends on outside
 *   the Lean toolchain (the proof library, `TsLean`, the corpus) is REPLAYED
 *   through the kernel (`Lean.Kernel.Environment.replay`) into an environment
 *   holding only the toolchain's modules. A declaration added without kernel
 *   checking (`set_option debug.skipKernelTC true`, a raw `addDecl` in a
 *   `run_cmd`) is in the built environment with no axiom to show for it;
 *   only the replay catches it. After a clean audit in the same run
 *   (`verdict.ts`) they have been replayed already.
 * - `TSL_THEOREM`: every user-written theorem declared in the proof library's
 *   modules (auto-generated ones — `brecOn`, equation lemmas — have no
 *   declaration range and are skipped), with the axioms the kernel says it
 *   depends on (`collectAxioms`, what `#print axioms` prints), its hypotheses
 *   (each Prop binder, classified: EXTERNAL when it reaches an opaque
 *   constant through any declaration outside the toolchain, otherwise a
 *   PREMISE of the statement; and, as external ones, the assumptions on an
 *   opaque constant that the statement holds elsewhere: `assumptions`,
 *   T-P6-454), every opaque constant the statement reaches, the corpus
 *   constants its statement is about, its location, and its statement.
 *   "The proof library's own declarations" are found by MODULE,
 *   not by name, so private and non-namespaced ones count, and they are
 *   followed through definitions, inductive types, structures and classes
 *   (their constructors), never theorems.
 * - `TSL_DECL`: per corpus Lean declaration named by the source maps: does it
 *   exist in the built environment, the corpus declarations its definition
 *   reaches (the dependency closure through the generated root, `TsLeanCorpus`
 *   for the corpus, and `TsLean`), the opaque constants it reaches, and where
 *   the model may stop in it (EL-COMP-013 §2.2, T-P6-429): the reasons its
 *   definition can give, which of the operations it uses gives which, and
 *   where it is given a function: by a parameter, or later through its result
 *   (a syntactic over-approximation: nothing means no path exists); of a type
 *   the declaration in `Shapes.lean` that it is a name of (T-P6-458).
 * - `TSL_HYP`: where each external-hypothesis definition is declared. */

import { ANSWERS_LEAN } from "./answers.ts"
import { JUDGE } from "./judge-library.ts"
import { parseAudits } from "./kernel-audit.ts"
import type { AuditFinding } from "./kernel-audit.ts"
import { SHOWN_LEAN } from "./shown.ts"
import { visible } from "./visible.ts"
import type { LeanToolchain } from "./toolchain.ts"

const lit = (s: string): string => JSON.stringify(s)

/** Any text as a string of Lean, which has other escapes than JSON and no lone surrogate. */
const anyText = (s: string): string => `"${s.replace(/\p{Surrogate}/gu, "\ufffd").replace(/["\\\p{Cc}]/gu, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)}"`

/** The metaprogram for a proof library (`null`: none, so no theorem is
 * listed and the kernel replay has nothing to check) over the translated
 * declarations `corpusNames`, all under the root namespace `root` (the
 * generated library's name: `TsLeanCorpus` for the corpus, T-P2-43).
 * `imports` are the modules read: the whole library, or those of it that were
 * built (T-P6-317). `refused`: {@link IntrospectionRequest.refused}. */
export function introspectionProgram(proofLib: string | null, corpusNames: readonly string[], root = "TsLeanCorpus", imports: readonly string[] = [root], refused: readonly string[] = [], followed: readonly string[] = []): string {
  const libraries = `TslInspect.libraries #[${[...(proofLib === null ? [] : [proofLib]), ...imports].map((m) => `${lit(m)}.toName`).join(", ")}]`
  return `#eval TslInspect.reporting fun report => do
  ${askedLean(proofLib, corpusNames, root, refused)}
${followed.length === 0 ? `  TslVerifyIntrospect.run (← ${libraries}) none report` : `  let env ← ${libraries}\n  TslVerifyIntrospect.run env none report\n${reachedLean(followed, "  ")}`}
`
}

/** Which of the declarations `followed` each theorem of the proof library reaches, by its statement or its proof (T-P6-635). Nothing when
 * the environment \`env\` does not have one of them: then nobody can say. */
export const reachedLean = (followed: readonly string[], indent: string): string =>
  [
    `let followed := #[${followed.map((name) => `${lit(name)}.toName`).join(", ")}]`,
    "if followed.all env.contains then",
    "  let outside := TslKernelAudit.outsideDecls env (← TslKernelAudit.toolchainModules env)",
    // Functions that call each other are one constant in Lean, `f.mutual`, and `f` does not name `g`. So who reaches one of them, or
    // what Lean made of one, reaches each of them.
    "  let groupOf := fun (f : Lean.Name) => match env.find? f with",
    "    | some (.defnInfo d) => f :: d.all",
    "    | some (.opaqueInfo d) => f :: d.all",
    "    | _ => [f]",
    "  let groups := followed.map fun f => (f, groupOf f)",
    "  let partOf := fun (c f : Lean.Name) => c == f || (f.isPrefixOf (Lean.privateToUserName c) && env.getModuleIdxFor? c == env.getModuleIdxFor? f)",
    "  for (n, ci) in env.constants.toList do",
    "    if ci matches .thmInfo _ then",
    "      if TslVerifyIntrospect.inProofLib env n then",
    "        let all := (TslKernelAudit.closureOutside outside [n]).toList",
    "        let reached := (groups.filter fun (_, group) => all.any fun (c, _) => group.any (partOf c)).map (·.1)",
    '        report s!"TSL_REACHED {(Lean.Json.mkObj [("theorem", Lean.Json.str n.toString), ("followed", TslVerifyIntrospect.strs reached)]).compress}"',
  ].map((line) => `${indent}${line}`).join("\n")

/** What one run is asked, for `TslVerifyIntrospect.run`: a line of its `do`. */
export const askedLean = (proofLib: string | null, corpusNames: readonly string[], root: string, refused: readonly string[] = []): string =>
  `let _asked : TslVerifyIntrospect.Asked := { proofLib? := ${proofLib === null ? "none" : `some ${lit(proofLib)}.toName`}, corpusPrefix := ${lit(root)}.toName, corpusNames := #[${corpusNames.map(lit).join(", ")}], refused := [${refused.map(anyText).join(", ")}] }`

/** `TslVerifyIntrospect.run`: needs `INSPECT_LEAN`, `KERNEL_AUDIT_LEAN` and `AUDIT_LEAN` before it (`judge-library.ts`). */
export const INTROSPECT_LEAN = `${SHOWN_LEAN}
${ANSWERS_LEAN}
open Lean Meta

namespace TslVerifyIntrospect
open TslKernelAudit (sortNames moduleOf)

/-- What one run is asked (\`askedLean\`). -/
class Asked where
  proofLib? : Option Name
  corpusPrefix : Name
  corpusNames : Array String
  refused : List String
export Asked (proofLib? corpusPrefix)
variable [Asked]

def libPrefix : Name := \`TsLean
def modelError : Name := \`TsLean.ModelError
def jsFault : Name := \`TsLean.JsFault

/-- Declared in a module of the proof library (private declarations and
declarations outside the library's namespace included); nothing without one. -/
def inProofLib (env : Environment) (n : Name) : Bool :=
  match proofLib?, moduleOf env n with
  | some lib, some m => lib.isPrefixOf m
  | _, _ => false

/-- The theorems for which \`inProofLib\` holds, but for those that Lean made. An environment has more than 140,000 constants: what costs little is
asked first, and the name of each module is looked at once. -/
def theoremsOfProofLib (env : Environment) : Array Name := Id.run do
  let ours := env.header.moduleNames.map fun m => proofLib?.any (·.isPrefixOf m)
  let mut found := #[]
  for (n, ci) in env.constants.toList do
    let .thmInfo _ := ci | continue
    let some i := env.getModuleIdxFor? n | continue
    if ours[i.toNat]! && !n.isInternalDetail then found := found.push n
  return found

/-- What stands under the binders of a function or of its type. -/
def bodyOf : Expr → Expr
  | .lam _ _ b _ | .forallE _ _ b _ => bodyOf b
  | e => e

/-- Corpus constants reached from \`roots\` through the proof library's own
declarations: what a statement is about. -/
partial def reach (env : Environment) (roots : Array Name) : Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut corpus : NameSet := {}
  let mut work := roots.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      -- A corpus constant is one the generated library declares: a proof
      -- library's own constant named under the root (\`<Root>.M.f.fake\`) is
      -- followed like any of its definitions, never taken for \`f\`.
      if corpusPrefix.isPrefixOf n && !inProofLib env n then
        corpus := corpus.insert n
        continue
      if !inProofLib env n then continue
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ d.type.getUsedConstants.toList ++ work
      | some (.inductInfo i) => work := i.ctors ++ i.type.getUsedConstants.toList ++ work
      | some (.ctorInfo c) => work := c.type.getUsedConstants.toList ++ work
      | some (.opaqueInfo o) => work := o.type.getUsedConstants.toList ++ work
      | _ => pure ()
  return sortNames corpus.toList.toArray

/-- The constants that a constant outside the toolchain leads to (a theorem: none, a proof has no part in a meaning). -/
def leadsTo (ci : ConstantInfo) : Array Name :=
  match ci with
  | .defnInfo d => d.value.getUsedConstants ++ d.type.getUsedConstants
  | .inductInfo i => i.ctors.toArray ++ i.type.getUsedConstants
  | .thmInfo _ => #[]
  | _ => ci.type.getUsedConstants

def isOpaque (ci : ConstantInfo) : Bool :=
  match ci with
  | .opaqueInfo _ | .axiomInfo _ => true
  | _ => false

/-- What the walk over a statement needs of the environment. -/
structure Opaques where
  /-- Declared outside the toolchain. -/
  untrusted : Name → Bool
  /-- The constants outside the toolchain that reach an opaque constant there, or are one. -/
  reaching : NameSet
  /-- The variables that an \`∃\` binds over a claim that reaches an opaque constant, with the constants of that claim:
  such a variable can be a name for what the opaque constant answers (\`∃ r, safe n = r ∧ (r = pure true → …)\`). -/
  named : Std.HashMap FVarId (Array Name) := {}
  /-- The theorem whose statement is read. -/
  theorem_ : Name := .anonymous

def opaquesIn (env : Environment) (untrusted : Name → Bool) : Opaques := Id.run do
  let mut usedBy : Std.HashMap Name (List Name) := {}
  let mut work : List Name := []
  for (n, ci) in env.constants.toList do
    if !untrusted n then continue
    if isOpaque ci then work := n :: work
    for m in leadsTo ci do
      if untrusted m then usedBy := usedBy.insert m (n :: usedBy.getD m [])
  let mut reaching : NameSet := {}
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if reaching.contains n then continue
      reaching := reaching.insert n
      work := usedBy.getD n [] ++ work
  return { untrusted, reaching }

/-- What \`e\` leads to: its constants, and those that its variables can stand for. -/
def Opaques.roots (o : Opaques) (e : Expr) : Array Name :=
  (collectFVars {} e).fvarIds.foldl (fun acc x => acc ++ o.named.getD x #[]) e.getUsedConstants

def Opaques.hits (o : Opaques) (e : Expr) : Bool := (o.roots e).any o.reaching.contains

/-- Every opaque constant that \`roots\` reach, through any constant outside the toolchain. -/
partial def opaquesOf (env : Environment) (o : Opaques) (roots : Array Name) : Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut found : NameSet := {}
  let mut work := roots.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n || !o.reaching.contains n then continue
      seen := seen.insert n
      let some ci := env.find? n | continue
      if isOpaque ci then found := found.insert n
      work := (leadsTo ci).toList ++ work
  return sortNames found.toList.toArray

/-- \`text\` on one line, as the id of an entry has it (\`oneLine\`, \`theorem-words.ts\`). -/
def onOneLine (text : String) : String :=
  String.intercalate " " ((text.splitOn "\\n").map fun line => String.ofList (line.toList.dropWhile (· == ' ')))

/-- A hypothesis of a statement, or an assumption that it holds elsewhere. \`inside\`: the constant that is not
followed, so the assumption MAY be in it. -/
structure Assumed where
  binder : String
  constant : Option Name
  externals : Array Name
  type : String
  inside : Option Name := none
  proposition : Array Expr
  deriving BEq

/-- The proposition \`t\` whatever its variables are called and wherever they are bound: \`t\` itself, then the type of each variable,
all with the variables as numbers, in the order in which they come up. Two hypotheses are the same exactly when these are. The
printed text cannot tell: Lean leaves out implicit arguments and what is too deep. -/
def proposition (t : Expr) : MetaM (Array Expr) := do
  let mut state := collectFVars {} t
  let mut types := #[t]
  let mut i := 0
  while i < state.fvarIds.size do
    let type ← instantiateMVars (← state.fvarIds[i]!.getType)
    types := types.push type
    state := collectFVars state type
    i := i + 1
  return types.map (·.abstract (state.fvarIds.map .fvar))

def assumed (o : Opaques) (binder : Name) (t : Expr) (inside : Option Name := none) : MetaM Assumed := do
  let env ← getEnv
  let constant := t.getAppFn.constName?.filter (inProofLib env)
  let type ← TslInspect.shown t s!"a part of the statement of {o.theorem_} that Lean cannot print"
  return { binder := binder.eraseMacroScopes.toString, constant, externals := opaquesOf env o (o.roots t), type, inside, proposition := ← proposition t }

/-! What a statement assumes of an opaque constant below its own binders (T-P6-454). \`claimed\` walks what the
statement proves, \`value\` a value in it. An opaque constant is only mentioned there as long as every step is one of
those below. At any other step it counts as assumed: an entry too many is allowed, a missing one is not. -/

/-- The assumptions found, and the number of unfoldings left. -/
abbrev Walk := StateRefT (Array Assumed × Nat) MetaM

def assume (o : Opaques) (binder : Name) (t : Expr) (inside : Option Name := none) : Walk Unit := do
  let a ← assumed o binder t inside
  modify fun (found, left) => (if found.contains a then found else found.push a, left)

/-- The definition \`c\` outside the toolchain, unfolded in \`e\`; \`none\` when it is no definition, or no unfolding is left. -/
def unfolded? (o : Opaques) (c : Name) (e : Expr) : Walk (Option Expr) := do
  let some (.defnInfo d) := (← getEnv).find? c | return none
  if !o.untrusted c || (← get).2 == 0 then return none
  modify fun (found, left) => (found, left - 1)
  return some ((d.value.instantiateLevelParams d.levelParams e.getAppFn.constLevels!).beta e.getAppArgs)

/-- An input, a hypothesis or a bound variable: whatever its type reaches is assumed. -/
def bound (o : Opaques) (n : Name) (t : Expr) : Walk Unit := do
  if o.hits t then assume o n t

partial def value (o : Opaques) (e : Expr) : Walk Unit := do
  let e := e.consumeMData.headBeta
  if !o.hits e then return
  -- A proposition or a predicate inside a value: \`if Total then …\`.
  if ← isPropFormerType (← inferType e) then return ← assume o \`_ e
  match e with
  | .lam n d b bi =>
    bound o n d
    withLocalDecl n bi d fun x => value o (b.instantiate1 x)
  | .letE _ _ v b _ => value o (b.instantiate1 v)
  | .proj _ _ s => value o s
  | _ =>
    let f := e.getAppFn
    if let some c := f.constName? then
      if o.untrusted c then
        match (← getEnv).find? c with
        | some (.defnInfo _) =>
          -- A definition of the generated library or of \`TsLean\` is a program; one of the proof library may hold a proposition.
          if inProofLib (← getEnv) c then
            match ← unfolded? o c e with
            | some v => return ← value o v
            | none => return ← assume o \`_ e c
        | some (.opaqueInfo _) => pure ()
        | _ => if o.reaching.contains c then return ← assume o \`_ e c
      -- What the type of a structure holds is assumed where its value comes from, not at each field read of it.
      if let some (_, params, _) := TslInspect.projection? (← getEnv) c then return ← (e.getAppArgs.drop params).forM (value o)
    else if !f.isFVar then
      if e.isApp then value o f else return ← assume o \`_ e
    for a in e.getAppArgs do
      -- What decides a proposition says nothing that the proposition, an argument too, does not.
      if o.hits a && !(← inferType a).getAppFn.isConstOf \`\`Decidable then value o a

/-- The relations between two values, with the number of their arguments: to claim one of a value assumes nothing of it. -/
def relations : List (Name × Nat) :=
  [(\`\`Eq, 3), (\`\`Ne, 3), (\`\`LE.le, 4), (\`\`LT.lt, 4), (\`\`GE.ge, 4), (\`\`GT.gt, 4)]

/-- \`from?\`: the definition whose unfolding \`e\` is, which is what a reader finds in the source. -/
partial def claimed (o : Opaques) (e : Expr) (from? : Option (Name × Expr) := none) : Walk Unit := do
  let e := e.consumeMData.headBeta
  if !o.hits e then return
  let other (c : Option Name) : Walk Unit := match from? with
    | some (d, whole) => assume o \`_ whole d
    | none => assume o \`_ e c
  match e with
  | .forallE n d b bi =>
    bound o n d
    withLocalDecl n bi d fun x => claimed o (b.instantiate1 x)
  | .letE _ _ v b _ => claimed o (b.instantiate1 v) from?
  | _ =>
    let some c := e.getAppFn.constName? | other none
    match c, e.getAppArgs with
    | \`\`And, #[a, b] => claimed o a; claimed o b
    -- One side of \`∨\` is claimed only where the other fails: \`¬ Total ∨ claim\`.
    | \`\`Or, #[a, b] => bound o \`_ a; bound o \`_ b
    | \`\`Exists, #[t, .lam n d b bi] =>
      bound o n t
      withLocalDecl n bi d fun x => do
        let body := b.instantiate1 x
        let o := if o.hits body then { o with named := o.named.insert x.fvarId! (o.roots body) } else o
        claimed o body
    | _, args =>
      if !o.untrusted c then
        let env ← getEnv
        -- An order of the proof library is a definition of its own.
        let own := args[1:args.size - 2].any fun a => a.getUsedConstants.any (inProofLib env)
        if relations.contains (c, args.size) && !own then
          value o args[args.size - 2]!
          value o args[args.size - 1]!
        else other c
      else if let some (.opaqueInfo _) := (← getEnv).find? c then args.forM (value o)
      else match ← unfolded? o c e with
        -- An auxiliary definition (\`f.match_1\`) is not in the source.
        | some v => claimed o v (if from?.isSome && c.isInternalDetail then from? else some (c, e))
        -- An inductive predicate or a structure: a constructor may hold the assumption.
        | none => other c

/-- The assumptions on opaque constants that \`body\`, the statement below its binders, holds. A walk that fails has not
seen everything, so the whole of \`body\` counts. -/
def assumptions (o : Opaques) (body : Expr) : MetaM (Array Assumed) := do
  if !o.hits body then return #[]
  tryCatchRuntimeEx (do return (← (claimed o body).run (#[], 10000)).2.1)
    fun _ => return #[← assumed o \`_ body (some (body.getAppFn.constName?.getD \`statement))]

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
listed), and the opaque constants reached. -/
partial def closure (env : Environment) (root : Name) : Array Name × Array Name := Id.run do
  let mut seen : NameSet := {}
  let mut deps : NameSet := {}
  let mut opaques : NameSet := {}
  let mut work := [root]
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      -- By module: a private definition is named \`_private.…\`.
      let some m := moduleOf env n | continue
      if !(corpusPrefix.isPrefixOf m || libPrefix.isPrefixOf m) then continue
      if corpusPrefix.isPrefixOf m && n != root && !sharedAux env n then deps := deps.insert n
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ d.type.getUsedConstants.toList ++ work
      | some (.opaqueInfo _) => opaques := opaques.insert n
      | some (.axiomInfo _) => opaques := opaques.insert n
      | some (.inductInfo i) => work := i.ctors ++ work
      | some (.ctorInfo c) => work := c.type.getUsedConstants.toList ++ work
      | _ => pure ()
  return (sortNames deps.toList.toArray, sortNames opaques.toList.toArray)

/-- Declared in a module of the generated library or of \`TsLean\`: found by
MODULE, not by name, because a private definition is named \`_private.…\`
(\`Math.floor\` stops in one). -/
def inGenerated (env : Environment) (n : Name) : Bool :=
  (moduleOf env n).any corpusPrefix.isPrefixOf

def inLibraries (env : Environment) (n : Name) : Bool :=
  (moduleOf env n).any fun m => corpusPrefix.isPrefixOf m || libPrefix.isPrefixOf m

/-- Can a value of the type \`e\` stop the model when it is used: is there a
fault in it? There is one in \`JsResult\`, the type of what a function of the program gives.
The definitions and the fields of the types it names are followed. A function
with any other result is total in Lean (the offsets of a time zone). \`none\`: a
type on the way has no definition. \`follow\`: the libraries whose definitions are followed. \`sought\`: what is looked for in it. -/
partial def canHoldStop (env : Environment) (e : Expr) (follow : Name → Bool := inLibraries env) (sought : Name := jsFault) : Option Bool := Id.run do
  let mut seen : NameSet := {}
  let mut followed := true
  let mut work := e.getUsedConstants.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      if n == sought then return some true
      if !follow n then continue
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ work
      | some (.inductInfo i) =>
        for c in i.ctors do
          if let some ci := env.find? c then work := ci.type.getUsedConstants.toList ++ work
      | some (.opaqueInfo o) => if givesType o.type then followed := false
      | some (.axiomInfo a) => if givesType a.type then followed := false
      | _ => pure ()
  return if followed then some false else none
where
  givesType : Expr → Bool
    | .forallE _ _ b _ => givesType b
    | t => t.isSort

/-- The types of which the model has a value of its own for every one that Node tells apart (\`MERGED_VALUES\` names none of them), where
their arguments are such types. -/
def toldApart : NameSet := .ofList [\`\`Bool, \`\`Nat, \`\`Int, \`\`String, \`\`Char, \`\`UInt8, \`\`UInt16, \`\`UInt32, \`\`UInt64, \`\`USize, \`\`Unit, \`\`PUnit, \`\`Empty, \`\`Option, \`\`Except, jsFault, modelError,
  libPrefix ++ \`JsNum, libPrefix ++ \`JsString, libPrefix ++ \`JsVoid, libPrefix ++ \`JsKey, libPrefix ++ \`JsStrNum, libPrefix ++ \`JsTypeof, libPrefix ++ \`Nilable]

/-- Can the type \`t\` hold two values that Node tells apart and the model does not: an object, a list, a function, an \`unknown\`? A type
that is not known here counts. A function that throws nothing is written for every type of error: that one holds nothing. -/
partial def canHoldMerged (env : Environment) (t : Expr) : Bool := Id.run do
  let mut seen : NameSet := {}
  -- With each expression, whether it stands in the statement: a variable in a definition is one of its parameters, which is looked at where it is given.
  let mut work := [(t, true)]
  repeat
    match work with
    | [] => break
    | (e, stated) :: rest =>
      work := rest
      match e with
      | .bvar _ => if stated then return true
      | .fvar _ | .mvar _ | .forallE .. | .proj .. => return true
      | .sort _ | .lit _ => pure ()
      | .mdata _ b => work := (b, stated) :: work
      | .lam _ _ b _ | .letE _ _ _ b _ => work := (b, stated) :: work
      | .app f a =>
        let noError := (f.isConstOf jsFault || f.isConstOf (libPrefix ++ \`JsResult)) && a.isBVar
        work := if noError then (f, stated) :: work else (f, stated) :: (a, stated) :: work
      | .const c _ =>
        if seen.contains c || toldApart.contains c then continue
        seen := seen.insert c
        match env.find? c with
        | some (.defnInfo d) => work := (d.value, false) :: work
        -- Without a field it is a choice between texts.
        | some (.inductInfo i) => if i.ctors.any fun k => match env.find? k with | some (.ctorInfo k) => k.numFields > 0 | _ => true then return true
        | _ => return true
  return false

/-- The type of what an equality says of \`side\`: of \`pure v\` that of \`v\`, since a result that equals it is no error. -/
partial def saidOf (type side : Expr) : Expr :=
  match side.consumeMData.getAppFn.constName?, side.consumeMData.getAppArgs with
  | some \`\`Pure.pure, #[_, _, t, v] | some \`\`Except.ok, #[_, t, v] | some \`\`Except.error, #[t, _, v] | some \`\`Option.some, #[t, v] => saidOf t v
  | some \`\`Option.none, _ => .const \`\`Unit []
  | _, _ => type

/-- The two sides of an equality, each with its type. Of one that is not given both, only the type (\`Eq xs\`, handed on); \`none\` where that is missing too. -/
def equalitySides (fn : Name) (args : Array Expr) : Option (List (Expr × Expr)) :=
  let sides (first : Nat) (second : Nat) (t u : Expr) := match args[first]?, args[second]? with
    | some a, some b => [(t, a), (u, b)]
    | _, _ => [(t, t)]
  match fn, args[0]? with
  | \`\`Eq, some t | \`\`Ne, some t => some (sides 1 2 t t)
  | \`\`BEq.beq, some t | \`\`bne, some t => some (sides 2 3 t t)
  | \`\`HEq, some t => some (sides 1 3 t (args[2]?.getD t))
  | _, _ => none

/-- Relations and questions of Lean with a type among their arguments that compare no two values of it. -/
def comparesNothing : NameSet := .ofList [\`\`Exists, \`\`Nonempty, \`\`Inhabited, \`\`Acc, \`\`WellFounded, \`\`List.Pairwise, \`\`List.all, \`\`List.any, \`\`List.isEmpty,
  \`\`Array.all, \`\`Array.any, \`\`Array.isEmpty, \`\`Option.all, \`\`Option.any, \`\`Option.isSome, \`\`Option.isNone, \`\`Except.isOk, \`\`Except.toBool]

/-- The types whose values \`fn args\`, which is no equality itself, may compare: those that a relation or a question of Lean or of another library is about
(\`xs ∈ [ys]\`, \`l.Nodup\`), and those of which it is given a way to compare (\`[BEq α]\`). Which values it compares nobody reads, so a type that is there
counts; of a membership only that of the element, since the list is no side of it. -/
def typesCompared (env : Environment) (fn : Name) (args : Array Expr) : List Expr := Id.run do
  let some ci := env.find? fn | return []
  if comparesNothing.contains fn || inProofLib env fn || inLibraries env fn then return []
  let asks := (bodyOf ci.type).isProp || (bodyOf ci.type).isConstOf \`\`Bool
  let mut out := []
  let mut type := ci.type
  for (a, i) in args.zipIdx do
    let .forallE _ t b _ := type.consumeMData | break
    let t := (if t.isOutParam then t.appArg! else t).instantiateRev (args.extract 0 i)
    if asks && t.isSort && !t.isProp && (fn != \`\`Membership.mem || i == 0) then out := a :: out
    if let .app (.const c _) of := t then
      if c == \`\`BEq || c == \`\`DecidableEq || c == \`\`Ord then out := of :: out
    type := b
  return out

/-- Does the statement hold an equality of two values that Node may tell apart although the model does not: \`=\`, \`≠\`, \`==\`, \`!=\` or \`HEq\`, or a
relation or a function of Lean that compares such values (\`typesCompared\`)?
The definitions of the proof library that it uses are read too, and those of Lean are not. -/
partial def equatesMerged (env : Environment) (statement : Expr) : Bool := Id.run do
  let mut seen : NameSet := {}
  let mut met : Std.HashSet Expr := {}
  let mut work := [statement]
  repeat
    match work with
    | [] => break
    | e :: rest =>
      work := rest
      if met.contains e then continue
      met := met.insert e
      match e with
      | .app .. =>
        -- As a whole: a part of it would be an equality that is not given both sides.
        if let some fn := e.getAppFn.constName? then
          if let some sides := equalitySides fn e.getAppArgs then
            if sides.all fun (t, a) => canHoldMerged env (saidOf t a) then return true
          else if (typesCompared env fn e.getAppArgs).any (canHoldMerged env) then return true
        work := e.getAppFn :: e.getAppArgs.toList ++ work
      | .lam _ t b _ | .forallE _ t b _ => work := t :: b :: work
      | .letE _ t v b _ => work := t :: v :: b :: work
      | .mdata _ b | .proj _ _ b => work := b :: work
      | .const c _ =>
        if seen.contains c || !inProofLib env c then continue
        seen := seen.insert c
        match env.find? c with
        | some (.defnInfo d) => work := d.value :: work
        | some (.inductInfo i) => work := i.ctors.filterMap (fun k => (env.find? k).map (·.type)) ++ work
        | _ => pure ()
      | _ => pure ()
  return false

/-- Does whoever has a value of the type \`type\` supply something later that can
stop: an argument of a function in it, the services of an \`EffM\` (a function of
them)? Every type in it is unfolded with its arguments, down to the fields.
\`none\`: it could not be followed to its end. -/
partial def takesLater (env : Environment) (type : Expr) : Option Bool := Id.run do
  let mut seen : Std.HashSet Expr := {}
  let mut followed := true
  let mut left := 5000
  let mut work := [type]
  repeat
    match work with
    | [] => break
    | t :: rest =>
      work := rest
      let e := t.consumeMData.headBeta
      if seen.contains e then continue
      seen := seen.insert e
      if left == 0 then return none
      left := left - 1
      match e with
      | .sort _ | .lit _ | .bvar _ | .fvar _ => pure ()
      | .lam _ _ b _ => work := b :: work
      | .letE _ _ v b _ => work := b.instantiate1 v :: work
      | .forallE _ d b _ =>
        match canHoldStop env d with
        | some true => return some true
        | some false => work := b :: work
        | none =>
          followed := false
          work := b :: work
      | _ =>
        let args := e.getAppArgs
        let some c := e.getAppFn.constName? | followed := false
        match env.find? c with
        | some (.defnInfo d) => work := (d.value.instantiateLevelParams d.levelParams e.getAppFn.constLevels!).beta args :: work
        | some (.inductInfo i) =>
          work := args.toList ++ work
          if inLibraries env c then
            for k in i.ctors do
              let some ci := env.find? k | continue
              let mut t := ci.type.instantiateLevelParams ci.levelParams e.getAppFn.constLevels!
              for a in args[:i.numParams] do t := t.bindingBody!.instantiate1 a
              while t.isForall do
                work := t.bindingDomain! :: work
                t := t.bindingBody!
        | some (.ctorInfo _) => work := args.toList ++ work
        | _ => followed := false
  return if followed then some false else none

/-- The reasons \`root\` can give: the constructors of \`ModelError\` in the
values it reaches (what takes a value apart, a matcher or a \`casesOn\`, has
none: its alternatives are in the value that uses it), and \`outside\` for an opaque constant that can hide one
(any of the generated library; one of \`TsLean\` whose type can hold a stop). -/
partial def reasons (env : Environment) (root : Name) : NameSet := Id.run do
  let mut seen : NameSet := {}
  let mut found : NameSet := {}
  let mut work := [root]
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if seen.contains n then continue
      seen := seen.insert n
      if !inLibraries env n then continue
      match env.find? n with
      | some (.defnInfo d) => work := d.value.getUsedConstants.toList ++ work
      | some (.ctorInfo c) => if c.induct == modelError then found := found.insert (.mkSimple c.name.getString!)
      | some (.opaqueInfo o) => if inGenerated env n || canHoldStop env (resultOf o.type) != some false then found := found.insert \`outside
      | some (.axiomInfo a) => if inGenerated env n || canHoldStop env (resultOf a.type) != some false then found := found.insert \`outside
      | _ => pure ()
  return found
where
  resultOf : Expr → Expr
    | .forallE _ _ b _ => resultOf b
    | t => t

/-- The constants outside the toolchain that can give a stop or hide one: what \`reasons\` looks for, through the definitions of a proof
library too. An inductive type of such a library may hold a claim; one of ours is only the type of a value. A function of ours
that names \`JsFault.model\` hands a stop on (\`tryCatch\`); in a proof library, or in a statement, it is a stop. -/
def stopping (env : Environment) (untrusted : Name → Bool) : NameSet := Id.run do
  let stop := jsFault ++ \`model
  let mut usedBy : Std.HashMap Name (List Name) := {}
  let mut work : List Name := [stop]
  for (n, ci) in env.constants.toList do
    if !untrusted n then continue
    let ours := inLibraries env n
    let uses := match ci with
      | .defnInfo d => d.value.getUsedConstants
      | .inductInfo i => if ours then #[] else i.ctors.toArray.flatMap fun c => match env.find? c with
        | some k => k.type.getUsedConstants
        | none => #[]
      | _ => #[]
    for m in uses do
      if !(ours && m == stop) then usedBy := usedBy.insert m (n :: usedBy.getD m [])
    let seed := match ci with
      | .ctorInfo c => c.induct == modelError
      | .opaqueInfo o => inGenerated env n || canHoldStop env o.type untrusted != some false
      | .axiomInfo a => inGenerated env n || canHoldStop env a.type untrusted != some false
      | _ => false
    if seed then work := n :: work
  let mut found : NameSet := {}
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if found.contains n then continue
      found := found.insert n
      work := usedBy.getD n [] ++ work
  return found

/-- The constants the definition of \`root\` uses, of the two libraries. A definition that Lean made for a declaration (\`<decl>.mutual\`) is
followed; another declaration is an operation, a call of it. -/
partial def operations (env : Environment) (isDecl : Name → Bool) (root : Name) : Array Name := Id.run do
  let rec helper (n : Name) : Bool := match n with
    | .str p _ | .num p _ => isDecl p || helper p
    | .anonymous => false
  let mut seen : NameSet := {}
  let mut out : Array Name := #[]
  let mut work := [root]
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      let some (.defnInfo d) := env.find? n | continue
      for u in d.value.getUsedConstants do
        if seen.contains u || u == root then continue
        seen := seen.insert u
        if !inLibraries env u then continue
        if inGenerated env u && !isDecl u && helper u then
          work := u :: work
          continue
        out := out.push u
  return sortNames out

/-- What a declaration of the type \`type\` is given that can stop: its parameters,
by name and by their place among those of the source (a time zone or another
instance is none of them), and whether its result takes more later. \`none\` for
the second: a type could not be followed to its end. -/
def givenTo (env : Environment) (type : Expr) : Array (Name × Nat) × Option Bool := Id.run do
  let mut t := type
  let mut at_ := 0
  let mut out := #[]
  let mut followed := true
  while t.isForall do
    if t.bindingInfo!.isExplicit then at_ := at_ + 1
    match canHoldStop env t.bindingDomain! with
    | some true => out := out.push (t.bindingName!, at_)
    | some false => pure ()
    | none => followed := false
    t := t.bindingBody!
  return (out, if followed then takesLater env t else none)

/-- What a statement, or a definition that it leads to (\`within\`), uses and its text does not show. -/
structure Hidden where
  what : String
  within : Option Name

/-- The constants in \`e\` that \`foreign\` asks for. A proof in it has no part in what it means. -/
partial def constantsIn (foreign : Name → Bool) (e : Expr) : StateRefT NameSet MetaM Unit := do
  match e with
  | .const n _ => if foreign n then modify (·.insert n)
  | .mdata _ e | .proj _ _ e => constantsIn foreign e
  | .forallE n d b bi | .lam n d b bi =>
    constantsIn foreign d
    withLocalDecl n bi d fun x => constantsIn foreign (b.instantiate1 x)
  | .letE n t v b _ =>
    constantsIn foreign t
    constantsIn foreign v
    withLetDecl n t v fun x => constantsIn foreign (b.instantiate1 x)
  | .app .. =>
    if ← isProof e then return
    constantsIn foreign e.getAppFn
    for a in e.getAppArgs do
      if !(← isProof a) && !(← TslShown.isDecidable (← inferType a)) then constantsIn foreign a
  | _ => pure ()

/-- \`act\` with as much work as Lean gives to one command. -/
def limited (act : CoreM α) : CoreM α :=
  withCurrHeartbeats <| withReader (fun ctx => { ctx with maxHeartbeats := Core.getMaxHeartbeats ctx.options }) act

/-- The definition \`d\` that Lean made \`n\`, \`d._f\`, for: \`d\` gives it to \`I.brecOn\`, the recursion of a type \`I\`. -/
def halfOf (env : Environment) (n : Name) : Option Name := do
  let .str d "_f" := n | none
  let some (.defnInfo whole) := env.find? d | none
  let used := whole.value.find? fun e => match e.getAppFn with
    | .const (.str i "brecOn") _ => (env.find? i matches some (.inductInfo _)) && e.getAppArgs.any (·.getAppFn.isConstOf n)
    | _ => false
  guard used.isSome
  return d

/-- What \`e\` uses and its text does not show, there and in each definition of a library that it leads to (\`seen\` keeps those).
\`ours\`: the instances that \`TsLean\` and the generated library declare. -/
def hiddenOf (untrusted : Name → Bool) (ours : NameSet) (seen : IO.Ref (NameMap (Array Name × Array String))) (e : Expr) : CoreM (Array Hidden) := do
  let env ← getEnv
  let foreign (n : Name) : Bool := untrusted n && !inLibraries env n
  -- One too deep for Lean says so, and its constants are followed all the same.
  let read (e : Expr) (value : Option Expr := none) : CoreM (Array Name × Array String) := limited <| tryCatchRuntimeEx
    (MetaM.run' do
      let (_, constants) ← (constantsIn foreign (value.getD e)).run {}
      return (sortNames constants.toList.toArray, ← match value with
        | none => TslShown.hidden ours.contains (!untrusted ·) (inLibraries env) e
        | some value => TslShown.hiddenInValue ours.contains (!untrusted ·) (inLibraries env) e value))
    fun _ => return (sortNames ((value.getD e).getUsedConstants.filter foreign), #["something in a term that is too deep for Lean to follow"])
  let (parts, own) ← read e
  let mut found := own.map (Hidden.mk · none)
  let mut done : NameSet := {}
  let mut work := parts.toList
  repeat
    match work with
    | [] => break
    | n :: rest =>
      work := rest
      if done.contains n then continue
      done := done.insert n
      let (more, terms) ← match (← seen.get).find? n with
        | some r => pure r
        | none => do
          let some ci := env.find? n | continue
          let types := match ci with
            | .inductInfo i => #[i.type] ++ i.ctors.toArray.filterMap fun c => (env.find? c).map ConstantInfo.type
            | .thmInfo _ => #[]
            | _ => #[ci.type]
          -- Lean splits a definition \`d\` by recursion in two; what \`d\` does with the half \`d._f\` fixes the type of that.
          let whole := halfOf env n
          let mut texts := if whole.isSome then #[] else types.map (·, none)
          if let .defnInfo d := ci then
            -- What Lean makes of a \`match\` and does as its own one does (\`readable\`) is shown where it stands.
            if (TslInspect.projection? env n).isNone && !isMatcherCore env n then texts := texts.push (d.type, some d.value)
          let mut r : Array Name × Array String := (#[], #[])
          for (type, value) in texts do
            let (ps, ts) ← read type value
            r := (r.1 ++ ps ++ whole.toArray, r.2 ++ ts.filter (!r.2.contains ·))
          seen.modify (·.insert n r)
          pure r
      work := more.toList ++ work
      found := found ++ terms.map (Hidden.mk · (some ((halfOf env n).getD n)))
  return found

def strs (xs : Array Name) : Json := Json.arr (xs.map (Json.str ·.toString))

/-- The axioms that the constant \`n\` reaches. A compiled module carries a list of them for each of its constants, which
\`collectAxioms\` takes over: only the toolchain's constants are asked that way, any other is followed. -/
def axiomsOf (out : TslKernelAudit.Outside) (n : Name) : CoreM (Array Name) := do
  let mut seen : NameSet := {}
  let mut found : NameSet := {}
  let mut work := [n]
  repeat
    match work with
    | [] => break
    | c :: rest =>
      work := rest
      if seen.contains c then continue
      seen := seen.insert c
      match out.consts[c]? with
      | none => for a in ← collectAxioms c do found := found.insert a
      | some ci =>
        if let .axiomInfo _ := ci then found := found.insert c
        for copy in out.copies.getD c #[] do work := copy.getUsedConstantsAsSet.toList ++ work
        work := ci.getUsedConstantsAsSet.toList ++ work
        if let .inductInfo i := ci then work := i.ctors ++ work
  return found.toList.toArray

/-- \`accepted\`: the result of a clean audit of this \`env\`, in which the kernel
accepted every constant outside the toolchain (\`TslKernelAudit.audit\`). What the
theorems depend on is taken from the same constants, so it is not replayed again. -/
def run (env : Environment) (accepted : Option (NameSet × TslKernelAudit.Outside)) (report : String → IO Unit) : CoreM Unit := do
  let here ← getEnv
  -- What the modules of ours say of an instance is taken; \`readable\` leaves out what any library says.
  let mut ours : NameSet := {}
  for (m, i) in env.header.moduleNames.zipIdx do
    if corpusPrefix.isPrefixOf m || libPrefix.isPrefixOf m then
      for entry in instanceExtension.ext.getModuleEntries env i do
        let e := match entry with | .global e | .scoped _ e => e
        if let some n := e.globalName? then ours := ours.insert n
      -- The \`sizeOf\` that Lean makes for each type.
      for n in env.header.moduleData[i]!.constNames do
        if n matches .str _ "_sizeOf_inst" then ours := ours.insert n
  let env ← TslInspect.readable here env
  setEnv env
  -- Names are printed in full: nothing is open where a statement is read. Lean's limit on the work of one command would be one
  -- for all statements together: each has its own (\`limited\`).
  withReader (fun ctx => { ctx with openDecls := [], currNamespace := .anonymous, maxHeartbeats := 0 }) do
  -- Constants outside the toolchain as their own modules declare them (a
  -- re-declaration of a toolchain constant, and a constant under the replay's
  -- reserved copy prefix, are refused below: kernel-audit.ts).
  let (trusted, out) ← match accepted with
    | some whole => pure whole
    | none =>
      let trusted ← TslKernelAudit.toolchainModules env
      let out := TslKernelAudit.outsideDecls env trusted
      -- No audit has compared the names of these libraries with each other.
      TslKernelAudit.lookalikes here env out report
      pure (trusted, out)
  let corpusNames := Asked.corpusNames
  let declared : NameSet := corpusNames.foldl (fun s n => s.insert n.toName) {}
  -- The audit does not know what was refused.
  TslKernelAudit.lookalikesOfRefused out declared.contains Asked.refused report
  let untrusted (n : Name) : Bool := out.contains n
  let o := opaquesIn env untrusted
  let mut names : Array Name := #[]
  for n in theoremsOfProofLib env do
    if (← findDeclarationRanges? n).isSome then names := names.push n
  names := sortNames names
  -- Kernel replay of the theorems and of everything they depend on outside
  -- the toolchain, into an environment holding only the toolchain (the one
  -- implementation shared with check-lean-axioms: kernel-audit.ts).
  let consts := TslKernelAudit.closureOutside out names.toList
  let shadowed ← if accepted.isSome then pure #[] else TslKernelAudit.shadowedModules env trusted
  let err? ← if accepted.isSome then pure none
    else if !shadowed.isEmpty then
      pure (some s!"modules outside the toolchain carry toolchain module names: {shadowed}")
    else if !out.redeclared.isEmpty || !out.reserved.isEmpty then
      pure (some (String.intercalate "; " (out.redeclared.toList.map TslKernelAudit.redeclaredMessage ++
        out.reserved.toList.map TslKernelAudit.reservedMessage)))
    else TslKernelAudit.replay trusted consts
  let kernel := match err? with
    | none => Json.mkObj [("ok", Json.bool true), ("checked", toJson consts.size), ("error", Json.null)]
    | some err => Json.mkObj [("ok", Json.bool false), ("checked", toJson consts.size), ("error", Json.str (String.ofList (err.toList.take 2000)))]
  report s!"TSL_KERNEL {kernel.compress}"
  let beside : Name → Bool := fun n => untrusted n && !(inLibraries env n && match env.find? n with | some (.inductInfo _) => true | _ => false)
  let world : TslAnswers.World := { stopping := stopping env untrusted, holds := (canHoldStop env · untrusted != some false), isOutcome := (canHoldStop env · beside != some false), ours := inLibraries env, untrusted, fault := jsFault }
  let shownIn ← IO.mkRef ({} : NameMap (Array Name × Array String))
  let mut hypDefs : NameSet := {}
  -- By the name an assumption has in the register (its definition, else its text): the propositions that have it, each with the
  -- first theorem that assumes it.
  let mut named : Std.HashMap (String × Bool) (Array (Array Expr × Name)) := {}
  for n in names do
    let some ci := env.find? n | continue
    let some ranges ← findDeclarationRanges? n | continue
    let axioms ← axiomsOf out n
    let mod := (moduleOf env n).map (·.toString) |>.getD ""
    let o := { o with theorem_ := n }
    let (hyps, given) ← MetaM.run' <| forallTelescope ci.type fun xs body => do
      let mut acc : Array Assumed := #[]
      for x in xs do
        let t ← inferType x
        if (← isProp t) || o.hits t then acc := acc.push (← assumed o (← x.fvarId!.getUserName) t)
      let given ← xs.mapM fun x => do
        let t ← inferType x
        return Json.mkObj [("binder", Json.str (← x.fvarId!.getUserName).eraseMacroScopes.toString),
          ("type", Json.str (← TslInspect.shown t s!"a part of the statement of {n} that Lean cannot print")), ("premise", Json.bool (← isProp t))]
      return (acc ++ (← assumptions o body), given)
    for h in hyps do
      if let (false, some c) := (h.externals.isEmpty, h.constant) then hypDefs := hypDefs.insert c
    let mut alike : Array (List (String × Json)) := #[]
    for h in hyps do
      if h.externals.isEmpty then
        alike := alike.push []
        continue
      let key := ((h.constant.map toString).getD (onOneLine h.type), h.inside.isSome)
      let there := named.getD key #[]
      let at_ := (there.findIdx? (·.1 == h.proposition)).getD there.size
      if at_ == there.size then named := named.insert key (there.push (h.proposition, n))
      let first := (there[at_]?.map (·.2)).getD n
      alike := alike.push (if at_ == 0 then [] else [("alike", Json.mkObj [("number", toJson (at_ + 1)), ("theorem", Json.str first.toString)])])
    let stmt := ← MetaM.run' <| TslInspect.shown ci.type s!"the statement of {n}, which Lean cannot print"
    let inNode ← limited (MetaM.run' (TslAnswers.holdsInNode world ci.type))
    let hides ← hiddenOf untrusted ours shownIn ci.type
    let whole ← if hides.isEmpty then pure Json.null
      else Json.str <$> limited (MetaM.run' <| TslShown.full ci.type s!"the statement of {n}, which Lean cannot print in full")
    let j := Json.mkObj <| [
      ("name", Json.str n.toString), ("module", Json.str mod), ("line", toJson ranges.range.pos.line),
      ("axioms", Json.arr (((axioms.map toString).qsort (· < ·)).map Json.str)),
      ("hypotheses", Json.arr ((hyps.zip alike).map fun (h, other) => Json.mkObj ([
        ("binder", Json.str h.binder),
        ("kind", Json.str (if h.externals.isEmpty then "premise" else "external")),
        ("constant", match h.constant with | some c => Json.str c.toString | none => Json.null),
        ("externals", strs h.externals),
        ("type", Json.str h.type)] ++ (match h.inside with | some c => [("inside", Json.str c.toString)] | none => []) ++ other))),
      ("inputs", Json.arr given),
      ("about", strs (reach env ci.type.getUsedConstants)),
      ("inNode", Json.bool inNode),
      ("equates", Json.bool (equatesMerged env ci.type)),
      ("hides", Json.arr (hides.map fun h => Json.mkObj [("what", Json.str h.what), ("in", match h.within with | some c => Json.str c.toString | none => Json.null)])),
      ("full", whole),
      ("reaches", strs (opaquesOf env o ci.type.getUsedConstants)),
      ("statement", Json.str stmt)]
    report s!"TSL_THEOREM {j.compress}"
  for h in sortNames hypDefs.toList.toArray do
    let line ← match ← findDeclarationRanges? h with
      | some r => pure r.range.pos.line
      | none => pure 0
    let mod := (moduleOf env h).map (·.toString) |>.getD ""
    let externals := opaquesOf env o #[h]
    report s!"TSL_HYP {(Json.mkObj [("constant", Json.str h.toString), ("module", Json.str mod), ("line", toJson line), ("externals", strs externals)]).compress}"
  -- The declarations use the same few operations: each is judged once.
  let judged ← IO.mkRef ({} : NameMap (Array Name))
  let reasonsOf (n : Name) : CoreM (Array Name) := do
    if let some r := (← judged.get).find? n then return r
    let r := sortNames (reasons env n).toList.toArray
    judged.modify (·.insert n r)
    return r
  let sharedAs (ci : ConstantInfo) : Option Name := do
    let .defnInfo d := ci | none
    let (.sort _, .const c _) := (bodyOf d.type, (bodyOf d.value).getAppFn) | none
    if (corpusPrefix ++ \`Shapes).isPrefixOf c then some c else none
  for s in corpusNames do
    let n := s.toName
    if !env.contains n then
      report s!"TSL_DECL {(Json.mkObj [("lean", Json.str s), ("present", Json.bool false)]).compress}"
      continue
    let (deps, opaques) := closure env n
    let some ci := env.find? n | continue
    let mut used : Array Json := #[]
    for u in operations env declared.contains n do
      let r ← reasonsOf u
      if !r.isEmpty then used := used.push (Json.mkObj [("lean", Json.str u.toString), ("reasons", strs r)])
    let (given, later) := givenTo env ci.type
    let stops := Json.mkObj [
      ("reasons", strs (← reasonsOf n)),
      ("operations", Json.arr used),
      ("given", Json.arr (given.map fun (g, i) => Json.mkObj [
        ("name", if g.hasMacroScopes then Json.null else Json.str (g.toString (escape := false))), ("at", toJson i)])),
      ("later", match later with | some b => Json.bool b | none => Json.null)]
    report s!"TSL_DECL {(Json.mkObj ([("lean", Json.str s), ("present", Json.bool true), ("deps", strs deps), ("opaques", strs opaques), ("stops", stops)] ++ (match sharedAs ci with | some c => [("shape", Json.str c.toString)] | none => []))).compress}"

end TslVerifyIntrospect
`

/** A hypothesis of the statement, or an assumption on an opaque constant that it holds elsewhere (T-P6-454). */
export interface IntrospectedHypothesis {
  readonly binder: string
  readonly kind: "premise" | "external"
  readonly constant: string | null
  readonly externals: readonly string[]
  readonly type: string
  /** The constant that the walk does not follow, when the assumption is only possible: it may be inside it. */
  readonly inside?: string
  /** Another proposition had this name first (the same definition, or the same text: Lean leaves out implicit arguments and what is too
   * deep). This one is number `number` of them, and `theorem` is the first that assumes it. */
  readonly alike?: { readonly number: number; readonly theorem: string }
}

/** An input (`n : Nat`) or a premise of a statement, in its order. */
export interface TheoremInput {
  readonly binder: string
  readonly type: string
  readonly premise: boolean
}

export interface IntrospectedTheorem {
  readonly name: string
  readonly module: string
  readonly line: number
  readonly axioms: readonly string[]
  readonly hypotheses: readonly IntrospectedHypothesis[]
  /** Everything that whoever uses the theorem gives, so that a reader sees `i : Fin 0`. An answer from before T-P6-848 has none. */
  readonly inputs?: readonly TheoremInput[]
  /** Nobody can give all of these, so the theorem says nothing (`says-nothing.ts`): the place of the one that never is there, or `null` where it takes
   * more than one. Absent: nobody showed it. */
  readonly never?: number | null
  readonly about: readonly string[]
  /** Every opaque constant the statement reaches, assumed or only mentioned. */
  readonly reaches: readonly string[]
  /** Does the statement hold in Node wherever the model has it, though the model may stop (T-P6-593)? `false`: it may not, or it was not
   * followed to its end. */
  readonly inNode: boolean
  /** Does it say that two values are equal whose type can hold what Node tells apart and the model does not (`MERGED_VALUES`, T-P6-716)? */
  readonly equates: boolean
  /** What the statement uses and its text does not show (T-P6-469): a constant of a library that is not `TsLean` or the generated one, an
   * instance that is not one of Lean, an implicit argument that nothing shown fixes. `in`: the definition of the library that uses it. */
  readonly hides: readonly { readonly what: string; readonly in: string | null }[]
  /** The statement with every argument and type written out, when it hides something. */
  readonly full: string | null
  readonly statement: string
  /** Of the declarations {@link IntrospectionRequest.followed}, those that the statement or the proof reaches, through anything. Absent:
   * none was asked for, or nobody can say. */
  readonly followed?: readonly string[]
}

export interface IntrospectedDecl {
  readonly lean: string
  readonly present: boolean
  readonly deps?: readonly string[]
  readonly opaques?: readonly string[]
  readonly stops?: IntrospectedStops
  /** The type is another name of this one of `Shapes.lean`, which every declaration of an equal type shares. */
  readonly shape?: string
}

/** Where the model may stop in one definition (EL-COMP-013 §2.2): every reason it can give, the operations it uses that can give one, and
 * its parameters that can hold a function. */
export interface IntrospectedStops {
  readonly reasons: readonly string[]
  readonly operations: readonly { readonly lean: string; readonly reasons: readonly string[] }[]
  /** The parameters that can stop: the name (`null` when Lean made it), and the place among the parameters, from 1. */
  readonly given: readonly { readonly name: string | null; readonly at: number }[]
  /** Does whoever has the result supply something that can stop? `null`: a type could not be followed to its end. */
  readonly later: boolean | null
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
  /** Names that look like another one (T-P6-473), when no audit of all the libraries together came before. The two can stand in
   * modules that no library imports together, so the audit of each library alone may not see them. Always: names that look like a
   * refused one (T-P6-567). */
  readonly lookalikes: readonly AuditFinding[]
}

/** What a reader of the report sees: printed by Lean, or a name that a statement binds. The rest is compared, not read. */
const PRINTED: ReadonlySet<string> = new Set(["statement", "full", "what", "type", "binder"])

/** Parse the report of the metaprogram: `TSL_*` lines, one JSON object each. */
export function parseIntrospection(report: readonly string[]): Introspection {
  const theorems: IntrospectedTheorem[] = []
  const decls: IntrospectedDecl[] = []
  const hypotheses: IntrospectedHypDef[] = []
  const kernels: IntrospectedKernel[] = []
  const reached: { readonly theorem: string; readonly followed: readonly string[] }[] = []
  const lists: Readonly<Record<string, unknown[]>> = { TSL_THEOREM: theorems, TSL_DECL: decls, TSL_HYP: hypotheses, TSL_KERNEL: kernels, TSL_REACHED: reached }
  const names: string[] = []
  for (const line of report) {
    const space = line.indexOf(" ")
    if (line.startsWith("TSL_AUDIT ")) {
      names.push(line)
      continue
    }
    const into = lists[line.slice(0, space)]
    if (into === undefined) throw new Error(`the report of the introspection has a line that is none of its own: ${line.slice(0, 200)}`)
    into.push(JSON.parse(line.slice(space + 1), (key, value: unknown) => (PRINTED.has(key) && typeof value === "string" ? visible(value) : value)))
  }
  // Exactly one replay result, or none is claimed.
  const kernel: IntrospectedKernel = kernels.length === 1 ? kernels[0]! : { ok: false, checked: 0, error: `expected one kernel replay result, got ${kernels.length}` }
  const followedBy = new Map(reached.map((r) => [r.theorem, r.followed]))
  const all = theorems.map((t): IntrospectedTheorem => (followedBy.has(t.name) ? { ...t, followed: followedBy.get(t.name)! } : t))
  return { kernel, theorems: all, decls, hypotheses, lookalikes: parseAudits(names).findings }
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
  /** The declarations of the program that are not in Lean, because the front end or the translator refused them or Lean gave up on them:
   * each by the Lean name that it would have, without `«»`. */
  readonly refused?: readonly string[]
  /** The declarations, by their Lean names, of which each theorem says whether it reaches them. */
  readonly followed?: readonly string[]
  /** The generated library's root namespace. */
  readonly root: string
  /** The modules of the generated library to read (default: all of it, through its root module). */
  readonly imports?: readonly string[]
}

/** Run the introspection metaprogram against the BUILT libraries of
 * `workspace` (`{ name: "introspection", file: "Introspect.lean" }`). Only
 * its report is read (`inspect.ts`); a failing run, or one whose report is not
 * whole, is `{ failure }` (the last five output lines). */
export function introspect(tc: LeanToolchain, workspace: string, request: IntrospectionRequest): Introspection | IntrospectionFailure {
  const run = tc.inspect(workspace, { name: "introspection", file: "Introspect.lean", text: introspectionProgram(request.proofs, request.corpusNames, request.root, request.imports, request.refused, request.followed), library: JUDGE })
  if (run.exit === 0 && run.report !== null) return parseIntrospection(run.report)
  const text = [...run.diagnostics.map((d) => d.message), ...run.lines].join("\n").trim()
  return { failure: text === "" ? `the report is not whole (exit ${run.exit})` : text.split("\n").slice(-5).join(" | ") }
}
