---
id: T-P4-06
title: "Curated test262 subset for the built-in models"
phase: P4
lane: drt
status: done
owner: wf38-impl-T-P4-06
claimed_at: "2026-12-03T01:22:48Z"
size: M
priority: normal
depends_on: [T-P4-05, T-M0-03]
human_gate: H-1
touches:
  - "scripts/test262-subset.mjs"
  - "fixtures/test262/**"
  - "THIRD_PARTY_NOTICES.md"
  - "fixtures/README.md"
kpis: [TSL-S7]
adrs: []
evidence: []
---

# T-P4-06 — Curated test262 subset for the built-in models

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal · Human gate: **H-1** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-P4-05](T-P4-05-drt-gate.md), [T-M0-03](../../M0-stabilize/tasks/T-M0-03-license.md)
> **Unblocks:** [T-P4-EXIT](T-P4-EXIT-p4-exit.md)

## Goal

A small, curated, license-noticed subset of test262 (≈ 100–300 tests for String.prototype slice/substring/indexOf/includes/startsWith/endsWith/split/trim/repeat/padStart, Array.prototype includes/indexOf/slice/concat/join/sort/at, Number predicates) is re-expressed as input/expected pairs and run against the Lean built-in models.

## Why

test262 is the official ECMAScript conformance suite. Full test262 relies on harness features we refuse (descriptors, Proxies, realms: review R-11), so a curated subset is the realistic, strong external oracle (TSL-S7).

## Read first

- test262 repository layout (`test/built-ins/String/prototype/…`)
- [DECISIONS-NEEDED H-1](../../../DECISIONS-NEEDED.md) (license must be settled)

## Deliverables

- an extraction script (from a pinned test262 commit) + committed pairs + third-party notices
- the runner reporting the pass rate

## Instructions

1. Pin the test262 commit SHA in the script and the notices file.

## Acceptance criteria

- [x] `node scripts/test262-subset.mjs` reports ≥ 98 % (TSL-S7 target) and lists each failure with a reason
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Many tests check `TypeError` on non-coercible `this` values, which is irrelevant to typed TS. Exclude them with a documented filter, not ad hoc.

## Out of scope

