# CLAIM — One claim-level judgement

**Goal.** `packages/cli/src/claims.ts` is the only code that decides and names a claim level. It maps raw evidence to PROVEN, BOUNDED(N), TESTED(K, seed), REFUTED and ASSUMED, and to the non-claims (UNPROVEN, unconfirmed, unknown, untested, stale).

- **Producers stay raw.** They emit evidence only. smt's replay says `confirmed`, never REFUTED, and drt carries no level words.
- **Freshness.** Every evidence document records the TSIR hash of each module it covers (`moduleHash`), and evidence about other TSIR is `stale`.
- **The combined report.** `ts-lean report` prints the per-property claims (`tsl-claims/0`), and its gate `scripts/check-report-claims.mjs` (TSL-S8, check step 90) re-judges every level from the recorded evidence. The epic delivers `.plan` task T-PS-07 in full.

**Decisions:** [D-08](../../decisions/D-08-claim-levels.md) (Option C: the module lives in `@ts-lean/cli`, with no ADR change and no human gate), as reconciled by [D-10](../../decisions/D-10-reconciliation-and-task-graph.md):
- **§1:** `moduleHash` goes in `@ts-lean/tsir/canonical.ts`.
- **§8:**
  - the single `ALLOWED_AXIOMS` lives in the Lean toolchain module (T-PIPE-02), and `claims.ts` imports it;
  - there is one `smt-analyze/3` bump, in T-RUN-03, so T-CLAIM-03 changes no format;
  - CLAIM-02 lands after PIPE-04, and CLAIM-03 after the RUN replay-record change.
- **§10:** T-PS-07 is fulfilled by T-CLAIM-05.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C08.1 | The PROVEN rule is written four times (`verify.ts:529,750,920,922`) | T-CLAIM-01 (the rule), T-CLAIM-02 (the copies deleted), T-CLAIM-06 (per-declaration statuses and summary counts re-judged) |
| C08.2 | `ALLOWED_AXIOMS` is re-declared in `verify.ts:39` | T-PIPE-02 (the one list), T-CLAIM-02 (`verify.ts` no longer uses it) |
| C08.3 | The SMT verdict ladder is split over `solveOne`, `replayOnce` and `aggregateVerdict` | T-CLAIM-03 |
| C08.4 | Nothing produces TESTED(K, seed) | T-CLAIM-04 (evidence and definition), T-CLAIM-05 (printed) |
| C08.5 | Nothing produces ASSUMED | T-CLAIM-02 (`verify` register entries), T-CLAIM-05 (combined report) |
| C08.6 | No report combines the five levels per property; the "never PROVEN on BOUNDED/TESTED evidence" rule has no single enforcement point (T-PS-07) | T-CLAIM-05 (`fulfils: [T-PS-07]`) |
| C08.7 | Evidence documents do not record module hashes, so stale evidence cannot be detected | T-CLAIM-01 (`moduleHash`, `stale`), T-CLAIM-02 (`tsl-report/1`), T-CLAIM-03 (the `smt-analyze/3` hashes, validated), T-CLAIM-04 (`tsl-drt-report/1`) |
| C08.8 | A non-finite summary count prints as "recorded null"; per-declaration row statuses are not bound to the recorded steps and hashes | T-CLAIM-05 |
| C08.10 | No default-stack child test pins `theoremBoundaries` against a 300,000-element `deps` (exit residual R2) | T-CLAIM-08 |
| C08.11 | Analyze bench entries are anonymous, so the combined report ignores them (R3) | T-CLAIM-09 |
| C08.12 | `QueryEvidence.exact` is declared and set, never read (R4) | T-CLAIM-07 |
| C08.13 | The corpus has no `//@ ensures`: BOUNDED and REFUTED are not exercised end to end (R6) | T-CLAIM-10 |

**T-CLAIM-06** (finding C08.1; filed 2026-10-05, `[claude-filer20]`, from the T-CLAIM-02 review): `claimInvariants` did not re-judge `declarations[].theorems[].status` or the `summary` counts (a tampered report passed `validateReport`). Placed right after T-CLAIM-02 and before T-CLAIM-03 and T-CLAIM-05, which also edit `claims.ts` (V8). T-CLAIM-05 is also amended to bind `project.modules[].tsirHash` to the declarations (C08.7).

