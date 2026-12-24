---
id: T-TRK-56
title: "DRT returns input-domain counts only; no producer spells ASSUMED, and a guard test keeps D-08's check"
phase: TRK
lane: drt
status: done
owner: wf143-impl-T-TRK-56
claimed_at: 2026-12-24T15:58Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/schema.ts"
  - "packages/drt/test/schema.test.ts"
  - "tests/claim-level-words-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-08]
findings: [C08.6]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-56 — DRT returns input-domain counts only; no producer spells ASSUMED, and a guard test keeps D-08's check

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by the orchestrator, from the architecture review of 2026-12-23 and the owner-delegated agent panel (wf_0b6026d1-bd4); T-TRK-EXIT §6(a). The paused T-TRK-EXIT draft listed this as FINAL §6(b)3 ("DRT spells a claim level"); a failing Verification row of a decision is the T-TRK-48 pattern, so it is §6(a). It is filed in TRK because CLAIM's epic exit is `done` (V3). Priority critical-path: the level is the claim (PROTOCOL §15). T-TRK-EXIT depends on it. The panel record is `.tasks/reports/AR2-filing-plan.md`.

## Goal
D-08's Verification row holds again: no source under `packages/smt/src` or `packages/drt/src` spells a claim level. `dischargeInputDomain` returns what DRT measured (the schema reachability and the case counts), and only `packages/cli/src/claims.ts` maps evidence to `ASSUMED` or `validated`. A guard test runs D-08's check in `pnpm check`.

## Why
D-08:388: "`grep -rnE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/{smt,drt}/src` finds nothing: producers carry no level words." CLAIM-exit.md §2 measured it empty on 2026-11-29. On `main` `3adfc98b2` it prints `packages/drt/src/schema.ts:140, 143, 154, 155, 158, 159`: `InputDomainDischarge.before: "ASSUMED"` and `.after: "validated" | "ASSUMED"`, set by `dischargeInputDomain` (`:153-161`). T-P5-07 (24ece2307, 2026-11-30) added them after the CLAIM exit.

DRT's `after` is a second judgement beside `claims.judgeInputDomain` (`packages/cli/src/claims.ts:223-234`), with fewer conditions (no freshness, no verdict, no divergence check). It is not the one the report uses, but it is a level word produced outside `claims.ts`, which D-08 forbids.

**What the shape change does to the reports (checked at `3adfc98b2`):**
- **The DRT report schema and version: nothing.** A `tsl-drt-report/1` document (`packages/drt/src/run.ts:812`, `:1511`) records `inputDomains: DrtInputDomain[]` (`run.ts:757-764`: `decl`, `param`, `schemaId`, `drawn`, `cases`, `outside`). `inputDomainsOf` (`run.ts:1008-1017`) copies only `cases` and `outside` from the discharge; `before`, `after` and `reason` never reach the report. No format bump, and `.reports/tsl/drt/pr.json` is byte-identical.
- **The corpus verify report and its digest: nothing.** The register entry's `discharge` (`packages/cli/src/commands/verify.ts:228-237`, set at `:501`) is built by `claims.judgeInputDomain` from the DRT report's evidence, not from `InputDomainDischarge`. `packages/cli/test/golden/corpus.report.digest.json` is expected byte-identical in both parts. A change in its non-claims part (per-declaration outcomes and codes) would be allowed under PROTOCOL §8 R3 if justified in the handoff; a change in its claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) stops the task under §10.
- **The only readers** of `before`/`after` are `describeDischarge` (`schema.ts:164-167`) and `packages/drt/test/schema.test.ts:200-257`.

## Findings addressed
- C08.6 (the level rule has no single enforcement point): the input-domain part, closed again.

## Decision
- D-08 §Verification (D-08:388) and the CLAIM epic's rule "drt carries no level words" (`.tasks/epics/CLAIM/README.md:5`, `:114`). This task restores D-08 as written.

## Read first
- `packages/drt/src/schema.ts:134-168`; `packages/drt/src/run.ts:757-764`, `:1005-1018`.
- `packages/cli/src/claims.ts:223-272` (`judgeInputDomain` and the re-judgement of a recorded discharge); `packages/cli/src/commands/verify.ts:225-240`, `:480-505`, `:785-795`.
- `.tasks/reports/CLAIM-exit.md` §2 and §3.

