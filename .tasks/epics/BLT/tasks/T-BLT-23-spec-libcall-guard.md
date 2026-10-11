---
id: T-BLT-23
title: "Guard libCall nodes in spec expressions: findCallRefusal refuses them by kind (or accepts them deliberately), with a test"
phase: BLT
lane: front
status: done
owner: impl-blt-23
claimed_at: 2026-10-11T03:13:03Z
size: S
priority: critical-path
depends_on: [T-BLT-18, T-RUN-05, T-P3-13, T-SRC-05, T-CHK-16]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/spec-libcall-guard.test.ts"
  - "packages/front/test/support/specs-fixture.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.21]
fulfils: []
relates: [T-BLT-18, T-BLT-06]
---

# T-BLT-23 — Guard libCall nodes in spec positions

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-BLT-18 review. V8: `packages/front/src/specs.ts` is also touched by the open T-RUN-05, T-TRK-15 and T-P3-13, This task runs after T-RUN-05 and T-P3-13 and BEFORE T-TRK-15 (T-TRK-15 gained `T-BLT-23` in `depends_on`; the reverse edge would be a cycle through T-BLT-EXIT).

## Goal
A spec expression (`//@ requires`, `//@ ensures`) that lowers to a `libCall` of ANY model is refused by kind, or accepted deliberately with documented Lean semantics, regardless of what the spec wrapper file can import.

## Why
`findCallRefusal` (`packages/front/src/specs.ts`, ~116-142) refuses `call` and `extCall` (TSL-E214) and recurses through the structural kinds, but its `default` returns `undefined`, so a `libCall` is not refused by the guard. Today it is shielded only because the synthetic spec wrapper cannot import Effect (an `Effect` use in a spec gets TSL-E262, found by the T-BLT-18 reviewer). Any later change to the wrapper's imports, or an ES `lib:` libCall reaching the guard, would let a call into a spec unchecked. The `default` also silently ignores any future node kind.

## Findings addressed
- C03.21: closed here.

## Deliverables
- `packages/front/src/specs.ts`: `case "libCall"` returns TSL-E214 (preferred: the same side-effect-free rule as calls) unless an explicit decision, written in the handoff and in a comment, accepts a class of libCalls with Lean semantics; make the `default` branch exhaustive over `TsirExpr` kinds (a compile-time `never` check), so a new kind cannot be skipped.
- `packages/front/test/spec-libcall-guard.test.ts`: calls `findCallRefusal` (export it for tests or drive it through the public spec lowering) with synthetic `libCall` nodes of the models `lib:es`, `pkg:effect/...` and a nested position (`strConcat` part, `cond` branch, `index` operand, `object` field); asserts TSL-E214 for each, and that a libCall-free tree is accepted.

## Acceptance criteria
- [x] `pnpm vitest run packages/front/test/spec-libcall-guard.test.ts packages/front/test/specs.test.ts packages/front/test/specs-wiring.test.ts` exit 0
- [x] Mutation: removing the `libCall` case, or removing one recursion arm, fails the new test (report killed or survivors)
- [x] `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0

## Pitfalls
- `lowerOpaqueCall` is the ONLY constructor of libCall/extCall nodes (token-scan guard in `opaque-call-guard.test.ts`); build the synthetic nodes in the test as plain data, not through any helper under `src/`.
- A new test file that spawns processes goes in SPAWNING_TESTS (this one should not).

## Out of scope
- Allowing Effect imports in spec annotations (an `//@` feature, not this guard).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T06:45Z · impl-blt-23 · in-progress → review
- Did: `findCallRefusal` (now exported) walks with the total `walkExpr` and decides per node by an exhaustive `never`-checked switch over all `TsirExpr` kinds; `call`, `extCall` and `libCall` of any model give TSL-E214. Decision: NO class of libCall is accepted (a library call is a call). The old guard was not merely shielded: probes showed `//@ requires Math.abs(n) > 0` and `[n].map(...)` lowered to accepted specs holding `lib:es` libCalls, and calls under spreadUpdate/spreadMerge/lambda/typeTest/assumeCast/yieldStar escaped. Pure ES calls in specs (Math.abs) are now refused; none of the repo's spec annotations use calls. Scope amendment (§6.3): `packages/front/test/support/specs-fixture.ts` gained an optional `sourceOverride` (no V8 overlap; shared fixture input.ts untouched because specs-wiring asserts its exact diagnostics).
- Acceptance:
  - `pnpm vitest run packages/front/test/spec-libcall-guard.test.ts packages/front/test/specs.test.ts packages/front/test/specs-wiring.test.ts` -> exit 0, 75 passed
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0 (only branch-stale tracker warnings)
  - control: with the old guard (export only) the new file fails 40 of 46 tests
  - mutations: 18 run, 16 killed, 2 equivalent survivors (default->undefined, since walkExpr throws on an unknown kind first; a no-op walkExpr rewrite)
  - full `pnpm check` on the tree rebased onto ebbfdf49 -> exit 0, exactly 3 KNOWN-FAILURE evaluate-decision lines (baseline-only: yes); 294 files passed, 3 failed (the known ones). Two earlier full runs aborted on ENOSPC/disk guard (machine disk full), not on a test.
  - No D-11 artifacts change; census not run (qadi has no //@ annotations; specs lower only for annotated functions).
- Open: none. No new gaps.

### 2026-10-11T08:10Z · reviewer (T-BLT-23 review) · review → done
- Verdict: approved. Diff read against Deliverables/Pitfalls: exported `findCallRefusal` walks with the total `walkExpr` (roles derived from flows.ts) and an exhaustive `never` switch; no tracker edits on the branch. Refusing ALL libCalls contradicts nothing: spec 008 TSL-E262 states "specs are side-effect free" (`Date.now()` a call), the task's Goal says refuse by kind, and no `//@` annotation in repo tests/fixtures/spec/docs uses a call except the two refusal tests (`impure(1)`, `Date.now()`). Impl probes confirmed Math.abs / `[n].map` previously lowered to accepted specs.
- Reviewer mutations (18, beyond the implementer's 18, against spec-libcall-guard.test.ts): drop libCall/call/extCall case; code TSL-E215; `??=` -> `=` (last wins); lambda/array/typeTest/yieldStar/libConst moved to refusing; walkExpr no-op; root-only check; drop `var` case; libCall refused only for lib:es; libCall refused only with args; always refuse; default -> undefined; call refused only with empty args. 16 killed first time. Survivors: (1) default -> undefined is EQUIVALENT (walkExpr throws on an unknown kind before the switch is reached; the futureKind test pins the throw); (2) REAL test gap: a call/extCall/libCall with non-empty call-free arguments was not pinned (a guard looking only at empty-argument calls passed). Fixed in-task (commit f906dc11): three assertions added to "still refuses call and extCall"; re-run, killed. Control: main's guard (export only) fails 41 of 46 tests.
- Acceptance (rebased tree): the three vitest files exit 0, 75 passed; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (branch-stale tracker warning only); five `scripts/gen-*.mjs --check` all 0 (corpus-lean, lean-grids, lean-tokens, loop-examples, tsir-goldens). No D-11 artifact changed (R4 regeneration: nothing to regenerate).
- Full `pnpm check` on the rebased tree (load 12-25): exit 0, "all steps passed", 294 files passed + 1 failed, 3 tests failed = exactly the 3 KNOWN-FAILURE evaluate-decision lines. baseline-only: yes. No load-only timeouts occurred. Main moved after the run only by plan commits (claims); no package code, so no re-run needed.
- Open: none. No new gaps.
