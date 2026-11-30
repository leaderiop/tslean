---
id: T-CHK-28
title: "Spec 011 names the synthesized services record Services<Keys>-<12 hex>, as T-CHK-11 made it"
phase: CHK
lane: adapters
status: done
owner: wf7-impl-T-CHK-28
claimed_at: 2026-11-30T02:23:18Z
size: S
priority: normal
depends_on: [T-CHK-11, T-P5-05]
human_gate: null
touches:
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-247
decision: [D-09]
findings: [C09.28]
fulfils: []
relates: [T-CHK-11]
---

# T-CHK-28 — Spec 011 says `Services<Keys>-<12 hex>`

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-CHK-11 implementer's gap (1). **Checked first:** `rg --hidden "Services<Keys>"` finds the stale text only in `spec/components/011-effect-adapter.md:393` and T-CHK-11's handoff; no open task fixes it. `depends_on: [T-P5-05]` is the V8 order on `spec/components/011-effect-adapter.md` and `spec/README.md` (T-P5-05 is a todo `.plan` task that edits both; if it is claimed first, wait; if this one is, T-P5-05 gains the edge by a plan commit).

## Goal
Line ~393 of spec 011 describes the record `Services<Keys>-<12 hex>`: the digest of the structural key (port key, mapped operations type, optional, exactness), so two ports under one key with different shapes get two records and the id never depends on traversal order.

## Why
T-CHK-11 (merged) made the record identity structural (`packages/front/src/adapters/effect.ts#servicesRecord`, `registerAnonymousRecord`); the spec row still gives the bare name.

## Findings addressed
- C09.28: closed.

## Decision
- D-09 (record identity by structure). Documentation only.

## Read first
`spec/components/011-effect-adapter.md:393` and neighbours, T-CHK-11's handoff (Did, servicesRecord attacks), `spec/README.md` Change History conventions, PROTOCOL §8 (CCR numbering; reserve one above all used).

## Deliverables
- The spec 011 row updated (and any other sentence naming the bare `Services<Keys>`; `rg -n "Services<" spec`), a new revision row in `spec/README.md` citing the reserved CCR, the component's own revision header bumped as its convention requires.

## Interface
Documentation only.

## Instructions
1. Reserve the CCR in the claim commit. 2. Edit the row and bump revisions. 3. Run the spec gates.

## Tests replaced (deleted / moved)
- None.

## Acceptance criteria
- [x] `rg -n 'Services<Keys>[^-]' spec` → no match
- [x] `node spec/scripts/check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs`, `check-doc-examples.mjs` exit 0 (cite exit codes)
- [x] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Keep every existing Change History entry; renumber only your own on a rebase conflict (T-RUN-04 precedent).

## Out of scope
- The digest in user-facing diagnostic text and the untestable E108 guard (T-CHK-11 gaps 2 and 3).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T02:40Z · wf7-impl-T-CHK-28 · in-progress → review
- Did: spec/components/011-effect-adapter.md §10, the `R` row: the synthesized services record is `Services<Keys>-<12 hex>`, with `<Keys>` (sorted port keys, non-alphanumeric runs replaced by `_`, first letter capitalised, concatenated; example `ServicesApp_Clock-<12 hex>`, the spelling in `packages/tsir/test/fixtures/effect-adapter/*services*.tsir.json`) and `<12 hex>` (first 12 hex of SHA-256 of the structural key: port key, mapped operations type, optionality, exactness) stated, plus the consequences T-CHK-11 tested (two shapes under one key in different requirement sets are two records, order-independent, equal key+shape share one, two shapes in one requirement set is `TSL-E403`). Each sentence checked against `packages/front/src/adapters/effect.ts#servicesRecord` and `packages/front/src/types.ts` (`sanitize`, `synthesizedName`, `recordKey`, `structuralName`, `anonymousRecordIdentity`). EL-COMP-011 Revision 1.3 -> 1.4 with a Change History entry citing CCR-EL-247 (the citation outside spec/README.md that check-ccr requires); spec/README.md Revision 1.247 -> 1.248 with the CCR-EL-247 entry prepended. Effective Date left unchanged in both (the 1.3 / 1.247 entries did the same). `rg -n 'Services<' spec` shows no other sentence naming the bare record; the change-history wording avoids the bare form so the acceptance rg stays empty.
- Acceptance:
  - `rg -n 'Services<Keys>[^-]' spec` -> no match (rg exit 1)
  - `node spec/scripts/check-ccr.mjs` exit 0 (`244 registered, 244 cited, coverage OK`; 243 on main, so CCR-EL-247 is registered and cited), `check-registries.mjs` exit 0 (5 registries OK), `check-links.mjs` exit 0 (176 active links OK), `check-doc-examples.mjs` exit 0
  - `node scripts/check-plan.mjs` exit 0 (526 tasks valid; 2 warnings = stale trackers, by design on a branch)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; also `spec/scripts/check-dod-table.mjs`, `check-contracts.mjs`, `check-ir-doc.mjs`, `check-subset-rules.mjs` exit 0; `pnpm vitest run tests/check-plan.test.ts` exit 0 (188 passed). No generator's output can change (documentation only; no regenerated artifact touched), so no `--check` run beyond these. Full `pnpm check` not run: §7 does not require it (no scripts/**, vitest.config, package.json, lockfile, lakefile, toolchain or schema.ts change). baseline-only: n/a (reviewer's run).
