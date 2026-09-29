---
id: T-P2-32
title: "Emit TSIR `loop` statements (while / for(;;) / do-while): stmt.ts drops them silently today"
phase: P2
lane: translate
status: done
owner: omp-translate-32
claimed_at: 2026-09-29T12:00:00Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/loops.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests/Loop.lean"
  - "lean/TsLean/Tests.lean"
  - "spec/decisions/010-loop-lowering.md"
  - "spec/decisions/index.yaml"
  - ".plan/decisions/README.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-55-loop-updates-and-labels.md"
  - ".plan/phases/P2-translator/tasks/T-P2-33-try-state-threading.md"
  - ".plan/phases/P2-translator/tasks/T-P2-34-cross-module-refusals.md"
  - ".plan/phases/P2-translator/tasks/T-P2-35-loop-run-reasoning.md"
  - ".plan/phases/P2-translator/tasks/T-P2-36-narrow-translator-refusals.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/004-source-maps.md"
  - "spec/README.md"
kpis: [TSL-S2, TSL-S3]
adrs: [ADR-EL-010, ADR-EL-007]
evidence: []
ccr: CCR-EL-159
---

# T-P2-32 — Emit TSIR `loop` statements (while / for(;;) / do-while)

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** critical-path (silent unsoundness)
> **Found by:** T-P4-02 (the Lean DRT oracle), 2026-09-29, omp-drt-p402.

## Goal

A TSIR `loop` statement is translated to the `partial_fixpoint` loop helper that `loops.ts` already builds (`emitLoop`), bound back to the loop-carried locals, or refused with a registered code — never dropped.

## Why (SILENT translator bug, found by differential testing)

`packages/translate/src/stmt.ts` handles `case "loop"` with

```ts
return [`-- loop: emitted by loops.ts (partial_fixpoint helper)`]
```

and nothing ever calls `emitLoop` (only `packages/translate/test/stmt.test.ts` does). The front-end lowers `while`, `for(;;)` and `do…while` to `loop` (`packages/front/src/lower/stmt.ts` lines ~480–509) and reports the declaration **extracted**, so the emitted Lean **compiles** and silently computes as if the loop (and a `for` initialiser) were absent:

| TS (`packages/translate/test/fixtures/oracle/input.ts`) | Node | Lean oracle |
|---|---|---|
| `sumBelow(4)` (`while (i < n) { s = s + i; i = i + 1 }`) | `6` | `{"ok":{"int":"0"}}` |
| `forever(1)` (`while (i === i) { i = i }`) | diverges | `{"ok":{"int":"1"}}` |

Probe: `pnpm vitest run packages/translate/test/oracle.test.ts -t "known disagreements"` pins both rows (it asserts the disagreement, so it goes red when this task lands and must be flipped to `agree` / `div?` then). No committed corpus golden contains a `loop` (`grep -lE '"k": *"loop"' fixtures/golden/tsir/*.json` is empty), so no merged proof is affected; every user program with a `while`/`for(;;)`/`do…while` is.

## Read first

- `packages/translate/src/loops.ts` (`emitLoop`, `loopCarriedLocals`, `partialFixpointFoot`) and its tests in `packages/translate/test/stmt.test.ts`
- T-P2-05 instructions 1–2 (helper placed before the function; continue = recurse, break = return the state)
- ADR-EL-010, `lean/TsLean/Fixpoint.lean` (the `whileLoop` shape the proofs rely on)

## Deliverables

- `stmt.ts`/`funs.ts`: emit the helper before the enclosing function and the call site that rebinds the carried locals; `for` init/update and `doWhile` (body first) semantics; `break`/`continue` per T-P2-05; nested-loop early exit stays refused.
- tests: the real-Lean probe (`support/lean-probe.ts`) `#guard`s `sumBelow 4 = 6`, a `for(;;)` with init/update, a `do…while` that runs once, `break`/`continue`; flip the two pinned rows in `packages/translate/test/oracle.test.ts` (`sumBelow` → `agree`, `forever(1)` → timeout `div?`).

## Acceptance criteria

- [x] no emitted Lean contains the placeholder — `grep -rn "loop: emitted" packages/translate/src` is empty
- [x] `pnpm vitest run packages/translate/test/oracle.test.ts packages/translate/test/stmt.test.ts` passes with the flipped rows
- [x] `lake build TsLeanCorpus tsl-oracle`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0

## Pitfalls

- A loop inside a `partial_fixpoint` function: the helper must be its own `partial_fixpoint` definition (EV-22 shape), not a nested `let rec`.
- Carried locals that are records/arrays: the helper state is a tuple; keep the order of `loopCarriedLocals` deterministic.

## Out of scope

