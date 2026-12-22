---
id: T-P6-78
title: "A located realm reliance of a declaration is lost from the verify report when an earlier module declares the same name: both locate the id `a:realm.<k>.<name>.<n>`"
phase: P6
lane: evidence
status: done
owner: wf122-impl-T-P6-78
claimed_at: 2026-12-22T03:10Z
size: S
priority: critical-path
depends_on: [T-P6-59]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-355                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-78 — Located reliances of same-named declarations in the verify report

> **Status:** `done` · **Size:** S · **Lane:** evidence · **Priority:** critical-path
> **Depends on:** [T-P6-59](T-P6-59-realm-reliance-census-column.md) (edits the same file; its count is already by declaration)
> **Filed by:** wf121-impl-T-P6-59 (found while testing the realm-reliance count, 2026-12-22).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

Every declaration row, every theorem's `assumptions` and the register of a `tsl-report/1` carry every located realm reliance of the declaration, whatever other modules name their declarations.

## Why

A located reliance id is `a:realm.<6|7|8>.<name>.<n>` with `<name>` the declaration's name and no module (`packages/front/src/extract.ts`). Two modules that each declare `at` both locate `a:realm.7.at.1`. `assembleReport` (`packages/cli/src/commands/verify.ts`) looks the id up with `ctx.manifest.realmReliances.find((r) => r.id === a.id)`, so for the second module it gets the first module's declaration, and no row of the second module matches it.

Reproduced on `main` at 587e3202b's `verify.ts` with `a.ts` and `b.ts`, each `export function at(d: Date): number { return d.getTime() }`, through `ts-lean verify --project`: `v:a.ts#at` lists `a:realm.7.at.1`, `v:b.ts#at` lists only the module-wide `a:realm.7`, and the register entry has `decls: ["v:a.ts#at"]`. A theorem about `v:b.ts#at` would omit a trust point it rests on. The committed corpus manifest has no such collision today (2 reliances, distinct ids), so its digest shows nothing.

## Read first

- `packages/cli/src/commands/verify.ts` `assembleReport`, "The assumption register"
- `packages/front/src/extract.ts`, the `realmReliances` records and their ids
- `spec/components/013-tsl-report.md` §4

## Instructions

1. Resolve a reliance by id and module (the record whose `decl` is in the module being read), so each module's declaration gets its own.
2. Two declarations then share one register entry, whose `statement` and `source` are the first one's. Decide whether the entry must be split (a module-qualified register id) and state the rule in EL-COMP-013 §4. Changing the TSIR id itself is a front-end change with golden fallout: if it is needed, amend `touches` first (PROTOCOL §6.3).
3. Check the other per-declaration ids that carry a bare name (`a:exact.<fn>.<param>`, `a:realm.4.<name>`, `a:effect.sequential.<name>`) for the same loss and record the result.

## Acceptance criteria

- [x] two modules with a same-named reliant declaration: each row, the register and a theorem about the second one carry the reliance — `npx vitest run packages/cli/test/reliance-id-collision.test.ts` → exit 0
- [x] the corpus report digest is unchanged, or every change is explained — `npx vitest run packages/cli/test/verify.test.ts` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The realm-reliance count (`realmReliance`, `packages/cli/src/tsl-c3.ts`) reads the manifest's records by declaration and is not affected; do not derive it from the register.

## Out of scope

- The realm-reliance count and TSL-C3.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T03:31Z · wf122-impl-T-P6-78 · in-progress → review
- Did: `assembleReport` (`packages/cli/src/commands/verify.ts`) resolves a reliance by id and module; `registerIds` gives an assumption id that names a declaration one register entry per module, `<id>@<module>`, when several modules carry it, and leaves every other id the TSIR's. EL-COMP-013 1.20 §4 states the rule (CCR-EL-355; spec/README 1.360). New `packages/cli/test/reliance-id-collision.test.ts` (12 tests, real extraction and translation, stand-in Lean introspection), classified in `SPAWNING_TESTS`.
- Reproduced first, with a failing test. The committed test file against `main`'s `verify.ts`: 8 of 12 fail; `v:src/b.ts#at`, `#copy`, `#hour` and the theorem about `b.ts#at` had no located reliance.
- Instruction 2, split: yes. One shared entry would show `a.ts`'s statement and source for `b.ts`'s trust point (`getTime` against `getUTCDay` in the test). Qualified only on a collision, so an uncontested id, and the corpus digest, do not move. No TSIR id changes.
- Instruction 3, other ids with a bare name:
  - `a:exact.<fn>.<param>`, `a:realm.4.<name>`: no row lost them (the declaration was found within its module), but two modules shared one register entry with the first one's source. Now split, tested.
  - `a:effect.sequential.<name>`, `a:spec.<fn>.…`: by reading, same code path and same rule; no test of their own.
  - counted ids (`a:cast.<n>`, `a:nonNull.<n>`): rows keep them, but the entry is shared, in the corpus too (`a:cast.1` in three modules). Not split here: it removes register ids from the digest (§8 R3). Filed as T-P6-79 with a second gap: `source` is cleared for the located `a:realm.4.<name>` and `a:effect.sequential.<name>` entries.
