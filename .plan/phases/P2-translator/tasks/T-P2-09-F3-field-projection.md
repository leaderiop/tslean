---
id: T-P2-09-F3
title: "F3 well-formed emission: typed binders, field projection, plain operators"
phase: P2
lane: translate
status: done
owner: omp-lean-p1-04
claimed_at: 2026-09-28T18:05:13Z
size: M
priority: critical-path
depends_on: [T-P2-09]
human_gate: null
touches:
  - "packages/translate/src/*.ts"
  - "packages/translate/test/*.test.ts"
  - "lean/TsLeanCorpus/**"
  - "scripts/gen-corpus-lean.mjs"
  - ".plan/phases/P2-translator/tasks/T-P2-09-F3-field-projection.md"
kpis: [TSL-S5, TSL-S6]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-09-F3 — Well-formed emission: typed binders, field projection, plain operators

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md)
> **Unblocks:** [T-P2-09-F2](T-P2-09-F2-externals.md) (externals are called with well-formed argument lists), the corpus modules that only failed on syntax and typing.

## Goal

The translator's Lean output is **syntactically valid and well-typed for the constructs the corpus uses**, so a `lake build TsLeanCorpus` failure is a real modelling gap (recorded in the frontier report) and never an emitter typo: binder lists `(a : A) (b : B)`, qualified facade names instead of `«TsLean.Num.ge»`, `if … then … else …` instead of `↔ … | …`, applied and parenthesised constructors, string literals through `TsLean.JsString.ofUtf16`, and lambdas as well-formed nested `do` terms. Function parameters carry their mapped types, so a field projection on a record-typed parameter compiles as an ordinary structure projection.

## Why

The T-P2-09 corpus did not build. Sweeping the 47 modules showed the emitter, not the facade, was the first blocker: comma-separated binders (`unexpected token ','`), the printer quoting whole qualified names (`«TsLean.Num.ge»` is an unknown identifier), `if` printed with the logic connective `↔` and `|`, unspaced constructor application, and every parameter typed `TslValue` so `.label` was an invalid projection.

## Read first

- `.plan/reports/P2-corpus-frontier.md` (failure classes 1–4, as recorded by T-P2-09)
- `packages/translate/src/{expr,stmt,funs,emit,print,leandoc}.ts`
- `lean/TsLean/{Num,String,Array,Map,Set,Result,Value}.lean` (the actual facade names)

## Deliverables

- `packages/translate/src/types.ts` (new): the one TSIR→Lean type mapper (`leanType`, `declName`, `localName`, `leanName`), used for parameters, results, fields, lambda binders.
- `print.ts`: dotted identifiers print as qualified names, `if` prints `(if c then a else b)`, `paren` parenthesises compound terms, applications parenthesise compound arguments, control characters escape.
- `expr.ts`: facade names taken from the real library (`TsLean.JsNum.*`, `JsString.append`, `Array.atIndex`, `Array.findM`, `JsString.split`, `JsMap.empty`, `JsSet.ofValues`); every fallible term is ANF-bound; `&&`/`||`/`?:`/`??` with a fallible operand become a bound conditional (only the taken branch runs); records as typed structure instances; spread update as Lean structure update; array spread as `++`; lambdas as `(fun (a : A) => do …)` in `JsResult ε`; option coercions (`none`/`some`) at return, argument, field and `let` sites; `x === undefined` on an option as `isNone`; narrowed optional locals unwrapped through `Option.getDM`; cross-module callees namespace-qualified.
- `stmt.ts`: `let`/`let mut`, field-place assignment as structure update, multi-line bindings split into physical lines, empty blocks as `pure ()`.
- `funs.ts`: space-separated binders, `partial_fixpoint` as a clause after the body, callee-first (SCC) ordering, generic `{ε : Type}` for never-throwing functions and `TsLean.TslValue` as the single error type of throwing ones (closed over the call graph), constants emitted.
- `emit.ts`: `structure Record_*` (with `deriving Repr, BEq` when every field supports it), `abbrev Enum_*`/`Alias_*`/`Union_*`, dependency-ordered; `moduleDependencies`.
- `scripts/gen-corpus-lean.mjs`: per-module cross-module imports.
- Regenerated `lean/TsLeanCorpus/**`; tests: `wellformed.test.ts` (new) plus updates to the expr/stmt/funs/print tests.

