---
id: T-P4-13
title: "DRT: detect translation defects that only turn answers into model failures (outside-only mutants)"
phase: P4
lane: drt
status: in-progress
owner: wf9-impl-T-P4-13
claimed_at: 2026-11-30T02:53:30Z
size: M
priority: normal
depends_on: [T-P4-07]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/cli/src/commands/drt.ts"
  - "scripts/check-steps/80-drt-pr.mjs"
  - "scripts/drt-mutation.mjs"
  - "scripts/drt-mutation.d.mts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/mutation.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - ".reports/tsl/drt/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-249
---

# T-P4-13 — Outside-only translation defects

## Goal

A translator change that makes the Lean side answer `fail`/`none`/`div?` on inputs where it used to answer (and Node answers) fails the DRT gate, instead of passing silently as "outside the model".

## Why

Found by T-P4-07. EL-COMP-009 §8.1 counts outside cases without comparing them, so a defect whose only effect is a model failure is invisible: on the corpus, 18 of 290 seeded mutants are `outside-only` in `.reports/tsl/drt/mutation.json` — e.g. a negated union-tag test in `SimplifyPolicy.simplify` (every other variant then reaches `tsAs_… .getDM (failModel unsupported)`), `VisibleFields.unionFields` with one operand of `a === undefined || b === undefined` dropped, `FieldPathShape.isStrictPrefix` with `<` reversed (the index read past the end fails `unsupported`). Each changes the per-declaration outside counts of the deterministic PR report (the mutation report lists the before/after counts), and nothing else.

## Read first

- EL-COMP-009 §8.1, §8.6, §8.7; `.reports/tsl/drt/mutation.json` (`outsideOnly`)
- `scripts/drt-mutation.mjs` (the `outside-only` classification compares against the unmutated run)

## Deliverables

- a policy and its gate, e.g.: the PR report's per-declaration outside counts by reason are pinned (the committed `pr.json`), and the gate fails when a declaration's outside count RISES for a reason other than a documented model change (the report is deterministic for a seed and corpus, so drift is a signal, not noise); or: a `fail:unsupported` answer at a narrowing the translator emitted (`getDM (failModel unsupported)` after a tag test) is a divergence when Node answered
- the policy in EL-COMP-009 §8.1/§8.6 (CCR), and `drt-mutation.mjs` counting the newly caught mutants as killed

## Acceptance criteria

- [x] every `outside-only` mutant of `node scripts/drt-mutation.mjs` is killed or argued equivalent
- [x] the gate still passes on the unmodified corpus; a regeneration that legitimately changes outside counts has a documented way to re-pin them
- [x] `pnpm check` exits 0 (baseline-only: the 3 known `evaluate-decision.differential` failures plus one load-timing flake that passes alone; see the handoff)

## Pitfalls

- Outside counts depend on the generators: re-pinning must be part of any generator change (T-P4-07 changed them).

## Out of scope