## Deliverables
- `packages/drt/src/schema.ts`: `dischargeInputDomain` returns counts, for example `{ decl, param, schemaId, schemaReachable, cases, outside }`, with no level word; the type is renamed to say so (for example `InputDomainCount`). `describeDischarge` is deleted (no source reads it; `verify.ts:789-795` renders discharges from the report). If a plain-text reason is kept, it carries no level word.
- `packages/drt/test/schema.test.ts`: the `describeDischarge` assertions (`:200-257`) assert the counts and `schemaReachable` instead; each case keeps its inputs.
- `tests/claim-level-words-guard.test.ts`: D-08:388's pattern over `packages/smt/src` and `packages/drt/src` finds nothing, and the CLAIM-exit §3 pattern (`(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"` in `packages/cli/src` outside `claims.ts`) finds nothing; each shown red on a planted line.

## Interface
```ts
// packages/drt/src/schema.ts
export interface InputDomainCount {
  readonly decl: string
  readonly param: number
  readonly schemaId: string
  /** The schema is exported, so DRT could draw from it. */
  readonly schemaReachable: boolean
  readonly cases: number
  readonly outside: number
}
export function dischargeInputDomain(decl: string, domain: SchemaParam, argumentTuples: readonly (readonly unknown[])[]): InputDomainCount
```

## Instructions
1. Run D-08:388's grep on `main` and record the six lines (red).
2. Change the type and `dischargeInputDomain`; `run.ts` keeps reading `cases` and `outside` unchanged. If `run.ts` must change, amend `touches` first (PROTOCOL §6 step 3).
3. Regenerate nothing: show that the DRT PR report and the digest do not change (the R3 `jq` compare on `main` and the branch).

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/claim-level-words-guard.test.ts`.
- **Deleted:** the `describeDischarge` text assertions of `schema.test.ts`, replaced by count assertions on the same cases (the level is `claims.test.ts`'s, which already covers `judgeInputDomain`).
- **Kept unchanged (regression guards):** `packages/cli/test/claims.test.ts`, `packages/cli/test/verify.test.ts`, the DRT schema-domain cases of `packages/drt/test`.

## Acceptance criteria
- [x] `grep -rnE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → no match (D-08:388)
- [x] `rg -n 'describeDischarge|InputDomainDischarge\b' packages/drt/src` → no match
- [x] `npx vitest run tests/claim-level-words-guard.test.ts packages/drt/test/schema.test.ts packages/cli/test/claims.test.ts` → exit 0; the guard shown red on a planted line (handoff)
- [x] The digest's claims part is byte-identical (PROTOCOL §8 R3 `jq '{verdict, steps, summary, register, theorems}'` on `main` and the branch); the whole digest is byte-identical, or each non-claims change is justified in the handoff
- [x] `pnpm typecheck:packages` → exit 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to the sentinel (§9.2)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `verify.ts`'s `InputDomainDischargeRecord` (`packages/cli/src/commands/verify.ts:231-237`) also spells `"ASSUMED"`. It is in `packages/cli`, the report's own record of `claims.ts`'s judgement, and outside D-08:388's scope: leave it.
- Do not move the judgement into `drt`: `claims.judgeInputDomain` is the one judge, and it already reads the counts from the report.

