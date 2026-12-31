#!/usr/bin/env node
/**
 * T-P4-07 — the DRT harness mutation check (TSL-S3 "harness mutation score",
 * KPI-GATES P4 row 2; ADR-EL-014; EL-COMP-009 §8.7).
 *
 * A validation harness is evidence only if it is shown to catch the bugs it
 * exists to catch. This script seeds known translator and model bugs, ONE AT
 * A TIME, into a scratch copy of the Lean tree (never the repository),
 * rebuilds the `tsl-oracle` there, and runs the real `ts-lean drt` gate
 * (the chosen profile, default `pr`: 200 cases per function) against that
 * oracle on every declaration the mutated module can reach. A mutant is
 * KILLED when the gate reports a confirmed divergence.
 *
 * Mutants (all found on the CURRENT generated corpus, `lean/TsLeanCorpus/Apps`,
 * so the script follows every regeneration):
 *
 * - translator mutants, applied to the emitted Lean text of one site:
 *   `rel-flip` (`JsNum.lt` <-> `le`, `gt` <-> `ge`: the strict/non-strict
 *   sibling), `rel-swap` (`lt` <-> `gt`, `le` <-> `ge`: the reversed
 *   operator), `const+1`/`const-1` (an off-by-one `JsNum.int` literal),
 *   `if-negate` (the branches of one `if` swapped), `eq-negate` (a number
 *   `===` emitted as `!==`), `str-eq-negate` (a string `==` outside an `if`
 *   condition emitted as `!=`), `drop-left`/`drop-right` (one operand of an
 *   `&&`/`||` dropped);
 * - model mutants (the bug classes of EV-04/EV-11 and the task list), each a
 *   buggy copy of a `TsLean` definition in a scratch module
 *   (`TsLeanCorpus/Mutant.lean`) to which EVERY corpus reference of the
 *   definition is redirected: number as Nat (saturating `sub`, `add`, `neg`),
 *   code-point string order (`sortDefaultStr`), `Int.emod` for `%`, an
 *   off-by-one `slice` end, `includes` with strict NaN, `??` as `||`, and
 *   right-to-left `find`. `lean/TsLean` itself is not rebuilt: its proofs are
 *   about the correct definitions and would stop the build.
 *
 * - post-state mutants (T-RUN-11, ADR-EL-012, ADR-EL-014): one per backward-mode
 *   declaration (a function that writes a parameter it owns: its Lean result is
 *   `JsResult (E x P) (R x P)` and its oracle entry answers `okPost`/`throwPost`),
 *   found BY STRUCTURE in the generated Lean (the `let mut p := p` of a written
 *   parameter, the post-state component of every `return`/`throwJs` tuple, the
 *   `observeBackward` list of the oracle entry), never by name:
 *   `post-ok-stale` (one parameter's post-state on the normal-completion path
 *   is its entry value: the write-back dropped), `post-throw-stale` (the same on
 *   the throw path: ADR-EL-012, JavaScript preserves a partial mutation),
 *   `post-swapped` (two parameters of one type exchange their post-states),
 *   `post-short` (the oracle's post list has one value fewer than the mutated
 *   parameters) and `post-long` (T-RUN-12, its mirror: one value more). The
 *   first three are killed by a confirmed `post/ok` / `post/throw` divergence
 *   of that declaration, `post-short` and `post-long` by a harness failure of
 *   it (a wrongly sized post is never agreement, in either direction). The
 *   targets are the backward functions of the corpus and, while it has none
 *   (the front end admits no mutated parameter yet, T-P3-10), those of the
 *   synthetic program of T-RUN-06
 *   (`packages/cli/test/support/drt-post-state-program.ts`), built in a scratch
 *   Lake workspace of its own. A post class with no target is a failure
 *   (exit 1), never a silent pass.
 *   FALLBACK RULE (T-RUN-12, decision (a): the corpus is authoritative): the
 *   synthetic program replaces the corpus as a WHOLE, and only while the corpus
 *   has no backward function at all; it never stands in for one class. A corpus
 *   with backward functions but none of some shape (say none that throws after
 *   a write) has zero DRT coverage of that shape, and a per-class fallback
 *   would score the harness on the synthetic program and report green, hiding
 *   the hole the exit exists to show. The `0 targets` line names the shape the
 *   class needs. A test pins it (`tests/drt-mutation-post-state.test.ts`).
 *
 * A corpus mutant is killed by a confirmed divergence or, since T-P4-13, by
 * the outside pin (EL-COMP-009 §8.6, kind `outside-drift`): a declaration
 * whose outside count of a reason rises above the unmutated run's, the check
 * check-step 80 makes against the committed PR report (`judgeCorpusRun`).
 *
 * Under the PR profile (the default), a corpus mutant that survives it is run
 * again under the nightly profile (T-P4-28: the same seed, the case stream
 * extended to the nightly count, judged against an unmutated nightly run of
 * the same modules): TSL-S3 is the nightly configuration, and a defect that
 * the PR profile's 200 cases miss but the nightly run catches is caught by
 * the harness. Such a kill records `profile: "nightly"` (and the PR run as
 * `pr`); the totals count it apart (`killedNightly`). A mutant that survives
 * both keeps its PR record with the nightly one as `nightly`. Registered
 * equivalent mutants are escalated too, so a claim the nightly run refutes
 * fails the run.
 *
 * A translator mutant whose declaration no compared case can reach (the
 * declaration and every declaration that names it, transitively, have no
 * compared case in the unmutated run: say a declaration the gate does not
 * run, with nothing that calls it) is `uncompared`, as a mutant whose
 * modules have no compared case is (T-P4-28).
 *
 * A mutant whose target does not occur in the corpus is `unreachable` (the
 * DRT gate can only see the corpus); one that does not compile is
 * `stillborn`. A surviving mutant is either listed in `EQUIVALENT` below with
 * the argument that no input distinguishes it (a listed mutant that is
 * killed is an error: the argument was wrong), or it fails the run. The
 * summary names every status, and the kill rate is over all mutants: one that
 * was not compared was not caught (T-P6-411).
 *
 * What applies a mutant, runs the gate on it and judges the result is in
 * `scripts/lib/drt-mutant-run.mjs`; what a result depends on is in
 * `scripts/lib/drt-mutation-key.mjs`.
 *
 * Output: `.reports/tsl/drt/mutation.json` (`tsl-drt-mutation/1`): per
 * mutant the status, the first divergence (declaration, kind, case index =
 * "after how many cases"), the survivors' classification, and the key of the
 * result: hashes over all it depends on, whose inputs `inputs` lists by name
 * (T-P6-402, D-35). No timings: byte-identical for one seed and one state of
 * the inputs, whatever `--jobs`, and whether a run repeated every mutant or
 * only the stale ones.
 *
 * Usage: node scripts/drt-mutation.mjs [--root dir] [--profile pr|nightly] [--seed n]
 *          [--cases n] [--only <substring of a mutant id>]... [--jobs n]
 *          [--out file] [--from report | --all] [--scope all|program] [--list] [--keep]
 *   The default run keeps each result of the committed report whose key is current
 *   and repeats the others, those that ended in an error, and each survivor whose claim
 *   came into the register or left it. `--all` repeats every
 *   one. `--scope program` also keeps, with its old key, a result that is stale only
 *   by an input all results share (the library, the harness, a version). A run with
 *   other options or another `--out` keeps nothing, unless `--from` names a report.
 *   An input that changes during the run is an error (exit 2, nothing written).
 *   A run that is not the default one (`--only`, `--profile nightly`, `--seed`, or
 *   `--cases` other than the PR count) is refused (exit 2, before any build) while
 *   `--out` is the root's committed report, the default: it needs `--out` with a
 *   scratch path. `--list` writes no report and is exempt (T-TRK-45, D-22 M5).
 *        node scripts/drt-mutation.mjs --check-fresh [--scope all|program] [--root dir] [--out file]
 *   --root dir: the repository root to read the corpus (and the synthetic
 *   program's sources) from; default: this repository. The code that runs the
 *   gate (`packages/cli`) is always this repository's; `--root` only chooses the
 *   corpus. A directory without `lean/TsLeanCorpus/Apps` is refused (exit 2). The
 *   `EQUIVALENT` claims below are arguments about this repository's corpus, so
 *   another root has none: its survivors all count, and no claim can be stale.
 * Exit: 0 (no non-equivalent survivor, no error, no
 * wrong equivalence claim, every post class has a target); 1 otherwise; 2 usage /
 * build / baseline error.
 *
 *   --check-fresh (T-RUN-07, T-TRK-45, T-P6-402, check-step 86): the gate of the
 *   committed report (`--out`, default `.reports/tsl/drt/mutation.json`, under the
 *   root). It must be complete, passing and of the default profile, seed and case
 *   count: `selection` is `[]`, the `mutants` ids are the current enumeration, once
 *   each, the `totals` are those of its `mutants`, the equivalence claims are those
 *   of the register, there is no survivor, error, or wrong or stale claim, and the
 *   key of every result is the current one. With `--scope program` (check-step 86)
 *   results that are stale only by an input all of them share are counted and named
 *   and do not fail. It builds nothing and runs no DRT; it takes a few seconds, most
 *   of them to translate the corpus.
 *   Exit 0 all of it holds; 1 a well-formed report that fails (each failing field and
 *   the regeneration command printed); 2 a missing or malformed report.
 */
import "./lib/memory-limit.mjs"
import "./lib/handed-over.mjs"
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { DEFAULT_SEED } from "../packages/cli/src/commands/drt.ts"
import { PR_CASES } from "../packages/cli/src/pipeline/drt-corpus.ts"
import * as program from "../packages/cli/test/support/drt-post-state-program.ts"
import { runMutants } from "./lib/drt-mutant-run.mjs"
import { changedInputs, mutantKeys, setHash } from "./lib/drt-mutation-key.mjs"

export { escalated, judgeCorpusRun, judgePost, postMutantTexts } from "./lib/drt-mutant-run.mjs"

const APPS = "lean/TsLeanCorpus/Apps"

/* ------------------------------------------------------------------------ */
/* The model mutants: buggy copies of TsLean definitions.                    */
/* ------------------------------------------------------------------------ */

