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
 * Usage: node scripts/drt-mutation.mjs [--profile pr|nightly] [--seed n]
 *          [--cases n] [--only <substring of a mutant id>]... [--jobs n]
 *          [--out file] [--list] [--keep]
 * Exit: 0 score 100 % (every applicable non-equivalent mutant killed, no
 * wrong equivalence claim); 1 otherwise; 2 usage / build / baseline error.
 */
import { spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveLake } from "../packages/cli/src/lean/index.ts"

const lakeBin = resolveLake().path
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
  "model:nat-sub":
    "The corpus's only `JsNum.sub` is `shapeOf`'s `segments.length - 1` with `segments = spec.split(\".\")`. `JsString.split` with a non-empty separator and no limit returns at least one piece (both `splitGo` branches yield a list with the current piece; ECMA-262 §22.1.3.22 likewise), so the difference is an integer >= 0 and saturating it at 0 changes nothing.",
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
  "apps/simplify-policy.ts#simplify:const-1:1":
    "`flattened[0]` becomes `flattened[-1]` only inside the `flattened.length === 1` branch; `TsLean.Array.atIndex` counts a negative index from the end (`.at()` semantics), so on a one-element list index -1 is index 0. (That `a[i]` lowers to `.at()` semantics, which JavaScript's `a[-1]` does not share, is a translator finding filed separately; no corpus index can be negative.)",
  "apps/simplify-policy.ts#simplify:const-1:3":
    "The `AnyOf` twin of `simplify:const-1:1`: `flattened[-1]` inside `flattened.length === 1` reads the only element under `atIndex`'s `.at()` semantics.",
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

/* ------------------------------------------------------------------------ */
/* Running.                                                                   */
/* ------------------------------------------------------------------------ */

function parseArgs(argv) {
  const a = { profile: "pr", seed: null, cases: null, only: [], jobs: 1, out: ".reports/tsl/drt/mutation.json", list: false, keep: false }
  for (let i = 0; i < argv.length; i += 1) {
    const x = argv[i]
    const v = () => argv[++i]
    if (x === "--profile") a.profile = v()
    else if (x === "--seed") a.seed = v()
    else if (x === "--cases") a.cases = v()
    else if (x === "--only") a.only.push(v())
    else if (x === "--jobs") a.jobs = Number(v())
    else if (x === "--out") a.out = v()
    else if (x === "--list") a.list = true
    else if (x === "--keep") a.keep = true
    else throw new Error(`unknown option ${x}`)
  }
  if (a.profile !== "pr" && a.profile !== "nightly") throw new Error("--profile must be pr or nightly")
  if (!Number.isInteger(a.jobs) || a.jobs < 1 || a.jobs > 16) throw new Error("--jobs needs 1..16")
  return a
}

function corpusFiles(root) {
  const dir = join(root, APPS)
  return readdirSync(dir)
    .filter((f) => f.endsWith(".lean"))
    .sort()
    .map((f) => ({ file: `${APPS}/${f}`, text: readFileSync(join(dir, f), "utf8") }))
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

const build = (dir) => new Promise((done) => {
  const child = spawn(lakeBin, ["build", "tsl-oracle"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] })
  let log = ""
  child.stdout.on("data", (c) => { log += c })
  child.stderr.on("data", (c) => { log += c })
  child.on("error", (e) => done({ ok: false, log: String(e) }))
  child.on("exit", (code) => done({ ok: code === 0, log }))
})