## Known limits (residuals of the CLAIM exit report, filed 2026-10-06)

`.tasks/reports/CLAIM-exit.md` section 8 listed four residuals with no owning task. They are filed as T-CLAIM-07 (R4, `exact`, critical-path), T-CLAIM-08 (R2, wide `deps` pin), T-CLAIM-09 (R3, bench entry ids) and T-CLAIM-10 (R6, BOUNDED and REFUTED in the corpus, critical-path). The id grammar allows one `T-CLAIM-EXIT`, so there is no second exit task: **the CLAIM epic closes only when T-CLAIM-07, T-CLAIM-08, T-CLAIM-09 and T-CLAIM-10 are `done`**. The validator enforces this through the epic-exit rule: `T-CLAIM-EXIT` depends on them, so it cannot be `done` earlier, and `T-TRK-EXIT` reaches them through it. Order among them (V8): T-CLAIM-07 and T-CLAIM-08 first, then T-CLAIM-09 (needs T-RUN-05, T-RUN-09), then T-CLAIM-10 (needs T-RUN-05/06/09, T-SRC-04, T-BLT-22, T-CHK-14 and regenerates goldens, Lean corpus, digest and the DRT reports last, D-11).

## Task graph

```mermaid
flowchart TD
  PIPE02["T-PIPE-02<br/>ALLOWED_AXIOMS in the toolchain module"] --> CLAIM01["T-CLAIM-01<br/>claims.ts + moduleHash"]
  CLAIM01 --> CLAIM02["T-CLAIM-02<br/>verify reads claims; tsl-report/1"]
  PIPE04["T-PIPE-04"] --> CLAIM02
  P255[".plan T-P2-55"] --> CLAIM02
  CLAIM01 --> RUN03["T-RUN-03<br/>smt-analyze/3 (one bump)"]
  RUN03 --> RUN04["T-RUN-04"]
  CLAIM02 --> CLAIM06["T-CLAIM-06<br/>re-judge per-declaration statuses and summary"]
  CLAIM06 --> CLAIM03
  CLAIM06 --> CLAIM05
  CLAIM06 --> EXIT
  CLAIM01 --> CLAIM03["T-CLAIM-03<br/>analyze and smt raw; judgeSpec"]
  RUN04 --> CLAIM03
  PS17[".plan T-PS-17"] --> CLAIM03
  CLAIM01 --> CLAIM04["T-CLAIM-04<br/>tsl-drt-report/1; TESTED defined"]
  RUN03 --> CLAIM04
  PIPE05["T-PIPE-05"] --> CLAIM04
  P407[".plan T-P4-07"] --> CLAIM04
  CLAIM02 --> CLAIM05["T-CLAIM-05<br/>ts-lean report + gate 90<br/>fulfils T-PS-07"]
  CLAIM03 --> CLAIM05
  CLAIM04 --> CLAIM05
  OUT02["T-OUT-02"] --> CLAIM05
  CLAIM05 --> PIPE06["T-PIPE-06"]
  CLAIM05 --> EXIT["T-CLAIM-EXIT"]
  CLAIM06 --> CLAIM07["T-CLAIM-07<br/>exact (R4)"]
  CLAIM06 --> CLAIM08["T-CLAIM-08<br/>wide deps pin (R2)"]
  CLAIM07 --> CLAIM09["T-CLAIM-09<br/>bench ids (R3)"]
  CLAIM08 --> CLAIM09
  CLAIM09 --> CLAIM10["T-CLAIM-10<br/>corpus BOUNDED/REFUTED (R6)"]
  CLAIM10 --> EXIT
  CLAIM05 -.unblocks.-> PS09[".plan T-PS-09, T-P6-03a/b/c"]
  CLAIM04 --> VAL06["T-VAL-06"]
  CLAIM03 --> RUN05["T-RUN-05"]
  VAL05["T-VAL-05"] --> CLAIM02
```

