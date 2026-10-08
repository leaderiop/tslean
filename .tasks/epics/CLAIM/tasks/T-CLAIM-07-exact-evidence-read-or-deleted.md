---
id: T-CLAIM-07
title: "Give QueryEvidence.exact a meaning in judgeSpec, or delete the dead field with a rationale"
phase: CLAIM
lane: evidence
status: done
owner: claude-claim07-implementer
claimed_at: 2026-10-08T11:04:20Z
size: S
priority: critical-path
depends_on: [T-CLAIM-06, T-BLT-19]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "spec/components/013-tsl-report.md"
  - ".tasks/decisions/D-08-claim-levels.md"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: null
decision: [D-08, D-11]
findings: [C08.12]
fulfils: []
relates: [T-CLAIM-EXIT, T-CLAIM-03, T-CLAIM-05]
---

# T-CLAIM-07 — Give QueryEvidence.exact a meaning in judgeSpec, or delete the dead field with a rationale

> **Filed 2026-10-06** from the CLAIM exit report (`.tasks/reports/CLAIM-exit.md`, residual R4, branch `tsl/T-CLAIM-EXIT-claim-exit`). T-CLAIM-EXIT was in review when this was filed, so it was not amended: the CLAIM epic closes only when this task is `done` (see the epic README, "Known limits").

## Goal
`QueryEvidence.exact` is either read by `judgeSpec` (and re-judged by the claims-document invariants) with a test per branch, or it is deleted from the evidence view, its two producers and every test, with the rationale recorded in the handoff and in 013 section 7. No evidence field is declared, set and never read.

## Why
`exact: boolean` is declared at `claims.ts:70` and set to the constant `true` at `claims.ts:676` and `:930`; nothing reads it. A reader of the view believes an SMT model that is not exact is held back, and it is not. Not exploitable today because every REFUTED needs `replay.confirmed` (TS replay, Lean replay agreeing), but the field is a false promise inside the one judgement module (D-08 Decision 1).

## Findings addressed
- C08.12: closed in full by this task.

## Decision
- D-08: Decision 1 (one judgement module). The choice below is made in this task and recorded; it never weakens an existing rule. An inexact model must never yield a level stronger than BOUNDED or unknown, and REFUTED stays gated by a confirmed replay whatever `exact` says.
- D-11: no regenerated artifact changes (the corpus has no query with `exact: false`). If the corpus digest moves, stop and explain.

## Read first
- `packages/cli/src/claims.ts:60-110` (`QueryEvidence`, `judgeSpec`), `:676`, `:930` (the two producers), the T-PS-21 table mirrored at `claims.test.ts:54`.
- `.tasks/decisions/D-08-claim-levels.md` (spec ladder) and `packages/smt/src` (where a model is called exact or not: read it before choosing).
- `.tasks/reports/CLAIM-exit.md` section 8 (R4).

## Deliverables
- `packages/cli/src/claims.ts`: option A (if the smt rows can say it): the producers fill `exact` from the row, `judgeSpec` treats `exact: false` as `unknown` with reason `inexact model` (never BOUNDED, never REFUTED), and `claimInvariants` re-judges it. Option B: delete the field and both assignments if no smt row carries exactness, and record why.
- `packages/cli/test/claims.test.ts`: one test per branch of the chosen option (A: inexact + would-be BOUNDED, inexact + confirmed counterexample, exact unchanged; B: the view has no `exact`, stated behaviour for a document that still carries one).
- `spec/components/013-tsl-report.md` section 7: one sentence stating the choice (reserve a CCR only if normative wording changes).

## Instructions
1. Read how the smt rows describe exactness; if a field exists take option A, else option B, and say so.
2. Implement; `claims.ts` stays the only judge (`rg -n '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` stays empty).
3. Run `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts`, then `node scripts/check-report-claims.mjs` on the corpus.

## Tests replaced (deleted / moved)
- **New at the interface:** the `claims.test.ts` cases above.
- **Deleted (waste once the interface tests exist):** none.
- **Kept unchanged (regression guards):** every existing `claims.test.ts` and `report.test.ts` case, the 16 default-stack child tests, `scripts/check-report-claims.mjs` on the corpus.

