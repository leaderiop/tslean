---
id: T-P6-129
title: "A present index read bound to a wider optional type emits well-typed Lean"
phase: P6
lane: translate
status: done
owner: wf143-impl-T-P6-129
claimed_at: 2026-12-24T16:14Z
size: S
priority: normal
depends_on: [T-P6-104]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/model-run.ts"
  - "fixtures/README.md"
  - "packages/translate/test/present-index-optional-binding.test.ts"
  - "packages/translate/test/fixtures/present-index-optional-binding/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-129 — A present index read bound to a wider optional type

> **Filed 2026-12-24 by the orchestrator**, from the review of T-P6-104 (handoff of wave wf139, "Found, outside this task").

## Goal
`const y: string | undefined = xs[0]; return y`, after `xs[0] === undefined` is excluded, emits Lean that compiles and agrees with Node.

## Why
- The reviewer of T-P6-104 found that the emitted Lean is ill-typed: `some y_some`, where `y_some` is already an `Option`. It is loud, never a wrong value.
- It fails the same way over a plain `readonly string[]`, so the narrowing of a union is not the cause.

## Instructions
1. Reproduce it first over `readonly string[]`. The cause is not known; the file in `touches` is the expected place. If the fix belongs elsewhere, amend `touches` on main before editing (PROTOCOL §5).
2. Check the neighbours: a binding without an annotation, one annotated with `null` as well, a tuple member, an element of a union, and a later narrowing of `y`.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/present-index-optional-binding.test.ts` → exit 0; every row runs in Node and as a `#guard` through the real Lean compiler
- [x] Hand-applied mutants of the change, each killed
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)

## Out of scope
- Elements narrowed to a variant of a tagged union (T-P6-113).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T16:19Z · wf143-impl-T-P6-129 · in-progress → review
- Did: the cause is the `let` in `packages/translate/src/stmt.ts`, not `expr.ts`. A `let` initialised from an index read keeps the read's option, and it did so also when the declared type is itself an option: the local became an option of an option. Now such a `let` converts the present element at its flow site like any other value (`T | undefined`, `T | null`, both). `model-run.ts` (the reference run of a constant) mirrors the rule: before, it would have judged that a constant completes whose Lean run fails. New test, fixture, provenance row, `SPAWNING_TESTS` entry.
- Reproduced first, without the fix: `Application type mismatch: The argument y_some_5 has type Option JsString but is expected to have type JsString`, over `readonly string[]`.
- Neighbours, each with rows against Node and Lean: no annotation and an annotation without a nil (already right, unchanged), `null` alone and with `undefined`, tuple member (already right), string unit, own property of a plain object, optional element, optional chain, record element, element of a union (whole, narrowed to a kind, bound to a wider union), a later write and a later narrowing of `y`, a read that may still be absent, a predicate that lies about an absent element (model failure, never a value).
- Acceptance:
  - `npx vitest run packages/translate/test/present-index-optional-binding.test.ts` → exit 0, 3 passed (again after the rebase)
  - hand-applied mutants: 4 of 4 killed (Probes)
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-129` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → not run, deferred to the sentinel (§9.2)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-extract-callers.mjs` → exit 0
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0
  - 24 affected files of `packages/translate/test` (index reads, conversions, model run, constants, let emission) and `tests/vitest-projects.test.ts` → exit 0, 433 passed (before the rebase, which brought no change to `packages/translate`); `tests/check-fixture-types.test.ts` → exit 0. The whole package suite is the reviewer's (§9.2).
- Tree: b7f55022fc81545999278c8df4eeb9c45fe000b3 before this entry; rebased onto 5039a00c1 (plan files only)
- Baseline-only: yes (no failure seen)
- Probes: `stmt.ts` guard removed → "every row agrees with Node"; inverted → the same test; `model-run.ts` guard removed → "the reference run of a constant fails where the binding fails in Lean"; inverted → the same test. No survivor.
- Hub: none held; `packages/translate/src/expr.ts` is not changed, and its slot was released on main
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this branch
- Deviations: (1) `touches` amended on main before the edit: +`stmt.ts`, +`model-run.ts` (1f5bdc275); after it +`fixtures/README.md` (the provenance row, append-only) and -`expr.ts`. Commit 1f5bdc275 left `check-plan` red on main (V10) for 22 seconds, until 859c9617a made T-TRK-53 and T-TRK-55 depend on this task: my script did not stop on the error. (2) A declared type that is a TSIR alias of an option is not followed: the front end writes the alias's target, and the other readers of a local (`narrow`, the `let` without an initialiser) do not follow it either.
- Open: none
- Next: the reviewer's pre-merge gate is the `packages/translate` suite and step 74.

### 2026-12-24T16:46Z · wf143-rev-T-P6-129 · review → done
- Verdict: approved, merged at once (§9.2)
- Diff: inside `touches` (`--touches-diff T-P6-129` → exit 0), tracker diff empty. Both guards are the same rule on the declared type.
- Reviewer addition (missing test rows, §9.2 rule 2): `constants.ts` and the test gained `UNREAD_NULL` and `UNREAD_BOTH`. The reference run was tested at `undefined` only, so a `model-run.ts` guard narrowed to `none === "undef"` survived. Now the guard that drops `undef`, `null` or `both` is killed, each by "the reference run of a constant fails where the binding fails in Lean".
- Mutations: `stmt.ts` guard removed; kept for `null` and both; kept for both only; the local always registered as an option: 4 of 4 killed by "every row agrees with Node". `model-run.ts` guard removed; no option ever kept; dropped for `undef`, `null`, `both`: 5 of 5 killed (the second and third kind only with the new rows).
- Probes, not committed, against Node and real Lean: an array element (`string[] | undefined`), capture by a closure, a loop body, `?.` and `??` after a write, a boolean element, two bindings in one branch: all agree with the fix; without it Lean reports the type mismatch. An array of `T | null` elements stays refused (TSL-E500), with and without the fix.
- Commands (tree with the reviewer rows, base 5039a00c1):
  - `npx vitest run packages/translate/test/present-index-optional-binding.test.ts` → 3 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → `heavy: RECORDED npx vitest run packages/translate → exit 0, 3521 passed (3521), files 231 passed (231); record 99648ce8ad61b0a6, tree 24ba5639dbe3f023, 255 s, ended 2026-12-24T16:46:00.518Z in /home/yopu/Project/Perso/tsl-T-P6-129`
  - the eight test files named by the wave and `tests/check-fixture-types.test.ts` → exit 0, 318 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-extract-callers.mjs`, `check-plan.mjs` → exit 0
- Main moved after the gate by plan commits only: `check-plan.mjs` run again after the rebase.
- R4: no regenerated artifact is listed; the `--check` forms are green.
- Deviations: (1) accepted: main was red in check-plan for 22 s, repaired by the edges on T-TRK-53 and T-TRK-55. (2) accepted: the amendment of `fixtures/README.md` came after the edit, against §6.3; the file is append-only and nobody held it. (3) accepted: an alias of an option is not followed; not reproduced as reachable, `boundAlias` shows the front end writes the target.
- Full check: deferred to the sentinel (§9.2). Baseline-only: yes (no failure seen).