- Full test262

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-03T02:17Z · wf38-impl-T-P4-06 · in-progress → review
- Did: `scripts/test262-subset.mjs` (new): `--fetch <dir>` sparse-clones tc39/test262 at the pinned commit `380d42b73e4b386bdd4364655ca130b03c3ba735` (Instruction 1: the SHA is `TEST262_SHA` in the script and in the `THIRD_PARTY_NOTICES.md` entry); `--extract --source <dir>` runs every file of the 21 in-scope test262 directories once in a Node `vm` sandbox with the test262 harness, wraps each in-scope built-in in a recording Proxy, and prints the pairs document on stdout (never writes in the repo); `--extract --check` byte-compares with the committed pairs; the default mode runs the committed pairs on the Lean models through a fixed Lean driver (`lake env lean --run`, cases read at run time; elaborating one term per pair took >6 min, the driver takes <1 s) and reports TSL-S7 with every failure and its reason; `--self-test` (44 offline checks of linking, filters, encoding); `--pairs <file>` runs another pairs document. A pair is a recorded call made by the test's own code, inside the model's typed domain, whose result test262 itself checks (single-call `assert.sameValue`/`assert`/`assert.compareArray`/`compareArray`/`assert.throws(RangeError)`, a one-line legacy `if (<call> !== <literal>)`, or a fresh array checked by length and every element); the expected value is test262's, the sandbox run confirms the engine agrees and the extractor aborts on a disagreement. `fixtures/test262/pairs.json` (255 tests, 774 pairs), `fixtures/test262/README.md` (scope, method, the 11 documented filters (Pitfall: `this`-coercion TypeError tests are the `receiver` filter, 4249 calls), measure, regeneration), `fixtures/test262/LICENSE` (BSD-3-Clause, verbatim); `THIRD_PARTY_NOTICES.md` entry; `fixtures/README.md` provenance row + revision 1.28.
- Acceptance:
  - `node scripts/test262-subset.mjs` → exit 0: `curated tests: 254/255 pass (99.61 %); pairs: 742/774 pass (95.87 %)`, `TSL-S7 (tests): 99.61 %; target >= 98 %: PASS`; 32 failures listed, each with its reason, all in `Array/prototype/join/number-elements.js` (`[9007199254740992].join()`, 1e20, 1e21, 1.5e300, MAX_VALUE, …: "the model leaves its verified domain (TsLean.ModelError.unsafeNumber)": the model's number-to-string is verified only for safe integers). Run twice: byte-identical output.
  - `pnpm check` exits 0: unticked, deferred to §9 step 5. Implementer's §7 exception (a) run (the diff touches `scripts/**`), detached, once: 92/93 steps ok; vitest: 3 known `evaluate-decision.differential` + 1 unexpected, `tests/test-tree-purity.test.ts > no script writes a repository-relative path` (my `writeFileSync(PAIRS_FILE)`). Fixed in a17c99cb (extraction prints on stdout); confirmed by `npx vitest run tests/test-tree-purity.test.ts` → 32 passed, and `npx vitest run tests/` → 768 passed, 3 failed (the 3 known baseline only). No second full run.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (636 tasks valid; 1 warning: stale tracker, expected on a branch); generators: `node scripts/test262-subset.mjs --extract --check --source .tmp/test262` → exit 0 ("pairs.json is current"); extraction twice → byte-identical (`cmp`); `node scripts/test262-subset.mjs --self-test` → exit 0, 44/44. No regenerated artifact (D-11) and no package changes, so no package vitest suite and no check-step 71-77 input; `fixtures/README.md` is read by `verify`'s `fixtureDeviations` only for rows with `**Deviates from` on a `.ts` module, which the new row is not (the full run's 90-report-claims and the digest test passed).
- Tree: ecdbe9eadeddadd181ee75e9df2c34e8a0fd7734; base c5e96a5e (main at claim).
- Baseline-only: no for the implementer's run (1 unexpected, fixed, see above); yes for the confirmation `npx vitest run tests/`.
- Probes (implementer mutations, each applied alone to the script, `--self-test` exit 1 unless noted): receiver accepts anything → `TypeError this is a receiver filter`; number param accepts non-numbers → `boolean argument is coercion`; fraction guard removed → `fractional index is a fraction filter`; frac allowance inverted → same + `fractional Number predicate argument is kept`; extra args accepted → `fromIndex is not modeled`; trailing-undefined trim removed → `trailing undefined is absent`; element-type check removed → `string elements have no includes form`; own-key count check removed → `an extra own property is a receiver filter`; signed-zero filter removed → `signed zero expected is filtered`; String wrapper not unwrapped → `String wrapper receiver is unwrapped`; wrapper own-prop check removed → `modified String wrapper is a receiver filter`; single-call window rule removed → `two calls in one assertion are unchecked`; legacy call-must-end-the-operand removed → `legacy if on an arithmetic expression is unchecked`; element completeness removed → `a partial element check is unchecked`; legacy element reads disabled → `a legacy element-by-element check links a fresh array`; dedupe removed → `loop duplicates are deduplicated`; repeat size filter removed → `a huge repeat count is a size filter`; file-flags/`$262` check removed → `tests that need $262 are skipped`; sort snapshot removed → `sort receiver is the pre-call array`; throws link inverted → `RangeError throws links`; harness-call exclusion removed → `compareArray links by identity` (+2); engine-agreement guard removed → `a linked result that disagrees with test262 aborts the extraction`; Array.slice absent bounds not filled → `Array.slice case fills absent bounds (facade convention)`; `undefined` token → `an explicit undefined argument is the absent token`; Proxy array accepted → `a Proxy over an array is a receiver filter`; `assert(true)` result check removed → `negation is unchecked` + `assert links only a call whose result is true`; compareArray identity removed → `compareArray links only the compared array`; read-replaces-call removed → `an element-by-element check links a fresh array`. Runner (with `--pairs .tmp/broken-pairs.json`, 10 tests' expectations made wrong: unmutated exit 1, 95.69 %): compare always ok → exit 0 (killed); target gate disabled → exit 0 (killed). Pin guard removed → `--extract --check --source <repo at another SHA>` loses the "not the pinned" error (killed). 31 mutations, 31 killed, 0 survivors. The `thrown` filter has no killing input since the Proxy fix (an in-domain call that throws a non-RangeError is unreachable at the pin); it stays as a defensive guard.
- Regenerated artifacts: unchanged (none listed or touched).
- Flakes: none.
- Evidence: the runner output above; `fixtures/test262/pairs.json` (`filtered`: receiver 4249, unchecked 5520, coercion 375, not-modeled 206, element-type 117, fraction 87, file-flags 4, size 2, file-error 1).
- Deviations (for the reviewer): (1) TSL-S7 is measured over tests (a test passes when all its pairs pass), per KPI-GATES "≥ 98 % of the curated test262 subset"; the pair rate (95.87 %) is printed alongside, and all 32 pair failures are one test's model-domain refusals (unsafeNumber), listed, not filtered. (2) Pairs come from instrumented execution, not a static parse (the repo has no declared JS parser; only Node built-ins and the root devDependency `js-yaml`). (3) `String` wrapper receivers (`new String("…")`, unmodified) count as their string (documented filter text). (4) No vitest file: `touches` lists none; the regression guard is `--self-test` plus the runner's own gate, and neither is wired into `pnpm check` (TSL-S7 is a soft KPI recorded at T-P4-EXIT; wiring a check-step would be outside `touches`). (5) `Array.prototype.concat` contributes no curated test (every concat test uses spreadables, species, array-likes, Proxies or unchecked results); one file, `concat/arg-length-near-integer-limit.js`, fails in Node itself and is listed under `errors`.
- Open: none filed. Risk: re-extraction depends on the Node/V8 version (the sandbox must pass the tests); recorded in `fixtures/test262/README.md`.
- Next: T-P4-EXIT records the rate with `node scripts/test262-subset.mjs` (needs `lake build TsLean`; the runner runs it).

### 2026-12-03T03:55Z · wf38-rev-T-P4-06 · review → done
- Verdict: **approved**, `train: solo` (the diff touches `scripts/**`: PROTOCOL §7 exception (a), a §9 step 5 solo exception; full gate run once by the reviewer, merged alone).
- Step 1 (diff): 7 files, all inside `touches` (`git diff --stat main...HEAD`); tracker diff empty (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → nothing). Deliverables met: extraction script with the pin `380d42b73e4b386bdd4364655ca130b03c3ba735` in the script and in `THIRD_PARTY_NOTICES.md` (Instruction 1), committed pairs, notices, runner reporting the rate. Pitfall honoured: `this`-coercion tests are the documented `receiver` filter. Out of scope respected (no full test262, no test262 file vendored). `fixtures/test262/LICENSE` is byte-identical to the pinned checkout's `LICENSE` (`diff` → no output). H-1 resolved 2026-09-26.
- Deviations judged against reproduced evidence: (1) TSL-S7 over tests: accepted, it is the KPI-GATES wording ("% of the curated test262 subset") and the pair rate is printed beside it; note the measure is coarse (reviewer probe: a wrong default `join` separator drops 52 pairs but only 4 tests and still reads 98.04 % PASS), so T-P4-EXIT should record both rates. (2) instrumented execution instead of a parser: accepted (the agreement guard aborts on any linked result that disagrees with test262; probe M28 below). (3) unmodified `String` wrapper as its string: accepted (documented). (4) no vitest file / not wired into `pnpm check`: accepted, the runner's exit code is the TSL-S7 gate T-P4-EXIT runs and `touches` lists no test; a wiring task can be filed later if the owner wants the soft KPI under `pnpm check`. (5) concat contributes no test: verified on the pinned checkout (the compareArray/sameValue concat tests use typed arrays, `arguments`, RegExps, booleans, String objects, spreadables). (6) stdout extraction: accepted (T-TRK-08 tripwire).
- Step 2 (acceptance, independent): own sparse clone `node scripts/test262-subset.mjs --fetch <reviewer scratch>/test262` → HEAD 380d42b7; `--extract --check --source <it>` → exit 0 "pairs.json is current"; two extractions → `cmp` identical to each other and to the committed `fixtures/test262/pairs.json`; `node scripts/test262-subset.mjs` → exit 0, `curated tests: 254/255 pass (99.61 %); pairs: 742/774 pass (95.87 %)`, `TSL-S7 (tests): 99.61 %; target >= 98 %: PASS`, 32 failures listed each with its reason (all `Array/prototype/join/number-elements.js`, `ModelError.unsafeNumber`); `--self-test` → 44/44.
- Step 3 (reviewer mutations, independent of the implementer's list; each applied alone to `scripts/test262-subset.mjs`, then restored): killed: Array `slice` result not traced (self-test + `--extract --check` stale); several calls per assertion accepted (self-test + stale); harness calls recorded (self-test); signed-zero filter removed (self-test); engine-agreement guard removed (self-test); legacy literal test removed (`--extract --check` aborts); TSL-S7 target lowered to 0.97 (reviewer `broken.json` with 5 extra wrong expectations: 97.65 % FAIL → PASS); compare always ok (same file: FAIL → PASS); Lean driver mutations, each detected as listed pair failures: Array `includes` with strict equality (NaN pair fails), `substring` driven by `slice` (3 tests), `isSafeInteger` by `isInteger`, `trim` identity (79.61 % FAIL), `padStart` filler ignored, `split` limit ignored (97.25 % FAIL), wrong default `join` separator (52 pairs). Equivalent/unreachable at the pin (no change in `--self-test` or `--extract --check`): non-RangeError throws linked (equivalent: the later `thrown` filter drops them), element `length` completeness relaxed (equivalent: the read value equals the asserted value equals the raw length), String Proxy receiver accepted (equivalent: `String.prototype.valueOf.call(proxy)` throws → receiver), `at` on string arrays removed (no string `at` pair at the pin). Survivors with no killing test (defensive guards, unreachable at the pin, failure mode is a lost pair or a visible failure, never a wrong pass): `assert.throws` window reset, legacy read key equality, join lone-surrogate separator filter (labelled `coercion`; better `not-modeled`), receiver 4096-unit size filter. Latent nit: an explicit `undefined` Array `slice` start would print `malformed` (visible failure; no such call at the pin). 23 mutations: 15 killed, 4 equivalent, 4 survivors (recorded, non-blocking).
- Step 4 (cheap gates, branch): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning, expected on a branch); `npx vitest run tests/test-tree-purity.test.ts` → 32 passed. No regenerated artifact listed (R4: nothing to regenerate); no package touched; no check-step 71-77 input changed.
- Step 5: rebased onto main 0d6d5fb2 (clean); tree 9dc093fc525eb701f1de8384bb2918b30efcddab. Full gate once, detached: `pnpm check` → exit 0, "run-check: all steps passed"; vitest 14566 tests, 3 failed = the 3 known `evaluate-decision.differential` (ratchet: 0 unexpected). Cheap gates re-run on the rebased tree: front hygiene ok, check-plan exit 0 (637 tasks), `--self-test` 44/44, runner 99.61 % PASS. Load during the run ≈ 11-14.
- Baseline-only: yes.
- Full gate: solo, `pnpm check` exit 0 (baseline-only) → ticks the "`pnpm check` exits 0" acceptance line.