## Sequencing and contracts
- **CLAIM-01 fixes the claim-bearing view of every document format.**
  - It covers `tsl-report/1`, `smt-analyze/3` and `tsl-drt-report/1`, and `claimInvariants` checks them.
  - CLAIM-02 and CLAIM-03 make their producers conform to these views and do not edit `claims.ts`: they are not ordered with each other, and both touching `claims.ts` would be an unordered overlap (V8).
  - CLAIM-05, which follows both, adds the `tsl-claims/0` view.
  - RUN-03 depends on CLAIM-01 and must emit `smt-analyze/3` rows that satisfy `AnalyzeRowView`.
- **File orders (D-10 §8):**
  - `verify.ts`: … PIPE-04 → CLAIM-02.
  - `packages/cli/test/golden/corpus.report.digest.json`: a regenerated artifact (D-11), so it orders nothing; CLAIM-02 also depends on VAL-05 (added by the planner), so the `tsl-report/1` format lands on top of VAL-05's codecs.
  - `analyze.ts`: … RUN-04 → CLAIM-03.
  - `drt.ts`: … PIPE-05 → CLAIM-04.
  - `drt/src/run.ts`: … RUN-03 → CLAIM-04.
  - spec 013: PIPE-01 → PIPE-02 → CLAIM-02 → CLAIM-05.
  - spec 010: T-PS-17 → RUN-03 → CLAIM-03.
  - spec 009: … RUN-03 → CLAIM-04.
  - `.plan/ARCHITECTURE.md`: OUT-02 → CLAIM-05 → PIPE-06.
  - `.reports/tsl/drt/{pr,nightly}.json`: CLAIM-04 → VAL-06.
- **Temporary duplication, by design.** Between CLAIM-01 and CLAIM-03 the T-PS-21 aggregation exists twice: `claims.judgeSpec` (new) and `analyze.aggregateVerdict` (old). CLAIM-01 cannot touch `analyze.ts`, because of that file's order. CLAIM-03 deletes the old one and its tests (replace, don't layer). No other task may start using `aggregateVerdict`.

## Expected spec and CCR changes

| Task | Change | CCR |
|---|---|---|
| T-CLAIM-01 | none (code and tsir hashing; EL-COMP-005 is unchanged: `moduleHash` is a function, not schema) | — |
| T-CLAIM-02 | EL-COMP-013 §2, §3, §4 and §6:<br>• `tsl-report/1`;<br>• `project.modules`;<br>• BOUNDED, TESTED, REFUTED and ASSUMED are no longer "reserved";<br>• each register entry is ASSUMED;<br>• `validateReport` re-judges through `claims`. | 1 |
| T-CLAIM-03 | EL-COMP-010 §6 and §7: verdict words are judged by `claims`; REFUTED needs the replay record; the replay reports `confirmed` | 1 |
| T-CLAIM-04 | EL-COMP-009 §8.6: `tsl-drt-report/1` with module hashes; the TESTED(K, seed) definition (K = agreeing cases) | 1 |
| T-CLAIM-05 | EL-COMP-013 §7 (new): `tsl-claims/0`. DoD merge-gate row for step 90. KPI-GATES TSL-S8 wording. ARCHITECTURE §6 producer column. `docs/cli.md`. | 1 |

No ADR changes: ADR-EL-015 is implemented, not reopened. No human gate.

## Exit gate (T-CLAIM-EXIT)

These are D-08 §Verification, as re-homed by D-10:
- **One allowed-axiom list.** `rg -n '"Quot.sound"' packages/*/src` → exactly one TypeScript definition, in the toolchain module.
- **No level words in producers.** `rg -nE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → nothing.
- **No level produced outside `claims.ts`.** `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src --glob '!claims.ts'` → nothing.
- **`claims.test.ts`** covers every level and non-claim, including the T-PS-21 table.
- **`report.test.ts`:**
  - a tampered PROVEN makes `check-report-claims` exit 1;
  - a REFUTED without a replay record makes it exit 1 (TSL-S8);
  - stale evidence and contradictions fail;
  - two runs are byte-identical.
- **Step 90 on the corpus.** `pnpm check` step 90 exits 0 on the corpus, and the combined report shows:
  - TESTED(K, seed) for every declaration DRT ran;
  - BOUNDED, REFUTED or unknown for each analyzed function;
  - PROVEN theorems, each with its ASSUMED register entries.
- **T-PS-07's acceptance lines hold verbatim,** and T-PS-07 is `done`, which unblocks T-PS-09 and T-P6-03a/b/c.
