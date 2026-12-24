---
id: T-TRK-55
title: "One owner decides 'no tsl-value/0 codec': the oracle, the thrown-value encoder and record fields agree"
phase: TRK
lane: translate
status: in-progress
owner: wf145-impl-T-TRK-55
claimed_at: 2026-12-24T17:40:13Z
size: M
priority: critical-path
depends_on: [T-P6-129]
human_gate: null
touches:
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/regex-term.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-04]
findings: [C04.2]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-55 — One owner decides 'no tsl-value/0 codec': the oracle, the thrown-value encoder and record fields agree

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by the orchestrator, from the architecture review of 2026-12-23 and the owner-delegated agent panel (wf_0b6026d1-bd4); T-TRK-EXIT §6(a). It is filed in TRK because VAL's epic exit is `done` (V3). Priority critical-path: a disagreement between the oracle and the throw path is a spurious or missed DRT divergence. T-TRK-EXIT depends on it. The panel record is `.tasks/reports/AR2-filing-plan.md`.

## Goal
Whether a TSIR type has no `tsl-value/0` codec because it holds `unknown`, a `RegExp`, a `Date` or an Effect value is decided in one place, with one list of reasons. The oracle, the thrown-value encoder and record-field codecs call it before `codec.form`, so they give the same verdict and the same reason for the same type.

## Why
C04.2 (FINDINGS.md:171): "Is type T encodable, and how?" had three owners that disagreed; D-04 decision 4 made `ValueCodec.form` "the only place that decides whether a TSIR type has a `tsl-value/0` form … and the reason when it has none". On `main` `3adfc98b2` the translator takes the no-codec decision again, outside `codec.form`, at three sites with different coverage:

| Site | Checks | Missing |
|---|---|---|
| `translate/src/oracle.ts:170-173` (`codecOf`), plus `:205` (`channelCodec`, Effect data) | unknown, RegExp, Date, Effect | none |
| `translate/src/codec.ts:263-270` (record fields) | unknown, RegExp, Effect, Date | none, but in another order, so a record with two such fields names a different first reason |
| `translate/src/stmt.ts:650` (`thrownValue`) | RegExp only, then `ctx.program.facts.codec.form` | unknown, Date, Effect |

The reason constants live in four files: `EFFECT_NO_CODEC` (`types.ts:160`), `UNKNOWN_NO_CODEC` (`oracle.ts:164`), `DATE_NO_CODEC` (`codec.ts:442`), `REGEXP_NO_CODEC` (`regex-term.ts:63`). A thrown `Date` or `unknown` value under the opaque carrier reaches `codec.form` without the precheck; whether it is then refused with the same reason as on the oracle path is not tested.

## Findings addressed
- C04.2: closed again, for the translator's carrier prechecks.

## Decision
- D-04 decision 4 (one owner of encodability) and decision 5 (Lean codecs rendered from forms; TSL-E509 is "no form"). This task restores D-04 as written; it does not move the carrier checks into `@ts-lean/tsir` `ValueCodec.form`, whose consumers include DRT and SMT (that would be a D-04 change).

## Read first
- `.tasks/decisions/D-04-tsl-value-codec.md` §Decision 4-5 and §Verification.
- `packages/translate/src/oracle.ts:160-215`, `codec.ts:255-275` and `:440-465`, `stmt.ts:630-660`, `types.ts:135-162`, `regex-term.ts:60-85`.
- `packages/tsir/src/value.ts:375-400` (`ValueCodec`).

## Deliverables
- `packages/translate/src/codec.ts`: one function, for example `noCodecReason(type: TsirType): string | undefined`, that checks unknown, RegExp, Date and Effect in one fixed order and returns the one reason constant; the four constants are exported from this module (re-exported from their old modules only if a test needs the old import path).
- `oracle.ts` (`codecOf`), `codec.ts` (record fields) and `stmt.ts` (`thrownValue`) call it before `codec.form`. `channelCodec`'s Effect-data refusal (`oracle.ts:205`, `EFFECT_DATA_NO_CODEC`) stays: it is a channel rule, not a no-codec reason.
- `packages/translate/test/no-codec-agreement.test.ts`: a probe table over {`RegExp`, `Date`, Effect value, Effect `Option`/`Result`, `unknown`} × {parameter, result, thrown value, record field} asserts the same verdict and reason on the oracle path and the throw path, through the translator's interface.

## Interface
```ts
// packages/translate/src/codec.ts
/** Why a TSIR type has no tsl-value/0 codec because it holds a carrier the wire cannot encode; undefined otherwise.
 * Called before `codec.form` by the oracle, the thrown-value encoder and record-field codecs. */
export function noCodecReason(type: TsirType): string | undefined
```

## Instructions
1. Write the probe table first and record, on `main`, every cell where the oracle path and the throw path disagree today (the handoff lists each, with its before and after).
2. Add the owner, then switch the three sites to it one at a time.
3. A cell whose refusal text changes is justified per PROTOCOL §8 R3; a cell whose verdict changes (refused vs encoded) stops the task under §10 unless the probe shows the old verdict was the disagreement this task removes.

## Tests replaced (deleted / moved)
- **New at the interface:** `no-codec-agreement.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `packages/translate/test/oracle.test.ts`, `codec-block.test.ts`, the regex, `Date`, `unknown` and Effect oracle suites; `packages/tsir/test/value*.test.ts`.

## Acceptance criteria
- [ ] `rg -n 'mentions(RegExp|Date|Effect|Unknown)\(' packages/translate/src` → only inside `noCodecReason` and the definitions of the four predicates (`codec.ts`, `regex-term.ts`, `types.ts`), plus the `channelCodec` Effect-data rule at `oracle.ts`
- [ ] Every pre-existing disagreement found by the probe table is listed in the handoff, with its resolution
- [ ] `npx vitest run packages/translate/test/no-codec-agreement.test.ts packages/translate` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical), or each changed file is justified per PROTOCOL §8 R3; the corpus `Oracle.lean` files are unchanged
- [ ] `node scripts/drt-mutation.mjs --check-fresh` → exit 0 (D-22 M1; if it exits 1, PROTOCOL §8 M2 applies before any regeneration)
- [ ] `pnpm typecheck:packages` → exit 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- The order of the checks decides the reason a record with two such fields reports. Pick one order (the oracle's: unknown, RegExp, Date, Effect) and record each text change in the handoff.
- `drt-mutation --check-fresh` exiting 1 means the corpus text changed: the report must then be listed in `touches` on `main` before the generator runs (D-22 M2), and the hours-long run is scheduled, not skipped.

## Out of scope
- The DRT generator and Node capture's view of encodability (`ValueCodec.form`, `drt/src`): unchanged.
- One oracle protocol shared by Lean and DRT: programme 2, epic ORCL (T-ORCL-02 depends on this task).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