/** `lean/TsLeanCorpus/Mutant.lean` in the scratch copy. */
export const MUTANT_LEAN = `import TsLean
/-! Scratch-only (T-P4-07, scripts/drt-mutation.mjs): buggy copies of TsLean
definitions. A model mutant redirects every corpus reference of one
definition here. Never part of the repository. -/
open TsLean

namespace TsLeanCorpus.Mutant

variable {ε α β : Type}

/-- EV-04: \`number\` modeled as \`Nat\` — a negative integer result saturates at 0. -/
def clampNat : JsNum → JsNum
  | .int i => .int (max i 0)
  | x => x

def natSub (a b : JsNum) : JsResult ε JsNum := do
  let r ← TsLean.JsNum.sub a b
  pure (clampNat r)

def natAdd (a b : JsNum) : JsResult ε JsNum := do
  let r ← TsLean.JsNum.add a b
  pure (clampNat r)

def natNeg (a : JsNum) : JsResult ε JsNum := do
  let r ← TsLean.JsNum.neg a
  pure (clampNat r)

/-- \`%\` with Lean's Euclidean \`Int.emod\` instead of the truncated \`Int.tmod\`. -/
def emod (a b : JsNum) : JsResult ε JsNum :=
  match a, b with
  | .int i, .int j => if j = 0 then pure .nan else pure (.int (Int.emod i j))
  | _, _ => TsLean.JsNum.mod a b

/-- EV-11: strings ordered by code point instead of UTF-16 code unit. -/
def codePoints : List UInt16 → List Nat
  | [] => []
  | [u] => [u.toNat]
  | u :: v :: rest =>
      if 0xD800 ≤ u.toNat ∧ u.toNat < 0xDC00 ∧ 0xDC00 ≤ v.toNat ∧ v.toNat < 0xE000 then
        (0x10000 + (u.toNat - 0xD800) * 0x400 + (v.toNat - 0xDC00)) :: codePoints rest
      else u.toNat :: codePoints (v :: rest)

def lexLtNat : List Nat → List Nat → Bool
  | [], [] => false
  | [], _ :: _ => true
  | _ :: _, [] => false
  | a :: as, b :: bs => if a < b then true else if b < a then false else lexLtNat as bs

def sortCodePoint (xs : List JsString) : List JsString :=
  xs.mergeSort (fun a b => !(lexLtNat (codePoints b.units.toList) (codePoints a.units.toList)))

/-- An off-by-one \`slice\` end bound. -/
def sliceOffByOne (xs : List α) (b e : JsNum) : JsResult ε (List α) :=
  match e with
  | .int i => TsLean.Array.slice xs b (.int (i + 1))
  | _ => TsLean.Array.slice xs b e

/-- \`includes\` with strict equality: NaN never found (SameValueZero finds it). -/
def sameValueZeroStrict (a b : JsNum) : JsResult ε Bool := TsLean.JsNum.strictEq a b

/-- \`??\` lowered like \`||\`: a present falsy left operand is replaced too. -/
class Falsy (α : Type) where
  falsy : α → Bool

instance (priority := low) : Falsy α := ⟨fun _ => false⟩
instance : Falsy JsString := ⟨fun s => s.units.size == 0⟩
instance : Falsy JsNum := ⟨fun | .int 0 => true | .nan => true | _ => false⟩
instance : Falsy Bool := ⟨fun b => !b⟩

def nullishAsOr [TsLean.Logic.Nullish β α] [Falsy α] (l : β) (r : Unit → α) : α :=
  match TsLean.Logic.Nullish.unwrap l with
  | some v => if Falsy.falsy v then r () else v
  | none => r ()

/-- Left-to-right evaluation reordered: \`find\` scans from the right. -/
def findMRightToLeft (p : α → JsResult ε Bool) (xs : List α) : JsResult ε (Option α) :=
  TsLean.Array.findM p xs.reverse

/-- \`includes\` of \`unknown\` values that never finds NaN (SameValueZero finds it). -/
def unknownIncludesNoNaN (xs : List TsLean.Unknown) (v : TsLean.Unknown) : JsResult ε Bool :=
  match v with
  | .num .nan => pure false
  | _ => TsLean.Unknown.includes xs v

/-- \`includes\` of \`unknown\` values that takes \`null\` for \`undefined\`. -/
def unknownIncludesNullish (xs : List TsLean.Unknown) (v : TsLean.Unknown) : JsResult ε Bool :=
  match v with
  | .undef => pure (xs.any (fun x => TsLean.Unknown.isUndef x || TsLean.Unknown.isNull x))
  | _ => TsLean.Unknown.includes xs v

/-! T-P6-421: a wrong answer to each question to an \`unknown\` value; \`MODEL_MUTANTS\` says which. -/

def unknownTypeofNull (v : TsLean.Unknown) : JsString :=
  match v with | .null => JsString.ofString "null" | v => TsLean.Unknown.typeOf v

def unknownTypeofArr (v : TsLean.Unknown) : JsString :=
  match v with | .arr _ => JsString.ofString "array" | v => TsLean.Unknown.typeOf v

def unknownTypeofUndef (v : TsLean.Unknown) : JsString :=
  match v with | .undef => JsString.ofString "object" | v => TsLean.Unknown.typeOf v

def unknownTypeofNaN (v : TsLean.Unknown) : JsString :=
  match v with | .num .nan => JsString.ofString "undefined" | v => TsLean.Unknown.typeOf v

def unknownIsArrayEmpty (v : TsLean.Unknown) : Bool :=
  match v with | .arr [] => false | v => TsLean.Unknown.isArray v

def unknownIsArrayEmptyObj (v : TsLean.Unknown) : Bool :=
  match v with | .obj [] => true | v => TsLean.Unknown.isArray v

def unknownIsArrayLengthObj (v : TsLean.Unknown) : Bool :=
  match v with | .obj fs => fs.any (fun p => p.1 == JsString.ofString "0") | v => TsLean.Unknown.isArray v

def unknownIsNullLoose (v : TsLean.Unknown) : Bool :=
  match v with | .undef => true | v => TsLean.Unknown.isNull v

def unknownIsNullFalsy (v : TsLean.Unknown) : Bool :=
  match v with | .bool false => true | .num (.int 0) => true | .str s => s.units.size == 0 | v => TsLean.Unknown.isNull v

def unknownIsUndefLoose (v : TsLean.Unknown) : Bool :=
  match v with | .null => true | v => TsLean.Unknown.isUndef v

def unknownGetPropFirst (v : TsLean.Unknown) (k : JsString) : JsResult ε TsLean.Unknown :=
  match v with | .obj ((_, x) :: _) => pure x | v => TsLean.Unknown.getProp v k

def unknownGetPropMissing (v : TsLean.Unknown) (k : JsString) : JsResult ε TsLean.Unknown :=
  match v with | .obj fs => pure (match fs.find? (fun p => decide (p.1 = k)) with | some p => p.2 | none => .undef) | v => TsLean.Unknown.getProp v k

def unknownGetPropProto (v : TsLean.Unknown) (k : JsString) : JsResult ε TsLean.Unknown :=
  if k = JsString.ofString "__proto__" then pure .undef else TsLean.Unknown.getProp v k

def unknownGetPropNullUndef (v : TsLean.Unknown) (k : JsString) : JsResult ε TsLean.Unknown :=
  do let r ← TsLean.Unknown.getProp v k; pure (match r with | .null => .undef | r => r)

def unknownHasOwnChain (v : TsLean.Unknown) (k : JsString) : JsResult ε Bool :=
  do let r ← TsLean.Unknown.hasOwn v k; pure (r || TsLean.Unknown.objectPrototypeKeys.any (fun s => decide (JsString.ofString s = k)))

def unknownHasOwnUndef (v : TsLean.Unknown) (k : JsString) : JsResult ε Bool :=
  match v with | .obj fs => pure (fs.any (fun p => decide (p.1 = k) && !TsLean.Unknown.isUndef p.2)) | v => TsLean.Unknown.hasOwn v k

def unknownHasOwnProto (v : TsLean.Unknown) (k : JsString) : JsResult ε Bool :=
  if k = JsString.ofString "__proto__" then pure false else TsLean.Unknown.hasOwn v k

def unknownHasOwnNoLength (v : TsLean.Unknown) (k : JsString) : JsResult ε Bool :=
  match v with | .arr _ => if k = JsString.ofString "length" then pure false else TsLean.Unknown.hasOwn v k | v => TsLean.Unknown.hasOwn v k

def unknownHasOwnNoElement (v : TsLean.Unknown) (k : JsString) : JsResult ε Bool :=
  match v with | .arr _ => pure (decide (k = JsString.ofString "length")) | v => TsLean.Unknown.hasOwn v k

def unknownKeysDropLast (v : TsLean.Unknown) : JsResult ε (List JsString) :=
  do let r ← TsLean.Unknown.keys v; pure r.dropLast

def unknownKeysReverse (v : TsLean.Unknown) : JsResult ε (List JsString) :=
  do let r ← TsLean.Unknown.keys v; pure r.reverse

def unknownKeysNoProto (v : TsLean.Unknown) : JsResult ε (List JsString) :=
  do let r ← TsLean.Unknown.keys v; pure (r.filter (fun k => k != JsString.ofString "__proto__"))

def unknownValuesDropLast (v : TsLean.Unknown) : JsResult ε (List TsLean.Unknown) :=
  do let r ← TsLean.Unknown.values v; pure r.dropLast

def unknownValuesNoUndef (v : TsLean.Unknown) : JsResult ε (List TsLean.Unknown) :=
  do let r ← TsLean.Unknown.values v; pure (r.filter (fun x => !TsLean.Unknown.isUndef x))

def unknownAsObjNoProto (v : TsLean.Unknown) : Option (JsMap TsLean.Unknown) :=
  match v with | .obj fs => TsLean.Unknown.asObj (.obj (fs.filter (fun p => p.1 != JsString.ofString "__proto__"))) | v => TsLean.Unknown.asObj v

def unknownAsObjReverse (v : TsLean.Unknown) : Option (JsMap TsLean.Unknown) :=
  match v with | .obj fs => TsLean.Unknown.asObj (.obj fs.reverse) | v => TsLean.Unknown.asObj v

def unknownIncludesStructural (xs : List TsLean.Unknown) (v : TsLean.Unknown) : JsResult ε Bool :=
  pure (xs.any (· == v))

def unknownIncludesFirst (xs : List TsLean.Unknown) (v : TsLean.Unknown) : JsResult ε Bool :=
  TsLean.Unknown.includes (xs.take 1) v

def unknownHasPropertyOwnOnly (v : TsLean.Unknown) (k : JsString) : Option Bool :=
  match v with | .obj fs => some (fs.any (fun p => decide (p.1 = k))) | v => TsLean.Unknown.hasProperty v k

def unknownHasPropertyProtoOnly (v : TsLean.Unknown) (k : JsString) : Option Bool :=
  match v with | .obj _ => some (TsLean.Unknown.objectPrototypeKeys.any (fun s => decide (JsString.ofString s = k))) | v => TsLean.Unknown.hasProperty v k

def unknownHasPropertyUndef (v : TsLean.Unknown) (k : JsString) : Option Bool :=
  match v with | .obj fs => some (fs.any (fun p => decide (p.1 = k) && !TsLean.Unknown.isUndef p.2) || TsLean.Unknown.objectPrototypeKeys.any (fun s => decide (JsString.ofString s = k))) | v => TsLean.Unknown.hasProperty v k

def unknownHasPropertyNoProto (v : TsLean.Unknown) (k : JsString) : Option Bool :=
  if k = JsString.ofString "__proto__" then (match v with | .obj fs => some (fs.any (fun p => decide (p.1 = k))) | v => TsLean.Unknown.hasProperty v k) else TsLean.Unknown.hasProperty v k

def unknownHasPropertyAlways (v : TsLean.Unknown) (k : JsString) : Option Bool :=
  match v with | .obj _ => some true | v => TsLean.Unknown.hasProperty v k

def unknownIncludesNullishOther (xs : List TsLean.Unknown) (v : TsLean.Unknown) : JsResult ε Bool :=
  match v with | .null => pure (xs.any (fun x => TsLean.Unknown.isUndef x || TsLean.Unknown.isNull x)) | v => TsLean.Unknown.includes xs v

/-- A number \`===\` emitted as \`!==\`. -/
def strictNe (a b : JsNum) : JsResult ε Bool := do
  let r ← TsLean.JsNum.strictEq a b
  pure (!r)

end TsLeanCorpus.Mutant
`

/** Each model mutant: the library definition every corpus reference of
 * which is redirected, and the bug class it seeds. */