- Scope: `git diff --stat main...HEAD` -> the task file, spec/README.md, spec/components/011-effect-adapter.md only (inside touches); no tracker change on the branch. No test added: documentation only, no behaviour (the record name itself is pinned by T-CHK-11's `services-record-identity.test.ts` and `adapter-effect.test.ts`).
- Open: none. T-CHK-11 gaps 2 and 3 (digest in diagnostic text, untestable E108 guard) stay out of scope.

### 2026-11-30T02:42Z · wf7-rev-T-CHK-28 · review → done
- Review (PROTOCOL §9, from the worktree; implementer's log not relied on):
  - Diff vs Deliverables / Out of scope / Pitfalls: the §10 `R` row now names `Services<Keys>-<12 hex>`; EL-COMP-011 1.3 -> 1.4 and spec/README.md 1.247 -> 1.248 with CCR-EL-247 prepended; every older Change History entry kept; no out-of-scope text (diagnostic digest, E108 guard) touched. `git diff --stat main...HEAD` -> the task file, spec/README.md, spec/components/011-effect-adapter.md only (inside touches). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` -> empty.
  - Statements checked against code: `sanitize` (`/[^A-Za-z0-9]+/g` -> `_`) and `capitalize` in `packages/front/src/adapters/effect.ts`; `servicesRecord` sorts keys, refuses two `shapeIdentity`s under one key with `TSL-E403`, registers through `registerAnonymousRecord(ctx, "Services", keys.map(sanitize), …)`; `recordKey` (sorted `(name, type, optional)` + `exact`), `structuralName` (sha256 hex slice 0..12) in `packages/front/src/types.ts`. All row claims hold.
  - Independent probe: recomputed, from the spec's description alone (canonical JSON of `{exact, fields:[name,type,optional]}`, SHA-256, 12 hex), the names in `packages/tsir/test/fixtures/effect-adapter/packages__front__test__fixtures__effect-adapter__services.tsir.json`: `ServicesApp_Store-43988f804761`, `ServicesApp_Clock-aaa7638bd46f`, `ServicesApp_ClockApp_Store-f46362258fcf` all reproduce.
  - Deviations: Effective Date unchanged (matches the 1.3/1.247 precedent: accepted); Change History wording avoids the bare name (accepted, the row text is the normative content); stray `.lake/.lake` untracked (no branch effect).
- Acceptance (re-run):
  - `rg -n 'Services<Keys>[^-]' spec` -> no match (exit 1)
  - `node spec/scripts/check-ccr.mjs` 0, `check-registries.mjs` 0, `check-links.mjs` 0, `check-doc-examples.mjs` 0
  - `node scripts/check-plan.mjs` -> exit 0 (526 tasks valid; 2 stale-tracker warnings, by design on a branch)
- Mutations (3 run, 0 survivors): M1 row back to the bare `Services<Keys>` -> acceptance rg matches (killed); M2 011's citation CCR-EL-247 -> CCR-EL-999 -> check-ccr exit 1 "registered but never cited" (killed); M3 README register entry deleted -> check-ccr exit 1 "cited but not in the register" (killed). Files restored; `git status` clean.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0.
- Rebase: branch base = main HEAD a7fd404f, no rebase needed. R4: no regenerated artifact listed, n/a.
- Full `pnpm check` (once, this tree): exit 1; vitest 4 failed / 10944 passed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored…)" (fake lake reported `""` for `--version`: the known load flake; loadavg 11.47 10.17 8.96). Re-run alone (§11.10): `pnpm vitest run packages/cli/test/oracle-build.test.ts` -> 22 passed, loadavg 11.35 10.17 8.97. Every other check step ok.
- baseline-only: yes
