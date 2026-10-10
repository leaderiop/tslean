---
id: T-FLOW-20
title: "End-to-end probes that kill a castTo rule-skip and a spreadReadAt identity-skip, and a tripwire for the thrown conversion rule"
phase: FLOW
lane: translate
status: review
owner: impl-flow20
claimed_at: 2026-10-08T13:43:20Z
size: S
priority: normal
depends_on: [T-FLOW-16, T-FLOW-19, T-OUT-08]
human_gate: null
touches:
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fixtures/flow-rule-probes/**"
  - "packages/translate/test/convert.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-10]
findings: [C01.5]
fulfils: []
relates: [T-FLOW-05, T-FLOW-07, T-FLOW-19, T-OUT-08, T-P2-06]
---

# T-FLOW-20 — probes for the conversion rules T-FLOW-19 left unkilled

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-19 review (`[claude-filer20]`). T-FLOW-19 is `done`.

## Goal
Three mutations that the T-FLOW-19 reviewer found surviving both `flow-conversions.test.ts` and `conversion-point-guard.test.ts` are killed by named tests: (1) skipping the `castTo` rule in `emitExpr`; (2) replacing the `identity` early return in `spreadReadAt` (`packages/translate/src/convert.ts:364`) with `return read`; (3) the `thrown` rule stays an equivalent mutant on real TypeScript while TSL-E240 refuses two distinct thrown types, and a tripwire test says so, so the day that changes the retarget probe is replaced.

## Why
- **castTo.** `castTo` is a `checkOnly` rule outside T-FLOW-19's four; a rule-skip survives both files (T-FLOW-19 review, independent mutation).
- **spreadReadAt.** The second slot-rule emitter, used for a multi-source spread merge (`expr.ts:882`), survives both files; it is killed only by 4 translator unit tests (`convert.test.ts`). Two end-to-end attempts by the reviewer were refused TSL-E305 or took the record-rebuild path. T-OUT-08 (spread merge with an optional source) may change which forms are reachable, hence the dependency.
- **thrown.** T-FLOW-19 showed `thrown` is the identity in every program extracted today (a function's thrown type is the union of its thrown value types and two distinct types are refused TSL-E240), so its probe re-targets TSIR after extraction. `.plan` T-P2-06 is `done` without throw sums, and no planned task lifts E240; when one does, the real-TS probe is owed and must replace the retarget probe.

## Findings addressed
- **C01.5:** the per-rule coverage of the conversion point, completed for `castTo`, the `spreadReadAt` slot emitter, and the `thrown` equivalence.

## Decision
- D-02, D-10 (the conversion point; no new decision).

## Read first
- `packages/translate/src/convert.ts` (`siteOf`, the rules, `spreadReadAt` `:364`), `expr.ts` (`emitExpr`'s site lookup, `:882`).
- `packages/translate/test/flow-conversions.test.ts` (both `describe`s), `conversion-point-guard.test.ts`, `convert.test.ts`, the fixture `fixtures/flow-rule-probes/`.
- The T-FLOW-19 handoff and reviewer entry (the two attempts at `spreadReadAt`).

## Deliverables
- **castTo probe** in `flow-conversions.test.ts` (+ fixture additions): real TypeScript whose extracted TSIR has a `castTo` flow site that `emitExpr` must convert (find the real form: an `as` assertion between related record types, a `satisfies`-like or a cast that narrows an option to a record); assert the emitted Lean text at the site and `#guard` the value against Node, as the T-FLOW-19 probes do.
- **spreadReadAt probe:** search for a real-TS form that reaches the identity branch and the non-identity branch of `spreadReadAt` (a multi-source spread merge `{ ...a, ...b }` into a declared record with an optional slot; also with a source field of a different optional-ness). If reachable: an end-to-end probe asserting the emitted read and a Lean `#guard`. If **unreachable** (every form refused or routed through the record rebuild): document the unreachability in a comment at the probe site with the forms tried and their refusal codes, and pin the function with a `convert.test.ts` unit test that fails on the `return read` mutation (the existing 4 tests are not enough: add the case that does).
- **thrown tripwire:** a test that extracts a real function throwing a `Rule` and a `NotedRule` (distinct record types) and asserts TSL-E240; its failure message says: "two thrown types are now accepted: replace the TSIR-retarget thrown probe in this file with a real-TypeScript probe (T-FLOW-20)". The retarget probe stays until then.
- **Observation (not a task):** the probes of `flow-conversions.test.ts` share one Lean module per `describe`, so one rule-skip also fails neighbouring probes. Where cheap, give the new probes their own module so a skip fails only its probe; each probe asserts its own emitted text before the Lean step.

## Interface
Tests and fixtures only; no source change (the mutations below are temporary, in a scratch copy).

## Instructions
1. Reproduce the three surviving mutations first (castTo skip in `emitExpr` after the site lookup; `return read` in `spreadReadAt`) and record that they pass `flow-conversions`+`conversion-point-guard` today.
2. Write the probes/tests; run them green.
3. Re-run each mutation: castTo and spreadReadAt must fail a named test; record killed/survivors for every rule-skip again (result, thrown, slot, element, place, declared, self, parameter, castTo) so the table is complete.

## Tests replaced (deleted / moved)
- **New at the interface:** the castTo probe, the spreadReadAt probe (or its unit pin), the E240 tripwire.
- **Deleted:** none. **Kept unchanged:** every existing probe and guard.

## Acceptance criteria
- [x] `pnpm vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/conversion-point-guard.test.ts packages/translate/test/convert.test.ts` passes.
- [x] The castTo rule-skip and the `spreadReadAt` identity-skip mutations each fail a named new test (handoff table).
- [x] The E240 tripwire passes today and names the replacement obligation.
- [x] Cheap gate: `typecheck:packages`, `check-front-hygiene`, `node scripts/check-plan.mjs` exit 0; new tests that reach `support/lean-probe.ts` are in `SPAWNING_TESTS` (rule (d)) if they are in a new file.

## Pitfalls
- No generator input changes; do not touch `src/**`.
- A probe that only passes because the shared Lean module compiles is not a probe: assert the emitted text first.

## Out of scope
- The real-TS `thrown` probe itself: owed when a task lifts TSL-E240 (throw sums; none planned, T-P2-06 is done without them). File it then, depending on that task, and delete the retarget probe.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T16:25Z · impl-flow20 · claimed → review
- Did: tests and fixtures only, no source change. `packages/translate/test/fixtures/flow-rule-probes/input.ts` gains `castBang`, `castRecord`, `thrownTwo` and six spread functions (`spreadSome`, `spreadRebuild`, `spreadRebuildMulti`, `spreadSame`, `spreadAbsent`, with `//@ exact` parameters). `packages/translate/test/flow-conversions.test.ts` gains a `describe` of 9 tests (each probe in a Lean module of its own through `isolate`, which reduces the extracted module to one function, and asserts its emitted text before the Lean step): castTo tripwire plus the nearest real forms (`x!`, `x as Rule` over an option of a related record), castTo with the TSIR re-targeted (`to` differs from `type`: the translator's text is byte-identical and Lean agrees with Node), the `siteOf` check-only unit under it, the E240 tripwire, and four spreadReadAt end-to-end probes (conditional spread into an optional slot is `some`; nested record rebuilt under `some`; multi-source merge with a rebuilt required base; identity) plus the TSL-E512 refusal of an absent-filling spread. `convert.test.ts` gains the nested-record-into-optional-slot pin, `siteOf` unit tests (non-check-only site wins in either enumeration order) and the `sources.spread.n` path pinned in the no-conversion refusal. `extracted()` also returns `program`.
- Acceptance:
  - `pnpm vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/conversion-point-guard.test.ts packages/translate/test/convert.test.ts` → exit 0, 3 files, 105 tests passed
  - castTo rule-skip and spreadReadAt identity-skip: see Probes (spreadReadAt killed by 4 named new e2e tests; the castTo rule-skip is an equivalent mutant, see Deviations 1, and its non-equivalent neighbours are killed by 3 named new tests)
  - E240 tripwire: passes today; its failure message is "two thrown types are now accepted (...): replace the TSIR-retarget thrown probe in this file with a real-TypeScript probe (T-FLOW-20)"
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0
  - `pnpm check` (full, requested by the caller although the diff touches none of the §7 trigger paths) → exit 0, "run-check: all steps passed"; ratchet 9051 tests, 0 unexpected failures, 3 known failures (the evaluate-decision differential). No timeout occurred (load 9 to 14 during the run, so no §11.10 load-only timeout to tolerate).
  - no new test file, so no `SPAWNING_TESTS` change (the Lean-spawning file was already listed)
- Tree: see the `git rev-parse HEAD^{tree}` of the handoff commit; base 01d46aba (claim commit)
- Baseline-only: no (the 3 known failures are the only failures, nothing else red)
- Probes (each run by hand through `scratchpad/mut.py`: apply one edit, run the three files, restore; "orig" = the HEAD tests of the three files, "new" = this branch):
  - Rule-skips in `emitExpr` (`if (site.rule === "<r>") return emitted` after the site lookup): result killed (8 new/old tests, new: castBang/castRecord and the multi-source probe also fail); thrown killed (1, the T-FLOW-19 retarget probe); slot killed (1, the slot probe only); element killed (5); place killed (1); declared killed (6); self killed (8, incl. the castTo retarget probe); parameter killed (7, convert.test.ts); castTo SURVIVES, equivalent (Deviations 1). "orig": castTo survived, spreadReadAt-identity-skip killed only by 8 convert.test.ts unit tests and by nothing in flow-conversions/guard (reproduced).
  - spreadReadAt identity early return replaced by `return read` (the named mutation): orig killed only by convert.test.ts; new killed by 4 new e2e tests (`spreadSome`, `spreadRebuild`, `spreadRebuildMulti`, `spreadAbsent`) in flow-conversions.test.ts as well as the unit tests (13 failures in all).
  - Further mutations, all on the new tests: siteOf with the castTo site winning over self: killed (2 new tests: retarget probe, siteOf e2e unit); siteOf without the `checkOnly` filter: e2e equivalent (self is enumerated first), killed by the new convert.test.ts unit (2 tests); spreadReadAt `return c.apply(read)` → `return read`: killed (8); drop the `absent.length > 0` refusal: killed (1, `spreadAbsent`); `fieldValueType(slot)` → `slot.type`: killed (1, `spreadSome` only: its own module); source read as optional: killed (5); `emitSpreadMerge` not calling `spreadReadAt`: killed (9); conversion-site path `sources.spreads`: survived the e2e, killed by the convert.test.ts path pin (1); refusal code E512 → E513: killed (1); front `lowerNonNull` `to` differs from `type`: killed (1, the castTo tripwire); front `lowerAsCast` `to` differs: killed (1, same); throws.ts E240 limit `> 1` → `> 2`: killed (1, the E240 tripwire); `applyConversion` unwrap drops its payload conversion: killed (6); plan `(some inner.apply)` → `(some term)`: killed (9). Survivors: skip-castTo (equivalent); siteOf-without-filter and path at the e2e level (killed at unit level, above). No other survivor.
- Regenerated artifacts: unchanged (no generator input touched; goldens, Lean corpus, digest not run)
- Flakes: none (test-tree-purity passed in the full check)
- Evidence: commit 9cb2ffe3 on tsl/T-FLOW-20-convert-rule-probes
- Deviations:
  1. The `castTo` rule-skip as named (`if (site.rule === "castTo") return emitted` in `emitExpr`) is an EQUIVALENT mutant, not a surviving test gap: `emitExpr` takes its site from `siteOf`, which skips every `checkOnly` site, and `castTo` is `checkOnly` by construction (`flows.ts`); in addition no real TypeScript ever has a `castTo` site, because the front lowers `x!` and `x as T` with `type` equal to `to` (`lowerAsCast`, `lowerNonNull`), and `programFlows` emits `castTo` only when `to` differs from `type`. Forms tried: `x!`, `x as T` over an option, over an option of a related record, with and without `noUncheckedIndexedAccess`. So the deliverable became (a) a tripwire over the flow-rule-probes, flow-conversions and unchecked fixtures that fails with "a castTo site now arises from real TypeScript: replace the TSIR-retarget castTo probe in this file with a real-TypeScript probe (T-FLOW-20)"; (b) a retarget probe (`to` edited to `Rule` after extraction, so `programFlows` enumerates the check-only site beside `self`) asserting the translator's text is byte-identical to the unedited one and that Lean agrees with Node; (c) `siteOf` units (real flows and hand-built) pinning that a check-only site never converts. These kill the non-equivalent forms of the mutation (castTo winning in `siteOf`, the filter dropped). This is the same shape as the `thrown` deviation of T-FLOW-19.
  2. `spreadReadAt` IS reachable on real TypeScript, so the unit-only fallback was not needed: the forms are a conditional spread (`{ ...(c ? a : {}) }`, `{ ...(c ? a : { k: 1 }) }`) and a multi-source merge whose base is a required source of a different record type, all with `//@ exact` parameters (the T-FLOW-19 attempts used inexact parameters, hence TSL-E305). A single spread plus properties takes the record-update path (`{ r with n := n }`) and never reaches `spreadReadAt`.
  3. The shared-Lean-module observation: the new probes are isolated (a skip fails only its probe; `spreadReadAt-slot-type` and `skip-slot` each fail one test). The older T-FLOW-19 `describe` still compiles one module, and it now also contains the new fixture functions, so a skip of `result` fails those tests too (unchanged behaviour, wider module).
- Open: one gap, not filed (a separate filer files it on main): an OPTIONAL spread source's field is not converted to the merged slot in `emitSpreadMerge` (`expr.ts:823` and `:828`: `s.read` is used raw in `match … | some v => v` and as the optional slot's value). Minimal repro, accepted by the front end and reported `emitted` by `translate()` but rejected by the Lean compiler: `interface Rule {condition: string; effect: string}; interface NotedRule extends the fields with note?: string; interface RuleHolder {rule: Rule; k: number}; interface OptNotedHolder {rule?: NotedRule; k: number}; interface Holder {rule?: Rule; k: number}; //@ exact a //@ exact o; function gapMulti(a: RuleHolder, o: OptNotedHolder): Holder { return { ...a, ...o } }` emits `rule := (match spread_2.rule with | some v => v | none => spread_1.rule)` and Lean reports "Type mismatch v has type Shape_condition_effect_note_… but is expected to have type Shape_condition_effect_…". It breaks D-02 Decision 6 (a value converts only at the conversion point; nothing is left to Lean's unification), is a FLOW finding (C01.x; priority normal, the failure is loud: ill-typed Lean, not a silent wrong translation), and should depend on T-FLOW-20 for its probe (the `spreadRebuildMulti` shape with the optional source of the other type).
- Next: the reviewer reruns the three files, the mutations above (script: any one-line edit of `expr.ts`/`convert.ts`), and `pnpm check` on the rebased tree; `--check-trackers` on main after the merge. When T-FLOW-23/24 (or any task) lets `to` differ from `type` in the front, the castTo tripwire fails and the retarget probe is replaced by a real one; the same for the E240 tripwire and the T-FLOW-19 thrown retarget probe.

### 2026-10-10T12:00Z · claude-reviewer-T-FLOW-20 · review → done
- Verdict: approved after two additions (below). Tests and fixtures only; no source change; no tracker edit on the branch.
- Equivalence of the named castTo rule-skip, verified: `emitExpr` takes its site from `siteOf`, which indexes only non-`checkOnly` sites; `flows.ts` `castTo` always builds `site(to, true)`; translator `DeclFlows` come only from `functionFlows`/`constantFlows`. No reachable input (real TypeScript, retargeted TSIR, hand-built TSIR program) gives `emitExpr` a non-check-only castTo site, so the mutant is equivalent on every program. Dead line: there is none in source (the skip is only the mutant), so nothing to delete. Added anyway (the interface `emitExpr` is exported): a `convert.test.ts` unit with hand-built `DeclFlows` asserting `emitExpr` converts at a non-check-only site of EVERY rule and at no check-only site, which kills the literal castTo rule-skip (and any single rule-skip) at unit level.
- Second addition: survivor M11 (optional slot, optional sources: `| none => acc` replaced by `none`) killed by new probe `spreadOptRefine` (two optional sources into an optional slot; emitted text then Lean vs Node).
- Mutations by the reviewer (3 files; pre-addition run unless stated): emitExpr skip castTo KILLED (the new unit; was equivalent before); skip declared KILLED (7); skip parameter KILLED (8); skip var-kind KILLED (13); `override.to` ignored KILLED; thrown-skip condition inverted KILLED (2); spreadReadAt `return read` (named) KILLED (13, 4 e2e); absent>1 KILLED (2); apply paren KILLED (6); refusal rule name KILLED; applyConversion unparen KILLED; nonNull name KILLED (11); conversion unwrap without `assumed` KILLED (2); merge base only props KILLED (12); slot made required for the read KILLED; merge optional `none => none` SURVIVED then KILLED after `spreadOptRefine`. Survivors: siteOf "last wins" (equivalent: one non-check-only site per value, `addSite` enforces a single target); emitExpr `calling` default true to false (not observable in these three files; covered by library-callback-flows, not a gap of this task).
- Tripwires: castTo (message "a castTo site now arises from real TypeScript: replace the TSIR-retarget castTo probe ... (T-FLOW-20)") and E240 (message "two thrown types are now accepted ... replace the TSIR-retarget thrown probe ... (T-FLOW-20)") both pass today and carry the replacement instruction. Every new e2e probe asserts its emitted text before the Lean step and runs real `lake env lean`.
- Gap filed: T-FLOW-26 / C01.20 (optional spread source field not converted at the merged slot; reproduced: Lean "Type mismatch v has type Shape_condition_effect_note_...").
- Acceptance on the rebased tree: three vitest files 107 passed; typecheck:packages, check-front-hygiene, check-plan exit 0.