/** Run the real gate on `modules` against the oracle of `dir`. */
function drt(root, dir, modules, args) {
  return new Promise((done) => {
    const out = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-out-"))
    const argv = ["--experimental-strip-types", "packages/cli/src/main.ts", "drt", "--profile", args.profile, "--oracle", join(dir, ".lake/build/bin/tsl-oracle"), "--no-build", "--out", out]
    if (args.seed !== null) argv.push("--seed", args.seed)
    if (args.cases !== null) argv.push("--cases", args.cases)
    for (const m of modules) argv.push("--only", `v:${m}`)
    const child = spawn(process.execPath, argv, { cwd: root, stdio: ["ignore", "pipe", "pipe"] })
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

const addImport = (text) => (text.includes(`import ${MUTANT_MODULE}\n`) ? text : text.replace(/^(import [^\n]+\n)(?!import )/m, `$1import ${MUTANT_MODULE}\n`))

/** The edits of one mutant: [{ file, text }] (whole-file replacements). */
function editsOf(mutant, byFile) {
  if (mutant.kind === "model") return mutant.edits.map((e) => ({ file: e.file, text: addImport(e.text) }))
  const lines = byFile.get(mutant.file).split("\n")
  if (lines[mutant.line - 1] !== mutant.original) throw new Error(`stale site ${mutant.id}`)
  lines[mutant.line - 1] = mutant.mutated
  const text = lines.join("\n")
  return [{ file: mutant.file, text: mutant.needsMutantModule ? addImport(text) : text }]
}

/** Run one mutant in scratch tree `dir`; the tree is restored afterwards. */
async function runMutant(root, dir, mutant, byFile, reach, args, baseline) {
  const edits = editsOf(mutant, byFile)
  const modules = [...new Set(edits.flatMap((e) => reach(e.file)))].sort()
  try {
    for (const e of edits) writeFileSync(join(dir, e.file), e.text)
    const b = await build(dir)
    if (!b.ok) {
      const error = b.log.split("\n").filter((l) => /error:/.test(l)).slice(0, 3).join(" | ").replaceAll(dir, "<scratch>")
      return { status: "stillborn", modules, detail: error }
    }
    const r = await drt(root, dir, modules, args)
    if (r.report === null) return { status: "error", modules, detail: `drt exited ${r.code} without a report: ${r.log.slice(-600)}` }
    const t = r.report.totals
    const confirmed = r.report.divergences.filter((d) => d.status === "confirmed")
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
    if (t.flaky > 0 || t.harness > 0) return { status: "error", modules, run: summary, detail: `the gate failed on flaky/harness records only (not a confirmed divergence): ${[...r.report.harness.map((h) => h.detail), ...r.report.divergences.map((d) => `${d.status} ${d.kind}`)].slice(0, 2).join("; ")}` }
    // Survivors are split by what the UNMUTATED run (`baseline`) shows:
    // - `uncompared`: no case of the modules that can reach the mutant was
    //   compared in the baseline (every case outside the model, e.g.
    //   `none:external`, or no runnable declaration): the gate cannot see it
    //   whatever the inputs;
    // - `outside-only`: the mutant changed which cases fall outside the model
    //   (a model failure where the original answered, or the reverse) and
    //   nothing else: the gate observed it but, by EL-COMP-009 §8.1, counts
    //   outside cases without comparing them.
    const before = modules.flatMap((m) => baseline.functions.filter((f) => f.key.startsWith(`v:${m}#`)))
    if (before.every((f) => f.ok + f.throw === 0)) {
      const reasons = [...new Set([...before.map((f) => `${f.key}: ${Object.keys(f.outside).join("+") || "no case"}`), ...baseline.notRun.filter((n) => modules.some((m) => n.key.startsWith(`v:${m}#`))).map((n) => `${n.key}: ${n.reason.replace(/:.*/, "")}`)])]
      return { status: "uncompared", modules, run: summary, detail: `no case of the modules that can reach it is compared in the unmutated run (${reasons.join("; ")})` }
    }
    const after = new Map(r.report.functions.map((f) => [f.key, f]))
    const shifted = before.filter((f) => JSON.stringify(after.get(f.key)?.outside) !== JSON.stringify(f.outside))
    if (shifted.length > 0) {
      return { status: "outside-only", modules, run: summary, detail: shifted.map((f) => `${f.key}: outside ${JSON.stringify(f.outside)} -> ${JSON.stringify(after.get(f.key)?.outside)}`).join("; ") }
    }
    return { status: "survived", modules, run: summary }
  } finally {
    for (const e of edits) writeFileSync(join(dir, e.file), byFile.get(e.file))
  }
}

const digest = (files) => createHash("sha256").update(files.map((f) => `${f.file}\n${f.text}`).join("\0")).digest("hex").slice(0, 16)

async function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (e) {
    console.error(`drt-mutation: ${e.message}`)
    return 2
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
  const files = corpusFiles(root)
  const byFile = new Map(files.map((f) => [f.file, f.text]))
  const reach = reachers(files)
  const all = [...files.flatMap((f) => enumerateFile(f.text, f.file)), ...enumerateModel(files)]
  const selected = args.only.length === 0 ? all : all.filter((m) => args.only.some((o) => m.id.includes(o)))
  if (args.list) {
    for (const m of selected) console.log(`${m.id}${m.kind === "model" ? ` (${m.edits.reduce((n, e) => n + e.hits, 0)} reference(s))` : `  ${m.file}:${m.line}`}`)
    console.log(`drt-mutation: ${selected.length} mutant(s)`)
    return 0
  }
  console.log(`drt-mutation: ${selected.length} mutant(s) (${all.length} enumerated), profile ${args.profile}, ${args.jobs} scratch tree(s)`)
  // The null mutant: the unmutated scratch oracle must pass the gate, or no
  // kill means anything.
  const base = makeScratch(root)
  const trees = [base]
  try {
    const b = await build(base)
    if (!b.ok) {
      console.error(`drt-mutation: the unmutated scratch oracle does not build:\n${b.log.slice(-3000)}`)
      return 2
    }
    const baselineModules = [...new Set(selected.flatMap((m) => (m.kind === "model" ? m.edits.flatMap((e) => reach(e.file)) : reach(m.file))))].sort()
    const baseline = baselineModules.length === 0 ? null : await drt(root, base, baselineModules, args)
    if (baseline !== null && (baseline.report === null || baseline.report.verdict !== "pass")) {
      console.error(`drt-mutation: the UNMUTATED oracle fails the gate; mutants cannot be scored:\n${baseline.log.slice(-3000)}`)
      return 2
    }
    for (let i = 1; i < args.jobs; i += 1) trees.push(makeScratch(root, base))
    const results = new Map()
    let next = 0
    let finished = 0
    await Promise.all(trees.map(async (dir) => {
      while (next < selected.length) {
        const m = selected[next++]
        if (m.kind === "model" && m.edits.length === 0) {
          results.set(m.id, { status: "unreachable", modules: [], detail: `no corpus reference to ${m.target}` })
        } else {
          results.set(m.id, await runMutant(root, dir, m, byFile, reach, args, baseline.report))
        }
        finished += 1
        const r = results.get(m.id)
        console.log(`drt-mutation: [${finished}/${selected.length}] ${m.id}: ${r.status}${r.killedBy ? ` (${r.killedBy.key} ${r.killedBy.kind}, case ${r.killedBy.casesToDetect})` : ""}${r.detail ? ` — ${r.detail}` : ""}`)
      }
    }))
    const mutants = selected.map((m) => {
      const r = results.get(m.id)
      const equivalence = EQUIVALENT[m.id] ?? null
      const site = m.kind === "model"
        ? { bug: m.bug, target: m.target, references: m.edits.map((e) => ({ file: e.file, hits: e.hits })) }
        : { file: m.file, line: m.line, original: m.original.trim(), mutated: m.mutated.trim() }
      return { id: m.id, kind: m.kind, op: m.op, ...site, ...r, ...(r.status === "survived" || r.status === "killed" ? { equivalence } : {}) }
    })
    const count = (p) => mutants.filter(p).length
    const killed = count((m) => m.status === "killed")
    const equivalent = count((m) => m.status === "survived" && m.equivalence !== null)
    const survived = count((m) => m.status === "survived" && m.equivalence === null)
    const wrongClaims = mutants.filter((m) => m.status === "killed" && m.equivalence !== null).map((m) => m.id)
    const errors = count((m) => m.status === "error")
    const enumerated = new Set(all.map((m) => m.id))
    const staleClaims = Object.keys(EQUIVALENT).filter((id) => !enumerated.has(id))
    const report = {
      format: "tsl-drt-mutation/0",
      profile: args.profile,
      seed: baseline?.report?.seed ?? null,
      casesPerFunction: baseline?.report?.casesPerFunction ?? null,
      corpus: digest(files),
      selection: args.only,
      totals: {
        mutants: mutants.length,
        killed,
        survived,
        equivalent,
        uncompared: count((m) => m.status === "uncompared"),
        outsideOnly: count((m) => m.status === "outside-only"),
        unreachable: count((m) => m.status === "unreachable"),
        stillborn: count((m) => m.status === "stillborn"),
        errors,
        wrongEquivalenceClaims: wrongClaims.length,
        staleEquivalenceClaims: staleClaims.length,
        score: killed + survived === 0 ? null : Math.round((killed / (killed + survived)) * 10000) / 100,
        // Every applicable mutant (not unreachable or stillborn), the
        // uncompared and outside-only ones counted as missed.
        killRate: Math.round((killed / Math.max(1, mutants.length - count((m) => ["unreachable", "stillborn"].includes(m.status)) - equivalent)) * 10000) / 100,
      },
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
    console.log(`drt-mutation: ${t.mutants} mutants: killed ${t.killed}, survived ${t.survived}, equivalent ${t.equivalent}, uncompared ${t.uncompared}, outside-only ${t.outsideOnly}, unreachable ${t.unreachable}, stillborn ${t.stillborn}, errors ${t.errors}; score ${t.score} %, kill rate ${t.killRate} % (${relative(root, out)})`)
    for (const s of report.survivors) console.log(`drt-mutation: SURVIVED ${s.id}${s.equivalence === null ? "" : " (equivalent)"}`)
    for (const id of wrongClaims) console.log(`drt-mutation: WRONG EQUIVALENCE CLAIM: ${id} was killed`)
    for (const id of staleClaims) console.log(`drt-mutation: STALE EQUIVALENCE CLAIM: ${id} is not a mutant of the current corpus`)
    return survived === 0 && wrongClaims.length === 0 && staleClaims.length === 0 && errors === 0 ? 0 : 1
  } finally {
    if (!args.keep) for (const dir of trees) rmSync(dir, { recursive: true, force: true })
    else console.log(`drt-mutation: kept ${trees.join(", ")}`)
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => process.exit(code), (e) => {
    console.error(`drt-mutation: ${e instanceof Error ? e.stack : String(e)}`)
    process.exit(2)
  })
}
