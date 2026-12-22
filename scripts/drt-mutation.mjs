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
 * killed is an error: the argument was wrong), or it counts against the
 * score. The score is killed / (killed + surviving non-equivalent).
 *
 * Output: `.reports/tsl/drt/mutation.json` (`tsl-drt-mutation/0`): per
 * mutant the status, the first divergence (declaration, kind, case index =
 * "after how many cases"), and the survivors' classification. No timings:
 * byte-identical for one seed and corpus, whatever `--jobs`.
 *
 * Usage: node scripts/drt-mutation.mjs [--root dir] [--profile pr|nightly] [--seed n]
 *          [--cases n] [--only <substring of a mutant id>]... [--jobs n]
 *          [--out file] [--list] [--keep]
 *   A run that is not the default one (`--only`, `--profile nightly`, `--seed`, or
 *   `--cases` other than the PR count) is refused (exit 2, before any build) while
 *   `--out` is the root's committed report, the default: it needs `--out` with a
 *   scratch path. `--list` writes no report and is exempt (T-TRK-45, D-22 M5).
 *        node scripts/drt-mutation.mjs --check-fresh [--root dir] [--out file]
 *   --root dir: the repository root to read the corpus (and the synthetic
 *   program's sources) from; default: this repository. The code that runs the
 *   gate (`packages/cli`) is always this repository's; `--root` only chooses the
 *   corpus. A directory without `lean/TsLeanCorpus/Apps` is refused (exit 2). The
 *   `EQUIVALENT` claims below are arguments about this repository's corpus, so
 *   another root has none: its survivors all count, and no claim can be stale.
 * Exit: 0 score 100 % (every applicable non-equivalent mutant killed, no
 * wrong equivalence claim, every post class has a target); 1 otherwise; 2 usage /
 * build / baseline error.
 *
 *   --check-fresh (T-RUN-07, T-TRK-45, check-step 86): the gate of the committed
 *   report (`--out`, default `.reports/tsl/drt/mutation.json`, under the root). It
 *   must be the report of one complete, passing run with the default profile, seed
 *   and case count over the current corpus and mutant list: its `corpus` digest is
 *   the one a run computes, `selection` is `[]`, the `mutants` ids are the current
 *   enumeration, once each, the `totals` are those of its `mutants`, and there is
 *   no survivor, error, or wrong or stale equivalence claim. It enumerates the
 *   mutants but builds nothing and runs no DRT, so it takes well under a second.
 *   Exit 0 all of it holds; 1 a well-formed report that fails (each failing field and
 *   the regeneration command printed); 2 a missing or malformed report.
 */
import { spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { DEFAULT_SEED } from "../packages/cli/src/commands/drt.ts"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { PR_CASES } from "../packages/cli/src/pipeline/drt-corpus.ts"
import * as program from "../packages/cli/test/support/drt-post-state-program.ts"
import { outsideDrift } from "../packages/drt/src/run.ts"
import { leanRunText } from "./lib/lean-run.mjs"

/** The Lean toolchain (D-12 L1: through the port), resolved on first use. */
let toolchain = null
const lean = () => (toolchain ??= processToolchain(resolveLake()))
const APPS = "lean/TsLeanCorpus/Apps"
const MUTANT_MODULE = "TsLeanCorpus.Mutant"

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
  { op: "find-right-to-left", target: "TsLean.Array.findM", replacement: "TsLeanCorpus.Mutant.findMRightToLeft", bug: "left-to-right evaluation reordered: find scans from the right" },
]

/* ------------------------------------------------------------------------ */
/* Survivors that no input can kill, with the argument.                      */
/* ------------------------------------------------------------------------ */

/** Mutant id → why no input distinguishes it from the original. A listed
 * mutant that is killed fails the run (the argument was wrong); an unlisted
 * survivor counts against the score. Ids are stable across regenerations
 * that keep the declaration (module#declaration:operator:occurrence). */
export const EQUIVALENT = {
  "apps/field-path-shape.ts#compareShapes:rel-flip:lt->le:0":
    "`a.reach < b.reach` is evaluated only after `a.reach === b.reach` answered false. `JsNum.lt` and `JsNum.le` differ only on operands the model orders as equal (the same `int`, or the same infinity), and on exactly those `strictEq` answered true and the function returned \"Equal\"; NaN makes both false; a `frac` pair fails `nonIntegral` at `strictEq` first.",
  "apps/field-path-shape.ts#isStrictPrefix:rel-flip:lt->le:0":
    "`isStrictPrefix` is not exported; its only callers (`compareShapes`, through `compareFieldPaths`) call it after `samePath(a.path, b.path)` answered false. `<` and `<=` on the lengths differ only for equal lengths, and two equal-length paths that are not `samePath` differ at some index, so the `every` over the segments answers false either way (for both argument orders).",
  "apps/label-lattice.ts#joinLabel:rel-flip:ge->gt:0":
    "`a.level >= b.level ? a.level : b.level`: `>=` and `>` differ only when the model orders the operands as equal (the same `int` or the same infinity), where both branches yield the same model number; NaN makes both false (same branch); a `frac` operand fails `nonIntegral` in both.",
  "apps/label-lattice.ts#meetLabel:rel-flip:ge->gt:0":
    "`a.level >= b.level ? b.level : a.level`: as `joinLabel` — the operators differ only on model-equal operands, where both branches yield the same number.",
  "apps/security-label.ts#covers:const-1:0":
    "`narrower.length === 0` becomes `narrower.length === -1`, which never holds (a length is >= 0); the guarded branch returns true, which is also what the `every` below returns for the empty `narrower` (vacuous), and a non-empty `narrower` never took the branch.",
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

/** The mutated text of every file a post-state mutant edits, `Map(file → text)`, from the original `byFile` texts. */
export function postMutantTexts(mutant, byFile) {
  const out = new Map()
  // Every edit addresses a line of the ORIGINAL text (an edited line may become two): split once per file.
  for (const file of new Set(mutant.edits.map((e) => e.file))) {
    const text = byFile.get(file)
    if (text === undefined) throw new Error(`no text for ${file}`)
    const lines = text.split("\n")
    for (const edit of mutant.edits.filter((e) => e.file === file)) {
      if (lines[edit.line - 1] !== edit.original) throw new Error(`stale site ${mutant.id}`)
      lines[edit.line - 1] = edit.mutated
    }
    out.set(file, lines.join("\n"))
  }
  return out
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

/** The status of a post-state mutant from the DRT report of the run against its oracle. KILLED only by a confirmed
 * divergence of the kind its class expects on the mutated declaration itself (`post-short`: a harness failure of it): a
 * divergence of a caller alone proves nothing about the post-state channel. */
export function judgePost(mutant, report) {
  const mine = report.divergences.filter((d) => d.key === mutant.key && d.status === "confirmed" && mutant.expected.includes(d.kind)).sort((a, b) => a.caseIndex - b.caseIndex)
  if (mine.length > 0) {
    const d = mine[0]
    return { status: "killed", killedBy: { key: d.key, kind: d.kind, casesToDetect: d.caseIndex + 1, occurrences: d.occurrences, minimalInput: d.minimal?.input ?? d.input, node: d.minimal?.node ?? null, lean: d.minimal?.lean ?? null, detail: d.minimal?.detail ?? d.detail } }
  }
  const harness = report.harness.filter((h) => h.key === mutant.key).sort((a, b) => a.caseIndex - b.caseIndex)
  if (mutant.expected.includes("harness") && harness.length > 0) {
    return { status: "killed", killedBy: { key: harness[0].key, kind: "harness", casesToDetect: harness[0].caseIndex + 1, occurrences: harness.length, minimalInput: harness[0].input, node: null, lean: null, detail: harness[0].detail } }
  }
  const seen = [...report.divergences.filter((d) => d.key === mutant.key).map((d) => `${d.status} ${d.kind}`), ...harness.map((h) => `harness: ${h.detail}`)]
  return { status: "survived", detail: `no ${mutant.expected.join(" / ")} of ${mutant.key} was reported${seen.length === 0 ? "" : ` (saw: ${seen.slice(0, 3).join("; ")})`}` }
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
  const a = { root: null, profile: DEFAULT_PROFILE, seed: null, cases: null, only: [], jobs: 1, out: DEFAULT_OUT, list: false, keep: false, checkFresh: false }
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
    else if (x === "--list") a.list = true
    else if (x === "--keep") a.keep = true
    else if (x === "--check-fresh") a.checkFresh = true
    else throw new Error(`unknown option ${x}`)
  }
  if (a.root === undefined || a.root === "") throw new Error("--root needs a directory")
  if (a.profile !== "pr" && a.profile !== "nightly") throw new Error("--profile must be pr or nightly")
  if (!Number.isInteger(a.jobs) || a.jobs < 1 || a.jobs > 16) throw new Error("--jobs needs 1..16")
  return a
}

/** What the report's `corpus` digest covers: the generated corpus (`lean/TsLeanCorpus/Apps/*.lean`) and the synthetic
 * backward program of the post-state class (T-RUN-11): its source files (as read under `root`) and the Lean the
 * translator generates from them, which the post-state mutants edit. A program entry has `program: true`; the corpus
 * enumerations see only {@link leanCorpus}. A change to any of them makes the committed report stale. */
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

/** A scratch Lean project: the repository's `lean/` and lake files, and a
 * clone of its `.lake` build (so only mutated modules rebuild). */
function makeScratch(root, from) {
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-"))
  const src = from ?? root
  for (const entry of ["lean", "lakefile.toml", "lean-toolchain", "lake-manifest.json", ".lake"]) {
    const p = join(src, entry)
    if (!existsSync(p)) continue
    if (process.platform === "darwin" && spawnSync("cp", ["-cR", p, join(dir, entry)]).status === 0) continue
    cpSync(p, join(dir, entry), { recursive: true })
  }
  writeFileSync(join(dir, "lean/TsLeanCorpus/Mutant.lean"), MUTANT_LEAN)
  return dir
}

/** `lake build tsl-oracle` in the scratch tree `dir`, without blocking (the jobs build in parallel): `ok` and the
 * build's text (diagnostics, then lake's other lines). A lake that could not run (a spawn error, a signal: the port's
 * `LeanToolchainError`) is a failed build whose log is the error; a missing toolchain is not a build result and throws
 * (it is resolved outside the `try`). */
const buildTree = async (dir) => {
  const tools = lean()
  try {
    const run = await tools.buildAsync(dir, ["tsl-oracle"])
    return { ok: run.exit === 0, log: leanRunText(run) }
  } catch (e) {
    return { ok: false, log: String(e) }
  }
}

/** Run the real gate (this repository's `packages/cli`) on `modules` of the corpus under `root` against the oracle of `dir`. */
function drtRun(repo, root, dir, modules, args) {
  return new Promise((done) => {
    const out = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-out-"))
    const argv = ["--experimental-strip-types", "packages/cli/src/main.ts", "drt", "--root", root, "--profile", args.profile, "--oracle", join(dir, ".lake/build/bin/tsl-oracle"), "--no-build", "--out", out]
    if (args.seed !== null) argv.push("--seed", args.seed)
    if (args.cases !== null) argv.push("--cases", args.cases)
    for (const m of modules) argv.push("--only", `v:${m}`)
    const child = spawn(process.execPath, argv, { cwd: repo, stdio: ["ignore", "pipe", "pipe"] })
    let log = ""
    child.stdout.on("data", (c) => { log += c })
    child.stderr.on("data", (c) => { log += c })
    child.on("exit", (code) => {
      let report = null
      try {
        report = JSON.parse(readFileSync(join(out, `${args.profile}.json`), "utf8"))
      } catch {
        report = null
      }
      rmSync(out, { recursive: true, force: true })
      done({ code, report, log })
    })
  })
}

/** The first Lean errors of a failed build, the scratch path hidden. */
const buildErrors = (log, dir) => log.split("\n").filter((l) => /error:/.test(l)).slice(0, 3).join(" | ").replaceAll(dir, "<scratch>")

/** Run one post-state mutant of the synthetic program in its scratch workspace `dir` (built with `oracle`): the
 * edited generated files are written, the oracle rebuilt, the program's DRT gate run in this process; the workspace is
 * restored afterwards. */
async function runSyntheticMutant(prog, dir, oracle, mutant, originals, cases, seed) {
  const texts = postMutantTexts(mutant, originals)
  const modules = [prog.PATH]
  try {
    for (const [file, text] of texts) writeFileSync(join(dir, file), text)
    const b = await buildTree(dir)
    if (!b.ok) return { status: "error", modules, detail: `the mutant does not compile: ${buildErrors(b.log, dir)}` }
    const report = await prog.runProgram(oracle, cases, seed)
    const t = report.totals
    return { modules, run: { cases: t.cases, agree: t.agree, outside: t.outOfModel, divergences: t.divergences, flaky: t.flaky, harness: t.harness }, ...judgePost(mutant, report) }
  } finally {
    for (const file of texts.keys()) writeFileSync(join(dir, file), originals.get(file))
  }
}

/** The post-state mutants of the synthetic backward program: `jobs` scratch workspaces (the program's own Lake
 * workspace, built against a scratch clone of this repository, never the repository itself), the unmutated program
 * first (it must pass the gate), then the mutants. */
async function runSynthetic(prog, root, base, mutants, args, record, trees) {
  const originals = new Map(prog.programLean().map((f) => [f.file, f.text]))
  const cases = args.cases === null ? prog.CASES : Number(args.cases)
  const seed = args.seed === null ? prog.SEED : Number(args.seed)
  let repository = base
  if (repository === null) {
    repository = makeScratch(root)
    trees.push(repository)
  }
  const workspaces = []
  for (let i = 0; i < args.jobs; i += 1) {
    const dir = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-program-"))
    trees.push(dir)
    try {
      workspaces.push({ dir, oracle: prog.buildOracleIn(dir, null, repository) })
    } catch (e) {
      return { error: `the unmutated synthetic backward program does not build: ${e instanceof Error ? e.message : String(e)}` }
    }
  }
  const unmutated = await prog.runProgram(workspaces[0].oracle, cases, seed)
  if (unmutated.verdict !== "pass") return { error: `the UNMUTATED synthetic backward program fails the gate; mutants cannot be scored (${unmutated.totals.divergences} divergence(s), ${unmutated.totals.harness} harness failure(s))` }
  let next = 0
  await Promise.all(workspaces.map(async ({ dir, oracle }) => {
    while (next < mutants.length) {
      const m = mutants[next++]
      record(m, await runSyntheticMutant(prog, dir, oracle, m, originals, cases, seed))
    }
  }))
  return { baseline: { seed, casesPerFunction: cases } }
}

const addImport = (text) => (text.includes(`import ${MUTANT_MODULE}\n`) ? text : text.replace(/^(import [^\n]+\n)(?!import )/m, `$1import ${MUTANT_MODULE}\n`))

/** The edits of one mutant: [{ file, text }] (whole-file replacements). */
function editsOf(mutant, byFile) {
  if (mutant.kind === "post-state") return [...postMutantTexts(mutant, byFile)].map(([file, text]) => ({ file, text }))
  if (mutant.kind === "model") return mutant.edits.map((e) => ({ file: e.file, text: addImport(e.text) }))
  const lines = byFile.get(mutant.file).split("\n")
  if (lines[mutant.line - 1] !== mutant.original) throw new Error(`stale site ${mutant.id}`)
  lines[mutant.line - 1] = mutant.mutated
  const text = lines.join("\n")
  return [{ file: mutant.file, text: mutant.needsMutantModule ? addImport(text) : text }]
}

/** The TypeScript modules a run of `mutant` covers (`--only v:<module>`): every module that can reach an edited file; a
 * post-state mutant is judged on its own declaration alone, so its module (an edit of an ORACLE file reaches no module
 * through the import graph, which holds only the module files, and would otherwise run the whole corpus). */
function modulesOf(mutant, reach) {
  if (mutant.kind === "post-state") return [mutant.module]
  if (mutant.kind === "model") return [...new Set(mutant.edits.flatMap((e) => reach(e.file)))].sort()
  return reach(mutant.file)
}

/** The status of a corpus mutant from the DRT report of its run (`report`, on `modules`) and of the unmutated run
 * (`baseline`, the same run parameters; `null` when no corpus mutant needed one). The gate decides, in its order: a
 * confirmed divergence kills; a flaky or harness record is an `error`; an outside count above the unmutated run's is the
 * outside pin's drift (EL-COMP-009 §8.6, `outsideDrift`, the function check-step 80 applies against the committed PR
 * report) and kills too (T-P4-13: kind `outside-drift`, the first rise in report order). What survives is split by the
 * baseline: `uncompared` (no case of the modules that can reach the mutant is compared there: every case outside the
 * model, e.g. `none:external`, or no runnable declaration: the gate cannot see it whatever the inputs; and, for a
 * translator mutant, `declarations` given (T-P4-28, {@link declarationReachers}), no case of the declarations that can
 * reach its declaration is compared there: a declaration the gate does not run, e.g. one with an `unknown` parameter,
 * that no compared declaration calls), `outside-only`
 * (the outside counts moved but rose for no held reason: a fall, or a rise of a reason the pin exempts, timeouts and
 * crashes) or `survived`. */
export function judgeCorpusRun(report, baseline, modules, declarations = null) {
  const t = report.totals
  const confirmed = report.divergences.filter((d) => d.status === "confirmed")
  const summary = { cases: t.cases, agree: t.agree, outside: t.outOfModel, divergences: t.divergences, flaky: t.flaky, harness: t.harness }
  if (confirmed.length > 0) {
    const first = [...confirmed].sort((a, b) => a.caseIndex - b.caseIndex || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))[0]
    return {
      status: "killed",
      modules,
      run: summary,
      killedBy: { key: first.key, kind: first.kind, casesToDetect: first.caseIndex + 1, occurrences: first.occurrences, minimalInput: first.minimal?.input ?? first.input, node: first.minimal?.node ?? null, lean: first.minimal?.lean ?? null },
    }
  }
  if (t.flaky > 0 || t.harness > 0) return { status: "error", modules, run: summary, detail: `the gate failed on flaky/harness records only (not a confirmed divergence): ${[...report.harness.map((h) => h.detail), ...report.divergences.map((d) => `${d.status} ${d.kind}`)].slice(0, 2).join("; ")}` }
  if (baseline === null) return { status: "error", modules, run: summary, detail: "no unmutated run to judge the outside counts against" }
  const drift = outsideDrift(baseline, report)
  if (typeof drift === "string") return { status: "error", modules, run: summary, detail: `the outside pin refused the unmutated run: ${drift}` }
  const first = drift.rises[0]
  if (first !== undefined) {
    return {
      status: "killed",
      modules,
      run: summary,
      killedBy: { key: first.key, kind: "outside-drift", casesToDetect: null, occurrences: first.now - first.pinned, minimalInput: null, node: null, lean: null },
      detail: drift.rises.map((x) => `${x.key}: ${x.reason} ${x.pinned} -> ${x.now}`).join("; "),
    }
  }
  const before = modules.flatMap((m) => baseline.functions.filter((f) => f.key.startsWith(`v:${m}#`)))
  if (before.every((f) => f.ok + f.throw === 0)) {
    const reasons = [...new Set([...before.map((f) => `${f.key}: ${Object.keys(f.outside).join("+") || "no case"}`), ...baseline.notRun.filter((n) => modules.some((m) => n.key.startsWith(`v:${m}#`))).map((n) => `${n.key}: ${n.reason.replace(/:.*/, "")}`)])]
    return { status: "uncompared", modules, run: summary, detail: `no case of the modules that can reach it is compared in the unmutated run (${reasons.join("; ")})` }
  }
  if (declarations !== null) {
    const reaching = baseline.functions.filter((f) => declarations.includes(f.key))
    if (reaching.every((f) => f.ok + f.throw === 0)) {
      const reasons = [...reaching.map((f) => `${f.key}: ${Object.keys(f.outside).join("+") || "no case"}`), ...baseline.notRun.filter((n) => declarations.includes(n.key)).map((n) => `${n.key}: ${n.reason.replace(/:.*/, "")}`)]
      return { status: "uncompared", modules, run: summary, detail: `no case of the declarations that can reach it is compared in the unmutated run (${reasons.join("; ")})` }
    }
  }
  const after = new Map(report.functions.map((f) => [f.key, f]))
  const shifted = before.filter((f) => JSON.stringify(after.get(f.key)?.outside) !== JSON.stringify(f.outside))
  if (shifted.length > 0) {
    return { status: "outside-only", modules, run: summary, detail: shifted.map((f) => `${f.key}: outside ${JSON.stringify(f.outside)} -> ${JSON.stringify(after.get(f.key)?.outside)}`).join("; ") }
  }
  return { status: "survived", modules, run: summary }
}

/** The record of a PR survivor (`pr`) once its nightly run is judged (`nightly`, {@link judgeCorpusRun} against the
 * unmutated nightly run of the same modules), T-P4-28. Killed there, or an error there: the nightly record, marked
 * `profile: "nightly"`, the PR run kept as `pr`. Anything else (survived, outside-only, uncompared): the PR survivor,
 * with the nightly status and run as `nightly`, so it still counts against the score unless it is registered. */
export function escalated(pr, nightly) {
  if (nightly.status === "killed" || nightly.status === "error") return { ...nightly, profile: "nightly", pr: pr.run }
  return { ...pr, nightly: { status: nightly.status, run: nightly.run ?? null, ...(nightly.detail === undefined ? {} : { detail: nightly.detail }) } }
}

/** Run one mutant in scratch tree `dir` with `tools` (`build`, `drt`); the tree's sources are restored afterwards, its
 * oracle binary is not (it stays the mutant's until the tree is built again). */
async function runMutant(tools, repo, root, dir, mutant, byFile, reach, args, baseline, declReach) {
  const { build, drt } = tools
  const edits = editsOf(mutant, byFile)
  const modules = modulesOf(mutant, reach)
  try {
    for (const e of edits) writeFileSync(join(dir, e.file), e.text)
    const b = await build(dir)
    if (!b.ok) {
      const error = buildErrors(b.log, dir)
      // A post-state mutant that does not compile is a defect of its enumeration, not an inapplicable mutant.
      if (mutant.kind === "post-state") return { status: "error", modules, detail: `the mutant does not compile: ${error}` }
      return { status: "stillborn", modules, detail: error }
    }
    const r = await drt(repo, root, dir, modules, args)
    if (r.report === null) return { status: "error", modules, detail: `drt exited ${r.code} without a report: ${r.log.slice(-600)}` }
    if (mutant.kind === "post-state") {
      const t = r.report.totals
      return { modules, run: { cases: t.cases, agree: t.agree, outside: t.outOfModel, divergences: t.divergences, flaky: t.flaky, harness: t.harness }, ...judgePost(mutant, r.report) }
    }
    return judgeCorpusRun(r.report, baseline, modules, mutant.kind === "translator" ? declReach(mutant.module, mutant.decl) : null)
  } finally {
    for (const e of edits) writeFileSync(join(dir, e.file), byFile.get(e.file))
  }
}

export const digest = (files) => createHash("sha256").update(files.map((f) => `${f.file}\n${f.text}`).join("\0")).digest("hex").slice(0, 16)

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
    score: killed + survived === 0 ? null : Math.round((killed / (killed + survived)) * 10000) / 100,
    // Every applicable mutant (not unreachable or stillborn), the
    // uncompared and outside-only ones counted as missed.
    killRate: Math.round((killed / Math.max(1, mutants.length - status("unreachable") - status("stillborn") - equivalent)) * 10000) / 100,
  }
}