## Instructions

1. Take the uncommitted F3 WIP (TslValue rename, typed params, `Record_*` structures) as the base.
2. Fix the printer (qualified names, `if`, parentheses), then the emitter constructs listed above, sweeping `lake build TsLeanCorpus.Apps.<Module>` after each fix and reading the first error class.
3. Do not touch the front-end (defects it causes are recorded as tasks) and do not add facade functions (T-P2-09-F1).

## Acceptance criteria

- [x] translator unit tests green — `npx vitest run packages/translate` → 94 passed
- [x] no comma binder lists, `«TsLean.…»`-quoted names or `↔`-as-if in the corpus — `grep -rnE "\(\w+ : [^)]*, |«TsLean|↔" lean/TsLeanCorpus` → no match
- [x] `node scripts/gen-corpus-lean.mjs --check` exits 0
- [x] every corpus module parses (no `unexpected token` error in `lake build TsLeanCorpus.Apps.*`)
- [x] `pnpm check` exits 0 on the branch

## Pitfalls

- Lean `do` layout is column-sensitive: a nested block's items must share one column. Bindings are multi-line strings indented relative to their first line and `emitStmts` re-indents whole blocks; never join a nested `do` on one line with `;`.
- `ne` is `strictEq` negated (there is no `JsNum.ne`); comparisons return `JsResult ε Bool` and must be bound.
- The front-end effect summary is intraprocedural (a caller of a throwing function can still have `throws: null`), so the emitter closes it over the call graph; without that the two `JsResult` error types do not unify.

## Out of scope

- Facade functions `Logic.nullish`, `List.ofArray`, `JsString.ofUtf16`, `Inhabited TslValue` (T-P2-09-F1).
- Externals declarations (T-P2-09-F2).
- Front-end lowering gaps found here (T-P0-23, T-P0-24).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T18:55Z · omp-lean-p1-04 · claimed → review
- Did: consolidated the F3 WIP (peer worktree `../tsl-T-P2-09-F3`: `TslValue` rename, typed params, `Record_*` structures) into `../tsl-T-P2-09-F2` and made the emitter's output well-formed. New `types.ts` (one type mapper); printer fixes (`«»` quoting per segment not per qualified name, `if` as `(if c then a else b)`, `paren`/argument parenthesisation, control-character escapes); `expr.ts` rewritten onto the real facade names (`TsLean.JsNum.*`, `JsString.append`, `Array.atIndex`/`findM`, `JsString.split`, `JsMap.empty`, `JsSet.ofValues`) with every fallible term ANF-bound and short-circuit forms whose operand is fallible lowered to a bound conditional; records as typed structure instances, spread update as `{ b with … }`, array spread as `++`, lambdas as `(fun (a : A) => do …)`; option coercions at return/arg/field/let sites; `x === undefined` on an option as `isNone`; narrowed optional locals unwrapped via `Option.getDM`; cross-module callees qualified + imports in the generator; `stmt.ts` (`let mut`, structure-update assignment, physical-line blocks, `pure ()` for empty blocks); `funs.ts` (binder list, `partial_fixpoint` as a trailing clause, SCC callee-first order, generic `{ε : Type}` / `TsLean.TslValue` error type closed over the call graph, constants); `emit.ts` (`structure Record_*` deriving `Repr, BEq` when possible, `abbrev Enum_*`/`Alias_*`/`Union_*`, dependency order, `moduleDependencies`). `scripts/check-plan.mjs`: id grammar accepts `-F<n>` (plan-lint rejected `T-P2-09-F1/F2`, so `pnpm check` step 10 was red on every branch that carries them). Follow-ups: T-P0-23, T-P0-24 (front-end defects, below).
- Acceptance: `npx vitest run packages/translate` → 94 passed (was 78: +16 well-formedness tests, 8 assertions updated to the new shapes); `grep -rnE "\(\w+ : [^)]*, |«TsLean|↔" lean/TsLeanCorpus` → no match; `node scripts/gen-corpus-lean.mjs --check` → exit 0 (48 files); `node --experimental-strip-types scripts/check-front-hygiene.mjs` → ok (first `pnpm check` run failed here on corpus names in doc comments; reworded); `pnpm check` → exit 0 (3m41s); `node scripts/check-plan.mjs` → 158+ tasks valid.
- Evidence: per-module sweep `lake build TsLeanCorpus.Apps.<M>` over the 47 modules at this commit (no externals, no F1 facade functions): 27 / 47 green, residual classes Unknown identifier (16 modules: `TsLean.List.ofArray`, `TsLean.Logic.nullish`, the not-yet-declared `TsLeanCorpus.External.*`), Unknown constant (11: `TsLean.JsString.ofUtf16`), field notation (6, fixed by F2's typed lambda binders), plus the front-end classes below. Before this task: 0 / 47 green (163 errors, most of them parse errors masking the rest).
- Deviations: (1) No per-function `Thrown_*` inductives: functions calling each other with distinct error types do not compose (`JsResult A α` vs `JsResult B α`). The error type is `TsLean.TslValue` for a thrower and a generic `{ε : Type}` otherwise; the F1 `Inhabited TslValue` instance is therefore not needed by the corpus. (2) Spread update is emitted as Lean's `{ b with … }` (identical to F1's `TsLean.Record.update` macro) so it needs no facade function. (3) `lit` integers emit `(TsLean.JsNum.int n)`, not `Num.ofInt`. (4) an edit of `scripts/check-plan.mjs` for `-F<n>` ids was made here and DROPPED by the reviewer on rebase: it duplicated T-M0-20, already on `main`.
- Open: T-P0-23 (extCall drops its receiver), T-P0-24 (object-literal shorthand properties and the `fieldsKey` arrow are silently dropped). Structural record identity across modules (`label-lattice` → `security-label`) is a translator slice recorded in the frontier report (T-P2-09-F2). The TRACKER rows for T-P2-09-F1/F2/F3 and T-P0-23/24 must be added on `main` (PROTOCOL §2: TRACKER is edited only on main).
- Next: T-P2-09-F2 declares the externals this emitter calls.