- `uncompared` declarations (`none:external`): modelling their externals (T-P2-26).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T04:45Z · wf9-impl-T-P4-13 · in-progress → review
- Did: the outside pin (first option of the Deliverables). `outsideDrift(pin, report)` in `packages/drt/src/run.ts`: a declaration is held when the pin lists it at the same case count and its module's `tsirHash` is the pinned one (else listed unpinned: new, TSIR changed, case count changed); an outside count of any reason above the pinned one (missing = 0) is a rise; `div?`, `crash`, `node-stack` are exempt (`OUTSIDE_PIN_EXEMPT`: load/engine-limit dependent, a flake source on a loaded machine); a pin of other `profile`/`seed`/`casesPerFunction`/`timeoutMs` or another format is refused. `ts-lean drt --pin <report>` (`packages/cli/src/commands/drt.ts`): reads the pin before the run, refuses a pin equal to the report the run writes (it would re-pin itself), prints `drt: outside pin …` / `drt: OUTSIDE DRIFT <key>: <reason> pinned P, now N` / `drt: unpinned: …`, exit 1 on a rise, exit 2 on an unusable pin; not forwarded to `--jobs` shards (the parent checks the merged report). Check-step 80 passes `--pin .reports/tsl/drt/pr.json`. `scripts/drt-mutation.mjs`: the corpus-mutant judgement is now the exported `judgeCorpusRun(report, baseline, modules)`; after a confirmed divergence and the flaky/harness error, it applies `outsideDrift` against the unmutated run and kills on a rise (`killedBy.kind: "outside-drift"`, `casesToDetect: null`: the report has no per-case index for outside cases); `outside-only` is left only for a fall or an exempt-reason rise. Spec: EL-COMP-009 rev 1.11 (§8.1 outside row gate, §8.6 "The outside pin" incl. re-pinning and its blind spots, §8.7), `spec/README.md` rev 1.249, CCR-EL-249. `.reports/tsl/drt/pr.json` re-pinned (only change: the 6 `apps/volume-quote.ts` declarations T-P5-05 added; every other byte identical). `.reports/tsl/drt/mutation-outside-only.json`: the selection run below.
- Re-pinning (documented in §8.6, the check-step 80 doc comment and `drt --help`): run `ts-lean drt --profile pr` (writes `.reports/tsl/drt/pr.json`), commit it, and state every risen outside count and its reason in the handoff. Required with any change that legitimately raises an outside count (model change, generator change).
- Acceptance:
  - outside-only mutants: `node scripts/drt-mutation.mjs --out .tmp/mutation-outside.json --only isStrictPrefix --only shapeOf --only flattenOneAllOf --only flattenOneAnyOf --only "simplify-policy.ts#simplify:" --only "errorCode:if-negate:2" --only unionFields` → exit 0, "46 mutants: killed 45, survived 0, equivalent 1, uncompared 0, outside-only 0, … score 100 %, kill rate 100 %". All 18 `outsideOnly` ids of the committed `mutation.json` are present and `killed` with kind `outside-drift` (e.g. `simplify:if-negate:0` "fail:unsupported 0 -> 200", `unionFields:drop-left-or:0` "0 -> 42", `isStrictPrefix:rel-swap:lt->gt:0` "compareFieldPaths 0 -> 1; compareShapes …"); 2 more (`simplify:const-1:1`, `simplify:const-1:3`, survivors in the old report, whose `.at()` equivalence argument T-BLT-13 made obsolete) are killed the same way; the 1 equivalent is the registered `isStrictPrefix:rel-flip:lt->le:0`; 25 others killed by value divergences as before.
  - gate on the unmodified corpus: `drt --profile pr --pin .reports/tsl/drt/pr.json --out .tmp/pr-a` against the OLD pin → exit 0, "88 declaration(s) held …, 0 rise(s), 6 unpinned" (volume-quote, "not in the pin"); after the re-pin, check-step 80 inside the full check → "94 declaration(s) held to their pinned outside counts, 0 rise(s), 0 unpinned", "drt: PASS".
  - `pnpm check` (detached, worktree) → exit 1; ratchet: "10961 tests, 1 unexpected failure(s), 3 known failure(s) still failing". The 3 are the known `evaluate-decision.differential` baseline. The unexpected one is `packages/translate/test/scale-translate.test.ts > … 5,000 methods of one class` ("ratio 3.05 … to be less than 3", a timing ratio; the diff does not touch packages/translate); re-run alone `pnpm vitest run packages/translate/test/scale-translate.test.ts` → 5 passed, load average 31.17 34.49 29.04 (§11.10). Every step module, 10 to 90, reported ok. baseline-only: yes (plus that load flake, which passes alone). The T-TRK-03 oracle test passed.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → "527 tasks valid (2 warning(s))" (the stale trackers expected on a branch); `node spec/scripts/check-registries.mjs && check-links.mjs` → exit 0, `check-ccr.mjs` → "245 registered, 245 cited, coverage OK"; vitest `packages/drt/test/run.test.ts packages/drt/test/mutation.test.ts packages/cli/test/drt.test.ts tests/drt-mutation-post-state.test.ts packages/cli/test/drt-gate.test.ts` → 5 files, 161 passed. No D-11 generator output can change (no TSIR, Lean or digest input touched). Lean axioms: no Lean changed.
