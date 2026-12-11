---
id: T-PS-25
title: "smt-analyze/4 rows: the replay-confirmation fact is the row's own verdict word, so a row relabelled unconfirmed → REFUTED (summary re-summed) passes claimInvariants and ts-lean report headlines it REFUTED (INV-EL-011: no level from a producer's own label)"
phase: PS
lane: smt
status: done
owner: wf43-impl-T-PS-25
claimed_at: 2026-12-10T22:02:47Z
size: M
priority: normal
depends_on: [T-PS-24]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/report.test.ts"
  - "spec/invariants.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-286
---

# T-PS-25 — smt-analyze rows: confirmation is read from the verdict word

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-24](T-PS-24-analyze-claim-scenarios.md) (its fixture `fixtures/analyze-claims/` and BDD-S51 are the probe's input)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)
> **Found by:** wf17-impl-T-PS-24 (observation (a) of its handoff), filed under PROTOCOL §6 step 5 after review finding F2 of wf17-rev-T-PS-24, 2026-12-01. **Checked first:** no claimed, in-progress or in-review task lists any path in `touches`; T-P5-12 (`todo`) also lists `packages/cli/src/claims.ts`, so whichever is claimed second waits (§3 rule 4).

## Goal

INV-EL-011 says every recorded claim level is re-derived from the evidence the document records and "no level is derived from a producer's own label". For an `smt-analyze/4` row that is not true today: `rowEvidence` (`packages/cli/src/claims.ts`, the `REFUTED`/`unconfirmed` case) builds the replay record with `confirmed: row.verdict === "REFUTED"`, so the confirmation fact IS the verdict word. Either the row records a confirmation fact independent of its level (and the judge reads it), or INV-EL-011 states the limit explicitly. The decision is the task's, recorded in the handoff and the spec.

## Why (reproduced)

On `main` + T-PS-24, from a worktree (the probe is throwaway):

```sh
node --experimental-strip-types packages/cli/src/main.ts analyze --project fixtures/analyze-claims/tsconfig.json --out .tmp/a.json --lean-replay off
node -e 'const fs=require("fs");const d=JSON.parse(fs.readFileSync(".tmp/a.json"));const r=d.functions.find(r=>r.fn==="squareIsNonNegative"&&(r.query??"spec")==="spec");r.verdict="REFUTED";d.summary.refuted++;d.summary.unconfirmed--;d.summary.queries.refuted++;d.summary.queries.unconfirmed--;fs.writeFileSync(".tmp/a-forged.json",JSON.stringify(d,null,2))'
node --experimental-strip-types --input-type=module -e 'import {claimInvariants} from "./packages/cli/src/claims.ts"; import fs from "node:fs"; console.log(JSON.stringify(claimInvariants(JSON.parse(fs.readFileSync(".tmp/a-forged.json","utf8")))))'
```

Observed 2026-12-01: the honest and the forged document both give `[]` (no violation). The forged row keeps `replayStatus: "ok"` and its reason "not confirmed (havoc over-approximation): the real result satisfies every ensures …", and `result.actual` is `true` (the ensures `__result` holds); `ts-lean report` on it headlines `squareIsNonNegative` REFUTED. BDD-S51 catches only a forged **summary** (rows untouched); the row-level relabel is undetected.

## Read first

- `spec/invariants.md` INV-EL-011; ADR-EL-015; D-08 (`.tasks/decisions/D-08-*.md`)
- `packages/cli/src/claims.ts` `rowEvidence`, `replayStatusViolations`, `analyzeViolations`; `packages/cli/src/commands/analyze.ts` `replayedRow`, `isConfirmed`, the row writer
- `features/ts_lean_analyze.feature` BDD-S51 and its forge step (`features/step-definitions/AnalyzeSteps.ts`)

## Deliverables

One of, decided and justified in the handoff:

1. **A recorded confirmation fact the judge can check without the verdict word.** E.g. the row records what the confirmation rests on (for `spec`: the ensures the real result violated, or that the real run threw; for `no-fail`: the throw or the non-safe-integer result), and `rowEvidence` derives `confirmed` from it and from `replayStatus`, so a relabelled row whose recorded result satisfies every ensures is refused. If this changes the row format, bump `smt-analyze/4` → `/5` per the spec's format rules.
2. **Or the limit stated.** INV-EL-011 and EL-COMP-013 say that the judges re-derive levels from the recorded replay facts and cannot authenticate the facts themselves (a forged replay record is out of the invariant's scope; the defence is re-running the analysis, e.g. step 90's fresh pipeline), and the "no level from a producer's own label" sentence is narrowed accordingly.

## Acceptance criteria

- [x] the probe above: under option 1, `claimInvariants` on the forged document reports a violation naming the row; under option 2, INV-EL-011 states the limit and a CCR row records it
- [x] `npx vitest run packages/cli` → exit 0; a test in `claims.test.ts` pins the chosen behavior for a relabelled row
- [x] `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0
- [x] spec gates (`check-registries`, `check-links`, `check-ccr`) exit 0 if `spec/` changed
- [x] `pnpm check` exits 0 (reviewer, §9 step 5) — full gate: train wf43-train-4 (baseline-only + 1 load flake re-run alone green)

## Out of scope

- Authenticating evidence cryptographically. The ADR-EL-015 flip (T-PS-EXIT).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-10T22:15Z · wf43-impl-T-PS-25 · in-progress → review
- Did: **decision: option 2 (the limit stated)**, with the one place the limit lives made explicit in code. Justification: (a) option 1 cannot be checked: a returned `spec` replay is confirmed against the function's ensures clauses, which no `smt-analyze/4` (or `tsl-claims/0`) document carries; a recorded "violated clause" fact would be one more producer label the judge could not verify, so it would move the label, not remove it (the forger adds the fact with the word). (b) A row-format change is `smt-analyze/5`, which D-10 §8 excludes (its one further format change after `/3` is spent on `/4`; EL-COMP-010 rev 1.10, EL-COMP-013 rev 1.12 "D-08 does not allow [a format change] after the one smt-analyze/4 bump") and which would spread into `packages/smt/src/reify.ts`, `report.ts`, the BDD steps, `docs/cli.md` and spec 010, all outside touches. (c) The defence exists: check-step 90 with no argument re-runs verify/analyze/drt and never trusts a given document. Files: `packages/cli/src/claims.ts`: new `recordedConfirmation(row)` (the verdict word read as the replay's confirmation) with the limit in its doc comment, used by `analyzeViolations`, `rowEvidence` and `oracleReplay` in place of three inline `row.verdict === "REFUTED"`; no behaviour change. `spec/invariants.md` (EL-INV 1.14): INV-EL-011's "no level from a producer's own label" narrowed to that one exception, the limit stated in the statement (judges re-derive from recorded facts and cannot authenticate them; the relabel passes; what is still bound; the defence is step 90), Implication narrowed. `spec/components/013-tsl-report.md` (1.15): §7 "What a document alone CANNOT bind" gains (3). `spec/README.md` (1.284): CCR-EL-286 entry. Tests: `claims.test.ts` "a row relabelled unconfirmed -> REFUTED (T-PS-25)" (3 tests: the probe rows pass once re-summed; caught with the summary as recorded, with replayStatus failed, without result; combineClaims headlines REFUTED and fails); `report.test.ts` "T-PS-25: a relabelled smt row in ts-lean report" (real `runReport`: honest exit 0 / unconfirmed, relabelled exit 1 / REFUTED with the row's input and result, no `smt input:` reason; spec 013 §7 and INV-EL-011 name `recordedConfirmation` and the relabel, and the helper's source is pinned). `analyze.ts` not changed (in touches, not needed).
- Acceptance:
  - probe (task Why, in the worktree): `analyze --project fixtures/analyze-claims/tsconfig.json --lean-replay off` then the forge, `claimInvariants` → honest `[]`, forged `[]` (unchanged, as option 2 states); INV-EL-011 states the limit; CCR-EL-286 records it → ticked under option 2
  - `npx vitest run packages/cli` → exit 0, 31 files, 867 passed (run before the type-only commit bea940bc; after it `claims.test.ts` 155 passed and `report.test.ts -t T-PS-25` 2 passed)
  - `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, 6 passed
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 261 links OK; 280 registered, 280 cited)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 (a)/(b) path touched)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0 (645 valid; warnings: stale tracker on the branch by design, the spec/README.md append-only overlap); no generator's input changed (no TSIR, Lean, digest or census input), so no `--check` run; check-steps 71-76 not affected (no refusal code, TSIR, translator or Lean change).
- Tree: a0ec9d0643a7570b28c4d9a33b0474a08b802544; base cc686189 (claim commit on main)
- Baseline-only: n/a (no full check by the implementer, §7)
- Probes (implementer mutations): `recordedConfirmation` → `false` → killed (20 tests, e.g. claims.test "accepts a consistent document", report.test T-CLAIM-10 end to end); `rowEvidence` `confirmed: recordedConfirmation(row)` → `false` → killed (17, incl. claims.test "is headlined REFUTED by the combined report, whose verdict then fails"); `recordedConfirmation` → `row.verdict !== "unconfirmed"` → killed only by report.test "is the limit the spec states, naming the helper" (source pin); equivalent on every reachable input of `rowEvidence`/`analyzeViolations` (only REFUTED/unconfirmed rows reach them).
- Regenerated artifacts: unchanged (none listed, none touched)
- Flakes: none
- Evidence: commits dffa43f2, 7af1efac, 062c89d2, bea940bc on tsl/T-PS-25-row-confirmation
- Deviations: none from the task (option 2 is one of its two deliverables). `packages/cli/src/commands/analyze.ts` unchanged.
- Open: none filed. If a later format change is ever allowed (a decision superseding D-10 §8), recording the violated clause would still need the judge to re-evaluate it against the TSIR spec to be more than a label.
- Next: reviewer: §9 step 5 full gate; the ADR-EL-015 flip stays T-PS-EXIT's.

