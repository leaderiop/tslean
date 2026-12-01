---
id: T-P6-26
title: "The project gate accepts `strict: true` with a strict-family flag turned off: check each strict-family flag on its own (TSL-E002 per flag)"
phase: P6
lane: front
status: done
owner: wf18-impl-T-P6-26
claimed_at: 2026-12-01T04:34:45Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/fixtures/strict-family/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-259
---

# T-P6-26 — Per-flag strict gate (ADR-EL-006 clause (a))

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path (soundness: a project the checker never null-checked is verified today)
> **Depends on:** —
> **Filed by:** wf17-plan-H14 (H-14 plan change 3), from the P6 judge-panel probe `.tmp/p6dec/sncexp` (scratch, gitignored; reproduced below).
> **Unblocks:** [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md), [T-P6-04](T-P6-04-any-typed-boundaries.md), [T-P6-29](T-P6-29-census-controls-and-type-input.md), [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md). **Scheduled before any census re-measurement and before any D-13 library is scored.**

## Goal

A project whose tsconfig turns off any strict-family flag (`noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `noImplicitThis`, `useUnknownInCatchVariables`, `alwaysStrict`) is refused with `TSL-E002` naming that flag, whether or not `strict: true` is set.

## Why

`packages/front/src/project.ts` `strictOptionError` (line 195) tests only `options.strict === true`; nothing in `packages/front/src` reads `strictNullChecks` or `noImplicitAny`. ADR-EL-006 already requires "the strictness options on which TSIR soundness depends", so this is a bug against the accepted ADR, independent of the H-14 amendment (which only makes the per-flag reading explicit, clause (a)).

Repro (the probe, 2026-12-01):

```text
tsconfig.json  { "compilerOptions": { "target":"esnext","module":"nodenext","moduleResolution":"nodenext",
                 "strict":true,"strictNullChecks":false,"noEmit":true,"types":[] }, "include":["src/**/*"] }
src/a.ts       export function f(x: number): number { return x === 0 ? null : x + 1; }
ts-lean extract → "1 declarations, 1 extracted"; the TSIR then-branch is {k:"null"} under a result {k:"num"}
ts-lean translate → TSL-E512 v:src/a.ts#f: refused by the translator   (caught downstream only by luck)
```

## Read first

- `packages/front/src/project.ts:175-215` (`compilerOptionAssumptions`, `strictOptionError`, the call site near line 336)
- `packages/front/test/project.test.ts` (the existing `TSL-E002` and `a:compilerOption` tests)
- spec 008 row `TSL-E002`; [ADR-EL-006](../../../../spec/decisions/006-type-valid-input-only.md)

## Deliverables

- `strictOptionError` (or its replacement) checks every strict-family flag through the compiler's effective option value (`strict` plus a per-flag override), and reports the first offending flag by name (or all of them, sorted); `strict` missing keeps its current message
- one refusal test per flag (8), each a tsconfig with `strict: true` and that one flag `false`, plus the existing `strict` missing test
- the `TSL-E002` row of spec 008 updated to "per flag" if T-P6-25 has not already done it (a CCR then, reserved at claim)

## Instructions

1. Read the effective value the way the compiler does: a flag is on when it is set `true`, or unset and `strict` is `true`. Do not hard-code the list in two places: one exported constant, used by the gate and by its test.
2. Keep `TSL-E512` in the translator as defence in depth; do not remove it because the gate now catches the repro.
3. Run every census and corpus the repo gates (`fixtures/**` tsconfigs inherit `tsconfig.base.json`, strict) and report any project that is now refused; a refused committed fixture is a finding, not a reason to weaken the gate (§11 rule 4).

## Acceptance criteria

- [x] each of the 8 flags off under `strict: true` refuses the project with `TSL-E002` naming the flag — `pnpm vitest run packages/front/test/project.test.ts` → exit 0
- [x] the repro above is refused at the project gate (a test or a handoff command line), and `TSL-E512` still exists in the translator
- [x] `node scripts/check-front-hygiene.mjs` and `pnpm typecheck:packages` → exit 0; check-step `71-census-freshness` run alone → pass (no committed corpus changed outcome), or the delta is listed in the handoff
- [x] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `alwaysStrict` is part of the family under `strict`; a project that sets `alwaysStrict: false` must be refused too.
- The `a:compilerOption` assumptions for the two non-family flags are not this task's: T-P6-27 retires them together with the per-construct handling. Leave `compilerOptionAssumptions` as it is here.

## Out of scope

- `allowJs`/`checkJs` (T-P6-04), clause (e) (T-P6-27)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:46Z · wf18-impl-T-P6-26 · in-progress → review
- Did: `packages/front/src/project.ts` exports `STRICT_FAMILY_FLAGS` (one sorted constant, read by the gate and by the tests) and replaces `strictOptionError` by `strictOptionErrors`: with `strict` off the single existing `strict must be enabled.` refusal is kept; with `strict` on, each family flag is read at the compiler's effective value (`true`, or unset under `strict`) and each one turned off emits its own `TSL-E002` at the tsconfig naming it (`Required compiler option disabled: <flag> is turned off, but ts-lean requires every option strict enables.`), in the constant's order. `compilerOptionAssumptions` untouched (T-P6-27). `TSL-E512` untouched in `packages/translate/src/convert.ts`. Committed fixture `packages/front/test/fixtures/strict-family/repro` = the probe verbatim. Spec 008 rev 1.54 (prose at the loader block + the `TSL-E002` row) and spec/README rev 1.260, CCR-EL-259 (reserved in the claim commit 3cc9d2a8).
- Deviation (for the reviewer): the family has **9** flags, not 8: `strictBuiltinIteratorReturn` is also turned on by `strict` (TypeScript ≥ 5.6, present in TS 7.0.2's `compilerOptions.d.ts`); turning it off types built-in iterator returns as `any`, so it falls under the Goal ("any strict-family flag") and ADR-EL-006 clause (a) ("TSL-E002 when any strict-family flag is off"). One refusal test per flag, 9 tests. A second note: TS 7.0.2 already rejects `alwaysStrict: false` itself (`TS5108 Option 'alwaysStrict=false' has been removed`, so `TSL-E001`); the gate still emits `TSL-E002 alwaysStrict` (Pitfall 1), and its test asserts both. `alwaysStrict` is not in TS 7's `CompilerOptions` type, so the effective-value read goes through a `Record<string, unknown>` view of the options (the probe showed the program still reports `alwaysStrict: false`).
- Instruction 1 note: the refusal tests iterate the exported constant; one test pins its membership (`lists the TypeScript strict family, sorted`) so that dropping a flag from the gate fails (mutation M4). That pin is the only restatement of the list.
- Instruction 3 (corpora): no committed tsconfig turns a family flag off (`grep -rlE '"(<9 flags>)"\s*:\s*false' --include='tsconfig*.json'` → only the new repro fixture); `fixtures/tsconfig.json` baseline test → 0 errors; the three `fixtures/generality/*/tsconfig.ts-lean.json` set only `strict: true` (unset family flags are on) → not refused; qadi census replay unchanged (71 below). No project newly refused.
- Acceptance:
  - each flag off under `strict: true` → `TSL-E002` naming it: `npx vitest run packages/front/test/project.test.ts` → exit 0, 20 passed (9 `it.each` per-flag + membership + accept-unset/explicit-on + two-flags-sorted + strict-off-single-message + repro + the existing 6)
  - repro at the gate: test `refuses the strictNullChecks: false repro at the project gate`; CLI line (copy of the fixture in `.tmp/repro`): `node --experimental-strip-types packages/cli/src/main.ts extract --project tsconfig.json --out out` → exit 2, `tsconfig.json:1:1: TSL-E002 Required compiler option disabled: strictNullChecks is turned off, …`, `extract: project refused: 1 error diagnostic(s); nothing written`. `TSL-E512` still in `packages/translate/src/convert.ts:488,564`
  - `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `pnpm typecheck:packages` → exit 0; check-step `71-census-freshness` alone → pass (`qadi.json is fresh (47/986 extracted across 73 modules, qadi @ a3ac039a)`), no delta
  - spec: `node spec/scripts/check-registries.mjs` → 0, `node spec/scripts/check-links.mjs` → 0, `node spec/scripts/check-ccr.mjs` → 0 (`256 registered, 256 cited, coverage OK`); CCR-EL-259 cited in spec/README.md and EL-COMP-008 Change History
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, `schema.ts` or `vitest.config.*`)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (warnings: stale trackers on the branch by design, and the active overlap with T-P0-66 on the append-only `spec/components/008-tsl-diagnostics.md` / `spec/README.md` Change History; a rebase keeps both entries). No generator output changes (72 below).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 96 files, 7194 passed (load 7.4 at start); check-steps alone: `71-census-freshness` pass, `71-tsir-determinism` pass (2 files), `72-tsir-goldens` pass (51 goldens byte-identical), `73-assumptions` pass (50 modules, 346 assumptions, 0 undeclared). 74/75/76 not run: translator output and Lean are unchanged by a loader-only refusal that no committed project hits.
- Implementer mutations (each applied to `project.ts`, `npx vitest run packages/front/test/project.test.ts`, restored):
  - M1 per-flag filter disabled → killed by the 9 per-flag tests + `names every strict-family flag turned off…`
  - M2 unset flag not inherited from `strict` (`value === true`) → killed by `accepts strict: true with every strict-family flag unset…`, the fixture-baseline test, the TSL-E001 test
  - M3 explicit `true` not honoured → killed by `accepts … unset or explicitly on`
  - M4 `strictNullChecks` dropped from the constant → killed by `lists the TypeScript strict family, sorted` and the repro test
  - M5 only the first offending flag reported → killed by `names every strict-family flag turned off, one TSL-E002 each…`
  - M6 `strict`-off guard removed → killed by `keeps the single strict message…` and `refuses a project without strict…`
  - M7 `strict`-off also lists per-flag errors → killed by the same two
  - M8 order reversed → killed by `names every … in the family's sorted order`