/** The totals that must be 0 for a run to pass (and for {@link checkFresh} to accept its report). */
const FAILURE_TOTALS = ["survived", "errors", "wrongEquivalenceClaims", "staleEquivalenceClaims"]

/** Why `report` is not the shape a run writes, or null. A mutant that was killed or survived must state its
 * `equivalence` (null or the claim), or a survivor could be counted as neither. */
function malformed(report) {
  const object = (x) => typeof x === "object" && x !== null && !Array.isArray(x)
  if (!object(report)) return "is not a JSON object"
  if (typeof report.corpus !== "string" || !/^[0-9a-f]{16}$/.test(report.corpus)) return 'has no 16-hex-digit "corpus" field'
  if (!Array.isArray(report.selection)) return 'has no "selection" array'
  if (!object(report.totals)) return 'has no "totals" object'
  if (!Array.isArray(report.mutants)) return 'has no "mutants" array'
  const claim = (m) => m.equivalence === null || typeof m.equivalence === "string"
  const bad = report.mutants.findIndex((m) => !object(m) || typeof m.id !== "string" || !STATUSES.includes(m.status) || (["killed", "survived"].includes(m.status) && !claim(m)))
  return bad === -1 ? null : `has a malformed entry mutants[${bad}] (an id, a known status, and an equivalence when killed or survived)`
}