### 2026-12-10T23:30Z · wf43-rev-T-PS-25 · review → in-progress
- Verdict: **changes requested**.
- Re-ran (worktree at 8aac80d4, base cc686189): the task probe → honest `[]`, forged `[]` (as stated); `npx vitest run packages/cli` → exit 0 (31 files, 867 passed); `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0 (6 passed); spec gates → exit 0 (280 registered, 280 cited); `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `check-plan.mjs` exit 0; tracker diff on the branch empty. Load 8.84.
- Finding (reviewer probe, `.tmp/rev-probe.mjs` on `fixtures/analyze-claims/` output): the stated limit is wider than the evidence allows, and the spec states it as a general fact that is false for two of the three replay cases. `reify.ts` decides confirmation as follows: `thrown` is always confirmed (l. 828); a `no-fail` query whose replay returned is confirmed iff the result is not a safe integer (l. 831-835); only a `spec` query whose replay returned rests on the ensures clauses (l. 837-852). The row records `query`, `replayStatus` and `result` (`actual` as tsl-value/0 JSON, or `threw`), so the judge can re-derive the first two cases without the verdict word. `recordedConfirmation` reads the verdict word for all three. Probe results: (A) a `flagAsBit` `no-fail` row relabelled REFUTED with `replayStatus: ok`, `result: {actual: {int: "1"}}` (a safe integer, which reify records as unconfirmed), summary re-summed → `claimInvariants` = `[]`; (B) `squareIsNonNegative` with `replayStatus: thrown`, `result: {threw: …}`, verdict left `unconfirmed` (reify never writes this pair) → `[]`. The task's own Deliverable 1 names these facts as checkable ("for `no-fail`: the throw or the non-safe-integer result"), and INV-EL-011's new text says "no recorded fact can check the word", which is true only for `spec` + `ok`.
- [ ] F1: narrow `recordedConfirmation` to the one case the facts cannot decide: `replayStatus === "thrown"` → confirmed; `query === "no-fail"` with `replayStatus === "ok"` → confirmed iff the recorded `result.actual` is not a safe integer (decode the tsl-value/0 JSON: `{int}` within ±(2^53−1) is safe; `{frac}`, `{negZero}`, `"NaN"`, `"±Inf"` and non-numbers are not); `spec` with `ok` → the verdict word (the stated limit). With the verdict re-derived from that, probes A and B must each give a violation naming the row (add both as tests in `claims.test.ts`; the existing honest-corpus tests must stay green, and the fixture's real rows must still give `[]`).
- [ ] F2: restate the limit in INV-EL-011 (EL-INV), EL-COMP-013 §7 (3), the CCR-EL-286 entry and the helper's doc comment as the `spec` query whose replay returned only, and list the `thrown` and `no-fail` re-derivations among what the judges still bind. Update the `report.test.ts` text pin to match.
- [ ] F3 (after F1/F2): re-run the pre-review gate (`npx vitest run packages/cli`, the features steps test, spec gates, cheap gates) and record implementer mutations for each new branch (the thrown case, the no-fail safe-integer case and the int-bound edge, each removed or inverted → killing test).
- Not a finding: rejecting option 1 for the `spec`+`ok` case and not bumping to `smt-analyze/5` (D-10 §8) is well argued. `analyze.ts` stays unchanged.
- Baseline-only: n/a (no full check; the review stopped before §9 step 5).

### 2026-12-10T23:59Z · wf43-impl-T-PS-25 · in-progress → review
- Did (review findings of wf43-rev-T-PS-25):
  - F1: `packages/cli/src/claims.ts`: `recordedConfirmation(row)` is now `factsConfirmation(row) ?? row.verdict === "REFUTED"`. `factsConfirmation` re-derives what `packages/smt/src/reify.ts` decided (l. 828-835): `replayStatus: "thrown"` → confirmed; `replayStatus: "ok"` with `query: "no-fail"` → confirmed iff `result.actual` is recorded and is not a safe integer (`isSafeIntegerValue`: a single-key `{int}` of canonical digits, at most 17 characters, within ±(2^53 − 1); `{frac}`, `{negZero}`, `"NaN"`, `"±Inf"`, an `{int}` past the bound, malformed or extra-key values and non-numbers are not safe); a returned no-fail replay with no `result.actual` confirms nothing; every other case (`spec` + `ok`, no `replayStatus`, and `outside`/`failed`/`timeout`, which `replayStatusViolations` already refuses under REFUTED) falls back to the verdict word. `analyzeViolations` adds one row violation when the facts decide and the word disagrees: `functions[i]: <verdict> but its replay facts re-derive (a|no) confirmation (<facts>)`; the re-derived confirmation also feeds `rowEvidence`/`oracleReplay` and the summary re-judgement. Tests (`claims.test.ts`): new describe "a row whose replay facts decide its confirmation (T-PS-25)": the real `fixtures/analyze-claims/` rows (as `analyze --lean-replay off` writes them) → `[]`; probe A (flagAsBit no-fail relabelled REFUTED, `ok`, `{int:"1"}`, summary re-summed) → names `functions[3]`; probe B (squareIsNonNegative `thrown`, left unconfirmed) → names `functions[5]`; the int bound both ways (±9007199254740991 safe, ±9007199254740992 not, frac/negZero/NaN/±Inf/bool/utf16/unencodable/`01`/extra key not safe); no recorded result; a spec row's result is not read (the limit); the combined report headlines the re-derived REFUTED and carries the `smt input:` reason. The `replayStatus` test "accepts … an unconfirmed row of any status" now excludes `thrown`, and a new test rejects an unconfirmed `thrown` row.
  - F2: the limit restated for the `spec` query whose replay returned only, with the `thrown` and `no-fail` re-derivations listed among what the judges bind, in INV-EL-011 (statement, Implication, Enforcement, change-history row 1.14), EL-COMP-013 §7 (3) and its 1.15 row, the CCR-EL-286 entry in `spec/README.md` (which now records the behaviour change: a document whose `thrown`/`no-fail` row contradicts its own facts is refused) and the helper's doc comment. `report.test.ts` pin: both spec texts must contain "a `spec` query whose replay returned", "a replay that threw (`replayStatus` `thrown`) confirms" and "a returned `no-fail` replay confirms iff its recorded result is not a safe integer"; the source pin now matches `factsConfirmation(row) ?? row.verdict === "REFUTED"`.
- Acceptance:
  - probe (task Why, worktree): `analyze --project fixtures/analyze-claims/tsconfig.json --lean-replay off`, forge squareIsNonNegative (spec, ok) → honest `[]`, forged `[]` (the stated limit, unchanged); reviewer probes A and B now each give a violation naming the row (tests above)
  - `npx vitest run packages/cli` → exit 0, 31 files, 876 passed
  - `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, 6 passed
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 261 links OK; 280 registered, 280 cited)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 (a)/(b) path touched)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` exit 0 (645 valid, 4 warnings: stale tracker on the branch by design, spec/README.md append-only overlaps with T-P0-61 and T-P3-17); no generator input changed; check-steps 71-76 not affected (no refusal code, TSIR, translator or Lean change).
- Probes (implementer mutations, each run on `claims.test.ts` + `report.test.ts`, all killed):
  - M1 `case "thrown": return true` removed → "rejects an unconfirmed row whose replay threw" and "probe B"
  - M2 no-fail branch → `undefined` (query never matches) → "probe A", "a safe integer: unconfirmed passes, REFUTED is named"
  - M3 `!isSafeIntegerValue` → `isSafeIntegerValue` → "probe A", "a safe integer: …"
  - M4 `n <= MAX_SAFE_INT` → `<` (upper int-bound edge) → "a safe integer: …" (9007199254740991)
  - M5 `n >= -MAX_SAFE_INT` → `>` (lower edge) → "a safe integer: …" (-9007199254740991)
  - M6 `MAX_SAFE_INT = 2^53` → "anything else: REFUTED passes, unconfirmed is named" (9007199254740992)
  - M7 length cap 17 → 16 → "a safe integer: …" (-9007199254740991 has 17 characters)
  - M8 `"actual" in result` removed → "a returned no-fail replay with no recorded result confirms nothing"
  - M9 the new row violation removed → 7 tests incl. "probe A", "probe B", "rejects an unconfirmed row whose replay threw"
  - M10 single-key check removed → "anything else: …" (`{int:"1", negZero:true}`)
  - M11 canonical-digits regex removed → "anything else: …" (`{int:"01"}`)
  - M12 fallback `?? row.verdict === "REFUTED"` → `?? false` → 22 tests incl. claims.test "accepts a consistent document", report.test T-CLAIM-10 end to end
- Tree: see the commit; base cc686189 (claim commit on main)
- Baseline-only: n/a (no full check by the implementer, §7)
- Regenerated artifacts: none
- Flakes: none (load 8-14 during the runs)
- Deviations: none; all files within touches; `analyze.ts` unchanged.
- Open: the `--bench` entries (`benchViolations`) still count a REFUTED `spec` entry without re-deriving `thrown`/`no-fail` confirmation; the bench is outside `tsl-claims/0` (EL-COMP-013 §7, CCR-EL-238) and not named by the findings, so not changed here.
- Next: reviewer: §9 step 5 full gate.

### 2026-12-11T00:10Z · wf43-rev-T-PS-25 · review → in-progress
- Verdict: **changes requested** (second review, at c804dd19, base cc686189).
- Re-ran: `npx vitest run packages/cli` → exit 0 (31 files, 876 passed); `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0 (6 passed); spec gates → exit 0 (280 registered, 280 cited); `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `check-plan.mjs` exit 0; tracker diff on the branch empty. Load 7.7.
- Finding (reviewer probe, end to end): the re-derivation treats `-0` as "not a safe integer", but `reify.ts` (l. 832) uses `Number.isSafeInteger(result)`, which is `true` for `-0`, so a `no-fail` replay returning `-0` is honestly **unconfirmed** and recorded as `result.actual: {"negZero": true}`. `isSafeIntegerValue` returns `false` for `{negZero}`, so `claimInvariants` now refuses the honest document. Reproduction (throwaway, `.tmp/nz/nz.ts` with the analyze-claims tsconfig):
  ```ts
  //@ ensures true
  export const negDiff = (x: number): number => (x === x && x - x === 0 && x < 2 && x > -2) ? -((x * x) - (x * x)) : 0
  ```
  `analyze --project .tmp/nz/tsconfig.json --lean-replay off` on the branch → exit 1, `ts-lean internal error: invalid smt-analyze/4: functions[1]: unconfirmed but its replay facts re-derive a confirmation (a no-fail replay returned {"negZero":true}, not a safe integer); summary.refuted: recorded 0, re-judged 1; …` (twice, deterministic). The same run with main's `claims.ts` → exit 0, row `unconfirmed`, reason "the real result 0 is a safe integer", `result.actual: {"negZero": true}`. So the change makes `ts-lean analyze` crash on an honest run. The error is in my first review's F1 text (it listed `{negZero}` among the unsafe values); the implementer followed it, and the test pins the wrong side.
- [ ] F4: `isSafeIntegerValue` (`packages/cli/src/claims.ts`) must accept `{negZero: true}` (exactly that single key and payload) as a safe integer, mirroring `Number.isSafeInteger(-0) === true` in `reify.ts`. Move `{ negZero: true }` from `UNSAFE` to the safe list in `claims.test.ts` ("a safe integer: unconfirmed passes, REFUTED is named"), keep `{int:"1", negZero:true}` unsafe, and add a regression test with the honest row shape above (`query: "no-fail"`, `replayStatus: "ok"`, `result.actual: {negZero: true}`, `unconfirmed`, reason "… the real result 0 is a safe integer …") → `claimInvariants` gives `[]`. Better still, pin the agreement with the producer: a test that runs reify's decision (or `Number.isSafeInteger`) on the decoded value for each listed value (e.g. via `@ts-lean/tsir` `fromJson`/decode) so the two predicates cannot drift again.
- [ ] F5: fix the parenthetical "(`result.actual` is not an `{int}` within ±(2^53 − 1))" in INV-EL-011 (`spec/invariants.md` ~l. 187), EL-COMP-013 §7 (3) (~l. 547), the CCR-EL-286 entry (`spec/README.md`, "an `{int}` within ±(2^53 − 1)") and the helper's doc comment to include `{negZero}` (negative zero is a safe integer); add one line to the CCR-EL-286 entry recording this correction; update the `report.test.ts` text pin if it quotes the phrase.
- [ ] F6 (after F4/F5): pre-review gate again (`npx vitest run packages/cli`, the features steps test, spec gates, cheap gates), and the implementer mutation for the new branch (`{negZero}` accepted → removed → killing test). Re-run the reproduction above and record exit 0.
- Not a finding: F1-F3 otherwise address the first review: probes A and B are named, the thrown case, the int bound, `result.actual` presence and the fallback are pinned; the `--bench` open item is outside `tsl-claims/0` and outside the findings, acceptable as noted. The task probe still gives `[]` for the `spec` relabel (the stated limit).
- Baseline-only: n/a (no full check; the review stopped before §9 step 5).

### 2026-12-11T00:35Z · wf43-impl-T-PS-25 · in-progress → review
- Did (second review of wf43-rev-T-PS-25):
  - F4: `isSafeIntegerValue` (`packages/cli/src/claims.ts`) accepts exactly `{negZero: true}` (single key, payload `true`) as a safe integer, mirroring `Number.isSafeInteger(-0) === true` in `packages/smt/src/reify.ts` l. 832; its doc comment says so. `claims.test.ts`: `{negZero: true}` moved from `UNSAFE` to `SAFE`; `{int:"1", negZero:true}`, `{negZero:false}` and `{negZero:"true"}` stay/are added as unsafe; new test "the predicate agrees with Number.isSafeInteger on every canonical number it decodes" (each SAFE value plus ±2^53, a 21-digit int, `{frac}`, NaN, ±Inf decoded with `@ts-lean/tsir` `fromJson`/`decodeNumber`: the word `Number.isSafeInteger` implies passes, the other is named); new test "the honest -0 row (a no-fail replay that returned -0, unconfirmed with the replay's reason) passes" → `[]`.
  - F5: the parenthetical now reads "neither an `{int}` within ±(2^53 − 1) nor `{negZero: true}`: `-0` is a safe integer, as `Number.isSafeInteger` in the replay judges it" in INV-EL-011 (`spec/invariants.md`) and EL-COMP-013 §7 (3); the CCR-EL-286 entry (`spec/README.md`) adds `{negZero: true}` and records the correction (review finding F4 of wf43-rev-T-PS-25, the honest `-0` row refused by `ts-lean analyze`); helper doc comment updated (F4). `report.test.ts` pin did not quote the phrase; a new pin requires "neither an `{int}` within ±(2^53 − 1) nor `{negZero: true}`" in both spec texts.
- Acceptance / F6:
  - `-0` reproduction (`.tmp/negzero/neg.ts`, the reviewer's `negDiff` with `//@ ensures true`, analyze-claims tsconfig): `node --experimental-strip-types packages/cli/src/main.ts analyze --project .tmp/negzero/tsconfig.json --out … --lean-replay off` → exit 0 on 2 of 2 runs; no-fail row `unconfirmed`, reason "… the real result 0 is a safe integer …", `result.actual: {"negZero": true}`, `replayStatus: ok`
  - `npx vitest run packages/cli features/ts_lean_analyze.steps.test.ts` → exit 0, 32 files, 884 passed
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → each exit 0
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 (a)/(b) path touched)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (645 valid, 4 warnings: stale tracker on the branch by design and the known append-only overlaps); no generator input changed; check-steps 71-76 not affected.
- Probes (implementer mutations, on `claims.test.ts`):
  - M13 the `{negZero: true}` branch removed → "the predicate agrees with Number.isSafeInteger …", "the honest -0 row …", "a safe integer: unconfirmed passes, REFUTED is named" (3 failed); end to end the same mutant makes the `-0` reproduction exit 1 with the reviewer's `internal error: invalid smt-analyze/4: functions[1]: unconfirmed but its replay facts re-derive a confirmation (… {"negZero":true}, not a safe integer)`
  - M14 single-key check dropped from the negZero branch → "anything else: REFUTED passes, unconfirmed is named" (`{int:"1", negZero:true}`)
  - M15 `v.negZero === true` → truthy `v.negZero` → "anything else: …" (`{negZero:"true"}`)
- Tree: see the commit; base cc686189
- Baseline-only: n/a (no full check by the implementer, §7)
- Regenerated artifacts: none
- Flakes: none (load 5.7-9.4)
- Deviations: none; all files within touches.
- Next: reviewer: §9 step 5 full gate.

### 2026-12-11T00:45Z · wf43-rev-T-PS-25 · review (approved, train)
- Verdict: **approved (train)** (third review; F4-F6 at 021df332, rebased onto main 0f368d9b → e0bbec1e).
- §9 step 1: diff vs Deliverables (option 2, with the `thrown`/`no-fail` re-derivations from the first review) and Out of scope: OK; all 7 changed files within touches (`analyze.ts` unchanged); tracker diff on the branch empty. Checked independently that `reify.ts` emits `no-fail` only for `num`-typed results (`plan.ts`, `fn.result.k === "num"`) and records `result.actual` through `encodeAt(value, num)`, so a returned no-fail result is always one of `{int}`/`{negZero}`/`{frac}`/`NaN`/`±Inf` (or a non-number, which reify confirms and the predicate calls unsafe): `isSafeIntegerValue` agrees with `Number.isSafeInteger` on every reachable value.
- §9 step 2 (re-run, pre-rebase at 021df332): `npx vitest run packages/cli features/ts_lean_analyze.steps.test.ts` → exit 0 (32 files, 884 passed); task probe (`analyze … --lean-replay off` on `fixtures/analyze-claims/`, forge squareIsNonNegative spec) → honest `[]`, forged `[]` (the stated limit); the `-0` reproduction (`negDiff`, `--lean-replay off`) → exit 0 on 2 of 2 runs, no-fail row `unconfirmed`, `replayStatus: ok`, reason "… the real result 0 is a safe integer …", `result.actual: {"negZero":true}`; spec gates → exit 0.
- §9 step 3 (independent mutations of `claims.ts`, each on `claims.test.ts` + `report.test.ts`): R2 negZero branch → any `negZero` key → killed ("a returned no-fail replay confirms iff …"); R3 lower int bound removed → killed (2); R4 violation only for a REFUTED word → killed (5, incl. "probe B", the thrown row); R5 analyzeViolations `replay.confirmed` → the word → killed (1); R6 rowEvidence `confirmed` → the word → killed ("the combined report headlines the re-derived level"); R8 `thrown` → undefined → killed (3). Survivors: R1 `row.query === "no-fail"` → `!== "spec"` (differs only for a replayed row with no `query`, which `analyze` never writes: every replayed row carries `query: s.name`, analyze.ts l. 714; the code's reading of a missing query as `spec` matches l. 774/1036; a hand-written document only) and R7 `oracleReplay` `confirmed` → the word (equivalent on every document that passes `analyzeViolations`, which refuses any row whose facts and word disagree). Both recorded, not blocking.
- §9 step 4 cheap gates (rebased tree): `pnpm typecheck:packages` exit 0; `check-front-hygiene` → front hygiene: ok; `check-plan.mjs` exit 0 (645 valid, 2 warnings: stale tracker on the branch by design, spec/README.md append-only overlap with T-P0-61); spec gates exit 0 (check-ccr: 281 registered, 281 cited).
- §9 step 5 (train): rebased onto main 0f368d9b; `spec/README.md` conflicted with CCR-EL-285 (T-P3-17, revision 1.284): resolved by renumbering this task's entry to revision **1.285** above 1.284 (CCR-EL-286 unchanged, the content of the entry as of 021df332). R4: no regenerated artifact listed or touched (main's digest change is T-P3-17's, not this task's). Pre-merge gate on e0bbec1e: `npx vitest run packages/cli features/ts_lean_analyze.steps.test.ts` → exit 0 (32 files, 884 passed; load 26); the `-0` reproduction and the fixture analyze → exit 0; check-steps 71-76 not affected (no refusal code, TSIR, translator or Lean change). No full `pnpm check` (merge train, §9.1).
- Nits (not blocking): CCR-EL-286 entry has "…CANNOT bind"; Every other…" (capital after a semicolon); `isSafeIntegerValue` accepts the non-canonical `{int:"-0"}` as safe (`fromJson` rejects it; unreachable from the producer, harmless).
- Baseline-only: n/a (no full check; the train runs it).
- train: ready

### 2026-12-11T01:40Z · wf43-train-4 · review → done
- Train wf43-train-4 (§9.1) boarded `e799c47d` alone; stacked by cherry-pick onto main `1645d137` (detached worktree `../tsl-train-wf43-4`). The only conflict was the append-only `spec/README.md` Change History cell (T-P0-61's CCR-EL-283 now holds revision 1.285): resolved per §8, both entries kept, this task's CCR-EL-286 re-bumped to **1.286** on top, Revision 1.286; every other file byte-identical to the branch. `check-ccr` (282 registered, 282 cited), `check-registries`, `check-links` → exit 0 on the stack. R4: no regenerated artifact listed or touched (no-op).
- full gate: train wf43-train-4, `pnpm check` on stack `7cd9a179` → exit 1, baseline-only: 94 of 95 steps ok; vitest 4 failed of 15003 = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) + 1 load flake `packages/front/test/scale-sweep.test.ts` › "10,000 interfaces, each with an object literal of its record, are extracted within 20 s" (20271 ms vs 20 s budget, load1 ~24); re-run alone (§11 rule 10) → passed in 9029 ms, load 27.20 22.91 20.32. The train touches no `packages/front` file. `main` did not move during the gate.
- Status done; merged by the train (`git merge --ff-only`).