export const MODEL_MUTANTS = [
  { op: "nat-sub", target: "TsLean.JsNum.sub", replacement: "TsLeanCorpus.Mutant.natSub", bug: "number modeled as Nat: a - b saturates at 0 (EV-04)" },
  { op: "nat-add", target: "TsLean.JsNum.add", replacement: "TsLeanCorpus.Mutant.natAdd", bug: "number modeled as Nat: a negative a + b saturates at 0 (EV-04)" },
  { op: "nat-neg", target: "TsLean.JsNum.neg", replacement: "TsLeanCorpus.Mutant.natNeg", bug: "number modeled as Nat: -a saturates at 0 (EV-04)" },
  { op: "code-point-sort", target: "TsLean.Array.sortDefaultStr", replacement: "TsLeanCorpus.Mutant.sortCodePoint", bug: "default string sort by code point instead of UTF-16 code unit (EV-11)" },
  { op: "emod", target: "TsLean.JsNum.mod", replacement: "TsLeanCorpus.Mutant.emod", bug: "% with Int.emod instead of Int.tmod" },
  { op: "slice-off-by-one", target: "TsLean.Array.slice", replacement: "TsLeanCorpus.Mutant.sliceOffByOne", bug: "slice end bound off by one" },
  { op: "includes-strict-nan", target: "TsLean.Array.sameValueZeroNumM", replacement: "TsLeanCorpus.Mutant.sameValueZeroStrict", bug: "includes with strict NaN equality instead of SameValueZero" },
  { op: "nullish-as-or", target: "TsLean.Logic.nullish", replacement: "TsLeanCorpus.Mutant.nullishAsOr", bug: "?? lowered like || (a present falsy left operand replaced)" },
  // T-P6-412: two defects of a value typed `unknown` that a first generator did not see in 5,800 cases.
  { op: "unknown-includes-no-nan", target: "TsLean.Unknown.includes", replacement: "TsLeanCorpus.Mutant.unknownIncludesNoNaN", bug: "includes of unknown values with strict NaN equality" },
  { op: "unknown-includes-nullish", target: "TsLean.Unknown.includes", replacement: "TsLeanCorpus.Mutant.unknownIncludesNullish", bug: "includes of unknown values takes null for undefined" },
  // T-P6-421: a defect of each question to an `unknown`; `fixtures/apps/unknown-questions.ts` asks each on its own.
  { op: "unknown-typeof-null", target: "TsLean.Unknown.typeOf", replacement: "TsLeanCorpus.Mutant.unknownTypeofNull", bug: 'typeof null is "null"' },
  { op: "unknown-typeof-arr", target: "TsLean.Unknown.typeOf", replacement: "TsLeanCorpus.Mutant.unknownTypeofArr", bug: 'typeof [] is "array"' },
  { op: "unknown-typeof-undef", target: "TsLean.Unknown.typeOf", replacement: "TsLeanCorpus.Mutant.unknownTypeofUndef", bug: 'typeof undefined is "object"' },
  { op: "unknown-typeof-na-n", target: "TsLean.Unknown.typeOf", replacement: "TsLeanCorpus.Mutant.unknownTypeofNaN", bug: 'typeof NaN is "undefined"' },
  { op: "unknown-is-array-empty", target: "TsLean.Unknown.isArray", replacement: "TsLeanCorpus.Mutant.unknownIsArrayEmpty", bug: 'Array.isArray([]) is false' },
  { op: "unknown-is-array-empty-obj", target: "TsLean.Unknown.isArray", replacement: "TsLeanCorpus.Mutant.unknownIsArrayEmptyObj", bug: 'Array.isArray({}) is true' },
  { op: "unknown-is-array-length-obj", target: "TsLean.Unknown.isArray", replacement: "TsLeanCorpus.Mutant.unknownIsArrayLengthObj", bug: 'an object with the key "0" is a list' },
  { op: "unknown-is-null-loose", target: "TsLean.Unknown.isNull", replacement: "TsLeanCorpus.Mutant.unknownIsNullLoose", bug: 'v === null holds of undefined' },
  { op: "unknown-is-null-falsy", target: "TsLean.Unknown.isNull", replacement: "TsLeanCorpus.Mutant.unknownIsNullFalsy", bug: 'v === null holds of false, 0 and ""' },
  { op: "unknown-is-undef-loose", target: "TsLean.Unknown.isUndef", replacement: "TsLeanCorpus.Mutant.unknownIsUndefLoose", bug: 'v === undefined holds of null' },
  { op: "unknown-get-prop-first", target: "TsLean.Unknown.getProp", replacement: "TsLeanCorpus.Mutant.unknownGetPropFirst", bug: 'v[k] is the first value of the object' },
  { op: "unknown-get-prop-missing", target: "TsLean.Unknown.getProp", replacement: "TsLeanCorpus.Mutant.unknownGetPropMissing", bug: 'v[k] of a key that is not there is undefined, "toString" too' },
  { op: "unknown-get-prop-proto", target: "TsLean.Unknown.getProp", replacement: "TsLeanCorpus.Mutant.unknownGetPropProto", bug: 'v["__proto__"] of an own key is undefined' },
  { op: "unknown-get-prop-null-undef", target: "TsLean.Unknown.getProp", replacement: "TsLeanCorpus.Mutant.unknownGetPropNullUndef", bug: 'a null read by its key is undefined' },
  { op: "unknown-has-own-chain", target: "TsLean.Unknown.hasOwn", replacement: "TsLeanCorpus.Mutant.unknownHasOwnChain", bug: 'Object.hasOwn finds the names of Object.prototype' },
  { op: "unknown-has-own-undef", target: "TsLean.Unknown.hasOwn", replacement: "TsLeanCorpus.Mutant.unknownHasOwnUndef", bug: 'Object.hasOwn does not find a key that holds undefined' },
  { op: "unknown-has-own-proto", target: "TsLean.Unknown.hasOwn", replacement: "TsLeanCorpus.Mutant.unknownHasOwnProto", bug: 'Object.hasOwn never finds "__proto__"' },
  { op: "unknown-has-own-no-length", target: "TsLean.Unknown.hasOwn", replacement: "TsLeanCorpus.Mutant.unknownHasOwnNoLength", bug: 'Object.hasOwn(list, "length") is false' },
  { op: "unknown-has-own-no-element", target: "TsLean.Unknown.hasOwn", replacement: "TsLeanCorpus.Mutant.unknownHasOwnNoElement", bug: 'Object.hasOwn(list, "0") is false' },
  { op: "unknown-keys-drop-last", target: "TsLean.Unknown.keys", replacement: "TsLeanCorpus.Mutant.unknownKeysDropLast", bug: 'Object.keys leaves out the last key' },
  { op: "unknown-keys-reverse", target: "TsLean.Unknown.keys", replacement: "TsLeanCorpus.Mutant.unknownKeysReverse", bug: 'Object.keys in the reverse order' },
  { op: "unknown-keys-no-proto", target: "TsLean.Unknown.keys", replacement: "TsLeanCorpus.Mutant.unknownKeysNoProto", bug: 'Object.keys leaves out "__proto__"' },
  { op: "unknown-values-drop-last", target: "TsLean.Unknown.values", replacement: "TsLeanCorpus.Mutant.unknownValuesDropLast", bug: 'Object.values leaves out the last value' },
  { op: "unknown-values-no-undef", target: "TsLean.Unknown.values", replacement: "TsLeanCorpus.Mutant.unknownValuesNoUndef", bug: 'Object.values leaves out undefined' },
  { op: "unknown-as-obj-no-proto", target: "TsLean.Unknown.asObj", replacement: "TsLeanCorpus.Mutant.unknownAsObjNoProto", bug: 'an object read as a Record loses its key "__proto__"' },
  { op: "unknown-as-obj-reverse", target: "TsLean.Unknown.asObj", replacement: "TsLeanCorpus.Mutant.unknownAsObjReverse", bug: 'an object read as a Record has its keys in the reverse order' },
  { op: "unknown-includes-structural", target: "TsLean.Unknown.includes", replacement: "TsLeanCorpus.Mutant.unknownIncludesStructural", bug: 'includes compares two objects by their contents' },
  { op: "unknown-includes-first", target: "TsLean.Unknown.includes", replacement: "TsLeanCorpus.Mutant.unknownIncludesFirst", bug: 'includes looks at the first element only' },
  { op: "unknown-has-property-own-only", target: "TsLean.Unknown.hasProperty", replacement: "TsLeanCorpus.Mutant.unknownHasPropertyOwnOnly", bug: 'k in v finds own keys only' },
  { op: "unknown-has-property-proto-only", target: "TsLean.Unknown.hasProperty", replacement: "TsLeanCorpus.Mutant.unknownHasPropertyProtoOnly", bug: 'k in v finds the names of Object.prototype only' },
  { op: "unknown-has-property-undef", target: "TsLean.Unknown.hasProperty", replacement: "TsLeanCorpus.Mutant.unknownHasPropertyUndef", bug: 'k in v does not find a key that holds undefined' },
  { op: "unknown-has-property-no-proto", target: "TsLean.Unknown.hasProperty", replacement: "TsLeanCorpus.Mutant.unknownHasPropertyNoProto", bug: '"__proto__" in v is false' },
  { op: "unknown-has-property-always", target: "TsLean.Unknown.hasProperty", replacement: "TsLeanCorpus.Mutant.unknownHasPropertyAlways", bug: 'k in v is always true' },
  { op: "unknown-includes-nullish-other", target: "TsLean.Unknown.includes", replacement: "TsLeanCorpus.Mutant.unknownIncludesNullishOther", bug: 'includes takes undefined for null' },
  { op: "find-right-to-left", target: "TsLean.Array.findM", replacement: "TsLeanCorpus.Mutant.findMRightToLeft", bug: "left-to-right evaluation reordered: find scans from the right" },
]

/* ------------------------------------------------------------------------ */
/* Survivors that no input can kill, with the argument.                      */
/* ------------------------------------------------------------------------ */

/** Mutant id → why no input distinguishes it from the original. A listed
 * mutant that is killed fails the run (the argument was wrong); an unlisted
 * survivor fails the run. Ids are stable across regenerations
 * that keep the declaration (module#declaration:operator:occurrence). */