- Not done: no `fixtures/README.md` provenance row for the repro fixture (outside touches; front test fixtures under `packages/front/test/fixtures/` carry none, its provenance is the comment above the repro test and the Why section here). `packages/front/src/diagnostics.ts` `CODES["TSL-E002"].title` stays "Required compiler option missing" (outside touches; the per-flag message reads "disabled").
- `git diff --stat main...HEAD`: 7 files, all in touches (+ this task file); no tracker edits.
- Open: none. Next: T-P6-27 (clause (e)) and T-P6-04 can build on `STRICT_FAMILY_FLAGS`.

### 2026-12-01T06:40Z · wf18-rev-T-P6-26 · review → done
- Reviewed (§9, from the worktree, independent of the implementer's log): the diff matches the Deliverables (one exported sorted `STRICT_FAMILY_FLAGS`, read by the gate and the tests; effective value = set `true`, or unset under `strict`; one `TSL-E002` per flag turned off; `strict` off keeps its single message), Out of scope (`allowJs`/`checkJs`, clause (e)) and Pitfalls (`alwaysStrict` in the family; `compilerOptionAssumptions` untouched). `TSL-E512` still in `packages/translate/src/convert.ts:488,564`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff --stat main...HEAD` → 7 files, all in touches.
- Deviations judged: (1) 9 flags: accepted. TS 7.0.2 `dist/api/compilerOptions.d.ts` declares `strictBuiltinIteratorReturn` with the other family flags, and `strict` enables it, so the Goal's "any strict-family flag" covers it. (2) `alwaysStrict`: accepted; the gate names it alongside TS5108/TSL-E001 (Pitfall 1). (3) membership pin: accepted (Instruction 1: the pin is the only restatement). (4) no `fixtures/README.md` row: accepted; it is outside touches, and the other ~30 `packages/front/test/fixtures/*` dirs carry none. (5) Change History overlap with T-P0-66: moot; T-P0-66 merged without spec edits and the rebase had no conflicts.
- Observation (non-blocking): with `strict` off, a flag set to `false` is not named (probe `{strictNullChecks:false}`, strict unset → only `strict must be enabled.`). The Goal's "naming that flag, whether or not `strict: true` is set" reads wider, but the Deliverable "`strict` missing keeps its current message" covers it, the project is still refused, and the next run names the flag. No soundness impact.
- Acceptance re-run: `npx vitest run packages/front/test/project.test.ts` → exit 0, 20 passed. Repro: a copy of the fixture, `node --experimental-strip-types packages/cli/src/main.ts extract --project tsconfig.json --out out` → exit 2, `TSL-E002 … strictNullChecks is turned off …`, `project refused … nothing written`. `node scripts/check-front-hygiene.mjs` → 0; `pnpm typecheck:packages` → 0; check-step `71-census-freshness` alone → pass (qadi 47/986, fresh, no delta). `check-registries` / `check-links` / `check-ccr` → 0 (`256 registered, 256 cited`).
- Probes at the interface (throwaway `withProject` test, deleted): `extends` base `strict:true` + child `strictNullChecks:false` → TSL-E002 strictNullChecks; base `noImplicitAny:false` + child `strict:true` → TSL-E002 noImplicitAny; `strict:true` + 8 flags `false` → 8 TSL-E002 in sorted order; strict unset with flags on, or with one flag off → the single strict message.
- Reviewer mutations (independent; each applied, `project.test.ts` run, restored): R1 drop `...strictErrors` at the call site → killed (per-flag tests, strict-missing test); R2 category `warning` → killed (per-flag); R3 hint text → killed (per-flag); R4 span at another file → killed (per-flag); R5 unset flag treated as off → killed (fixture baseline, TSL-E001, per-flag); R6 explicit `true` ignored → killed (`accepts … unset or explicitly on`); R7 strict-off also lists explicit-false flags → killed (`keeps the single strict message…`); R8 `alwaysStrict` dropped from the constant → killed (membership pin); R9 only the first flag reported → killed (`names every … sorted order`); test mutation T1 per-flag tsconfig without `[flag]: false` → killed; T2 repro fixture `strictNullChecks: true` → killed (repro test). Survivors: none.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (warnings: stale trackers on the branch by design; the T-P0-66 append-only overlap). Pre-review gate: `npx vitest run packages/front` → 0, 96 files, 7194 passed; check-steps alone: `71-census-freshness`, `71-tsir-determinism` (2 files), `72-tsir-goldens` (51 byte-identical), `73-assumptions` (50 modules, 346, 0 undeclared) → all pass.
- §9 step 5: rebased onto `main` 1f883db5 (T-P0-66 merged; no conflicts). R4: no regenerated artifact in touches, nothing to regenerate. `pnpm check` (detached, worktree) → exit 0, `run-check: all steps passed`; vitest 3 failed | 12385 passed (12388), and the 3 failures are the KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` tests. baseline-only: yes. Load during the run peaked at 43 (another wave); no flake re-run was needed.