/** At most three of `ids`, for a message. */
const some = (ids) => `${ids.slice(0, 3).join(", ")}${ids.length > 3 ? `, ... (${ids.length})` : ""}`

/** T-RUN-07, T-TRK-45 (D-22 M5): is the committed report (`out`, relative to `root`) the report of one complete, passing,
 * default run of the current corpus and mutant list? Nothing is built and no mutant is run. Returns `{ code, message }`:
 * 0 yes; 1 a well-formed report that is stale, partial, non-default or failed (every failing field and
 * {@link REGENERATE} in the message); 2 a missing or malformed report, which is never taken as fresh. */
export function checkFresh(root, out = DEFAULT_OUT, prog = program) {
  const file = resolve(root, out)
  const name = relative(root, file)
  if (!existsSync(file)) return { code: 2, message: `drt-mutation: --check-fresh: ${name} is missing; generate it with \`${REGENERATE}\`` }
  let report
  try {
    report = JSON.parse(readFileSync(file, "utf8"))
  } catch (e) {
    return { code: 2, message: `drt-mutation: --check-fresh: ${name} is not JSON (${e instanceof Error ? e.message : String(e)}); regenerate it with \`${REGENERATE}\`` }
  }
  const shape = malformed(report)
  if (shape !== null) return { code: 2, message: `drt-mutation: --check-fresh: ${name} ${shape}; regenerate it with \`${REGENERATE}\`` }

  const problems = []
  const files = corpusFiles(root, prog)
  const current = digest(files)
  if (report.corpus !== current) {
    problems.push(`it is STALE: its corpus is ${report.corpus}, the current corpus is ${current}`)
  } else {
    // Only for the same corpus: the mutant ids of another corpus text say nothing more than the digest does.
    const enumerated = new Set(enumerateMutants(root, files, prog).all.map((m) => m.id))
    const ids = report.mutants.map((m) => m.id)
    const reported = new Set(ids)
    const missing = [...enumerated].filter((id) => !reported.has(id))
    const extra = [...reported].filter((id) => !enumerated.has(id))
    const duplicate = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]
    if (missing.length > 0) problems.push(`mutants lacks ${missing.length} current mutant(s): ${some(missing)}`)
    if (extra.length > 0) problems.push(`mutants has ${extra.length} id(s) that --list does not print: ${some(extra)}`)
    if (duplicate.length > 0) problems.push(`mutants repeats ${duplicate.length} id(s): ${some(duplicate)}`)
  }
  if (report.selection.length > 0) problems.push(`selection is ${JSON.stringify(report.selection)}, not [] (a partial --only run)`)
  for (const [field, expected] of [["profile", DEFAULT_PROFILE], ["seed", DEFAULT_SEED], ["casesPerFunction", PR_CASES]]) {
    if (report[field] !== expected) problems.push(`${field} is ${JSON.stringify(report[field])}, not the default ${JSON.stringify(expected)}`)
  }
  for (const [field, expected] of Object.entries(totalsOf(report.mutants, report.totals.staleEquivalenceClaims))) {
    if (report.totals[field] !== expected) problems.push(`totals.${field} is ${JSON.stringify(report.totals[field])}, but its mutants give ${JSON.stringify(expected)}`)
    // The recomputed value: a total that hides a failure is reported as both.
    if (FAILURE_TOTALS.includes(field) && expected !== 0) problems.push(`totals.${field} must be 0, not ${JSON.stringify(expected)}`)
  }
  if (problems.length === 0) return { code: 0, message: `drt-mutation: --check-fresh: ${name} is fresh (corpus ${current}, ${report.mutants.length} mutants)` }
  return {
    code: 1,
    message:
      `drt-mutation: --check-fresh: ${name} is not the report of one complete, passing, default run of the current corpus:\n` +
      `${problems.map((p) => `  - ${p}\n`).join("")}` +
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
 * {@link EQUIVALENT}), the seam through which a test shows a stale claim fails a run of the repository. `deps.build` and
 * `deps.drt`: the Lean build of a scratch tree and the DRT run against its oracle (default: the real ones), the seam
 * through which a test sees which sources each run's oracle was built from (T-P4-28). Resolves to the exit code. */