export const EQUIVALENT = {
  "apps/field-path-shape.ts#compareShapes:rel-flip:lt->le:0":
    "`a.reach < b.reach` is evaluated only after `a.reach === b.reach` answered false. `JsNum.lt` and `JsNum.le` differ only on operands the model orders as equal (the same `int`, or the same infinity), and on exactly those `strictEq` answered true and the function returned \"Equal\"; NaN makes both false; a `frac` pair fails `nonIntegral` at `strictEq` first.",
  "apps/field-path-shape.ts#isStrictPrefix:rel-flip:lt->le:0":
    "`isStrictPrefix` is not exported; its only callers (`compareShapes`, through `compareFieldPaths`) call it after `samePath(a.path, b.path)` answered false. `<` and `<=` on the lengths differ only for equal lengths, and two equal-length paths that are not `samePath` differ at some index, so the `every` over the segments answers false either way (for both argument orders).",
  "apps/security-label.ts#covers:const-1:0":
    "`narrower.length === 0` becomes `narrower.length === -1`, which never holds (a length is >= 0); the guarded branch returns true, which is also what the `every` below returns for the empty `narrower` (vacuous), and a non-empty `narrower` never took the branch.",
  // T-P6-434.
  "apps/unknown-questions.ts#plain:drop-left-and:0":
    "`plain` is not exported and has one call, in `stillPlain`, as `isPlainObject(v) && plain(v)`: each value it gets passes all three tests, so it answers true with any two of them as with three. It is there to ask the questions of the type a test gives to a value, not for its answer.",
  "apps/unknown-questions.ts#plain:drop-right-and:0":
    "`plain` is not exported and has one call, in `stillPlain`, as `isPlainObject(v) && plain(v)`: each value it gets passes all three tests, so it answers true with any two of them as with three. It is there to ask the questions of the type a test gives to a value, not for its answer.",
  "apps/unknown-questions.ts#plain:drop-left-and:1":
    "`plain` is not exported and has one call, in `stillPlain`, as `isPlainObject(v) && plain(v)`: each value it gets passes all three tests, so it answers true with any two of them as with three. It is there to ask the questions of the type a test gives to a value, not for its answer.",
  "apps/unknown-questions.ts#plain:drop-right-and:1":
    "`plain` is not exported and has one call, in `stillPlain`, as `isPlainObject(v) && plain(v)`: each value it gets passes all three tests, so it answers true with any two of them as with three. It is there to ask the questions of the type a test gives to a value, not for its answer.",
  // T-P6-412: the functions that take an `unknown` run. TypeScript narrows a value only by a test it can read, so these modules test twice.
  "apps/field-path-project.ts#isPlainObject:drop-left-and:0":
    "`isPlainObject` is not exported and has one call, in `projectRec`, behind `if (!(typeof child === \"object\" && child !== null && !Array.isArray(child))) return`: each value it gets passes all three tests, so it answers true with any two of them as with three.",
  "apps/field-path-project.ts#isPlainObject:drop-right-and:0":
    "`isPlainObject` is not exported and has one call, in `projectRec`, behind `if (!(typeof child === \"object\" && child !== null && !Array.isArray(child))) return`: each value it gets passes all three tests, so it answers true with any two of them as with three.",
  "apps/field-path-project.ts#isPlainObject:drop-left-and:1":
    "`isPlainObject` is not exported and has one call, in `projectRec`, behind `if (!(typeof child === \"object\" && child !== null && !Array.isArray(child))) return`: each value it gets passes all three tests, so it answers true with any two of them as with three.",
  "apps/field-path-project.ts#isPlainObject:drop-right-and:1":
    "`isPlainObject` is not exported and has one call, in `projectRec`, behind `if (!(typeof child === \"object\" && child !== null && !Array.isArray(child))) return`: each value it gets passes all three tests, so it answers true with any two of them as with three.",
  "apps/field-path-project.ts#projectRec:drop-left-and:0":
    "The guard on `value`, a dictionary, is emitted as `(true && true) && !false`: the type decides each test, and each operand is true. Without one of them the condition is still true.",
  "apps/field-path-project.ts#projectRec:drop-right-and:0":
    "The guard on `value`, a dictionary, is emitted as `(true && true) && !false`: the type decides each test, and each operand is true. Without one of them the condition is still true.",
  "apps/field-path-project.ts#projectRec:drop-left-and:1":
    "The guard on `value`, a dictionary, is emitted as `(true && true) && !false`: the type decides each test, and each operand is true. Without one of them the condition is still true.",
  "apps/field-path-project.ts#projectRec:drop-right-and:1":
    "The guard on `value`, a dictionary, is emitted as `(true && true) && !false`: the type decides each test, and each operand is true. Without one of them the condition is still true.",
  "apps/field-path-project.ts#projectRec:const-1:2":
    "In the filter for `deeper`, the length test of the second operand becomes `t.length === 0`. `grantsWhole(tails)` answered false, so no tail is empty and none is `[\"**\"]`: the operand is true for each tail as it was (`t[0] !== \"**\"` for a tail of one part, the constant for a longer one), and the constant that the mutant compares is not `\"**\"` either.",
  "apps/field-path-project.ts#projectRec:const+1:3":
    "In the filter for `deeper`, the second operand reads `t[1]` for a tail of one part, which is absent and so not `\"**\"`. `t[0]` is not `\"**\"` there either, since `grantsWhole(tails)` answered false: the operand is true both ways.",
  "apps/field-path-project.ts#projectRec:const-1:3":
    "In the filter for `deeper`, the second operand reads `t[-1]` for a tail of one part, which is absent and so not `\"**\"`. `t[0]` is not `\"**\"` there either, since `grantsWhole(tails)` answered false: the operand is true both ways.",
  "apps/field-path-project.ts#projectRec:drop-left-and:4":
    "A child that is no plain object and passes the weaker guard goes on to `if (isPlainObject(child))`, which is false, and then to the last line of the callback: `starOne ? [key, child] : undefined`, the value the guard returns.",
  "apps/field-path-project.ts#projectRec:drop-right-and:4":
    "A child that is no plain object and passes the weaker guard goes on to `if (isPlainObject(child))`, which is false, and then to the last line of the callback: `starOne ? [key, child] : undefined`, the value the guard returns.",
  "apps/field-path-project.ts#projectRec:drop-left-and:5":
    "A child that is no plain object and passes the weaker guard goes on to `if (isPlainObject(child))`, which is false, and then to the last line of the callback: `starOne ? [key, child] : undefined`, the value the guard returns.",
  "apps/field-path-project.ts#projectRec:drop-right-and:5":
    "A child that is no plain object and passes the weaker guard goes on to `if (isPlainObject(child))`, which is false, and then to the last line of the callback: `starOne ? [key, child] : undefined`, the value the guard returns.",
  "apps/field-path-project.ts#projectRec:if-negate:15":
    "The last line of the callback is reached by no child: one that is no plain object returned at the guard, and any other enters `if (isPlainObject(child))`, whose two paths return.",
  "apps/iterative-json-depth-guard.ts#isPlainObject:drop-right-and:1":
    "`isPlainObject` is not exported and has one call, in the `else` of `Array.isArray(frame.value)`: it never gets an array, so `!Array.isArray(value)` is true there.",
  "apps/iterative-json-depth-guard.ts#exceedsJsonDepth:rel-flip:gt->ge:0":
    "`stack.length > 0` becomes `>= 0`, which holds for the empty stack too. `pop` then gives `undefined` and the next line breaks out of the loop, to the same `return false`.",
  "apps/iterative-json-depth-guard.ts#exceedsJsonDepth:const-1:1":
    "`stack.length > 0` becomes `> -1`: as `rel-flip:gt->ge:0`, the empty stack enters the loop once and `frame === undefined` breaks.",
  "apps/json-depth-guard.ts#exceedsJsonDepthRec:drop-right-and:1":
    "The third operand is `!Array.isArray(value)`, after `if (Array.isArray(value)) return`: it is true for each value that gets there.",
  "apps/json-get-by-path.ts#isPlainObject:drop-left-and:0":
    "`isPlainObject` is not exported and has one call, in `getByPathAt`, whose first line inside repeats the same three tests. A value that passes the weaker function fails that repetition and returns `undefined`, as after the call.",
  "apps/json-get-by-path.ts#isPlainObject:drop-right-and:0":
    "`isPlainObject` is not exported and has one call, in `getByPathAt`, whose first line inside repeats the same three tests. A value that passes the weaker function fails that repetition and returns `undefined`, as after the call.",
  "apps/json-get-by-path.ts#isPlainObject:drop-left-and:1":
    "`isPlainObject` is not exported and has one call, in `getByPathAt`, whose first line inside repeats the same three tests. A value that passes the weaker function fails that repetition and returns `undefined`, as after the call.",
  "apps/json-get-by-path.ts#isPlainObject:drop-right-and:1":
    "`isPlainObject` is not exported and has one call, in `getByPathAt`, whose first line inside repeats the same three tests. A value that passes the weaker function fails that repetition and returns `undefined`, as after the call.",
  "apps/json-get-by-path.ts#getByPathAt:drop-left-and:0":
    "The inner condition repeats what `isPlainObject(current)` just answered true for: each operand is true for each value that gets there.",
  "apps/json-get-by-path.ts#getByPathAt:drop-right-and:0":
    "The inner condition repeats what `isPlainObject(current)` just answered true for: each operand is true for each value that gets there.",
  "apps/json-get-by-path.ts#getByPathAt:drop-left-and:1":
    "The inner condition repeats what `isPlainObject(current)` just answered true for: each operand is true for each value that gets there.",
  "apps/json-get-by-path.ts#getByPathAt:drop-right-and:1":
    "The inner condition repeats what `isPlainObject(current)` just answered true for: each operand is true for each value that gets there.",
  // T-P4-28 (after T-P5-11 made the gate run Effect functions): `genRow`'s guard reads `n = lookup(key)`, and `lookup`
  // answers `key * 10` for a key above 0. `model:nat-sub` was registered here while `transfer` was not run; T-P5-11's
  // run of `transfer` kills it (a debit that makes a later account of the same name negative), so it is a kill, not a claim.
  "apps/workflow-effect-rows.ts#genRow:const+1:0":
    "`n > 100` becomes `n > 101`; they differ only for `n` in (100, 101]. `n` is `lookup(key)`'s success, `JsNum.mul key (int 10)` after `key <= 0` failed: an `int` key gives a multiple of 10 (never 101, and no `int` lies strictly between 100 and 101), NaN gives NaN (both false), an infinity gives the same infinity (both true or both false), a `frac` key fails `nonIntegral` at `key <= 0` (outside, before the guard), and an unsafe product fails `unsafeNumber` in both. JavaScript's `10.1 * 10 === 101` is such a key, but the model has no fraction that becomes an integer, so no compared input reaches the difference.",
}

/* ------------------------------------------------------------------------ */
/* Enumeration.                                                              */
/* ------------------------------------------------------------------------ */

const REL_FLIP = { lt: "le", le: "lt", gt: "ge", ge: "gt" }
const REL_SWAP = { lt: "gt", gt: "lt", le: "ge", ge: "le" }

/** The end of the balanced group opening at `s[i]` ('(' → index of its ')'). */
function closeParen(s, i) {
  let depth = 0
  for (let j = i; j < s.length; j += 1) {
    if (s[j] === "(") depth += 1
    else if (s[j] === ")") {
      depth -= 1
      if (depth === 0) return j
    }
  }
  return -1
}

function openParen(s, i) {
  let depth = 0
  for (let j = i; j >= 0; j -= 1) {
    if (s[j] === ")") depth += 1
    else if (s[j] === "(") {
      depth -= 1
      if (depth === 0) return j
    }
  }
  return -1
}

