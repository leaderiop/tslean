---
id: T-BUG-06
title: "The externals register lists every opaque call the lowering emits"
phase: BUG
lane: front
status: done
owner: claude-impl-bug06
claimed_at: 2026-10-04T01:22Z
size: S
priority: critical-path
depends_on: [T-BUG-05, T-P2-56]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/externals-register.test.ts"
  - "fixtures/golden/tsir/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-185
decision: [D-01, D-03, D-10, D-11]
findings: [C03.12]
fulfils: []
relates: []
---

# T-BUG-06 — The externals register lists every opaque call the lowering emits

## Goal
`collectExternals` derives the register from the `extCall`s the lowering actually emitted. `s.slice(1)` and `xs.map(f, thisArg)` then appear in `module.externals` as ASSUMED trust points. The register stops keying on "origin not registered".

## Why
- **C03.12, from the D-03 probe on `main` @ 87316129.** `collectExternals` (`packages/front/src/lower/module.ts:1253-1300`) walks the TypeScript syntax. It records a callee only when `ctx.registry.lookup(origin) === undefined` (`:1266`).
  - A call whose origin **is** registered, but whose call *shape* the facade does not model, is still lowered to an opaque `extCall`. Examples: `s.slice(1)` → `x:es/String#prototype.slice`, and `xs.map(f, undefined)` → `x:es/ReadonlyArray#prototype.map` with a `thisArg`. See `lower/expr.ts:462-470`: "a call SHAPE the facade form does not model … stays an OPAQUE external".
  - Such calls are missing from `module.externals`, the register of opaque trust points that reports present as ASSUMED. Unregistered ids like `x:es/NumberConstructor#isInteger` are listed.
  - So a report can omit a real assumption.
- **Why now.** D-10 §3 turns D-03's BLT-08 into this BUG task. Deriving the register from the emitted calls removes D-03's coupling ("must land together with BLT-02"). The dependency on T-P2-56 is forced: T-P2-56 (in flight) holds `lower/module.ts`. The dependency on T-BUG-05 serialises the goldens.

## Findings addressed
- **C03.12: fully.** The register equals the set of `extCall` ids of the module's kept declarations, and a guard test enforces the equality over the whole golden corpus.

## Decision
- **D-10 §3, row C03.12 (binding):** `collectExternals` derives the register from the emitted `extCall`s. T-BLT-03 keeps this test.
- **D-03 "Decision", 3rd bullet:** "`collectExternals` records the ids of the `extCall`s the lowering actually emitted, not 'origin not registered'. The externals register (ASSUMED trust points) then lists every opaque call."

## Read first
- `packages/front/src/lower/module.ts`, **as merged by T-P2-56**:
  - `collectExternals` (`:1253-1300` on main);
  - its two call sites (`:888`, the function; `:1063`, the module constant);
  - the dangling-refusal pruning that already keeps only used externals (`:376-384`, `collectExternalIds`).
- `packages/front/src/lower/expr.ts:458-520`: which registered origins still lower to an `extCall` (the call-shape fallbacks).
- `packages/front/test/lower-module.test.ts:80-100` and `packages/front/test/effects-trust.test.ts:46-55`: the existing externals assertions.
- `scripts/check-assumptions.mjs:100-115`: gate 73, which reads `mod.externals`.
- Spec 005 §2 ("An external has a stable origin and signature", `:77-82`).

## Deliverables
- **`packages/front/src/lower/module.ts`:**
  - `collectExternals(ctx, node, lowered)` takes the lowered TSIR of the declaration: `[params, statements, result]` for a function, the `value` for a constant.
  - It first collects the ids of every `extCall` in it (reuse `collectExternalIds`).
  - The syntax walk then records an external for a call node **iff** its `x:` id is in that set. The `registry.lookup(origin) === undefined` test is deleted.
  - Signatures still resolve from the call node, exactly as today.
  - If an emitted `extCall` id has no call node in the walk (for example, one produced by the Effect library adapter), fail loudly with a thrown internal error naming the id. The guard test below then catches it; never drop it silently.