- New tests: `run.test.ts` "outsideDrift: the outside pin" (6: held/no rise, rise named, fall not drift, exempt reasons, unpinned TSIR/new/case count, refused pins); `mutation.test.ts` "judging a corpus mutant's run" (3: outside-only → killed outside-drift, fall/exempt stays outside-only, divergence first and uncompared); `cli/test/drt.test.ts` `--pin` parse + "runDrtCommand --pin" (3: a fake oracle answering `fail: unsupported` passes without a pin and against its own report, fails exit 1 with `OUTSIDE DRIFT … pinned 0, now 4` against a pin that answered; refusals exit 2; `pinLines`).
- Mutations run (implementer): `now > before`→`>=`, exemption dropped, TSIR-hash check dropped, case-count check dropped, run-parameter check dropped, missing reason as Infinity (run.ts); exit code ignoring drift, self-pin guard dropped, refusal ignored (drt.ts): all 9 killed by the new tests. Not covered by a test: check-step 80 dropping `--pin` (it is only exercised by the full check's step-80 line above).
- Determinism: `.tmp/pr-now/pr.json` (before the code change) and `.tmp/pr-a/pr.json` (after) are byte-identical (`cmp`); the report format is unchanged (`BLIND_SPOTS` untouched, so the report text stays the same).
- Deviations: (1) touches amended with `scripts/drt-mutation.d.mts` (the type surface of `drt-mutation.mjs`; the new export must be declared for `pnpm typecheck:packages`); no in-flight task touches it. (2) The full `.reports/tsl/drt/mutation.json` is NOT regenerated (it dates from T-P4-07, 2026-09-30, and is already stale against the corpus; a full run is ~340 mutants of oracle rebuilds); its regeneration is T-RUN-07, which now waits on this task (V10 edge added in the claim commit, with T-PIPE-11). The selection run is committed as `.reports/tsl/drt/mutation-outside-only.json` instead. (3) The claim commit took CCR-EL-249: CCR-EL-248 was already reserved by T-P5-06.
- Open: the pin gives no input for a rise (a FunctionReport has no per-case index for outside cases); `--only <key>` reproduces the counts. Blind spots stated in §8.6: a reason swap into a reason with a higher pinned count, a defect in a module whose TSIR changes in the same change, a defect whose only effect is a timeout. nightly.json is not pinned and was not regenerated (it lacks volume-quote since T-P5-05; not gated, D-11).


### 2026-11-30T03:38Z · wf9-rev-T-P4-13 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P4-13-outside-drift-gate` @ 9ff98d7b (base e0d15160; `main` @ f88075df has moved by T-CHK-38/T-CHK-39 only, not rebased since the outcome is a bounce). Tracker diff vs `main` is empty.
- Reproduced (my own runs, `.tmp/rev/`):
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --pin .reports/tsl/drt/pr.json --out .tmp/rev/pr` → exit 0, "94 declaration(s) held to their pinned outside counts, 0 rise(s), 0 unpinned", "drt: PASS"; `cmp .tmp/rev/pr/pr.json .reports/tsl/drt/pr.json` → identical. The committed pr.json differs from `main` only by the 6 `apps/volume-quote.ts` declarations, their module entry and the totals (checked by script).
  - `node scripts/drt-mutation.mjs --out .tmp/rev/mutation-outside.json --only isStrictPrefix --only shapeOf --only flattenOneAllOf --only flattenOneAnyOf --only "simplify-policy.ts#simplify:" --only "errorCode:if-negate:2" --only unionFields` → exit 0, "46 mutants: killed 45, survived 0, equivalent 1 … score 100 %"; output byte-identical to the committed `mutation-outside-only.json`; all 18 `outsideOnly` ids of `mutation.json` are `killed` (`outside-drift`).
  - vitest `packages/drt/test/run.test.ts packages/drt/test/mutation.test.ts packages/cli/test/drt.test.ts tests/drt-mutation-post-state.test.ts packages/cli/test/drt-gate.test.ts` → 5 files, 161 passed.
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 527 valid (2 stale-tracker warnings, expected on a branch); `check-registries`, `check-links` → exit 0; `check-ccr` → "245 registered, 245 cited, coverage OK".
- Mutations (reviewer): `moduleOfKey` reading the whole prefix (`key.slice(0, indexOf("#"))`) → killed (4 `outsideDrift` tests). Removing `"--pin", PIN` from `scripts/check-steps/80-drt-pr.mjs` → SURVIVES: no test imports or runs step 80 (only a comment in `packages/cli/test/drt.test.ts` names it).
- Deviations judged: (1) `drt-mutation.d.mts` amendment: accepted. (2) full `mutation.json` not regenerated: accepted (T-RUN-07 owns it and now depends on this task; the selection run reproduces byte-identically). (3) CCR-EL-249 and the V10 edges in the claim commit: accepted (check-plan requires them; precedent cd372cc4). (4) `casesToDetect: null`: accepted. (5) nightly.json: accepted (not gated). (6) no test of step 80's `--pin`: not accepted, finding 3.
- Findings (fix all, then back to review):
  - [ ] **F1 (§3.4, §11.1): `packages/cli/test/drt.test.ts` belongs to in-flight T-TRK-37** (claimed 2026-11-30T02:52:47Z, before this task's claim; its filing note checked that T-P4-13 does not touch the file). This branch edits it (the `--pin` parse case, the `pinLines` import and the "runDrtCommand --pin" describe) without listing it in `touches`, so check-plan's V10 could not see the overlap. Fix: restore it (`git checkout main -- packages/cli/test/drt.test.ts`), move those tests into a new file (e.g. `packages/cli/test/drt-pin.test.ts`), list the new file in `touches`, and re-run it.
  - [ ] **F2 (§7: files outside `touches`): `packages/drt/test/run.test.ts` and `packages/drt/test/mutation.test.ts`** are changed but neither is in `touches`, and the handoff does not record them as a deviation. No claimed, in-progress or in-review task lists them (checked 03:30Z), so amend `touches` (§6.3) and say so in the handoff.
  - [ ] **F3 (DoD: a regression test): the gate wiring is untested.** Dropping `--pin` from check-step 80 survives every test, and that wiring is the deliverable ("fails the DRT gate"). Add an interface test that fails if step 80 stops passing `--pin` with `PIN` (= `.reports/tsl/drt/pr.json`), for example by mocking `spawnSync` or by asserting the argv the step builds. Put it in a file listed in `touches`, such as `tests/check-step-80-pin.test.ts`, following `tests/check-step-10-adapter.test.ts`. Record the mutation as killed.
  - [ ] **F4 (spec accuracy, §8.6): the blind spot is understated.** A declaration whose module's TSIR changed is unpinned *until the next re-pin*, across every later change, and nothing requires a TSIR-changing change to re-pin. T-P5-05 already shows the pattern: it changed goldens and added a module without regenerating pr.json. §8.6 lists only "a defect in a module whose TSIR changed in the same change". Fix: state the real blind spot in §8.6 (and in the CCR-EL-249 narratives if they repeat it), and either make an unpinned-because-TSIR-changed declaration fail check-step 80 (so the change re-pins) or file a follow-up task for pin freshness as a §6.5 plan commit and name it here.
  - [ ] nit: `judgeCorpusRun`'s order (a flaky or harness record is an `error` before outside drift kills) has no test. Optional.
- baseline-only: n/a (no full check: the outcome is changes requested).
