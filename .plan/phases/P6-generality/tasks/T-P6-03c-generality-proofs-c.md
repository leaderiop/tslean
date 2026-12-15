---
id: T-P6-03c
title: "Demo properties on generality library C"
phase: P6
lane: translate
status: dropped
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06, T-P6-04, T-P6-05, T-P6-06, T-P6-08, T-P6-13, T-P6-14, T-P6-18, T-P6-01b, T-P6-26, T-P6-27]
human_gate: null
touches:
  - "proof/TsLeanProofs/Generality/C/**"
  - ".plan/reports/P6-generality-c.md"
kpis: [TSL-C3, TSL-E1]
adrs: []
evidence: []
---

# T-P6-03c — Demo properties on generality library C

> **Status:** `dropped` (H-19 (b), [D-18](../../../../.tasks/decisions/D-18-zod-row3-waiver.md)) · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md); the construct tasks on the path to zod's parse core (library C = zod@ca42965): [T-P6-04](T-P6-04-any-typed-boundaries.md), [T-P6-05](T-P6-05-class-type-positions.md), [T-P6-06](T-P6-06-class-heritage.md), [T-P6-08](T-P6-08-primitive-unions.md), [T-P6-13](T-P6-13-generic-type-declarations.md), [T-P6-14](T-P6-14-literal-tag-unions.md), [T-P6-18](T-P6-18-es-global-functions.md); [T-P6-01b](T-P6-01b-generality-readmission.md) (records zod's D-13 gate config: both clause-(e) flags off), [T-P6-26](T-P6-26-per-flag-strict-gate.md) and [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md) (scheduled before any scoring; zod runs with both flags off) (see the 2026-12-01 handoff entries before scheduling)
> **Unblocks:** nothing (removed from [T-P6-EXIT](T-P6-EXIT-p6-exit.md)'s `depends_on` by D-18)

## Goal

For generality library C (the third in H-4's list), at least 3 meaningful properties are PROVEN, with DRT TESTED evidence and SMT BOUNDED checks where applicable.

## Why

The generality claim needs proofs, not only extraction rates (KPI-GATES P6 row 3).

## Read first

- the library docs/tests
- `lean/TsLean/Spec.lean`

## Deliverables

- the proofs + a report file

## Instructions

1. Prove at least 3 of the properties pre-registered in [D-13 §6](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) for zod (`z.string()`, `z.number()` on NaN, `z.literal`, `z.boolean()` through `safeParse`), or other properties taken from the same upstream tests (name the test).

## Acceptance criteria

- [ ] ≥ 3 PROVEN properties for this library in `report.json`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Avoid trivial properties (a reviewer checks meaningfulness).

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T02:10Z · wf17-plan-P6 · todo → todo (plan note: measured before scheduling; `depends_on` += the construct tasks on zod's parse core)
- Measurement: `pnpm -s ts-lean verify --project fixtures/generality/zod@ca42965/tsconfig.ts-lean.json --report .tmp/p6c/report.json --gate` → exit 0, "298 declarations: 31 extracted, 267 refused by the front end; 31 translated; 0 theorems". `ts-lean extract --json`: 304 outcomes, 5 extracted (`OK__null`, `OK__str`, `OK__undef`, `_emojiRegex`, `dateRegexSource`), 267 refused; codes per declaration: TSL-E122 87, E103 48, E213 42 (mostly consequences: `stringType = ZodString.create` etc.), E121 40, E100 13, E208 10, E123 6, E242 3, others ≤ 2.
- Core: zod's tests (`src/__tests__/*.test.ts`) test schemas, i.e. `ZodType#safeParse` → `_parse(input: ParseInput)` of the 36 exported `Zod*` classes (37 `_parse` methods). The path needs classes as records (T-P6-05), heritage from the generic abstract `ZodType` (T-P6-06), generic type declarations (T-P6-13), unions without a `_tag`-style tag (T-P6-14: `ParseReturnType`, the issue unions), `path: (string | number)[]` (T-P6-08), `String(input.data)` in the coercing parsers (T-P6-18), and T-P6-04 for the `any` origin. Not exhaustive: the census counts one refusal per declaration.
- Finding: `ParseInput.data` is written `any` (`src/types.ts:63`, `ParseInputLazyPath`), and every `_parse` reads it; T-P6-04 keeps an explicit `any` refused (its instruction 4: admitting it is not sound). So zod's parse core cannot extract after all of the tasks above. The non-class helpers are not a substitute: `floatSafeRemainder` returns fractions (a model failure under ADR-EL-008), `timeRegexSource`/`datetimeRegex` take `precision?: number | null` (TSL-E123, refused by design since T-P0-37), and `isValidIP` is a regex test (PROVEN properties need T-P6-07's engine option b).
- Consequence: library C needs a human decision (H-4 corpus, or a rule for written `any` at a parse boundary) before 3 meaningful PROVEN properties are reachable; reported to the orchestrator. The `depends_on` amendment keeps the task from being claimed before its constructs exist.

### 2026-12-01T12:00Z · wf17-plan-H14 · todo → todo (plan amendment, PROTOCOL §6.3: zod stays under H-14 / D-13)
- H-14 (owner, 2026-12-01) keeps zod@ca42965: it meets every approved criterion (D-13 §5: 6,338 lines by the D-13 count, MIT, `tsc` strict 0 errors; 87 with the two clause-(e) flags on, so both stay off). Its source is unchanged; its `TSL-E100` refusals and its clause-(e) site refusals stay in the denominator as honest refusals. No "any-free core" criterion was adopted.
- `depends_on`: += T-P6-01b (zod's D-13 gate config is recorded there), T-P6-26 and T-P6-27 (no D-13 library is scored before them; clause (e) decides what zod's index reads and optional-key observations mean with both flags off).
- Not settled by H-14, recorded so the scheduler sees it: the previous entry's finding stands. `ParseInput.data` is written `any`, every `_parse` reads it, and the amended ADR-EL-006 (clause (d)) keeps written `any` refused, so the parse core may still not extract after every task above; the D-13 §6 properties are stated on `safeParse` → `_parse`. If the re-measurement after T-P6-29 confirms it, the case goes to the owner (PROTOCOL §10; hard KPI-GATES P6 row 3), not to a soundness relaxation.

### 2026-12-15T21:55Z · wf84-impl-T-P6-03c · claimed → needs-human (H-19: zod's D-13 §6 core cannot extract under ADR-EL-006 clause (d))
- Did: claimed (`824ab2933`, every `depends_on` done, load 6.8); worktree `../tsl-T-P6-03c`, branch `tsl/T-P6-03c-generality-proofs-c`. Measured before writing any proof, as the 2026-12-01 entries required after T-P6-29:
  - `pnpm -s ts-lean extract --project fixtures/generality/zod@ca42965/tsconfig.ts-lean.json --json` → exit 1, `extract: 303 declarations, 6 extracted, 176 refused, 214 error diagnostics`. Extracted: `OK__null`, `OK__str`, `OK__undef`, `_emojiRegex`, `dateRegexSource`, type `Class`; none in the D-13 §6 core.
  - Every core declaration refused (table in `.plan/reports/P6-generality-c.md`): `ParseInput` and `getParsedType` TSL-E100 (written `any`, ADR-EL-006 clause (d)); `ParseInputLazyPath`, `ParseStatus` TSL-E121 (mutable fields); `addIssueToContext` TSL-E103; `INVALID` TSL-E244; `DIRTY`, `isValid` TSL-E122; `ZodType` TSL-E122/E107 (generic abstract base, defaults `Output = any`); `ZodString`/`ZodNumber`/`ZodBoolean`/`ZodLiteral` TSL-E121 (generic heritage); `stringType`/`numberType`/`booleanType`/`literalType` TSL-E213 (consequences).
- Finding: confirms the 2026-12-01 entries. `ParseInput.data: any` is read by every `_parse`; clause (d) keeps it refused by design, so no construct task makes the core extract, and the remaining constructs (generic base instantiation with defaulted parameters, mutable-field classes, shared-context mutation) would not suffice alone. The only extracted values give definitional properties (`OK` read back), which the Pitfall forbids, and D-13 §6 forbids replacing the registered properties after seeing extraction results. KPI-GATES P6 row 3 (≥ 3 PROVEN per library) is hard; only the owner can waive it (§13).
- Filed: H-19 in `.plan/DECISIONS-NEEDED.md` (options and recommendation), as a §5-locked plan commit on `main` together with this status (task file byte-equal to the branch's, as T-P2-146/T-P2-153 did).
- Deliverable written: `.plan/reports/P6-generality-c.md` (measurement, causes, what is not proven). No proof file: `proof/TsLeanProofs/Generality/C/**` stays empty.
- Acceptance: [ ] ≥ 3 PROVEN properties: not reachable (H-19); [ ] `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates: `node scripts/check-plan.mjs` → exit 0 (720 tasks valid; the stale-tracker warning is the branch's by design); `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `pnpm typecheck:packages` → exit 0; `git diff --stat main...HEAD` → only the task file and `.plan/reports/P6-generality-c.md` (both in touches or the task's own file). No code, test, generator input or check-step input changed (only the report and this task file), so the pre-review gate and the mutation list are empty.
- Unblocking condition: the owner resolves H-19. Under (b) or (c) this task is rewritten by a plan commit; under (a) the construct and clause-(d) tasks are filed and added to `depends_on`.
- Deviations: 1. Status `needs-human` instead of the requested `review`: no acceptance line can be met, and §10 routes a decision blocker to `needs-human`. 2. The orchestration prompt framed this as a fix round after a review; the task was `todo` with no review in its log, so it was claimed fresh per its NEW CLAIM finding.

### 2026-12-15T21:45Z · plan-D18 · needs-human → dropped (H-19 resolved, option (b) amended: [D-18](../../../../.tasks/decisions/D-18-zod-row3-waiver.md))
- Reason: H-19 (b), amended, decided by the owner-delegated agent panel wf_c500faeb-881 (open to the human owner's veto). KPI-GATES P6 row 3 is waived for zod@ca42965 only, at the P6 exit: zod's D-13 §6 core is refused by design under ADR-EL-006 clause (d) (written `any`) and also needs out-of-subset constructs. The task is `dropped`, not `done`: no property was proven, and none may be substituted (D-13 §6 unchanged; the extracted `OK__*` instances and regex constants are never demo properties).
- Record: the measurement [`.plan/reports/P6-generality-c.md`](../../../reports/P6-generality-c.md), brought to `main` from this task's branch commit `5a334b399` with the panel's substitution appendix (retyping the four written-`any` sites of the parse input as `unknown`: `tsc` 0 → 85 errors, 76 in `types.ts`, 9 in `util.ts`).
- Re-planned dependents (PROTOCOL §4): T-P6-EXIT's `depends_on` no longer lists this task; T-P6-EXIT re-measures zod's core at the exit commit, and the waiver lapses (≥ 3 PROVEN owed) if any core declaration extracts by then. zod stays scored in TSL-C3 with every refusal counted; row 1 is not affected by H-19.
- `owner`, `claimed_at` cleared; `human_gate: null`. The worktree `../tsl-T-P6-03c` and branch `tsl/T-P6-03c-generality-proofs-c` are kept (not removed by this plan commit). No proof file exists (`proof/TsLeanProofs/Generality/C/**` stays empty).
