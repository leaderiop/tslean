---
id: T-P6-26
title: "The project gate accepts `strict: true` with a strict-family flag turned off: check each strict-family flag on its own (TSL-E002 per flag)"
phase: P6
lane: front
status: in-progress
owner: wf18-impl-T-P6-26
claimed_at: 2026-12-01T04:34:45Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/fixtures/strict-family/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-259
---

# T-P6-26 — Per-flag strict gate (ADR-EL-006 clause (a))

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path (soundness: a project the checker never null-checked is verified today)
> **Depends on:** —
> **Filed by:** wf17-plan-H14 (H-14 plan change 3), from the P6 judge-panel probe `.tmp/p6dec/sncexp` (scratch, gitignored; reproduced below).
> **Unblocks:** [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md), [T-P6-04](T-P6-04-any-typed-boundaries.md), [T-P6-29](T-P6-29-census-controls-and-type-input.md), [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md). **Scheduled before any census re-measurement and before any D-13 library is scored.**

## Goal

A project whose tsconfig turns off any strict-family flag (`noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `noImplicitThis`, `useUnknownInCatchVariables`, `alwaysStrict`) is refused with `TSL-E002` naming that flag, whether or not `strict: true` is set.

## Why

`packages/front/src/project.ts` `strictOptionError` (line 195) tests only `options.strict === true`; nothing in `packages/front/src` reads `strictNullChecks` or `noImplicitAny`. ADR-EL-006 already requires "the strictness options on which TSIR soundness depends", so this is a bug against the accepted ADR, independent of the H-14 amendment (which only makes the per-flag reading explicit, clause (a)).

Repro (the probe, 2026-12-01):

```text
tsconfig.json  { "compilerOptions": { "target":"esnext","module":"nodenext","moduleResolution":"nodenext",
                 "strict":true,"strictNullChecks":false,"noEmit":true,"types":[] }, "include":["src/**/*"] }
src/a.ts       export function f(x: number): number { return x === 0 ? null : x + 1; }
ts-lean extract → "1 declarations, 1 extracted"; the TSIR then-branch is {k:"null"} under a result {k:"num"}
ts-lean translate → TSL-E512 v:src/a.ts#f: refused by the translator   (caught downstream only by luck)
```

## Read first

- `packages/front/src/project.ts:175-215` (`compilerOptionAssumptions`, `strictOptionError`, the call site near line 336)
- `packages/front/test/project.test.ts` (the existing `TSL-E002` and `a:compilerOption` tests)
- spec 008 row `TSL-E002`; [ADR-EL-006](../../../../spec/decisions/006-type-valid-input-only.md)

## Deliverables

- `strictOptionError` (or its replacement) checks every strict-family flag through the compiler's effective option value (`strict` plus a per-flag override), and reports the first offending flag by name (or all of them, sorted); `strict` missing keeps its current message
- one refusal test per flag (8), each a tsconfig with `strict: true` and that one flag `false`, plus the existing `strict` missing test
- the `TSL-E002` row of spec 008 updated to "per flag" if T-P6-25 has not already done it (a CCR then, reserved at claim)

## Instructions

1. Read the effective value the way the compiler does: a flag is on when it is set `true`, or unset and `strict` is `true`. Do not hard-code the list in two places: one exported constant, used by the gate and by its test.
2. Keep `TSL-E512` in the translator as defence in depth; do not remove it because the gate now catches the repro.
3. Run every census and corpus the repo gates (`fixtures/**` tsconfigs inherit `tsconfig.base.json`, strict) and report any project that is now refused; a refused committed fixture is a finding, not a reason to weaken the gate (§11 rule 4).

## Acceptance criteria

- [ ] each of the 8 flags off under `strict: true` refuses the project with `TSL-E002` naming the flag — `pnpm vitest run packages/front/test/project.test.ts` → exit 0
- [ ] the repro above is refused at the project gate (a test or a handoff command line), and `TSL-E512` still exists in the translator
- [ ] `node scripts/check-front-hygiene.mjs` and `pnpm typecheck:packages` → exit 0; check-step `71-census-freshness` run alone → pass (no committed corpus changed outcome), or the delta is listed in the handoff
- [ ] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `alwaysStrict` is part of the family under `strict`; a project that sets `alwaysStrict: false` must be refused too.
- The `a:compilerOption` assumptions for the two non-family flags are not this task's: T-P6-27 retires them together with the per-construct handling. Leave `compilerOptionAssumptions` as it is here.

## Out of scope

- `allowJs`/`checkJs` (T-P6-04), clause (e) (T-P6-27)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