## Acceptance criteria
- [x] `rg -n 'exact' packages/cli/src/claims.ts` shows the field read in a judgement (option A) or no declaration and no assignment (option B), never declared and unread.
- [x] `node scripts/check-report-claims.mjs` exits 0 on the corpus and the corpus `claims.json` summary is unchanged.
- [x] Mutation test: each new test is killed by the mutation it names (report killed/survivors).
- [x] Gate: the cheap gate (typecheck:packages, check-front-hygiene, check-plan, generators --check, claims/report/analyze vitest) suffices unless a CCR or script changes; when the full `pnpm check` runs, expect exactly the 3 KNOWN-FAILURE lines of the evaluate-decision differential.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- `exact: false` must never produce REFUTED or BOUNDED; do not touch the replay rule.
- Both producers and every hand-built test world that sets `exact` change together.

## Out of scope
- Bench entry ids: T-CLAIM-09. Spec properties in the corpus: T-CLAIM-10.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T13:35Z · claude-claim07-implementer · in-progress → review
- Decision (option B, delete; evidence-based): the smt side does carry exactness (`QueryResult.exact`, packages/smt/src/solve.ts), but option A as the task words it (`exact: false` judged `unknown`, "never REFUTED") contradicts spec 010 section 7: a havoc counterexample that no decoding confirms is re-solved by block-and-re-solve, and "only a confirming execution makes REFUTED"; a confirmed havoc model is a real counterexample and the replay is the only criterion (TSL-S8). Making it `unknown` would turn true REFUTEDs (fractions, bench) into unknown. The other half of option A is already true without the field: an unconfirmed counterexample (exact or not) is `unconfirmed`, never BOUNDED (judgeSpec keeps it beside a bounded query). The exactness fact is fully spent in the replay (`reify.ts`: an exact cex is never re-solved; the unconfirmed reason says "encoder bug" or "havoc over-approximation"), so a flag in the evidence was redundant with `replay.confirmed` + `replay.reason`. The document rows (`smt-analyze/3`) do not carry `exact` either, so the two claims.ts producers could only ever invent the constant true, and giving the field meaning would have needed a row-shape change (CCR) for no level change.
- Did: `QueryEvidence` counterexample arm loses `exact` (doc comment records why); both claims.ts producers (claimsViolations groups, rowEvidence) stop setting it; `commands/analyze.ts` answerQuery (third producer) stops setting it (the solver's `exact` still reaches `replayCounterexample`, which uses it); claims.test.ts + analyze.test.ts updated; 013 section 7 gets the paragraph "Exactness is not evidence" (no CCR: no normative rule changes, the behaviour is 010 section 7 as implemented; the embedded record is {query, tier, replay}; a document carrying a stray `exact` is accepted and it is ignored, as before).
- Scope amendment (PROTOCOL 6.3, done on main before the claim): touches gained `packages/cli/src/commands/analyze.ts` and `packages/cli/test/analyze.test.ts` (the third producer). V8 edges added in plan commit b96b12ab: T-P3-13 and T-RUN-09 now depend on T-CLAIM-07 (T-CLAIM-09 already did). Earlier plan commit af2c212b flipped the 013-only ordering edge: T-CLAIM-07 no longer depends on T-TRK-19, T-TRK-19 and T-CLAIM-09 gained edges (T-TRK-19 after T-CLAIM-07, T-CLAIM-09 after T-TRK-19; the old transitive order TRK-19 < 07 < 09 kept).
- Acceptance:
  - `rg -n 'exact' packages/cli/src/claims.ts` -> only the doc comment on QueryEvidence and unrelated "exactly"/"exact evidence" prose; no declaration, no assignment, nothing reads it
  - `node scripts/check-report-claims.mjs` exit 0 (327 declarations, 47 module hashes re-derived); corpus summary unchanged: the corpus has no counterexample query (T-CLAIM-10 adds them) and no verify/digest code changed (verify.test.ts passes, digest untouched)
  - `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts packages/cli/test/analyze.test.ts` exit 0, 249 passed; `pnpm vitest run packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/drt-gate.test.ts packages/cli/test/pipeline.test.ts packages/cli/test/verify.test.ts` exit 0, 138 passed
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (only the two by-design stale-tracker warnings on a branch)
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` exit 0
  - all `scripts/gen-*.mjs --check` (corpus-lean, lean-grids, lean-tokens, loop-examples, tsir-goldens) exit 0
  - `rg -n '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` exit 1 (empty), claims.ts is still the only judge
  - control: new tests against main's `claims.ts`/`analyze.ts` -> exit 1, 2 failed (the claims embed test: keys were [exact, query, replay, tier]; the analyze test: evidence has `exact`)
- Tree: a595d50f2ed4f4da331e646e39dcbb9059816a81 (code HEAD f47290ae; base 624c58da, the claim commit)
- Baseline-only: not applicable (cheap gate; the diff touches no scripts/**, vitest config, package.json, lockfile, lakefile, lean-toolchain or tsir schema, so no full `pnpm check` was required)
- Probes: 6 mutations, 6 killed, 0 survivors. M1 judgeSpec treats `exact === false` as unknown "inexact model": killed by the two new judgeSpec cases and the embed test. M2 rowEvidence sets `exact: true`: killed by the embed test (key set). M3 claimsViolations producer reads `row.exact` and the judge reads it: killed by 4 tests including the "REFUTED row carrying exact:false" test. M4 validator rejects an `exact` key: killed by the old-document acceptance in the embed test. M5 analyze answerQuery re-adds `exact`: killed by the analyze test. M6 analyze hands replay a copy of the solver result: killed by the analyze test (`toBe(solved)`). Not observable by a test and covered by `tsc` instead: re-adding an `exact` literal to the claimsViolations producer with the type left alone (typecheck:packages fails).
- Regenerated artifacts: unchanged (no TSIR golden, Lean corpus or digest input changed; all generator `--check` forms byte-identical)
- Flakes: none observed (load 25 to 32 during the runs; all green first time)
- Evidence: branch tsl/T-CLAIM-07-exact-evidence; plan commits af2c212b, b96b12ab, claim 624c58da
- Deviations: (1) option B instead of the task's preferred A, reasons above; the task text allows it ("otherwise delete with a recorded rationale") and its Pitfall "exact:false must never produce REFUTED" is read as the Decision states it: REFUTED stays gated by a confirmed replay, exactness never gates it. (2) touches amended with analyze.ts and analyze.test.ts (accepted, edges filed above). (3) No CCR reserved (ccr stays null): 013 gained an explanatory paragraph only; check-ccr 220/220.
- Open: (a) `.tasks/decisions/D-08-claim-levels.md` line 274 still sketches `QueryEvidence` with `exact: boolean`; a decision record is not edited by an implementer; the sketch is now stale (the code is the authority, D-08 Decision 1 stands). A reviewer or the CLAIM-EXIT owner may add a one-line supersession note. (b) `.tasks/reports/CLAIM-exit.md` residual R4 (in the T-CLAIM-EXIT worktree, status review) says "OPEN"; T-CLAIM-EXIT depends on this task, so it should record R4 closed by T-CLAIM-07 (option B) when it finalises. No new task filed.
- Next: T-CLAIM-09 and T-CLAIM-10 edit claims.ts and claims.test.ts after this; a REFUTED or unconfirmed row now embeds `{query, tier, replay}` only.

### 2026-10-08T14:05Z · claude-claim07-reviewer · review → done
- Verdict: approved, with one in-task fix. The deletion is justified: spec 010 section 7 makes the replay the only criterion ("only a confirming execution makes REFUTED"; an unconfirmed counterexample, exact or havoc, is never BOUNDED), `judgeSpec` returns `unconfirmed ?? unknown ?? BOUNDED`, and `reify.ts` (`replayCounterexample`) spends the solver's `exact` (no re-solve for an exact model; the unconfirmed reason says "encoder bug" or "havoc over-approximation"). The task's option A wording (`exact: false` judged unknown, "never REFUTED") would turn a replay-confirmed havoc model, a real counterexample, into unknown; option B with the rationale is the correct reading of the Decision.
- Producers and consumers of `exact` (rg over packages/, scripts/, tests/, spec/, .reports, fixtures): the QueryEvidence field had three producers (claims.ts x2, commands/analyze.ts answerQuery), no consumer. The remaining `exact` uses are the solver result (`QueryResult.exact`, smt), `ReplayCounterexample.exact` (reify), TSIR `exact` records and `//@ exact` annotations: unrelated. No committed document (golden, report, digest) carries an evidence `exact` key; a `tsl-claims/0` written by an older build with the key is accepted (the validator reads only `query`, `tier`, `replay`) and re-judged identically (pinned).
- Scope amendment: sound. check-plan: 479 tasks valid, no cycle, V8 satisfied. Edges: T-CLAIM-07 < T-TRK-19 < T-CLAIM-09, T-CLAIM-07 < T-P3-13 (analyze.ts), T-CLAIM-07 < T-RUN-09 (analyze.ts, analyze.test.ts); none of those is claimed.
- Defect found and fixed in-task (commit 036cc4f2): mutation M9, dropping `exact: s.exact` from the `replayCounterexample` call in `analyzeModule` (or the bench), survived every cli test. That wiring is the load-bearing link of the deletion rationale (the flag is spent in the replay), and nothing pinned it. Fix: one exported mapping `replayRequestOf(s)` in commands/analyze.ts used by both the project run and the bench (the duplicated literals are gone), pinned by a test over exact true/false and the three query names; dropping `exact` or the query mapping in it is killed. Also (D-08 line 274): the interface sketch keeps its text with an inline note and a 4-line comment saying the field was removed by T-CLAIM-07; Decision 1 is unchanged; precedent for editing a decision file in a task's touches is T-RUN-08 (D-06 A1). `touches` gained `.tasks/decisions/D-08-claim-levels.md`; no other task lists it.
- Review order (PROTOCOL 9): (1) tracker diff `git diff --name-only main...branch -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. (2) control: the new claims/analyze tests against main's claims.ts and analyze.ts fail 2 of 193 (the embed test: keys [exact, query, replay, tier]; the analyze test: evidence has `exact`); the judgeSpec "exactness is not evidence" tests pass on main by design, they pin the unchanged behaviour against option-A style mutations. (3) mutations, 9 run on the rebased tree, 8 killed, 1 survivor then fixed: M1 drop the unconfirmed arm of judgeSpec (killed, 10 tests); M2 REFUTED requires `exact !== false` (killed, 2); M3 inexact unconfirmed becomes unknown (killed, 2); M4 validator rejects an `exact` key (killed, 1); M5 analyze evidence re-adds `exact` (killed, 1); M6 analyze hands replay a copy of the solver result (killed, 1); M7 rowEvidence re-adds `exact` (killed, 1); M8 BOUNDED beats unconfirmed (killed, 7); M9 drop `exact` from the replay call (survived, fixed by 036cc4f2, then re-killed by two mutations of replayRequestOf: no `exact`, constant query).
- Gates on the rebased final tree (branch 036cc4f2 over main 0559fc97): `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts packages/cli/test/analyze.test.ts` exit 0, 249 passed (before the fix; analyze.test.ts alone 51 passed after it); `pnpm typecheck:packages` exit 0; the full `pnpm check` (required by PROTOCOL 9 step 5 for every approval, whether or not scripts/vitest-config/package.json/schema changed) exit 0 with exactly the 3 KNOWN-FAILURE evaluate-decision differential lines (8943 passed, 3 failed = the known three), including check-step 90 (check-report-claims on the corpus) and the generators' `--check` steps; no load-only timeouts occurred (load 16 to 29). baseline-only: yes.
- Regenerated artifacts: none changed (R4: no generator input moved; the digest and goldens are untouched).
- Open for T-CLAIM-EXIT: residual R4 in `.tasks/reports/CLAIM-exit.md` (in its worktree) should be recorded closed by T-CLAIM-07 (option B).
- Main moved after the full run (66dddfa7: T-OUT-08 in packages/translate and vitest.config.ts, plan commits only otherwise). This diff touches no translate file, so per PROTOCOL 9 step 3 only what the new commits can affect was re-run on the rebased tree: `pnpm typecheck:packages`, `check-front-hygiene`, all five `scripts/gen-*.mjs --check`, `spec/scripts/check-{registries,links,ccr}.mjs`, `check-report-claims.mjs` (327 declarations) all exit 0, and `pnpm vitest run` of claims, report, analyze and verify tests exit 0 (269 passed).

