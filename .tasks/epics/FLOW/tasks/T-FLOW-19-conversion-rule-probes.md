---
id: T-FLOW-19
title: "Fix the stale timing comment in vitest.config.ts and add end-to-end probes for the result, thrown, slot and element conversion rules"
phase: FLOW
lane: translate
status: done
owner: impl-T-FLOW-19
claimed_at: 2026-10-05T09:58Z
size: S
priority: normal
depends_on: [T-FLOW-07]
human_gate: null
touches:
  - "vitest.config.ts"
  - "packages/translate/test/flow-conversions.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.5]
fulfils: []
relates: [T-FLOW-07, T-FLOW-05]
---

# T-FLOW-19 — Stale timing comment and end-to-end probes for four conversion rules

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-07 review. T-FLOW-07 is `done`.

## Goal
`vitest.config.ts` no longer names the deleted `widening-flows.test.ts`, and the `result`, `thrown`, `slot` and `element` conversion rules each have an end-to-end probe (real TypeScript through the front end and `emitExpr`, asserting the emitted Lean) like the `place`, `declared` and `parameter` rules already have in `flow-conversions.test.ts`.

## Why
- **Stale comment.** The timeout table's `unit` entry (`vitest.config.ts:134`) records `widening-flows.test.ts` timing history, but T-FLOW-07 deleted that file; a reader is sent to a file that does not exist.
- **Probe gap.** T-FLOW-07's rule-skip mutations for result, slot, thrown and element were killed only by guard tests after two late additions; the real-compiler probes cover place/declared/parameter. A rule-skip in `emitExpr` for these four is killed today by indirect tests, not by a probe naming the rule.

## Findings addressed
- C01.5: the replaced black-box guard's coverage, made explicit per rule.

## Decision
- D-02, D-10 (the conversion point and its flow roles). No new decision.

## Read first
- `packages/translate/test/flow-conversions.test.ts` (the real-compiler probe shape), `conversion-point-guard.test.ts`, `translate/src/convert.ts`, the T-FLOW-07 handoff.
- `vitest.config.ts` lines 129-142.

## Deliverables
- `vitest.config.ts`: reword the `unit` timing note without the deleted file (keep the measured numbers only if attributed to a file that exists, else drop them). Comment only; the timeouts do not change. Check tracker V8 on this file in the claim commit.
- `packages/translate/test/flow-conversions.test.ts`: one probe per rule, each asserting the emitted Lean has the conversion: a returned widening value (`result`), a thrown widening value (`thrown`), a record or call slot (`slot`), and an array/tuple element (`element`).
- Mutation proof in the handoff: skip each of the four rules in `emitExpr`/`convert.ts`; each fails its probe specifically.

