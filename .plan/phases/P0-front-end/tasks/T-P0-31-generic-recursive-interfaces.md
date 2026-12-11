---
id: T-P0-31
title: "Generic recursive interfaces (Role<TName>) map by named instantiation instead of refusing"
phase: P0
lane: front
status: in-progress
owner: wf43-impl-T-P0-31
claimed_at: 2026-12-11T13:19:27Z
size: M
priority: normal
depends_on: [T-P0-29]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/fixtures/generic-recursive-interfaces/**"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/fixtures/recursive/input.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/fixtures/types-detached/input.ts"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/mono.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P0-31 — Generic recursive interfaces

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-29](T-P0-29-recursive-named-types.md) (finding)

## Goal

`apps/iterative-role-names.ts` declares `export interface Role<TName extends string = string> { name: TName; permissions: ReadonlyArray<Permission>; inherits: ReadonlyArray<Role> }`. The interface is generic (TSL-E122 at the declaration) and recursive: `inherits` is `ReadonlyArray<Role<string>>`. Its three functions (`flattenPermissions`, `flattenAll`, `roleNames`) are refused with TSL-E118. T-P0-29 keeps that refusal but reports it at the first re-entry (`recursive type Role<string> has no non-generic declaration to refer to`) instead of at the depth bound.

## Why

A generic interface is not one record: every instantiation is a different record, so `collectTypeDecls` neither registers nor emits it (registering the name would make `Role<"admin">` resolve to the default-constraint shape, T-P0-28). A recursive generic instantiation therefore has no declaration to refer to. The fix is to make the INSTANTIATION the declaration: register one named declaration per resolved instantiation (`Role<string>` → `t:file#Role<string>`; the id is deterministic), map its body with that id pre-registered so the recursive `Role<string>` field is a `ref`, and let function instances (T-P0-19) refer to it.

## Deliverables

- front: instantiation-keyed declarations for generic interfaces, ids and names deterministic, recursion by `ref`; the mono planner's argument mapping (`mapArg`) shares the table; tests: self-recursive generic instantiated at two distinct arguments (two declarations, no cross-talk), and a generic whose instantiation set does not close (polymorphic recursion: `Wrapper<Wrapper<T>>`) still refused with a registered code.
- the three `iterative-role-names` functions extracted, emitted, `lake build`-green.
- regenerated goldens/corpus; census before/after.

## Acceptance criteria

- [ ] `apps/iterative-role-names.ts#flattenPermissions`, `#flattenAll`, `#roleNames` absent from `refused`
- [ ] `packages/front/test/recursive-types.test.ts`'s `wrapped` case is either extracted or refused with a code that names polymorphic recursion, and the test is updated with the reason
- [ ] `~/.elan/bin/lake build TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- Never widen the unification walk (T-P1-20 exponential-class bug); do not raise the depth bound.
- An instantiation of a recursive generic at a type that contains the generic again (`Wrapper<Wrapper<number>>`) generates infinitely many declarations: it must refuse, not loop.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/generic-recursive-interfaces.test.ts`, `packages/front/test/fixtures/generic-recursive-interfaces/**`, `packages/front/test/recursive-types.test.ts`, `packages/front/test/types.test.ts`, `packages/front/test/lower-module.test.ts`, `packages/front/test/mono.test.ts`