- Acceptance:
  - `npx vitest run packages/cli/test/reliance-id-collision.test.ts` → exit 0, 12 passed (again after rebasing)
  - `npx vitest run packages/cli/test/verify.test.ts` → exit 0 (again after rebasing); digest unchanged
  - `pnpm check` → deferred to §9 step 5
- Gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-78`, `check-registries`, `check-links`, `check-ccr` → exit 0; `npx vitest run tests/vitest-projects.test.ts` → exit 0. `npx vitest run packages/cli` → exit 1, 942 of 943 passed (see Flakes). No check-step 71 to 76 input changes (no extraction, TSIR, translator or Lean change).
- Baseline-only: no full check run (reviewer's).
- Probes (mutation → killing test, all in reliance-id-collision.test.ts, 7/7 killed):
  - drop `moduleOf(r.decl) === mod.path` → `at`, `copy`, `hour`, theorem, module order
  - drop the `COUNTED_ID` exclusion → module-wide realm, counted id
  - `size > 1` → `> 0` → an id one module carries; → `> 2` → `at` and 7 others
  - register `a.id` unqualified → `at` and 7 others; suffix `@x` for the module → `at` and 7 others
  - `COUNTED_ID` without its end anchor → `at` and 6 others
- Regenerated artifacts: unchanged.
- Flakes: `analyze.test.ts` "analyzes a project and writes a schema-valid report" timed out at 30 s in the package run (1-minute load 27 to 42 around it); the whole file alone passed, 52 of 52, load 23.6 at start.
- Deviations: none.
- Open: T-P6-79 (filed on main, in the depends_on of T-P6-EXIT).
- Next: a consumer that looks a register id up by a TSIR id must use the row's `assumptions`, which are register ids.

### 2026-12-22T03:44Z · wf122-rev-T-P6-78 · review → approved (train)
- Did: reviewed the diff against the Instructions, Pitfalls and Out of scope; no deviation. Tracker diff empty; paths inside `touches` on `main` (`--touches-diff` exit 0). Rebased onto `main` 506196ac3, no conflict.
- Acceptance: `npx vitest run packages/cli/test/reliance-id-collision.test.ts packages/cli/test/verify.test.ts` → exit 0, 54 passed; digest unchanged. `pnpm check` → the merge train (§9.1).
- Pre-merge gate on the rebased tree, all exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`; `npx vitest run packages/cli` 943 of 943 (the implementer's `analyze.test.ts` timeout did not recur); `npx vitest run packages/tsir` 2109 of 2109; the eight train-bounce guard files 312 of 312. No check-step 71 to 76 input changes.
- Baseline-only: no full check run (train).
- Probes: 10 mutations of `verify.ts`, 10 killed, 0 survivors: rows get the raw id; carriers stop at the first module; reliance of another module; last matching reliance by id only; counted form admits `a:realm.4.<name>`; qualified by basename; counted form realm only; counted form cast only; entry module not recorded; exact owner lost.
- Throwaway probe (not committed): two modules with a same-named Effect function and a same-named `//@ requires xs[0]! > 0` function. `a:effect.sequential.eff` and `a:spec.sp.requires0.nonNull.1` split into `@src/a.ts` and `@src/b.ts` with the right `decls`, every row and theorem id is in the register, `validateReport` is empty. This runs what the implementer had checked by reading only.
- Regenerated artifacts (R4): none listed; the digest gate is green after the rebase.
- Open: T-P6-79 (non-blocking): add a committed test for the two ids of the probe when it edits the same test file.

train: ready

### 2026-12-22T05:17Z · wf122-train-1 · review → done (merge train §9.1)
- full gate: train wf122-train-1, `pnpm check` → exit 0 (99 steps passed; ratchet: 17657 tests, 0 unexpected failures, 3 known failures still failing)
- Stack: T-P6-78, T-PS-26 on `main` a6443ee17; gated commit 17641fdcf. Both rebased without conflict; only task-file commits follow the gated tree. R4: neither task lists a regenerated artifact.
- Flakes: this was the train's second full run. The first (same code, base 506196ac3) exited 1 at check-step 68, before steps 70 to 90 and vitest ran: `packages/front/test/lower-panic.test.ts` "panic: typeOfSymbol" was over its time budget, 25825 ms against 24141 ms allowed in the step's own rerun (load 28.94). The train changes no file of `packages/front`. Re-run alone (§11.10): 14528 ms on the stack (load 23.8), 17223 ms on `main` a6443ee17 (load 24.2), both within 20020 ms. The second run judged 14064 tests, 0 over budget.