## Acceptance criteria
- [ ] `pnpm vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/conversion-point-guard.test.ts` passes; the four rule-skip mutations fail the new probes
- [ ] `rg -n 'widening-flows' vitest.config.ts` → no match
- [ ] `pnpm check` exits 0 (the diff touches vitest.config.ts; three known failures only)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- Any change to the timeout values or to `convert.ts` behaviour.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T12:50Z · impl-T-FLOW-19 · claimed → review
- Did: `vitest.config.ts`: the `unit` timing note no longer names the deleted `widening-flows.test.ts` (numbers dropped, comment only; wording avoids the child-process word rule (d) scans for). New fixture `packages/translate/test/fixtures/flow-rule-probes/{input.ts,tsconfig.json}` and a new `describe` in `packages/translate/test/flow-conversions.test.ts` (5 tests): result (return + lambda body), thrown (record, non-null unwrap, and a re-targeted-thrown-type probe), slot (conditional-spread field into an optional slot), element (array item and array spread into an optional-element array). Each extracts through the real front end, asserts the emitted Lean text at the site, and `#guard`s the value against a fresh Node run in the real Lean compiler.
- Acceptance: `pnpm vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/conversion-point-guard.test.ts` exit 0 (18 passed); `rg -n 'widening-flows' vitest.config.ts` exit 1 (no match); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `pnpm check` exit 0 ("all steps passed"; ratchet 7671 tests, 0 unexpected, 3 known failures = the evaluate-decision differential). A first full run failed rule (d) of tests/vitest-projects.test.ts because my new comment contained the word "spawn"; reworded, rerun green. `--check-trackers` on main after merge: reviewer.
- Tree: 7193073da3188a43891ad55fb5a08dea93d72733 (code commit 005f05ed; base c5a3f922, the claim commit)
- Baseline-only: no
- Probes: skip-rule-in-`emitExpr` (`if (site.rule === "<r>") return emitted` after the site lookup). result: killed (its probe fails at the emitted-text assertion; the other new probes fail too because all share one Lean module that no longer compiles). element: killed likewise (its probe fails first at the text assertion). slot: killed, only the slot probe fails. thrown: killed only by the re-targeted-thrown probe; the real-extraction thrown probes pass under this mutation. The four original tests of the file pass under every one of the four mutations (they never killed these rules). Survivors: none.
- Regenerated artifacts: unchanged (no generator input touched)
- Flakes: none (test-tree-purity passed in the full check)
- Evidence: commits a7e79139, 005f05ed on tsl/T-FLOW-19-conversion-rule-probes
- Deviations: (1) The `thrown` rule is the identity in every program the front end extracts: a function's thrown type is the union of its thrown value types and two distinct types are refused (TSL-E240; checked with a function throwing a `Rule` and a `NotedRule`, and with a lambda). So a skipped `thrown` conversion is an equivalent mutant on real TypeScript. The probe therefore (a) runs real throws of a record and of `nr!` end to end, and (b) re-targets `throws` of the extracted `thrownRule` TSIR function to `Rule` and asserts the emitted `throwJs (let x := nr; ({ ... } : Record_Rule))` compiles and agrees in Lean; this is TSIR edited after extraction, not pure real-compiler input. Accepted; no task. (2) Likewise `slot` is non-identity only for an optional slot filled by a conditional-spread field (an object literal's own record type makes its field slots identity; a declared record's slots are converted by the record rebuild, which is the `result`/`declared` rule's). The slot probe uses that form. A tuple element (`[nr, n]` as `[Rule, number]`) is refused TSL-E115 in v0, so the element probe uses an optional-element array item and spread. (3) The task listed "a record or call slot"; a call argument is the `parameter` rule, already probed.
- Open: none needing a task. Observation: the new probes share one Lean module per test so a rule-skip also fails neighbouring probes; each probe still asserts its own emitted text first.
- Next: reviewer re-runs `pnpm check` after rebase (touches vitest.config.ts) and `node scripts/check-plan.mjs --check-trackers` on main.

### 2026-10-05T13:00Z · reviewer · review → done (approved)
- Did: re-ran every acceptance command; independent emitExpr rule-skip mutations over result, thrown, slot, element, place, declared, self, parameter, castTo, and a convert.ts `spreadReadAt` mutation; attacked the `thrown` equivalence claim with 20 throwaway programs.
- Acceptance: flow-conversions + conversion-point-guard vitest exit 0 (18 passed); `rg widening-flows vitest.config.ts` exit 1 (no match); tests/vitest-projects.test.ts exit 0 (rule (d)); typecheck:packages, check-front-hygiene, check-plan exit 0; `pnpm check` on the rebased tree: see merge commit note.
- Mutations (skip rule in emitExpr): result killed by its probe (plus neighbours via the shared Lean module); element killed likewise; slot killed only by the slot probe; thrown killed only by the re-targeted thrown probe; place, parameter killed by the T-FLOW-05 probe; declared, self killed widely. Survivors: castTo (checkOnly rule, outside this task, survives both files); `spreadReadAt` in convert.ts (second slot-rule emitter) survives both files, killed only by 4 translator unit tests.
- Thrown claim: unionThrows, wider callee, alias vs underlying, lambda plus direct throw, two literal throws all refused TSL-E240; rethrow of a caught value TSL-E101; async/Promise TSL-E123; Error/class throws TSL-E205. Generic, cast, annotated, conditional, `satisfies` throws extract with throws equal to the thrown value's type (identity). So thrown is an equivalent mutant on real TS today; the TSIR-retargeted probe is an accepted, justified substitute.
- Gaps to file: (1) when T-P2-06 lands throw sums, add a real-TS thrown-conversion probe and drop the retarget; (2) an end-to-end probe for `spreadReadAt` (multi-source spread merge, slot rule) if reachable on real TS (two attempts were refused TSL-E305 or took the record-rebuild path); (3) a probe killing a castTo rule-skip in the flow-conversions tests, if none exists elsewhere.