### 2026-09-28T21:30Z · omp-reviewer · review → done
- Did: rebased `tsl/T-P2-09-F2-externals` onto `main` (`eec76a2`); dropped the branch's `scripts/check-plan.mjs` hunk (duplicate of T-M0-20, outside `touches`), kept main's tested version, removed it from this task's `touches`/Deliverables; read the emitter diff (`expr.ts`, `stmt.ts`, `funs.ts`, `emit.ts`, `print.ts`, `types.ts`).
- Semantics checked: `&&`/`||`/`?:`/`??` with a fallible operand become a bound conditional/`match`, the fallible operand's bindings sit only in the taken arm (right-hand side evaluated only when reached); pure operands stay pure (no effect to skip). `Option.getDM … failModel .unsupported` narrowing is a model failure, never a wrong value, and is emitted at the use (inside the guarded arm for `&&`). Error type: `TsLean.TslValue` for throwers (closed over the call graph), generic `{ε : Type}` otherwise; lambdas inherit `ctx.errName`. No axiom/sorry/admit/native_decide in `lean/TsLeanCorpus` (`grep`, plus `check-lean-axioms`). Advisory (non-blocking): `numLit` emits the bare identifier `TsLean.JsNum.frac` for a non-integral literal (unapplied, would be ill-typed); no corpus module has one today, fix when a fractional literal appears.
- Acceptance (all re-run by me on the rebased branch): `npx vitest run packages/translate` -> 98 passed; the `grep` for comma binders / `«TsLean` / `↔` -> no match; `node scripts/gen-corpus-lean.mjs --check` twice -> exit 0 both (49 files byte-identical); per-module `lake build TsLeanCorpus.Apps.<M>` x 47 -> parses everywhere, 41 green; `pnpm check` -> exit 0; `node scripts/check-plan.mjs` -> 164 tasks valid (1 touch-overlap warning, F2/F3 same owner); `node scripts/check-lean-axioms.mjs TsLean` -> 869 declarations, clean.
- Verdict: approved.