const ATOM = /[A-Za-z0-9_.'«»!]/

/** The operand of a binary operator ending at `end` (inclusive), scanning
 * left over identifier characters and balanced groups. */
function leftOperand(s, end) {
  let j = end
  while (j >= 0 && s[j] === " ") j -= 1
  const stop = j
  while (j >= 0) {
    if (s[j] === ")") {
      const o = openParen(s, j)
      if (o < 0) return null
      j = o - 1
    } else if (ATOM.test(s[j])) j -= 1
    else break
  }
  return j + 1 <= stop ? { start: j + 1, end: stop } : null
}

function rightOperand(s, start) {
  let j = start
  while (j < s.length && s[j] === " ") j += 1
  const first = j
  while (j < s.length) {
    if (s[j] === "(") {
      const c = closeParen(s, j)
      if (c < 0) return null
      j = c + 1
    } else if (ATOM.test(s[j])) j += 1
    else break
  }
  return j - 1 >= first ? { start: first, end: j - 1 } : null
}

/** The condition of the `if` whose keyword starts at `i`: from after `if `
 * to the ` then` at bracket depth 0 on the same line. */
function ifCondition(s, i) {
  let depth = 0
  const from = i + 3
  for (let j = from; j < s.length; j += 1) {
    if (s[j] === "(") depth += 1
    else if (s[j] === ")") depth -= 1
    else if (depth === 0 && s.startsWith(" then", j)) return { start: from, end: j - 1 }
  }
  return null
}

/** Every mutation site of one generated corpus file (its text), in file
 * order. `module`: the TypeScript path the file was generated from. */
export function enumerateFile(text, file) {
  const lines = text.split("\n")
  const source = /^-- generated from (\S+)/m.exec(text)?.[1] ?? file
  const mutants = []
  const counters = new Map()
  let decl = "(module)"
  const add = (lineNo, op, original, mutated, extra = {}) => {
    const key = `${decl}:${op}`
    const k = counters.get(key) ?? 0
    counters.set(key, k + 1)
    mutants.push({ id: `${source}#${decl}:${op}:${k}`, kind: "translator", op, file, line: lineNo + 1, module: source, decl, original, mutated, ...extra })
  }
  lines.forEach((line, n) => {
    const d = /^(?:private |partial |protected |noncomputable )*def\s+([^\s{(:]+)/.exec(line)
    if (d !== null) decl = d[1]
    if (/^\s*--/.test(line) || /^(structure|inductive|import|namespace|end|open)\b/.test(line)) return
    const replaceAt = (start, end, text) => `${line.slice(0, start)}${text}${line.slice(end + 1)}`
    // relational operators
    for (const m of line.matchAll(/TsLean\.JsNum\.(lt|le|gt|ge)\b/g)) {
      const op = m[1]
      const at = m.index + "TsLean.JsNum.".length
      add(n, `rel-flip:${op}->${REL_FLIP[op]}`, line, replaceAt(at, at + op.length - 1, REL_FLIP[op]))
      add(n, `rel-swap:${op}->${REL_SWAP[op]}`, line, replaceAt(at, at + op.length - 1, REL_SWAP[op]))
    }
    // number equality emitted negated
    for (const m of line.matchAll(/TsLean\.JsNum\.strictEq\b/g)) {
      add(n, "eq-negate", line, replaceAt(m.index, m.index + m[0].length - 1, "TsLeanCorpus.Mutant.strictNe"), { needsMutantModule: true })
    }
    // off-by-one integer literals
    for (const m of line.matchAll(/TsLean\.JsNum\.int (\(-\d+\)|\d+)/g)) {
      const value = BigInt(m[1].replace(/[()]/g, ""))
      const at = m.index + "TsLean.JsNum.int ".length
      const lit = (v) => (v < 0n ? `(${v})` : `${v}`)
      add(n, "const+1", line, replaceAt(at, at + m[1].length - 1, lit(value + 1n)))
      add(n, "const-1", line, replaceAt(at, at + m[1].length - 1, lit(value - 1n)))
    }
    // swapped branches: one `if` condition negated
    for (const m of line.matchAll(/\bif (?!let\b)/g)) {
      const c = ifCondition(line, m.index)
      if (c === null) continue
      const cond = line.slice(c.start, c.end + 1)
      add(n, "if-negate", line, replaceAt(c.start, c.end, `¬(${cond})`))
    }
    // string equality outside an `if` condition emitted as `!=`
    const ifSpans = [...line.matchAll(/\bif (?!let\b)/g)].map((m) => ifCondition(line, m.index)).filter((c) => c !== null)
    for (const m of line.matchAll(/ == /g)) {
      if (ifSpans.some((c) => m.index >= c.start && m.index <= c.end)) continue
      add(n, "str-eq-negate", line, replaceAt(m.index, m.index + 3, " != "))
    }
    // dropped conjunct / disjunct
    for (const m of line.matchAll(/ (&&|\|\|) /g)) {
      const l = leftOperand(line, m.index - 1)
      const r = rightOperand(line, m.index + m[0].length)
      if (l === null || r === null) continue
      const name = m[1] === "&&" ? "and" : "or"
      add(n, `drop-left-${name}`, line, `${line.slice(0, l.start)}${line.slice(r.start)}`)
      add(n, `drop-right-${name}`, line, `${line.slice(0, l.end + 1)}${line.slice(r.end + 1)}`)
    }
  })
  return mutants
}

/** The model mutants that apply to the corpus: one per library definition,
 * redirecting every corpus reference (all files at once). */
export function enumerateModel(files) {
  return MODEL_MUTANTS.map((m) => {
    const re = new RegExp(`${m.target.replace(/\./g, "\\.")}(?![A-Za-z0-9_'])`, "g")
    const edits = files.flatMap(({ file, text }) => {
      const hits = [...text.matchAll(re)].length
      return hits === 0 ? [] : [{ file, hits, text: text.replace(re, m.replacement) }]
    })
    return { id: `model:${m.op}`, kind: "model", op: m.op, bug: m.bug, target: m.target, edits, needsMutantModule: true }
  })
}

/* ------------------------------------------------------------------------ */
/* Post-state mutants (T-RUN-11).                                            */
/* ------------------------------------------------------------------------ */

/** The five post-state mutant classes, in report order. */
export const POST_OPS = ["post-ok-stale", "post-throw-stale", "post-swapped", "post-short", "post-long"]

/** The divergence kinds that kill each class: a confirmed divergence of the
 * mutated declaration itself (`post-short`: a harness failure of it). */
export const POST_EXPECTED = {
  "post-ok-stale": ["post/ok"],
  "post-throw-stale": ["post/throw"],
  "post-swapped": ["post/ok", "post/throw"],
  "post-short": ["harness"],
  "post-long": ["harness"],
}

/** The end of the string literal opening at `s[i]` (index after its closing quote). */
function skipString(s, i) {
  for (let j = i + 1; j < s.length; j += 1) {
    if (s[j] === "\\") j += 1
    else if (s[j] === '"') return j + 1
  }
  return s.length
}

/** The index of the bracket closing the group opened at `s[open]` (`(`, `[`, `{`), skipping string literals; -1 if unbalanced. */
function groupEnd(s, open) {
  let depth = 0
  for (let j = open; j < s.length; j += 1) {
    const c = s[j]
    if (c === '"') j = skipString(s, j) - 1
    else if (c === "(" || c === "[" || c === "{") depth += 1
    else if (c === ")" || c === "]" || c === "}") {
      depth -= 1
      if (depth === 0) return j
    }
  }
  return -1
}

/** The trimmed items of `s[from, to)` split at the commas of bracket depth 0, as `{ start, end }` (end exclusive). */
function splitTop(s, from, to) {
  const items = []
  let depth = 0
  let start = from
  const push = (end) => {
    let a = start
    let b = end
    while (a < b && s[a] === " ") a += 1
    while (b > a && s[b - 1] === " ") b -= 1
    items.push({ start: a, end: b })
  }
  for (let j = from; j < to; j += 1) {
    const c = s[j]
    if (c === '"') j = skipString(s, j) - 1
    else if (c === "(" || c === "[" || c === "{") depth += 1
    else if (c === ")" || c === "]" || c === "}") depth -= 1
    else if (c === "," && depth === 0) {
      push(j)
      start = j + 1
    }
  }
  push(to)
  return items
}

/** The components of a post-state in the tuple group `s[open..close]` of a `return` / `throwJs`
 * (`(value, p)`, `(value, (p0, p1))` or `(value, p0, p1)`, `names` the mutated parameters in order),
 * as ranges; `null` if the group is not exactly that post-state. */
function postRanges(s, open, close, names) {
  const items = splitTop(s, open + 1, close)
  if (items.length < 2) return null
  const flat = items.slice(1)
  while (flat.length < names.length) {
    const last = flat[flat.length - 1]
    if (s[last.start] !== "(" || groupEnd(s, last.start) !== last.end - 1) return null
    flat.splice(flat.length - 1, 1, ...splitTop(s, last.start + 1, last.end - 1))
  }
  if (flat.length !== names.length || !flat.every((r, i) => s.slice(r.start, r.end) === names[i])) return null
  return flat
}

/** `line` with the `[{ start, end, text }]` replacements applied (ranges disjoint). */
function replaceRanges(line, replacements) {
  return [...replacements].sort((a, b) => b.start - a.start).reduce((acc, r) => `${acc.slice(0, r.start)}${r.text}${acc.slice(r.end)}`, line)
}

/** `def` blocks of a generated file: from the `def` line to the next line at column 0. */
function defBlocks(lines) {
  const blocks = []
  lines.forEach((line, n) => {
    const d = /^(?:private |partial |protected |noncomputable )*def\s+(\S+)(.*)$/.exec(line)
    if (d === null) return
    let end = n + 1
    while (end < lines.length && (lines[end] === "" || /^\s/.test(lines[end]))) end += 1
    blocks.push({ name: d[1].replace(/[«»]/g, ""), start: n, end })
  })
  return blocks
}

/** The explicit binders `(name : type)` of a `def` header (after its name) and its result type; `null` if it has no result type. */
function parseHeader(rest) {
  const params = []
  let i = 0
  while (i < rest.length) {
    if (rest[i] === " ") i += 1
    else if (rest[i] === "{" || rest[i] === "(" || rest[i] === "[") {
      const e = groupEnd(rest, i)
      if (e < 0) return null
      if (rest[i] === "(") {
        const inner = rest.slice(i + 1, e)
        const at = inner.indexOf(" : ")
        if (at >= 0) for (const name of inner.slice(0, at).trim().split(/\s+/)) params.push({ name, type: inner.slice(at + 3).trim() })
      }
      i = e + 1
    } else if (rest.startsWith(": ", i)) return { params, result: rest.slice(i + 2).replace(/\s*:=\s*$/, "").trim() }
    else return null
  }
  return null
}

/** The backward-mode declarations of one generated module file, in file order. A declaration is backward when its
 * result is a `JsResult` and it re-binds a parameter it owns (`let mut p := p`): `mutated` are those parameters in
 * parameter order, `ok` / `thrown` the `return`/`pure` and `throwJs` tuples whose post-state is exactly them. */
export function backwardDecls(text) {
  const lines = text.split("\n")
  const source = /^-- generated from (\S+)/m.exec(text)?.[1] ?? null
  if (source === null) return []
  const found = []
  for (const block of defBlocks(lines)) {
    const header = /^(?:private |partial |protected |noncomputable )*def\s+\S+(.*)$/.exec(lines[block.start])
    const parsed = parseHeader(header[1])
    if (parsed === null || !/^(?:TsLean\.)?JsResult\s/.test(parsed.result)) continue
    const body = lines.slice(block.start + 1, block.end)
    const mutated = parsed.params.filter((p) => body.some((l) => l.trim() === `let mut ${p.name} := ${p.name}`))
    if (mutated.length === 0) continue
    const names = mutated.map((p) => p.name)
    const ok = []
    const thrown = []
    body.forEach((line, k) => {
      const n = block.start + 1 + k
      const r = /^\s*(?:return|pure)\s+\(/.exec(line)
      if (r !== null) {
        const open = r[0].length - 1
        const close = groupEnd(line, open)
        const ranges = close < 0 || line.slice(close + 1).trim() !== "" ? null : postRanges(line, open, close, names)
        if (ranges !== null) ok.push({ line: n, ranges })
      }
      for (const m of line.matchAll(/\bthrowJs\s+\(/g)) {
        const open = m.index + m[0].length - 1
        const close = groupEnd(line, open)
        const ranges = close < 0 ? null : postRanges(line, open, close, names)
        if (ranges !== null) thrown.push({ line: n, ranges })
      }
    })
    const decl = block.name
    found.push({ decl, source, key: `v:${source}#${decl}`, mutated, ok, thrown, blockStart: block.start, blockEnd: block.end, lines })
  }
  return found
}

/** A name for the entry value of `param` that the declaration does not use. */
function staleName(decl, param) {
  let name = `stale_${param}`
  const body = decl.lines.slice(decl.blockStart, decl.blockEnd).join("\n")
  while (new RegExp(`(?<![A-Za-z0-9_'.])${name}(?![A-Za-z0-9_'])`).test(body)) name += "_"
  return name
}

/** Edits `[{ file, line, original, mutated }]` (1-based line; `mutated` may hold two lines) that make the post-state of
 * `param` on the paths `sites` its entry value. */
function staleEdits(file, decl, param, sites) {
  const stale = staleName(decl, param.name)
  const rebind = decl.lines.findIndex((l, n) => n > decl.blockStart && n < decl.blockEnd && l.trim() === `let mut ${param.name} := ${param.name}`)
  const index = decl.mutated.findIndex((p) => p.name === param.name)
  const indent = /^\s*/.exec(decl.lines[rebind])[0]
  const edits = [{ file, line: rebind + 1, original: decl.lines[rebind], mutated: `${indent}let ${stale} := ${param.name}\n${decl.lines[rebind]}` }]
  for (const site of sites) {
    const original = decl.lines[site.line]
    const r = site.ranges[index]
    edits.push({ file, line: site.line + 1, original, mutated: replaceRanges(original, [{ start: r.start, end: r.end, text: stale }]) })
  }
  return edits
}

/** The `[{ file, line, original, mutated }]` that exchange the post-states of the parameters `a` and `b` on every path. */
function swapEdits(file, decl, a, b) {
  const ia = decl.mutated.findIndex((p) => p.name === a.name)
  const ib = decl.mutated.findIndex((p) => p.name === b.name)
  const byLine = new Map()
  for (const site of [...decl.ok, ...decl.thrown]) byLine.set(site.line, [...(byLine.get(site.line) ?? []), site])
  return [...byLine.entries()].sort((x, y) => x[0] - y[0]).map(([line, sites]) => {
    const original = decl.lines[line]
    const replacements = sites.flatMap((site) => {
      const ra = site.ranges[ia]
      const rb = site.ranges[ib]
      return [{ start: ra.start, end: ra.end, text: original.slice(rb.start, rb.end) }, { start: rb.start, end: rb.end, text: original.slice(ra.start, ra.end) }]
    })
    return { file, line: line + 1, original, mutated: replaceRanges(original, replacements) }
  })
}

/** The oracle edit of `decl`'s entry that rewrites its post list: `[{ file, line, original, mutated }]`, or `[]` if no
 * file holds a backward entry for it, or the list does not have exactly one value per mutated parameter (`oracles`:
 * `[{ file, text }]`). `rewrite(line, items, open, close)` is the mutated line; `open` / `close` are the bracket indices of
 * the `[...]` list in `line`, `items` its values as ranges. */
function oracleListEdit(decl, oracles, rewrite) {
  for (const { file, text } of oracles) {
    const lines = text.split("\n")
    const doc = lines.findIndex((l) => l.startsWith("/--") && l.includes(`\`${decl.key}\``) && l.includes("backward mode"))
    if (doc < 0) continue
    for (let n = doc + 1; n < lines.length && !lines[n].startsWith("/--"); n += 1) {
      const at = lines[n].indexOf("observeBackward")
      if (at < 0) continue
      const lambda = /\(fun [^]*? => \[/.exec(lines[n].slice(at))
      if (lambda === null) return []
      const open = at + lambda.index + lambda[0].length - 1
      const close = groupEnd(lines[n], open)
      if (close < 0) return []
      const items = splitTop(lines[n], open + 1, close)
      if (items.length !== decl.mutated.length) return []
      const mutated = rewrite(lines[n], items, open, close)
      return mutated === null ? [] : [{ file, line: n + 1, original: lines[n], mutated }]
    }
  }
  return []
}

/** The oracle edit that drops the last post value of `decl`'s entry. */
function shortEdits(decl, oracles) {
  return oracleListEdit(decl, oracles, (line, items, open, close) => {
    const kept = items.slice(0, -1).map((r) => line.slice(r.start, r.end)).join(", ")
    return `${line.slice(0, open + 1)}${kept}${line.slice(close)}`
  })
}

/** The oracle edit that appends one more post value to `decl`'s entry (T-RUN-12, the mirror of {@link shortEdits}): the
 * last value again, so the edit compiles whatever the parameter types are. */
function longEdits(decl, oracles) {
  return oracleListEdit(decl, oracles, (line, items, _open, close) => {
    const last = items[items.length - 1]
    return last.end > last.start ? `${line.slice(0, close)}, ${line.slice(last.start, last.end)}${line.slice(close)}` : null
  })
}

/** Every post-state mutant of one program's generated Lean `files` (`[{ file, text }]`: its module files and their
 * oracle files), in file order, per declaration the classes in {@link POST_OPS} order. Ids are
 * `<op>:<module>#<decl>:<parameter(s)>` (`post-short` and `post-long` have no parameter suffix). */
export function enumeratePostState(files) {
  const mutants = []
  const oracles = files.filter((f) => f.text.includes("observeBackward"))
  for (const { file, text } of files) {
    for (const decl of backwardDecls(text)) {
      const base = { kind: "post-state", file, module: decl.source, decl: decl.decl, key: decl.key, target: `${decl.source}#${decl.decl}` }
      const add = (op, suffix, params, edits) => {
        if (edits.length === 0) return
        mutants.push({ ...base, id: `${op}:${base.target}${suffix}`, op, params, expected: POST_EXPECTED[op], edits })
      }
      if (decl.ok.length > 0) for (const p of decl.mutated) add("post-ok-stale", `:${p.name}`, [p.name], staleEdits(file, decl, p, decl.ok))
      if (decl.thrown.length > 0) for (const p of decl.mutated) add("post-throw-stale", `:${p.name}`, [p.name], staleEdits(file, decl, p, decl.thrown))
      for (let i = 0; i < decl.mutated.length; i += 1) {
        for (let j = i + 1; j < decl.mutated.length; j += 1) {
          const a = decl.mutated[i]
          const b = decl.mutated[j]
          // Exchanging post-states of different types does not compile; the same type is the bug class.
          if (a.type === b.type) add("post-swapped", `:${a.name}+${b.name}`, [a.name, b.name], swapEdits(file, decl, a, b))
        }
      }
      add("post-short", "", decl.mutated.map((p) => p.name), shortEdits(decl, oracles))
      add("post-long", "", decl.mutated.map((p) => p.name), longEdits(decl, oracles))
    }
  }
  return mutants
}

/** The post classes that have no mutant in `mutants`. */
export const emptyPostClasses = (mutants) => POST_OPS.filter((op) => !mutants.some((m) => m.op === op))

/** The shape of backward function each class needs a target of: what a corpus that lost it must regain. */
export const POST_SHAPES = {
  "post-ok-stale": "a function that writes a parameter it owns and returns",
  "post-throw-stale": "a function that throws after writing a parameter it owns",
  "post-swapped": "a function that writes two parameters of one type",
  "post-short": "a function that writes a parameter it owns (its oracle entry's post list)",
  "post-long": "a function that writes a parameter it owns (its oracle entry's post list)",
}

/** One loud line per post class without a target (`[]` when every class has one): the run fails on any (exit 1).
 * The fallback rule (T-RUN-12, header): the corpus is authoritative once it has a backward function, so an empty class of
 * the corpus is a corpus that lost a shape, and the line says which. */
export const emptyPostMessages = (post) =>
  emptyPostClasses(post.mutants).map((op) =>
    post.program === "corpus"
      ? `drt-mutation: ${op}: 0 targets in the corpus: the class measures nothing (the corpus has backward functions, so it is authoritative and the synthetic program does not stand in for one class; it needs ${POST_SHAPES[op]})`
      : `drt-mutation: ${op}: 0 targets in the synthetic backward program: the class measures nothing`)

/** The post-state targets: the backward functions of the corpus (`corpus`: its generated Lean files and their oracle
 * files) and, while the corpus has none, those of the synthetic program (`synthetic`: its generated module and oracle
 * files). Each mutant records which (`program`). The choice is for the WHOLE corpus, never per class (the fallback rule,
 * header): a class the corpus lacks stays empty and {@link emptyPostMessages} says so. */
export function postTargets({ corpus, synthetic }) {
  const fromCorpus = enumeratePostState(corpus)
  if (fromCorpus.length > 0) return { program: "corpus", mutants: fromCorpus.map((m) => ({ ...m, program: "corpus" })) }
  return { program: "synthetic", mutants: enumeratePostState(synthetic).map((m) => ({ ...m, program: "synthetic" })) }
}

/* ------------------------------------------------------------------------ */
/* The corpus module graph.                                                   */
/* ------------------------------------------------------------------------ */

/** Lean module name of a file under `lean/`. */
const leanModule = (file) => file.replace(/^lean\//, "").replace(/\.lean$/, "").replace(/\//g, ".")

/** file → the TypeScript modules whose declarations can reach it (itself
 * and every corpus module importing it, transitively). */
export function reachers(files) {
  const source = new Map(files.map(({ file, text }) => [leanModule(file), /^-- generated from (\S+)/m.exec(text)?.[1] ?? null]))
  const importedBy = new Map()
  for (const { file, text } of files) {
    for (const m of text.matchAll(/^import (TsLeanCorpus\.Apps\.\S+)$/gm)) {
      const list = importedBy.get(m[1]) ?? []
      list.push(leanModule(file))
      importedBy.set(m[1], list)
    }
  }
  return (file) => {
    const seen = new Set([leanModule(file)])
    const queue = [leanModule(file)]
    while (queue.length > 0) for (const up of importedBy.get(queue.shift()) ?? []) if (!seen.has(up)) { seen.add(up); queue.push(up) }
    return [...seen].map((m) => source.get(m)).filter((s) => s !== null && s !== undefined).sort()
  }
}

/** The corpus declarations (DRT keys `v:<module>#<name>`) whose run can reach declaration `decl` of module `module`
 * (T-P4-28): the declaration itself and every declaration of the generated corpus whose body names a reaching one, to a
 * fixed point. A name is matched as a word anywhere in a body (qualified or not, in any module), so the set
 * over-approximates the calls: a mutant is then judged on more declarations, never wrongly found uncompared. */
export function declarationReachers(files) {
  const defs = []
  for (const { text } of files) {
    const source = /^-- generated from (\S+)/m.exec(text)?.[1]
    if (source === undefined) continue
    let current = null
    for (const line of text.split("\n")) {
      const d = /^(?:private |partial |protected |noncomputable )*def\s+([^\s{(:]+)/.exec(line)
      if (d !== null) {
        current = { key: `v:${source}#${d[1]}`, name: d[1], body: "" }
        defs.push(current)
      } else if (/^(end|namespace|structure|inductive|instance|theorem|abbrev|opaque)\b/.test(line)) current = null
      else if (current !== null) current.body += `${line}\n`
    }
  }
  const word = (name) => new RegExp(`(?<![\\p{L}\\p{N}_'])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_'])`, "u")
  return (module, decl) => {
    const seen = new Set([`v:${module}#${decl}`])
    const queue = [decl]
    while (queue.length > 0) {
      const name = word(queue.shift())
      for (const d of defs) if (!seen.has(d.key) && name.test(d.body)) { seen.add(d.key); queue.push(d.name) }
    }
    return [...seen].sort()
  }
}

/* ------------------------------------------------------------------------ */
/* Running.                                                                   */
/* ------------------------------------------------------------------------ */

/** The committed report, relative to the root (the default `--out`). */
export const DEFAULT_OUT = ".reports/tsl/drt/mutation.json"

/** The command that regenerates the committed report (about 4 to 6 hours at `--jobs 3` under load). */
export const REGENERATE = "node scripts/drt-mutation.mjs --jobs 3"

/** The profile of a default run. */
const DEFAULT_PROFILE = "pr"

export function parseArgs(argv) {
  const a = { root: null, profile: DEFAULT_PROFILE, seed: null, cases: null, only: [], jobs: 1, out: DEFAULT_OUT, from: null, all: false, scope: "all", list: false, keep: false, checkFresh: false }
  for (let i = 0; i < argv.length; i += 1) {
    const x = argv[i]
    const v = () => argv[++i]
    if (x === "--root") a.root = v()
    else if (x === "--profile") a.profile = v()
    else if (x === "--seed") a.seed = v()
    else if (x === "--cases") a.cases = v()
    else if (x === "--only") a.only.push(v())
    else if (x === "--jobs") a.jobs = Number(v())
    else if (x === "--out") a.out = v()
    else if (x === "--from") a.from = v()
    else if (x === "--all") a.all = true
    else if (x === "--scope") a.scope = v()
    else if (x === "--list") a.list = true
    else if (x === "--keep") a.keep = true
    else if (x === "--check-fresh") a.checkFresh = true
    else throw new Error(`unknown option ${x}`)
  }
  if (a.root === undefined || a.root === "") throw new Error("--root needs a directory")
  if (a.from === undefined || a.from === "") throw new Error("--from needs a report file")
  if (a.from !== null && a.all) throw new Error("--from keeps results and --all repeats every one: give one of them")
  if (a.scope !== "all" && a.scope !== "program") throw new Error("--scope must be all or program")
  if (a.profile !== "pr" && a.profile !== "nightly") throw new Error("--profile must be pr or nightly")
  if (!Number.isInteger(a.jobs) || a.jobs < 1 || a.jobs > 16) throw new Error("--jobs needs 1..16")
  return a
}

/** The files the mutants are found in and made from: the generated corpus (`lean/TsLeanCorpus/Apps/*.lean`) and the synthetic
 * backward program of the post-state class (T-RUN-11): its source files (as read under `root`) and the Lean the
 * translator generates from them, which the post-state mutants edit. A program entry has `program: true`; the corpus
 * enumerations see only {@link leanCorpus}. */
export function corpusFiles(root, prog = program) {
  const dir = join(root, APPS)
  const lean = readdirSync(dir)
    .filter((f) => f.endsWith(".lean"))
    .sort()
    .map((f) => ({ file: `${APPS}/${f}`, text: readFileSync(join(dir, f), "utf8") }))
  const sources = prog.PROGRAM_SOURCES.map((file) => ({ file, text: readFileSync(join(root, file), "utf8"), program: true }))
  const generated = prog.programLean().map((f) => ({ file: `generated:${f.file}`, text: f.text, program: true }))
  return [...lean, ...sources, ...generated]
}

/** The generated corpus Lean files of {@link corpusFiles} (the program's entries removed). */
export const leanCorpus = (files) => files.filter((f) => f.program !== true)

/** The oracle files of the generated corpus (`lean/TsLeanCorpus/Apps/<Module>/Oracle.lean`): where a backward entry's
 * post list is. */
export function corpusOracleFiles(root) {
  const dir = join(root, APPS)
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "Oracle.lean")))
    .map((d) => d.name)
    .sort()
    .map((name) => ({ file: `${APPS}/${name}/Oracle.lean`, text: readFileSync(join(dir, name, "Oracle.lean"), "utf8") }))
}

/** The TypeScript modules a run of `mutant` covers (`--only v:<module>`): every module that can reach an edited file; a
 * post-state mutant is judged on its own declaration alone, so its module (an edit of an ORACLE file reaches no module
 * through the import graph, which holds only the module files, and would otherwise run the whole corpus). */
function modulesOf(mutant, reach) {
  if (mutant.kind === "post-state") return [mutant.module]
  if (mutant.kind === "model") return [...new Set(mutant.edits.flatMap((e) => reach(e.file)))].sort()
  return reach(mutant.file)
}

/** What the run of a mutant of the corpus `lean` covers: its `modules`, and the `declarations` it is judged on (null: on
 * its modules alone). */
export function scopeOf(lean) {
  const reach = reachers(lean)
  const declReach = declarationReachers(lean)
  const known = new Map()
  return (mutant) => {
    if (!known.has(mutant)) known.set(mutant, { modules: modulesOf(mutant, reach), declarations: mutant.kind === "translator" ? declReach(mutant.module, mutant.decl) : null })
    return known.get(mutant)
  }
}

/** Every mutant of the corpus under `root`, in report order: the one enumeration, which a run executes, `--list` prints
 * and {@link checkFresh} compares a report's ids with. `files` is `corpusFiles(root, prog)`. */
export function enumerateMutants(root, files, prog = program) {
  const lean = leanCorpus(files)
  const oracleFiles = corpusOracleFiles(root)
  const post = postTargets({ corpus: [...lean, ...oracleFiles], synthetic: prog.programLean() })
  return { lean, oracleFiles, post, all: [...lean.flatMap((f) => enumerateFile(f.text, f.file)), ...enumerateModel(lean), ...post.mutants] }
}

/** Every status a mutant of a report can have. */
const STATUSES = ["killed", "survived", "uncompared", "outside-only", "unreachable", "stillborn", "error"]

/** The `totals` of a report, from its `mutants` and the number of stale equivalence claims (a stale claim names no
 * mutant, so it is the one total the entries do not determine). */
export function totalsOf(mutants, staleEquivalenceClaims) {
  const count = (p) => mutants.filter(p).length
  const status = (s) => count((m) => m.status === s)
  const killed = status("killed")
  const equivalent = count((m) => m.status === "survived" && m.equivalence !== null)
  const survived = count((m) => m.status === "survived" && m.equivalence === null)
  return {
    mutants: mutants.length,
    killed,
    killedNightly: count((m) => m.status === "killed" && m.profile === "nightly"),
    survived,
    equivalent,
    uncompared: status("uncompared"),
    outsideOnly: status("outside-only"),
    unreachable: status("unreachable"),
    stillborn: status("stillborn"),
    errors: status("error"),
    wrongEquivalenceClaims: count((m) => m.status === "killed" && m.equivalence !== null),
    staleEquivalenceClaims,
    // Over all mutants: one that was not compared was not caught (T-P6-411).
    killRate: Math.round((killed / Math.max(1, mutants.length)) * 10000) / 100,
  }
}

/** The one line of a report's totals (a run and step 86 print it): every status, which together are all mutants, then the kill
 * rate over all of them (T-P6-411). */
export function summaryOf(t) {
  const nightly = t.killedNightly === 0 ? "" : ` (${t.killedNightly} by the nightly profile)`
  return `${t.mutants} mutants: ${t.killed} killed${nightly}, ${t.survived} survived, ${t.uncompared} not compared, ${t.equivalent} equivalent, ${t.outsideOnly} outside only, ${t.unreachable} unreachable, ${t.stillborn} stillborn, ${t.errors} errors; kill rate ${t.killRate} % over all`
}

/** The totals that must be 0 for a run to pass (and for {@link checkFresh} to accept its report). */
const FAILURE_TOTALS = ["survived", "errors", "wrongEquivalenceClaims", "staleEquivalenceClaims"]

/** Why `report` is not the shape a run writes, or null. A mutant that was killed or survived must state its
 * `equivalence` (null or the claim), or a survivor could be counted as neither. */
function malformed(report) {
  const object = (x) => typeof x === "object" && x !== null && !Array.isArray(x)
  if (!object(report)) return "is not a JSON object"
  if (report.format !== FORMAT) return `is not a report of the format ${FORMAT}`
  if (!object(report.inputs) || !object(report.inputs.program) || !object(report.inputs.shared)) return 'has no "inputs" object with the sets "program" and "shared"'
  if (typeof report.claim !== "string" || !Array.isArray(report.olderThanShared?.mutants) || !Array.isArray(report.olderThanShared.changed)) return 'does not say which results are older than the inputs all share ("claim", "olderThanShared")'
  if (!Array.isArray(report.selection)) return 'has no "selection" array'
  if (!object(report.totals)) return 'has no "totals" object'
  if (!Array.isArray(report.mutants)) return 'has no "mutants" array'
  const claim = (m) => m.equivalence === null || typeof m.equivalence === "string"
  const keyed = (m) => object(m.key) && ["mutation", "program", "shared"].every((part) => typeof m.key[part] === "string") && report.inputs.program[m.key.program] !== undefined && report.inputs.shared[m.key.shared] !== undefined
  const bad = report.mutants.findIndex((m) => !object(m) || !keyed(m) || typeof m.id !== "string" || !STATUSES.includes(m.status) || (["killed", "survived"].includes(m.status) && !claim(m)))
  return bad === -1 ? null : `has a malformed entry mutants[${bad}] (an id, a known status, an equivalence when killed or survived, and a key whose inputs the report lists)`
}

/** The format of a report: each result carries its key (T-P6-402, D-35). One of `tsl-drt-mutation/0`, which had one digest
 * of the corpus in their place, is malformed. */
const FORMAT = "tsl-drt-mutation/1"

/** The fields of a mutant's entry that its run gave. The others are read from the corpus and from the register of
 * equivalences each time a report is written, so a changed claim needs no run. */
const RESULT_FIELDS = ["status", "modules", "run", "killedBy", "detail", "profile", "pr", "nightly"]

/** Was the result judged under the nightly profile too? */
const isEscalated = (result) => result.nightly !== undefined || result.profile === "nightly"

/** What the results of a run depend on in its options. An explicit `--seed` also replaces the synthetic program's own. */
const settingsOf = (args) => ({ profile: args.profile, seed: args.seed === null ? DEFAULT_SEED : `--seed ${args.seed}`, cases: args.cases === null ? (args.profile === DEFAULT_PROFILE ? PR_CASES : null) : Number(args.cases) })

/** Which part of the key of result `old` is not the current one of `mutant`: `mutation`, `program`, `shared`, or null. */
function staleness(mutant, old, keys, node) {
  const now = keys.keyOf(mutant, { escalated: isEscalated(old), node })
  return ["mutation", "program", "shared"].find((part) => now[part] !== old.key[part]) ?? null
}

/** Why a run repeats a mutant, for its log. */
const REASONS = { new: "without an earlier result", mutation: "whose edit or reach changed", program: "whose modules changed", shared: "only because an input of all of them changed", failed: "that ended in an error", claim: "that survived and whose claim came into the register or left it" }

/** Is `old` a survivor whose claim has left the register, which something should kill now, or one that has a claim only now, which nothing may accept without a run?
 * The words of a claim change no result. */
const claimMoved = (old, claim) => old.status === "survived" && (old.equivalence === null) !== (claim === undefined)

const orderedSets = (inputs) => Object.fromEntries(Object.entries(inputs).map(([part, sets]) => [part, Object.fromEntries(Object.entries(sets).sort(([a], [b]) => (a < b ? -1 : 1)))]))

/** The report at `file`: `{ report }`, or `{ problem }` when it is missing or not of the shape a run writes. */
export function readReport(file) {
  if (!existsSync(file)) return { problem: "is missing" }
  let report
  try {
    report = JSON.parse(readFileSync(file, "utf8"))
  } catch (e) {
    return { problem: `is not JSON (${e instanceof Error ? e.message : String(e)})` }
  }
  const problem = malformed(report)
  return problem === null ? { report } : { problem }
}

/** What a report says of itself to a reader who opens it (D-35 K3): a file cannot know what changed after it was written. */
const CLAIM = "Each result is what the default run gives its mutant under the inputs its key names, not under those of the commit that holds this file. olderThanShared: the results that were already older than an input all results share when this file was written. `node scripts/drt-mutation.mjs --check-fresh` says which are older now."

/** At most three of `ids`, for a message. */
const some = (ids) => `${ids.slice(0, 3).join(", ")}${ids.length > 3 ? `, ... (${ids.length})` : ""}`

/** Why the keys of `report` do not hold, as `{ problems, notes }`. `scope` `program`: a result that is stale only by an input
 * that all results share is a note. */
function staleResults(report, mutants, keys, scope) {
  const problems = []
  const notes = []
  for (const part of ["program", "shared"]) {
    const used = new Set(report.mutants.map((m) => m.key[part]))
    const wrong = Object.entries(report.inputs[part]).filter(([h, inputs]) => !used.has(h) || setHash(inputs) !== h).map(([h]) => h)
    if (wrong.length > 0) problems.push(`inputs.${part} is not what the keys were made of: ${some(wrong)}`)
  }
  const byId = new Map(report.mutants.map((m) => [m.id, m]))
  const stale = { mutation: [], program: [], shared: [] }
  const changed = new Set()
  for (const m of mutants) {
    const old = byId.get(m.id)
    if (old === undefined) continue
    // The Node of the run is part of the evidence, not of the machine that checks it: CI has its own.
    const node = report.inputs.shared[old.key.shared].node
    const part = staleness(m, old, keys, node)
    if (part === null) continue
    stale[part].push(m.id)
    const now = keys.keyOf(m, { escalated: isEscalated(old), node })
    if (part !== "mutation") for (const name of changedInputs(report.inputs[part][old.key[part]], keys.inputs[part][now[part]])) changed.add(name)
  }
  const total = report.mutants.length
  const inputs = [...changed].sort()
  if (stale.mutation.length > 0) problems.push(`${stale.mutation.length} of ${total} results are STALE, the edit or its reach changed: ${some(stale.mutation)}`)
  if (stale.program.length > 0) problems.push(`${stale.program.length} of ${total} results are STALE, their modules changed: ${some(stale.program)}`)
  if (stale.shared.length > 0) {
    const text = `${stale.shared.length} of ${total} results were measured before a change of an input that all of them share`
    if (scope === "program") notes.push(text)
    else problems.push(`${text}: STALE`)
  }
  if (inputs.length > 0) (problems.length > 0 ? problems : notes).push(`changed since: ${inputs.slice(0, 8).join(", ")}${inputs.length > 8 ? `, ... (${inputs.length})` : ""}`)
  return { problems, notes }
}

/** T-RUN-07, T-TRK-45, T-P6-402 (D-22 M5, D-35): is the committed report (`out`, relative to `root`) complete, passing, of the
 * default settings and of the current mutant list, and is the key of each result the current one? Nothing is built and no
 * mutant is run. Returns `{ code, message }`: 0 yes; 1 a well-formed report that is stale, partial, non-default or failed
 * (every failing field and {@link REGENERATE} in the message); 2 a missing or malformed report, which is never taken as
 * fresh. `scope` `program`: a result that is stale only by an input all results share (the library, the harness, a version)
 * is said in the message and does not fail. `claims`: the register of equivalences the report must state (default: that of
 * the root). */
export function checkFresh(root, out = DEFAULT_OUT, prog = program, { scope = "all", claims = resolve(root) === REPOSITORY ? EQUIVALENT : {} } = {}) {
  const file = resolve(root, out)
  const name = relative(root, file)
  const { report, problem } = readReport(file)
  if (problem !== undefined) return { code: 2, message: `drt-mutation: --check-fresh: ${name} ${problem}; ${problem === "is missing" ? "generate" : "regenerate"} it with \`${REGENERATE}\`` }

  const problems = []
  const files = corpusFiles(root, prog)
  const { lean, all } = enumerateMutants(root, files, prog)
  const enumerated = new Set(all.map((m) => m.id))
  const ids = report.mutants.map((m) => m.id)
  const reported = new Set(ids)
  const missing = [...enumerated].filter((id) => !reported.has(id))
  const extra = [...reported].filter((id) => !enumerated.has(id))
  const duplicate = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]
  if (missing.length > 0) problems.push(`mutants lacks ${missing.length} current mutant(s): ${some(missing)}`)
  if (extra.length > 0) problems.push(`mutants has ${extra.length} id(s) that --list does not print: ${some(extra)}`)
  if (duplicate.length > 0) problems.push(`mutants repeats ${duplicate.length} id(s): ${some(duplicate)}`)
  const settings = settingsOf({ profile: DEFAULT_PROFILE, seed: null, cases: null })
  const stale = staleResults(report, all, mutantKeys({ repo: REPOSITORY, root: resolve(root), corpus: lean, scope: scopeOf(lean), prog, mutantLean: MUTANT_LEAN, settings }), scope)
  problems.push(...stale.problems)
  const notes = stale.notes
  const claim = report.mutants.filter((m) => ["killed", "survived"].includes(m.status) && m.equivalence !== (claims[m.id] ?? null)).map((m) => m.id)
  if (claim.length > 0) problems.push(`${claim.length} equivalence claim(s) are not those of the register: ${some(claim)}`)
  const unnamed = Object.keys(claims).filter((id) => !enumerated.has(id))
  if (unnamed.length !== report.totals.staleEquivalenceClaims) problems.push(`totals.staleEquivalenceClaims is ${JSON.stringify(report.totals.staleEquivalenceClaims)}, but the register gives ${unnamed.length}`)
  if (report.selection.length > 0) problems.push(`selection is ${JSON.stringify(report.selection)}, not [] (a partial --only run)`)
  for (const [field, expected] of [["profile", DEFAULT_PROFILE], ["seed", DEFAULT_SEED], ["casesPerFunction", PR_CASES]]) {
    if (report[field] !== expected) problems.push(`${field} is ${JSON.stringify(report[field])}, not the default ${JSON.stringify(expected)}`)
  }
  for (const [field, expected] of Object.entries(totalsOf(report.mutants, report.totals.staleEquivalenceClaims))) {
    if (report.totals[field] !== expected) problems.push(`totals.${field} is ${JSON.stringify(report.totals[field])}, but its mutants give ${JSON.stringify(expected)}`)
    // The recomputed value: a total that hides a failure is reported as both.
    if (FAILURE_TOTALS.includes(field) && expected !== 0) problems.push(`totals.${field} must be 0, not ${JSON.stringify(expected)}`)
  }
  if (problems.length === 0) {
    const what = `${report.mutants.length} mutants, each with its key`
    if (notes.length === 0) return { code: 0, message: `drt-mutation: --check-fresh: ${name} is fresh (${what})` }
    return { code: 0, message: `drt-mutation: --check-fresh: ${name} holds for the current modules, but not for all inputs (${what}):\n${notes.map((n) => `  - ${n}\n`).join("")}The next complete run repeats them (D-35).` }
  }
  return {
    code: 1,
    message:
      `drt-mutation: --check-fresh: ${name} is not the report of one complete, passing, default run of the current corpus:\n` +
      `${[...problems, ...notes].map((p) => `  - ${p}\n`).join("")}` +
      `Regenerate it with \`${REGENERATE}\` and commit the result (never a hand edit, D-22 M5).`,
  }
}

/** The options of `args` that make its run another one than the default run whose report is committed. An explicit
 * `--seed` always does, even with the gate's default value: it also replaces the synthetic program's own seed. */
function nonDefaultOptions(args) {
  const options = []
  if (args.only.length > 0) options.push("--only")
  if (args.profile !== DEFAULT_PROFILE) options.push(`--profile ${args.profile}`)
  if (args.seed !== null) options.push("--seed")
  if (args.cases !== null && Number(args.cases) !== PR_CASES) options.push(`--cases ${args.cases}`)
  return options
}

/** Do two paths name one file (through a symbolic link too)? */
const sameFile = (a, b) => a === b || (existsSync(a) && existsSync(b) && realpathSync(a) === realpathSync(b))

/** This repository: the code that runs the gate. */
const REPOSITORY = resolve(dirname(fileURLToPath(import.meta.url)), "..")

/** The script. `argv`: the arguments after the script name. `deps.program`: the synthetic backward program (default: the
 * shared one of `packages/cli/test/support/drt-post-state-program.ts`), the seam through which a test runs the whole
 * script against a stubbed program (T-RUN-12). `deps.equivalent`: the equivalence claims of the default root (default:
 * {@link EQUIVALENT}), the seam through which a test shows a stale claim fails a run of the repository. `deps.register`: the claims
 * of whatever root is given, for a run on a scratch root. `deps.build` and
 * `deps.drt`: the Lean build of a scratch tree and the DRT run against its oracle (default: the real ones), the seam
 * through which a test sees which sources each run's oracle was built from (T-P4-28). Resolves to the exit code. */
export async function main(argv, deps = {}) {
  const prog = deps.program ?? program
  let args
  try {
    args = parseArgs(argv)
  } catch (e) {
    console.error(`drt-mutation: ${e.message}`)
    return 2
  }
  const repo = REPOSITORY
  const root = args.root === null ? repo : resolve(args.root)
  if (!existsSync(join(root, APPS))) {
    console.error(`drt-mutation: --root ${root}: not a repository-shaped tree (no ${APPS})`)
    return 2
  }
  if (args.checkFresh) {
    const r = checkFresh(root, args.out, prog, { scope: args.scope, ...(deps.equivalent === undefined || root !== repo ? {} : { claims: deps.equivalent }) })
    if (r.code === 0) console.log(r.message)
    else console.error(r.message)
    return r.code
  }
  const nonDefault = nonDefaultOptions(args)
  if (!args.list && nonDefault.length > 0 && sameFile(resolve(root, args.out), resolve(root, DEFAULT_OUT))) {
    console.error(`drt-mutation: ${nonDefault.join(", ")}: not the default run, so it may not write the committed report ${DEFAULT_OUT}; pass --out with a scratch path (D-22 M5)`)
    return 2
  }
  // The equivalence claims are arguments about THIS repository's corpus: another `--root` has none (and none can be stale).
  const claims = deps.register ?? (root === repo ? (deps.equivalent ?? EQUIVALENT) : {})
  const files = corpusFiles(root, prog)
  const { lean, oracleFiles, post, all } = enumerateMutants(root, files, prog)
  const byFile = new Map([...lean, ...oracleFiles].map((f) => [f.file, f.text]))
  const scope = scopeOf(lean)
  const selected = args.only.length === 0 ? all : all.filter((m) => args.only.some((o) => m.id.includes(o)))
  // A post class with no target is a failure, never a silent pass (the synthetic program is the fallback while the
  // corpus has no backward function; if that is empty too, the class measures nothing).
  const reportEmpty = () => {
    const messages = emptyPostMessages(post)
    for (const message of messages) console.error(message)
    return messages.length > 0
  }
  if (args.list) {
    for (const m of selected) console.log(`${m.id}${m.kind === "model" ? ` (${m.edits.reduce((n, e) => n + e.hits, 0)} reference(s))` : m.kind === "post-state" ? `  ${m.edits.map((e) => `${e.file}:${e.line}`).join(", ")} (${m.program})` : `  ${m.file}:${m.line}`}`)
    console.log(`drt-mutation: ${selected.length} mutant(s)`)
    return reportEmpty() ? 1 : 0
  }
  if (reportEmpty()) return 1
  const keyed = { repo, root, corpus: lean, scope, prog, mutantLean: MUTANT_LEAN, settings: settingsOf(args) }
  const keys = mutantKeys(keyed)
  // The results of an earlier report that still hold. A run of a selection, or with other settings, keeps none unless
  // `--from` names the report: it is a sample, and a sample that copied the report would show nothing. (Such a run
  // cannot write the committed report, above.)
  const from = args.all ? null : args.from !== null ? resolve(root, args.from) : sameFile(resolve(root, args.out), resolve(root, DEFAULT_OUT)) ? resolve(root, DEFAULT_OUT) : null
  let earlier = null
  if (from !== null && (args.from !== null || existsSync(from))) {
    const r = readReport(from)
    if (r.problem !== undefined && args.from !== null) {
      console.error(`drt-mutation: --from ${args.from} ${r.problem}`)
      return 2
    }
    earlier = r.report ?? null
  }
  const kept = new Map()
  /** The kept results that are older than a shared input (`--scope program`), and the inputs that changed. */
  const older = { mutants: [], changed: new Set() }
  const reasons = { new: 0, mutation: 0, program: 0, shared: 0, failed: 0, claim: 0 }
  const before = new Map((earlier?.mutants ?? []).map((m) => [m.id, m]))
  for (const m of selected) {
    const old = before.get(m.id)
    // An error is not a result: it is always repeated.
    const stale = old === undefined ? "new" : old.status === "error" ? "failed" : claimMoved(old, claims[m.id]) ? "claim" : staleness(m, old, keys, process.version)
    if (stale === null || (stale === "shared" && args.scope === "program")) {
      kept.set(m.id, old)
      if (stale === null) continue
      older.mutants.push(m.id)
      const { shared } = keys.keyOf(m, { escalated: isEscalated(old), node: process.version })
      for (const name of changedInputs(earlier.inputs.shared[old.key.shared], keys.inputs.shared[shared])) older.changed.add(name)
    }
    else reasons[stale] += 1
  }
  const repeated = selected.filter((m) => !kept.has(m.id))
  const why = Object.entries(reasons).filter(([, n]) => n > 0).map(([reason, n]) => `${n} ${REASONS[reason]}`).join(", ")
  console.log(`drt-mutation: ${selected.length} mutant(s) (${all.length} enumerated), profile ${args.profile}, ${args.jobs} scratch tree(s); post-state targets: ${post.program}`)
  if (before.size > 0) console.log(`drt-mutation: ${kept.size} result(s) of ${relative(root, from)} kept, ${repeated.length} mutant(s) repeated${why === "" ? "" : ` (${why})`}`)
  // The keys are taken before the run, from the text it starts on.
  const keysOf = (of) => new Map(repeated.map((m) => [m.id, [false, true].map((escalated) => of.keyOf(m, { escalated, node: process.version }))]))
  const planned = keysOf(keys)
  let ran = null
  if (repeated.length > 0) {
    ran = await runMutants({ mutants: repeated, repo, root, prog, mutantLean: MUTANT_LEAN, byFile, scope, args, tools: { build: deps.build, drt: deps.drt } })
    if (ran === null) return 2
  }
  const inputs = { program: {}, shared: {} }
  // The run read its inputs again for each mutant, over hours. A key states one text of each.
  const now = mutantKeys(keyed)
  const ended = ran === null ? null : keysOf(now)
  const moved = ran === null ? [] : [...new Set(repeated.flatMap((m) => {
    const at = isEscalated(ran.results.get(m.id)) ? 1 : 0
    const [a, b] = [planned.get(m.id)[at], ended.get(m.id)[at]]
    return ["program", "shared"].flatMap((part) => (a[part] === b[part] ? [] : changedInputs(keys.inputs[part][a[part]], now.inputs[part][b[part]])))
  }))].sort()
  if (moved.length > 0) {
    console.error(`drt-mutation: ${moved.length} input(s) changed during the run, so its results have no one key and nothing is written: ${some(moved)}`)
    return 2
  }
  const settled = (selected.some((m) => m.program !== "synthetic") ? (ran?.corpus ?? earlier) : null) ?? ran?.synthetic ?? earlier
  const mutants = selected.map((m) => {
    const old = kept.get(m.id)
    const r = old === undefined ? ran.results.get(m.id) : Object.fromEntries(Object.entries(old).filter(([field]) => RESULT_FIELDS.includes(field)))
    const key = old === undefined ? keys.keyOf(m, { escalated: isEscalated(r), node: process.version }) : old.key
    for (const part of ["program", "shared"]) inputs[part][key[part]] = keys.inputs[part][key[part]] ?? earlier.inputs[part][key[part]]
    const equivalence = claims[m.id] ?? null
    const site = m.kind === "model"
      ? { bug: m.bug, target: m.target, references: m.edits.map((e) => ({ file: e.file, hits: e.hits })) }
      : m.kind === "post-state"
        ? { target: m.target, program: m.program, params: m.params, expected: m.expected, edits: m.edits.map((e) => ({ file: e.file, line: e.line, original: e.original.trim(), mutated: e.mutated.trim() })) }
        : { file: m.file, line: m.line, original: m.original.trim(), mutated: m.mutated.trim() }
    return { id: m.id, kind: m.kind, op: m.op, ...site, ...r, ...(r.status === "survived" || r.status === "killed" ? { equivalence } : {}), key }
  })
  const wrongClaims = mutants.filter((m) => m.status === "killed" && m.equivalence !== null).map((m) => m.id)
  const enumerated = new Set(all.map((m) => m.id))
  const staleClaims = Object.keys(claims).filter((id) => !enumerated.has(id))
  const report = {
    format: FORMAT,
    claim: CLAIM,
    olderThanShared: { results: older.mutants.length, changed: [...older.changed].sort(), mutants: older.mutants },
    profile: args.profile,
    seed: settled?.seed ?? null,
    casesPerFunction: settled?.casesPerFunction ?? null,
    postState: { program: post.program, targets: Object.fromEntries(POST_OPS.map((op) => [op, post.mutants.filter((m) => m.op === op).length])) },
    selection: args.only,
    inputs: orderedSets(inputs),
    totals: totalsOf(mutants, staleClaims.length),
    byOperator: Object.fromEntries([...new Set(mutants.map((m) => m.op.replace(/:.*/, "")))].sort().map((op) => {
      const of = mutants.filter((m) => m.op.replace(/:.*/, "") === op)
      return [op, { mutants: of.length, killed: of.filter((m) => m.status === "killed").length, survived: of.filter((m) => m.status === "survived").length }]
    })),
    survivors: mutants.filter((m) => m.status === "survived").map((m) => ({ id: m.id, equivalence: m.equivalence })),
    uncompared: mutants.filter((m) => m.status === "uncompared").map((m) => ({ id: m.id, detail: m.detail })),
    outsideOnly: mutants.filter((m) => m.status === "outside-only").map((m) => ({ id: m.id, detail: m.detail })),
    mutants,
  }
  const out = resolve(root, args.out)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`)
  const t = report.totals
  console.log(`drt-mutation: ${summaryOf(t)} (${relative(root, out)})`)
  if (older.mutants.length > 0) console.log(`drt-mutation: ${older.mutants.length} result(s) are older than an input all results share (olderThanShared in the report): ${some(report.olderThanShared.changed)}`)
  for (const s of report.survivors) console.log(`drt-mutation: SURVIVED ${s.id}${s.equivalence === null ? "" : " (equivalent)"}`)
  for (const id of wrongClaims) console.log(`drt-mutation: WRONG EQUIVALENCE CLAIM: ${id} was killed`)
  for (const id of staleClaims) console.log(`drt-mutation: STALE EQUIVALENCE CLAIM: ${id} is not a mutant of the current corpus`)
  return FAILURE_TOTALS.every((field) => t[field] === 0) ? 0 : 1
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => {
    console.error(`drt-mutation: ${e instanceof Error ? e.stack : String(e)}`)
    process.exit(2)
  })
}