## Out of scope
- The format of the DRT report and of the verify report (unchanged, see Why).
- Any change to `claims.ts`'s judgement.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T16:06Z · wf143-impl-T-TRK-56 · in-progress → review
- Did: `packages/drt/src/schema.ts`: `InputDomainDischarge` is now `InputDomainCount` (`schemaReachable`, `cases`, `outside`; no `before`, `after` or `reason`), `dischargeInputDomain` returns it, `describeDischarge` is deleted; `run.ts` is unchanged. `packages/drt/test/schema.test.ts`: the same cases assert the counts; the unreachable-schema case also feeds two arguments. New `tests/claim-level-words-guard.test.ts` (9 tests; it spawns nothing, so it is in the unit project).
- Red on main: D-08:388's grep printed `packages/drt/src/schema.ts:140, 143, 154, 155, 158, 159`; the guard fails with main's `schema.ts` put back (1 failed, 8 passed).
- Acceptance:
  - `grep -rnE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → exit 1, no match
  - `rg -n 'describeDischarge|InputDomainDischarge\b' packages/drt/src` → exit 1, no match
  - `npx vitest run tests/claim-level-words-guard.test.ts tests/vitest-projects.test.ts packages/drt/test/schema.test.ts packages/cli/test/claims.test.ts` → 4 files, 208 passed
  - Digest: `cmp` of main's and the branch's file → exit 0, whole and for the R3 `jq` claims part; `npx vitest run packages/cli/test/verify.test.ts -t "whose digest is the golden"` → 1 passed (the digest re-made on the branch is the golden)
  - `pnpm typecheck:packages` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → deferred to the sentinel (§9.2)
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-TRK-56` → exit 0, 4 paths inside
- Cheap gates: `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/drt-mutation.mjs --check-fresh` → fresh; no generator of the §7 map reads `packages/drt/src/schema.ts`.
- Check-steps: 80 by its own argv with `--out .tmp/drt` (`drt --profile pr --pin .reports/tsl/drt/pr.json`) → exit 0, PASS, 27604 cases, 0 rises, and the new `pr.json` is byte-identical to the committed one; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → ok (409 declarations).
- Tree: d76029be36c1fb595da430acd82bfe571548470c (code commit 41520197b; base f3aa4498a)
- Baseline-only: no full run (§9.2); no failure in the runs above
- Probes (mutation → killing test; 0 survivors):
  - `schemaReachable: false` → `true`, and unreachable `cases: 0` → the argument count → "a schema that is not exported is not reachable"
  - `schemaReachable: true` → `false` → 5 tests of `schema.test.ts`
  - `!inSchemaDomain` inverted → 3 tests, among them "a single argument outside the schema is counted"
  - `args[param]` → `args[0]` → "a domain at parameter 1 is checked at parameter 1"
  - `// "PROVEN"` planted in `packages/smt/src/index.ts` → the guard's producer scan; `// status: "UNPROVEN"` planted in `packages/cli/src/commands/verify.ts` → the guard's CLI scan
  - guard: owner exemption dropped → the CLI scan and the owner test; owner matched by file name only → the owner test; non-recursive scan → "the scan reads the producers and the CLI"
- Regenerated artifacts: unchanged; claims-part diff empty
- Flakes: none
- Evidence: commit 41520197b
- Deviations: none
- Open: none
- Next: the reviewer runs the package suite `packages/drt` (§9.2 step 3).

### 2026-12-24T16:18Z · wf143-rev-T-TRK-56 · review → done
- Verdict: approved, merged on the pre-merge gate of §9.2 (D-29). The diff matches the Deliverables; `run.ts`, `claims.ts` and the report formats are unchanged; no tracker edit on the branch.
- Acceptance, re-run on the branch: D-08:388's `grep` → exit 1, no match; the `rg` → exit 1, no match; the 3 vitest files → exit 0, 201 passed; digest against main → `cmp` exit 0, whole and claims part; `pnpm typecheck:packages` → exit 0; `node scripts/check-plan.mjs` → exit 0; `TSL_CHECK_PROFILE=ci pnpm check` → not run, deferred to the sentinel (§9.2).
- Mutations: 12 run, 12 killed, 0 survivors:
  - `dischargeInputDomain`: `outside` always 0; `cases` without the outside ones; an empty run reported unreachable; `param` reported as 0; the unreachable count's `schemaId` replaced by `decl` → `schema.test.ts`
  - `// "TESTED"` planted in `packages/drt/src/run.ts`; `// level: "BOUNDED"` planted in `packages/cli/src/commands/drt.ts` → the guard's two scans
  - guard: the smt root dropped; REFUTED dropped; the `verdict` field dropped; UNPROVEN dropped; the line number off by one → the guard's own tests
- Pre-merge gate, on the branch at base f3aa4498a: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/drt` → exit 0, 30 files, 523 passed (record 510eabc3e15ae642); the 8 files the wave prompt names → exit 0, 312 passed; `run-check.mjs --step 80-drt-pr` and `--step 90-report-claims` → exit 0 each.
- Main moved during the suite (T-P6-106: `packages/front/src/lower/module.ts`; T-P6-121: `check-plan`). Rebased onto 859c9617a without a conflict and re-ran what those commits can affect: the 6 `packages/drt` test files that import the front end or the CLI, the guard, `claims.test.ts`, `check-plan.test.ts` and 5 of the 8 named files → exit 0, 14 files, 593 passed; `--step 80-drt-pr` → exit 0; typecheck, `check-front-hygiene`, `check-plan`, `--touches-diff T-TRK-56` → exit 0 each. The whole suite and step 90 were not repeated.
- R4: no regenerated artifact listed; none changed. `drt-mutation.mjs --check-fresh` → exit 0 (before the rebase).
- Tree: 527376a2b801b1d2797ae6959c9bc401fa91061f before this entry; base 859c9617a
- Baseline-only: no full run (§9.2); no failure in the runs above. Flakes: none.
- Deviations: none. Open: none.