export async function main(argv, deps = {}) {
  const prog = deps.program ?? program
  const build = deps.build ?? buildTree
  const drt = deps.drt ?? drtRun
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
    const r = checkFresh(root, args.out, prog)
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
  const claims = root === repo ? (deps.equivalent ?? EQUIVALENT) : {}
  const files = corpusFiles(root, prog)
  const { lean, oracleFiles, post, all } = enumerateMutants(root, files, prog)
  const byFile = new Map([...lean, ...oracleFiles].map((f) => [f.file, f.text]))
  const reach = reachers(lean)
  const declReach = declarationReachers(lean)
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
  console.log(`drt-mutation: ${selected.length} mutant(s) (${all.length} enumerated), profile ${args.profile}, ${args.jobs} scratch tree(s); post-state targets: ${post.program}`)
  const corpusSelected = selected.filter((m) => m.program !== "synthetic")
  const syntheticSelected = selected.filter((m) => m.program === "synthetic")
  const trees = []
  const results = new Map()
  let finished = 0
  const record = (m, r) => {
    results.set(m.id, r)
    finished += 1
    console.log(`drt-mutation: [${finished}/${selected.length}] ${m.id}: ${r.status}${r.killedBy ? ` (${r.killedBy.key} ${r.killedBy.kind}, case ${r.killedBy.casesToDetect ?? "-"})` : ""}${r.detail ? ` — ${r.detail}` : ""}`)
  }
  let baseline = null
  let syntheticBaseline = null
  try {
    // The null mutant: the unmutated scratch oracle must pass the gate, or no
    // kill means anything.
    let base = null
    if (corpusSelected.length > 0) {
      base = makeScratch(root)
      trees.push(base)
      const b = await build(base)
      if (!b.ok) {
        console.error(`drt-mutation: the unmutated scratch oracle does not build:\n${b.log.slice(-3000)}`)
        return 2
      }
      const baselineModules = [...new Set(corpusSelected.flatMap((m) => modulesOf(m, reach)))].sort()
      baseline = baselineModules.length === 0 ? null : await drt(repo, root, base, baselineModules, args)
      if (baseline !== null && (baseline.report === null || baseline.report.verdict !== "pass")) {
        console.error(`drt-mutation: the UNMUTATED oracle fails the gate; mutants cannot be scored:\n${baseline.log.slice(-3000)}`)
        return 2
      }
      for (let i = 1; i < args.jobs; i += 1) trees.push(makeScratch(root, base))
      let next = 0
      await Promise.all(trees.map(async (dir) => {
        while (next < corpusSelected.length) {
          const m = corpusSelected[next++]
          if (m.kind === "model" && m.edits.length === 0) record(m, { status: "unreachable", modules: [], detail: `no corpus reference to ${m.target}` })
          else record(m, await runMutant({ build, drt }, repo, root, dir, m, byFile, reach, args, baseline?.report ?? null, declReach))
        }
      }))
      // T-P4-28: a PR survivor is judged again under the nightly profile (the same seed, the case stream extended to
      // the nightly count): the harness the TSL-S3 gate runs. An unmutated nightly run of the survivors' modules is
      // the baseline its outside drift is judged against.
      const pending = args.profile === "pr" ? corpusSelected.filter((m) => results.get(m.id)?.status === "survived") : []
      if (pending.length > 0) {
        const nightly = { ...args, profile: "nightly", cases: null }
        const modules = [...new Set(pending.flatMap((m) => modulesOf(m, reach)))].sort()
        // `base` ran mutants, and `runMutant` restores the sources but not the binary: rebuild the unmutated oracle, or
        // the "unmutated" nightly baseline is the last mutant built there (T-P4-28 review, F1).
        const rebuilt = await build(base)
        if (!rebuilt.ok) {
          console.error(`drt-mutation: the unmutated scratch oracle does not rebuild for the nightly baseline:\n${rebuilt.log.slice(-3000)}`)
          return 2
        }
        const nightlyBaseline = await drt(repo, root, base, modules, nightly)
        if (nightlyBaseline.report === null || nightlyBaseline.report.verdict !== "pass") {
          console.error(`drt-mutation: the UNMUTATED oracle fails the nightly gate; PR survivors cannot be escalated:\n${nightlyBaseline.log.slice(-3000)}`)
          return 2
        }
        let next = 0
        let done = 0
        await Promise.all(trees.map(async (dir) => {
          while (next < pending.length) {
            const m = pending[next++]
            const r = escalated(results.get(m.id), await runMutant({ build, drt }, repo, root, dir, m, byFile, reach, nightly, nightlyBaseline.report, declReach))
            results.set(m.id, r)
            done += 1
            console.log(`drt-mutation: [nightly ${done}/${pending.length}] ${m.id}: ${r.nightly === undefined ? r.status : `survived (nightly: ${r.nightly.status})`}${r.killedBy ? ` (${r.killedBy.key} ${r.killedBy.kind}, case ${r.killedBy.casesToDetect ?? "-"})` : ""}${r.detail ? ` — ${r.detail}` : ""}`)
          }
        }))
      }
    }
    if (syntheticSelected.length > 0) {
      const synthetic = await runSynthetic(prog, root, base, syntheticSelected, args, record, trees)
      if (synthetic.error !== undefined) {
        console.error(`drt-mutation: ${synthetic.error}`)
        return 2
      }
      syntheticBaseline = synthetic.baseline
    }
    const mutants = selected.map((m) => {
      const r = results.get(m.id)
      const equivalence = claims[m.id] ?? null
      const site = m.kind === "model"
        ? { bug: m.bug, target: m.target, references: m.edits.map((e) => ({ file: e.file, hits: e.hits })) }
        : m.kind === "post-state"
          ? { target: m.target, program: m.program, params: m.params, expected: m.expected, edits: m.edits.map((e) => ({ file: e.file, line: e.line, original: e.original.trim(), mutated: e.mutated.trim() })) }
          : { file: m.file, line: m.line, original: m.original.trim(), mutated: m.mutated.trim() }
      return { id: m.id, kind: m.kind, op: m.op, ...site, ...r, ...(r.status === "survived" || r.status === "killed" ? { equivalence } : {}) }
    })
    const wrongClaims = mutants.filter((m) => m.status === "killed" && m.equivalence !== null).map((m) => m.id)
    const enumerated = new Set(all.map((m) => m.id))
    const staleClaims = Object.keys(claims).filter((id) => !enumerated.has(id))
    const report = {
      format: "tsl-drt-mutation/0",
      profile: args.profile,
      seed: baseline?.report?.seed ?? syntheticBaseline?.seed ?? null,
      casesPerFunction: baseline?.report?.casesPerFunction ?? syntheticBaseline?.casesPerFunction ?? null,
      corpus: digest(files),
      postState: { program: post.program, targets: Object.fromEntries(POST_OPS.map((op) => [op, post.mutants.filter((m) => m.op === op).length])) },
      selection: args.only,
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
    console.log(`drt-mutation: ${t.mutants} mutants: killed ${t.killed} (${t.killedNightly} by the nightly profile), survived ${t.survived}, equivalent ${t.equivalent}, uncompared ${t.uncompared}, outside-only ${t.outsideOnly}, unreachable ${t.unreachable}, stillborn ${t.stillborn}, errors ${t.errors}; score ${t.score} %, kill rate ${t.killRate} % (${relative(root, out)})`)
    for (const s of report.survivors) console.log(`drt-mutation: SURVIVED ${s.id}${s.equivalence === null ? "" : " (equivalent)"}`)
    for (const id of wrongClaims) console.log(`drt-mutation: WRONG EQUIVALENCE CLAIM: ${id} was killed`)
    for (const id of staleClaims) console.log(`drt-mutation: STALE EQUIVALENCE CLAIM: ${id} is not a mutant of the current corpus`)
    return FAILURE_TOTALS.every((field) => t[field] === 0) ? 0 : 1
  } finally {
    if (!args.keep) for (const dir of trees) rmSync(dir, { recursive: true, force: true })
    else console.log(`drt-mutation: kept ${trees.join(", ")}`)
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => {
    console.error(`drt-mutation: ${e instanceof Error ? e.stack : String(e)}`)
    process.exit(2)
  })
}