- **`packages/front/test/externals-register.test.ts`:**
  1. A fixture extracted with `extractProgram`: `s.slice(1)`, `xs.map(f, undefined)`, `Number.isInteger(n)`, and a modelled `xs.map(f)`. Assert that `module.externals` ids are exactly `{x:es/String#prototype.slice, x:es/ReadonlyArray#prototype.map, x:es/NumberConstructor#isInteger}`. The modelled call is a `libCall`, not an external.
  2. **Corpus guard.** For every module in the committed goldens (`fixtures/golden/tsir/*.tsir.json`, each decoded with the strict `decodeTsirModule` from `@ts-lean/tsir`; front must not import `cli`), the set of `extCall` ids in its functions and constants equals the set of `module.externals` ids.
- **`fixtures/golden/tsir/**`:** regenerated. The diff consists **only** of added `externals` entries; the handoff lists them.
- **Spec 005 §2 under one CCR:** one sentence, "`externals` lists exactly the external ids the module's kept declarations call (`extCall`), each with its origin and checker-resolved signature". Plus a Change History row, and a `spec/README.md` CCR entry.

## Interface
```ts
// TSIR invariant (spec 005 §2, enforced by externals-register.test.ts over the corpus):
//   ∀ module m: { e.id | e ∈ m.externals } = { c.ext | c is an extCall in m.functions ∪ m.constants }
// packages/front/src/lower/module.ts (internal)
function collectExternals(ctx: LowerContext, node: Node, lowered: unknown): TsirExternal[]
```

## Instructions
1. **Wait for T-P2-56 to be `done`.** Rebase and re-read `lower/module.ts`. The external collection may have moved lines, so recheck the lines cited above.
2. **Red.** Write `externals-register.test.ts` and run it on the rebased `main`. Case 1 fails: `slice` and the `thisArg` map are missing. Case 2 fails on every golden module that calls a registered opaque shape. Record the red run.
3. **Green.** Change `collectExternals` and its two call sites.
4. **Goldens.**
   - Run `node --experimental-strip-types scripts/gen-tsir-goldens.mjs`, then `git diff --stat fixtures/golden/tsir`. Check by eye (and with `git diff -U0 | rg '^[-+]' | rg -v externals`) that nothing but `externals` arrays changed.
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0.
5. **Downstream.**
   - `node scripts/check-assumptions.mjs` (gate 73) passes.
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` is byte-identical. The Lean corpus derives its externals from `extCall` nodes (`translate/src/externals.ts#collectExtCalls`), not from the register.
   - If the Lean corpus changes, stop and record why (PROTOCOL §10).
