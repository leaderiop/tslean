---
id: T-TRK-45
title: "Make `drt-mutation.mjs --check-fresh` (check-step 86) refuse a partial, non-default or failed DRT mutation report, and make `--only` refuse the default `--out`"
phase: TRK
lane: process
status: in-progress
owner: wf128-impl-T-TRK-45
claimed_at: 2026-12-22T16:51Z
size: M
priority: normal
depends_on: [T-TRK-44, T-P2-138]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "tests/drt-mutation-fresh.test.ts"
  - "tests/drt-mutation-post-state.test.ts"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - ".tasks/decisions/D-22-drt-mutation-report-class.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-358
decision: [D-11, D-14]
findings: [T45]
fulfils: []
relates: [T-RUN-07, T-RUN-EXIT, T-P4-28]
---

# T-TRK-45 — `--check-fresh` checks what the report is, not only its corpus digest

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by `wf124-impl-T-TRK-44` on `main`. The soundness judge of the D-22 panel (workflow run wf_5aace77a-2e9) asked for it as a follow-up, not a blocker of T-TRK-44. **Checked (V8/V10):** T-P2-138 (`claimed`) lists `scripts/drt-mutation.mjs`, so this task depends on it; T-TRK-44 (active) lists `tests/check-plan.test.ts`, `.plan/PROTOCOL.md` and D-22, so this task depends on it; T-TRK-10 lists `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` and gains a `depends_on` edge on this task (T-TRK-20 and T-TRK-21 depend on T-TRK-10). T-TRK-EXIT depends on this task.

## Goal
Check-step 86 fails on a committed `.reports/tsl/drt/mutation.json` that is not the output of one complete, passing run with the default profile, seed and case count over the current mutant list. A `--only` run cannot overwrite the committed report by accident.

## Why
- `checkFresh` reads only the report's `corpus` field, and `main` writes `digest(files)` over the whole corpus whatever `--only` selected. Reproduced on 2026-12-22: `node scripts/drt-mutation.mjs --only no-such-id --out .tmp/partial.json` selects 0 mutants, exits 0, and `--check-fresh --out .tmp/partial.json` prints "is fresh" and exits 0.
- The default `--out` is the committed report, so a sample run without `--out` replaces it with a partial report that step 86 accepts.
- The report is written before the exit code is computed, so a run with survivors or errors leaves a file that step 86 accepts.
- `tests/drt-mutation-survivors.test.ts` pins about ten ids and zero survivors, errors and claims, but not completeness, `selection` or the profile.
- Until this lands, D-22 M5 rests on the reviewer reading the file.

## Findings addressed
- T45: closed in full.

## Decision
- D-22 (written by T-TRK-44; it is not on `main` at filing, so the front matter names D-11 and D-14): rule M5 lists the fields. This task makes the gate enforce them. The report stays exclusive, outside the D-11 class.

## Read first
- `.tasks/decisions/D-22-drt-mutation-report-class.md` M1 to M5 and the Panel record.
- `scripts/drt-mutation.mjs`: `parseArgs`, `corpusFiles`, `checkFresh`, `main` (enumeration, `--list`, the report object, the exit code); `scripts/check-steps/86-drt-mutation-fresh.mjs`.
- `tests/drt-mutation-fresh.test.ts` (its scratch reports carry only `format` and `corpus`), `tests/drt-mutation-post-state.test.ts` (two runs use `--only` with a scratch `--root` and no `--out`).
- `spec/process/definitions-of-done.md` merge-gate 54.

## Deliverables
- `checkFresh` also requires: `selection` is `[]`; `profile` is `pr`; `casesPerFunction` is 200 and `seed` is the default seed; the `mutants` ids equal the current enumeration (the ids `--list` prints), with no duplicate; the `totals` it reads are recomputed from `mutants` and agree; `survived`, `errors`, `wrongEquivalenceClaims` and `staleEquivalenceClaims` are 0. Each failure has a message naming the field and the regeneration command.
- `--only` with an `--out` that resolves to the root's default report is refused with exit 2 before anything is built, unless `--list` is given. The same for a non-default `--profile`, `--seed` or `--cases`.
- The step 86 header and title, merge-gate 54 (with a CCR reserved at claim), the PROTOCOL §8 D-22 note and D-22's M5 and Open risks say what the gate now checks.

## Interface
```ts
checkFresh(root: string, out?: string, prog?: Program): { code: 0 | 1 | 2; message: string }
// 0: the complete, passing, default run of the current corpus and mutant list
// 1: well-formed, but stale, partial, non-default or failed; 2: missing or malformed
```

## Instructions
1. Move the enumeration of `main` into one function that `main` and `checkFresh` share, so the two id sets cannot drift.
2. Add the checks, then the `--only` refusal. Read the default seed and case count from their one source; do not copy the numbers.
3. Consider a digest of the harness inputs (`packages/drt/**`, `drt.ts`, `drt-corpus.ts`, `lean/TsLean/**`) and of the corpus `Oracle.lean` files. It would void the report far more often, so do not add it here: record the measurement and a recommendation in the handoff. If it is wanted, it needs a decision that supersedes D-22 M4.
4. Run `npx vitest run tests/check-plan.test.ts` before and after the PROTOCOL edit.

## Tests replaced (deleted / moved)
- **New at the interface:** in `tests/drt-mutation-fresh.test.ts`, one case per refused report (partial selection, missing id, extra id, duplicate id, nightly profile, other case count, other seed, survivor, error, wrong or stale claim, totals that disagree with `mutants`) and the `--only` refusal with its `--list` and `--out` exemptions.
- **Changed:** the scratch reports of that file become complete reports; the two `--only` runs of `tests/drt-mutation-post-state.test.ts` pass `--out`.
- **Kept unchanged (regression guards):** `tests/drt-mutation-survivors.test.ts`, `tests/drt-mutation-survivors-nightly-baseline.test.ts`.

## Acceptance criteria
- [ ] The committed report passes: `node scripts/drt-mutation.mjs --check-fresh` → exit 0, in a few seconds at most
- [ ] A partial report fails: `node scripts/drt-mutation.mjs --only no-such-id --out .tmp/partial.json; node scripts/drt-mutation.mjs --check-fresh --out .tmp/partial.json` → the second command exits 1
- [ ] `node scripts/drt-mutation.mjs --only no-such-id` → exit 2, and `git status --short .reports/tsl/drt/mutation.json` prints nothing
- [ ] `npx vitest run tests/drt-mutation-fresh.test.ts tests/drt-mutation-post-state.test.ts tests/drt-mutation-survivors.test.ts tests/check-plan.test.ts` → exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `pnpm check` exits 0 (§7 exception (a): the diff touches `scripts/**`)

## Pitfalls
- The diff changes `scripts/drt-mutation.mjs`. The mutant list, the `EQUIVALENT` register and the report bytes must not change; show that `--list` is byte-identical before and after.
- `checkFresh` must build no Lean and run no mutant.
- An edit that makes the committed report fail means the report is wrong: report it, do not relax the check.

## Out of scope
- Regenerating the report; admitting it to the D-11 class; a harness digest (instruction 3).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
