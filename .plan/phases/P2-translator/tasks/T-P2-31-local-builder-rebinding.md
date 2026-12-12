---
id: T-P2-31
title: "Accept local builders: emit `push`/`unshift`/`pop`/`shift`/`splice`, `Map#set/delete/clear`, `Set#add/delete/clear` on an owned, non-escaping local as a rebinding, narrowing TSL-E313, and re-port the groupByHead theorems"
phase: P2
lane: translate
status: in-progress
owner: wf54-impl-T-P2-31
claimed_at: 2026-12-12T13:07:32Z
size: M
priority: normal
depends_on: [T-P0-47, T-P3-02, T-P2-11k, T-P2-11m]
human_gate: null
touches:
  - "packages/translate/src/**"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/fixtures/local-builder-rebinding/**"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - ".plan/reports/P2-proof-port/T-P2-31.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/ownership-corpus.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/value-sources.test.ts"
  - "fixtures/ownership/negative/E313-local-builder-vanishes.ts"
  - "fixtures/ownership/negative/E300-mutate-after-escape.ts"
  - "fixtures/ownership/positive/r-escape-rebuild.ts"
  - "fixtures/ownership/positive/r-receivermutation-fresh.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-302
---

# T-P2-31 — Thread local builder mutation as a rebinding

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** T-P0-47 (the refusal this task narrows), T-P3-02 (ownership classification of locals), [T-P2-11k](T-P2-11k-proof-port-k.md) (the GroupByHead theorem table and the historical divergence evidence), [T-P2-11m](T-P2-11m-proof-port-m.md) (the same evidence for `field-path-project#groupByHead`)

## Goal

T-P0-47 refuses every declaration that calls a receiver-mutating built-in on anything but a fresh temporary (TSL-E313), because the value semantics has no in-place update. The accumulate-then-return builder (`const groups = new Map(); for (…) groups.set(k, v); return groups`, `const out = []; out.push(x); return out`) is the shape spec 007 §2/§3 admits (owned, non-escaping local moved out at the return). Emit it as a rebinding (`let mut groups := …; groups := JsMap.setM groups k v`, loop state carrying the builder), so the declaration extracts and means what the TypeScript means.

## Deliverables

- the translator threads a receiver-mutating call on an OWNED, NON-ESCAPING local (T-P3-02's classification, wired for this) as `x := f x …` with `mut` loop state and the element-of-a-map case (`existing.push(rest)` where `existing` came from `groups.get`, which aliases the stored array: needs the write-back `groups := groups.set h (existing ++ [rest])`, or stays refused);
- `TSL-E313` narrows accordingly (spec 007 §4a, spec 008 row); every remaining shape stays refused, tests for both directions, a Node-derived `#guard` for `groupByHead [[a,x],[b,y],[a,z]]`;
- all 9 legacy theorems of `proof/Proof/GroupByHead.lean` (table in `.plan/reports/P2-proof-port/T-P2-11k.md`) re-ported over the emitted `group-by-head#groupByHead` in `proof/TsLeanProofs/GroupByHead.lean` once it extracts (counterpart, or obsolete with reason and witness; report `.plan/reports/P2-proof-port/T-P2-31.md`), and `field-path-project#groupByHead` with them (T-P2-28 then continues);
- supersedes the follow-up T-P2-11k filed as `T-P2-23-local-builder-mutation-dropped` (id collision with main's T-P2-23, the JSON re-run; dropped at the T-P2-11k merge, option (a) of that file is this task).

## Acceptance criteria

- [ ] `groupByHead` extracts and its emitted Lean returns the grouped map (`#guard` against the Node value); a local builder that escapes or is aliased stays TSL-E313
- [ ] every legacy theorem of `proof/Proof/GroupByHead.lean` is listed in `.plan/reports/P2-proof-port/T-P2-31.md` (counterpart or obsolete with witness)
- [ ] `pnpm check`, `lake build TsLeanCorpus TsLeanProofs`, `check-lean-axioms` (three libraries) exit 0
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- Never special-case `group-by-head`; the same drop happens for every receiver-mutating call on a local.
- `existing.push(rest)` mutates an array stored in the map: the update must reach the map.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/test/**` → `packages/translate/test/local-builder-rebinding.test.ts`, `packages/translate/test/fixtures/local-builder-rebinding/**`, `packages/translate/test/expr.test.ts`, `packages/translate/test/stmt.test.ts`, `packages/translate/test/loops.test.ts`