- Termination proofs of the emitted loops (T-P1-10 pattern, proof ports).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T23:55Z · omp-translate-32 · in-progress → review
- Did (commit 0d4a298, refuse-first): `refusal.ts` (TSL-E500–E508 table, `TranslatorRefusal`, `assertNever`, refusal line); every construct without an exact emission refuses its whole declaration (`funs.ts` catches, places `-- TSL-E5NN: function|constant <name>: …` instead of the `def`, closes `TSL-E507` over same-module users); total switches end in `assertNever` (`stmt.ts`, `expr.ts`, `emit.ts` decls, `loops.ts`). Placeholder audit — was a comment / ill-typed / silent miscompile, now: `loop` (comment) → emitted; nested `break`/`continue` (comment `TSL-E5xx`) → emitted; `return`/`throw` in `finally` (comment) → `TSL-E504`; `genBlock` (comment) → `TSL-E500`; `yieldStar` (nonexistent `TsLean.Generator.yieldStar`) → `TSL-E500`; undecided `typeTest` (nonexistent `TsLean.Value.*`) → `TSL-E500`; `libConst`/`libCall` without a facade row (mangled nonexistent name) → `TSL-E500`; index-place assignment (nonexistent `TsLean.List.set`) → `TSL-E500`; `let x: T;` (`TsLean.TslValue.undef : T`, ill-typed) → `TSL-E508`; `return` inside a `try` body (left only the `do` term: SILENT miscompile) → emitted; non-closing `switch` `break` inside `for…of` (left the loop: SILENT) → restructured; `try … finally` (finalizer skipped on throw: SILENT when it throws/diverges) → `TsLean.tryFinally`; `try` assigning an enclosing local (ill-typed) → `TSL-E505`; parameter reassignment (ill-typed) → `let mut` copy; T-P3-08 `mutatesParams` `TSL-E5xx` → `TSL-E501`; fallible constant → `TSL-E502`; alias recursion → `TSL-E503`. Kept (not placeholders): `-- assumeCast` marker (value emitted), file headers, `-- extern` lines of the template file. Source map reads refused functions; the oracle takes the refusals from `moduleRefusals` (no duplicated logic).
- Did (8fdc513, 4bc78ef): `lean/TsLean/Loop.lean` — `Loop.Ctl`/`Step`, `Loop.run` (`partial_fixpoint`), `monotone_run`, `run_eq_none_of_invariant` (divergence), `tryFinally`, `monotone_tryCatch`, `monotone_tryFinally`; `Tests/Loop.lean` (#guards + a divergence theorem). `stmt.ts` rewritten around frames/targets: `while`/`for (;;)`/`do … while` → `Loop.run` over the carried locals (a `for` initialiser's locals live only in the loop state), test first (do-while after the body), `continue` runs the update / the do-while test; `return`/`break`/`continue` (labelled) across loops and `try` are `Ctl` outcomes re-dispatched per frame; labelled jump from a nested loop makes `for…of` a `Loop.run` over the rest of the list; `for…of` over sets; early switch `break` restructured.
- Acceptance: `grep -rn "loop: emitted" packages/translate/src` → empty; `pnpm vitest run packages/translate` → 26 files / 252+ tests passed; `oracle.test.ts` native fixture: `sumBelow(4)` agree (6), `forever(1)` timeout on both sides (`outside:div?`), `forever(NaN)` agree, `sumBelow(0.5)` `outside:fail:nonIntegral`, seeded (0x5eed4020) differential over `sumBelow`/`breakContinue`/`firstAbove` × 12 ints → agree or timeout on both sides (negative `firstAbove` = `unsafeNumber`, Node timeout); `loops.test.ts` → 55 rows / 23 functions, real Lean `#guard` vs a fresh Node run, controls (pre-fix `sumBelow(4)=0`, do-while `continue` restarting the body) rejected, `forever(1).run = none` proved (`#print axioms` no `sorryAx`); `pnpm check` → exit 0 (3684 vitest tests; 229 s, load ~98 from other agents); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean --check` ×2 → 128 files byte-identical, `gen-tsir-goldens --check` ×2 → 48 byte-identical (no corpus loop); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean; spec gates (registries/links/ccr) → 0; `check-plan` → 0.
- Deviations: (1) loops lower to ONE combinator (`TsLean.Loop.run` + lambda) instead of a per-loop helper `def` (pitfall 1 is answered by `monotone_run`; tested: recursion from a loop body, `pow2`). (2) The task said "nested-loop early exit stays refused"; the dispatcher required labelled `break`/`continue` and early `return` — implemented, and ADR-EL-010 (still Proposed) amended under CCR-EL-159 (title + decision; `.plan/decisions/README.md` catalogue row). Reviewer/human: confirm the ADR amendment at T-P2-EXIT. (3) touches extended (listed in front matter): refusal.ts/expr.ts/emit.ts/sourcemap.ts/oracle.ts (placeholder audit), facade Loop.lean + tests, spec 004/008/README, ADR-EL-010 + index, follow-up task files. Overlap: spec/008 + spec/README with T-P5-02/T-P5-01b are append-only (CCR entry revision 1.156, 008 rev 1.16 — renumber on rebase if theirs lands first).
- Open: T-P0-55 (front: `x++`/`x--` refused E215; `for (…; …; i += 1)` CRASHES extraction with `node.getStart is not a function`; label stack gives spurious E237); T-P2-33 (try state threading, narrow E505); T-P2-34 (cross-module E507); T-P2-35 (Loop.run termination/value reasoning); T-P2-36 (narrow E500/E508). Tracker rows to be regenerated on main.
- Next: reviewer merges; TRACKER regeneration adds the five new tasks.


### 2026-09-30T01:00Z · omp-reviewer · review → done
- Rebased onto `main` 05c7131 (42 commits behind). Conflicts only in the Document Control cells (append-only): CCR-EL-159 entry renumbered **spec/README 1.156 → 1.161** and **EL-COMP-008 1.16 → 1.18** (after T-PS-12's 1.17), the README entry's "EL-COMP-008 (revision 1.16" reference updated to 1.18. `gen-tsir-goldens --check` / `gen-corpus-lean --check` after the rebase: 48 / 128 files byte-identical (no corpus function has a loop, so no emitted corpus file and no merged proof changes).
- **Reviewer fix (soundness, silent, pre-existing on `main` and kept by the rewrite)** — commit 7b1670a: `catch { … }` without a binding emitted `(fun e => do …)`, so a handler reading a user local named `e` read the THROWN value instead. Probe: `const e: Err = { _tag: "Err", code: -1 }; try { failWith(n) } catch { return e.code }` — Node `catchShadow(5) = -1`, emitted Lean `5`. Now `fun _ => do`. Regression rows `catchShadow(5) = -1`, `catchShadow(0) = 0` in the loops fixture (57 rows / 25 functions); control: with the old binder the loops probe fails (`#guard … catchShadow (JsNum.int 5) … did not evaluate to true`).
- Owner decision recorded: ADR-EL-010 gets an `Owner decision` line (the CCR-EL-159 amendment approved by the human owner 2026-09-30; Proposed → Accepted in its amended form at T-P2-EXIT). T-P0-55 **dropped** (duplicate of `main`'s T-P0-52); its extra content moved into T-P0-52 in the merge commit.
- Independent Node-vs-Lean probe (scratch fixture, not committed; 20 functions, **40 rows**, fresh Node run each, real Lean `#guard`): labelled `break` across three nested loops (`while` › `for…of` › `while`, `deepBreak2` ×3), labelled `break` of a `for…of` from a nested `while` (`ofBreak` ×2, the `Loop.run`-over-the-rest shape), labelled `break` of a `do…while` from a nested `for…of` (`doLabel` ×2), labelled `break` of a `for(;;)` from a `for…of` with a `switch` (`breakNested` ×3), `return` from `try` inside a loop and a throw caught into a `return` (`retFromTry` ×2), `return` from a loop nested in a `try` nested in a loop (`deepReturn` ×3), `finally` throwing over a `return` and over a `break` (`finallyOverride` ×3, `finallyBreak` ×2, `ofTryFinally` ×3), do-while `continue` (`doCont` ×3 incl. NaN), NaN in `while`/`do…while` tests (`nanCond`, `nanDo`), fraction in a test (`nanCond(0.5)`, `fracFor(2)` → `nonIntegral`, documented model boundary), short-circuit throwing test (`guardWhile` ×2), early `switch` `break` + `continue` inside `for…of` (`switchOf` ×2), shadowed `for` initialisers (`shadowFor`), `continue` with the update + `break` in a nested do-while (`contUpdate`), `catchShadow` ×2 → **all 40 agree** after the fix (`LEAN status 0`). `try { … } finally { return 1 }` → `TSL-E504` line; `try` assigning an outer `let` → `TSL-E505` line.
- Front-end refusals seen by the probe (not translator issues, recorded in T-P0-52): `continue outer` from a nested loop → `TSL-E237` (v0 rule); a `switch` case ending in `continue` or labelled `break`/`continue` → `TSL-E235` (treated as fall-through).
- Refuse-first audit: a fake `{ k: "fakeStmt" }` in `TsirStmt` and `{ k: "fakeExpr" }` in `TsirExpr` (scratch edit of `packages/tsir/src/schema.ts`, reverted) → `pnpm tsc -p packages/tsconfig.json` errors at `stmt.ts:339`, `loops.ts:89` (stmt) and `expr.ts:786` (expr): every translator switch is exhaustive (`assertNever`). `grep -rn "loop: emitted" packages/translate/src` → empty.
- Gates (rebased branch + fixes): `pnpm check` → exit 0 (311 s, load 2–4; vitest 134 files / 3835 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` ×2 → 48 identical, `gen-corpus-lean --check` ×2 → 128 identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (230 jobs); `check-lean-axioms` TsLean (1397 decls) / TsLeanCorpus (2394) / TsLeanCorpus.Oracle (478) / TsLeanProofs (841) → clean; `check-registries`/`check-links`/`check-ccr`/`check-dod-table` → 0; `check-plan` → 0. `loops.test.ts` (incl. `forever(1).run = none` proof, `#print axioms` without `sorryAx`, and the two controls) + `oracle.test.ts` (native fixture differential: `sumBelow(4)` agree, `forever(1)` timeout both sides) + `stmt.test.ts` → 30 tests passed.
- Open (not blocking): throwing a bare number (`throw 7`) emits `throwJs (JsNum.int 7)` against a `TslValue` error type — ill-typed Lean (loud, compile error), pre-existing; filed as a follow-up at merge.