6. Edit spec 005, add the CCR, run the spec checks, then run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `externals-register.test.ts` (the fixture case, plus the corpus-wide invariant). T-BLT-03 keeps it unchanged.
- **Deleted:** none.
- **Kept unchanged (regression guards):**
  - `lower-module.test.ts` ("registers opaque package calls as externals");
  - `effects-trust.test.ts` ("externals are registered once per opaque callee").

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/externals-register.test.ts` → 2 passed. Both fail on `main` before the fix, and the handoff records the run.
- [ ] Deletion check: `rg -n 'registry\.lookup\(origin\) === undefined' packages/front/src/lower/module.ts` → no match.
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, and the committed golden diff contains only `externals` additions (listed in the handoff).
- [ ] `node scripts/check-assumptions.mjs` → exit 0.
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **A declaration refused after lowering** (the TSL-E217 closure, `:376-384`) must not leave its externals behind. The existing `collectExternalIds` pruning handles that; keep it after your change.
- **Once T-BLT-02 canonicalises owner aliases** (`NumberConstructor` → `Number`), "registered" would change meaning. That was the coupling D-03 worried about. Deriving from emitted calls makes the register independent of it, so do not reintroduce any registry test.
- **Generic instances** (`lowerGenericInstances`, `:691-709`) push externals through the same function. Pass the instance's lowered body there too.
- **Wait for T-P2-56 to merge before touching `lower/module.ts`.** It is the in-flight owner, and PROTOCOL §3.4 and V10 require the wait.

## Out of scope
- Catalogue-derived registry rows and form selection: T-BLT-03.
- How the verify report presents externals as ASSUMED: T-CLAIM-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T04:00Z · claude-impl-bug06 · claimed → review
- Did: `collectExternals(ctx, node, lowered)` in `packages/front/src/lower/module.ts` now records an external iff its `x:` id is among the `extCall` ids of the declaration's lowered TSIR (`collectExternalIds`); the `registry.lookup(origin) === undefined` test is deleted; an emitted id with no call node in the syntax walk throws an internal error naming it. Both call sites updated (function: `[params, statements, result]`; module constant: `lowered`); generic instances and class methods reach it through `lowerFunction`, so they pass their instance body. New `packages/front/test/externals-register.test.ts` + fixture `packages/front/test/fixtures/externals-register/`. Spec 005 §2 sentence, rev 1.12 and Change History row; `spec/README.md` rev 1.185 CCR-EL-185 row. The `ccr: CCR-EL-185` reserved at claim (184 was held by another task).
- Red run (module.ts change stashed): `pnpm vitest run packages/front/test/externals-register.test.ts` → 1 failed, 1 passed. Case 1 fails (slice/thisArg-map missing). Case 2 (corpus guard) PASSES on main: no committed golden module calls a registered opaque shape, so the equality already held there. The corpus guard is kept as the invariant guard. Deviation from the task text's expectation.
- Acceptance: externals-register.test.ts → 2 passed; `rg -n 'registry\.lookup\(origin\) === undefined' packages/front/src/lower/module.ts` → no match (rg exit 1); `gen-tsir-goldens.mjs` rerun → `git diff fixtures` empty (48 goldens byte-identical, so no `externals` entries added or listed), `--check` → exit 0; `node scripts/check-assumptions.mjs` → exit 0; `gen-corpus-lean.mjs --check` → exit 0 (129 files byte-identical); spec check-registries/check-links/check-ccr → exit 0; `pnpm ts-lean verify --gate ... --digest ...` → exit 0, verdict pass, 586 PROVEN, digest file unchanged (claims diff vs main empty); `pnpm vitest run packages/cli/test/verify.test.ts` → 16 passed; `pnpm vitest run packages/front` → 3321 passed; `pnpm check` → exit 1 ONLY on baseline `tests/differential/evaluate-decision.differential.test.ts` (3 tests, `fiber.succeedWith is not a function`, ../qadi resolves effect@4.0.0 vs repo rc.117, same on main, environment, untouched): 180 files passed, 4587 tests passed, 3 failed (those). `node .tasks/tracker.mjs` on the branch reports stale TRACKER only because TRACKER is edited on main; reviewer regenerates at merge.
- Evidence: this branch `tsl/T-BUG-06-externals-register`.
- Deviations: corpus golden unchanged and corpus-guard case not red (above). No change to touches beyond adding the new fixture dir under packages/front/test/fixtures/externals-register/.
- Open: none.
- Next: reviewer re-runs generators in order after rebasing and regenerates TRACKER on main.

### 2026-10-04T05:00Z · claude-reviewer-bug06 · review → done
- Verdict: approved, merged.
- Reviewed: diff matches Deliverables and touches (extra fixture dir under packages/front/test/fixtures/externals-register/ accepted); no registry test reintroduced; `collectExternalIds` pruning kept; generic instances pass through `lowerFunctionLikeBound`, module constants pass `lowered`. Probe with a scratch fixture (generic instance with `xs.map(f, undefined)`, `s.slice`, `Number.isInteger`): register == emitted extCall ids. Corpus guard not red on main: legitimate (no committed golden module calls a registered opaque shape; the guard is an invariant guard and case 1 is red on main), and the new throw makes any gap loud at extraction.
- Commands: externals-register.test.ts 2 passed; rg deletion check no match; gen-tsir-goldens/gen-corpus-lean regenerate with no diff, `--check` 0; check-assumptions 0; spec checks 0; `ts-lean verify --gate` 0, digest unchanged (claims diff empty); verify.test.ts passed; packages/front 3321 passed. `pnpm check` on the branch: only the baseline evaluate-decision failures plus two packages/cli/test/extract.test.ts 5000 ms timeouts caused by concurrent load; extract.test.ts passes alone (9 passed).
- After rebase: README conflict resolved keeping both entries; revision bumped to 1.186 (CCR-EL-185 row is 1.186, above CCR-EL-183 at 1.185). Generators and spec checks re-run, unchanged.
