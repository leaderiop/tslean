---
id: T-P6-302
title: "A mutable place read before and after code the model does not see (an `await`, a callback, another module) is held to be unchanged, and the assumption that covers it says such code is refused"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T03:12Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/object-names.ts"
  - "packages/front/test/object-names.test.ts"
  - "packages/front/test/foreign-calls-in-cycles.test.ts"
  - ".plan/mutation-scope.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/apps__authorization-service.tsir.json"
  - "fixtures/golden/tsir/apps__evaluator-kernels.tsir.json"
  - "fixtures/golden/tsir/apps__ledger-service.tsir.json"
  - "fixtures/golden/tsir/apps__payment-port.tsir.json"
  - "fixtures/golden/tsir/apps__payment-service.tsir.json"
  - "fixtures/golden/tsir/apps__service-port.tsir.json"
  - "fixtures/golden/tsir/apps__signature-history.tsir.json"
  - "fixtures/golden/tsir/apps__volume-quote.tsir.json"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/foreign-reach.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/front/test/fixtures/reads-across-foreign-code/**"
  - "packages/front/test/fixtures/ways-out-of-a-program/**"
  - "packages/front/test/port-operation-contract.test.ts"
  - "packages/front/test/reads-across-foreign-code.test.ts"
  - "packages/front/test/ways-out-of-a-program.test.ts"
  - "packages/translate/test/fixtures/reads-across-foreign-code/input.ts"
  - "packages/translate/test/fixtures/reads-across-foreign-code/tsconfig.json"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/translate/test/fixtures/unsound-programs/outside/callers.ts"
  - "packages/translate/test/reads-across-foreign-code.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-436
---

# T-P6-302 — reads across foreign code

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
A claim about a mutable place holds for every program that can run between two reads of it, or the report states exactly what is assumed.

## Why
```ts
export async function gap(o: { v: number }): Promise<number> { const a = o.v; await tick(); return o.v - a }     // the caller writes o.v = 5 meanwhile: Node 4, Lean always 0
export function twice(o: { v: number }, f: () => void): number { const a = o.v; f(); return o.v - a }             // f writes o.v = 5: Node 4, Lean always 0
export const cfg: { n: number } = { n: 0 }
export function readCfg(): number { return cfg.n }                                                                  // another module writes cfg.n = 9: Node 9, Lean 0
```

- `a:realm.4.<name>` covers the first, and its text (and `async.ts`) says extraction refuses shared state across an `await`. `async.ts:268` looks at module `let` and `var` only. Arrays, Maps, narrowings and a module `const` object are held the same way.
- `a:function-input.<name>` covers the second. Its text is true of this program, and the claim is still false.
- Nothing covers the third.

## Read first
- `packages/front/src/adapters/async.ts` near line 268, `packages/front/src/external-reads.ts` (T-P6-91)
- EL-COMP-011 §11, EL-COMP-007 §9
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W5, W7, W8

## Instructions
1. Red first: the three programs, then an array, a Map, a narrowing (`if (o.v !== undefined) { await …; use(o.v) }`), a field of `this`, a place read once only (safe), a place typed `readonly` (a caller may still hold a mutable alias), and a local the function owns (safe).
2. One rule: what may another writer reach, and where can it run. Refuse the read after such a point, or read the place again as an unknown value of its type, unless the function owns it. Where refusing costs too much, record one located assumption per place whose text says what must not happen, true for the program and false when the caller writes.
3. An exported mutable module constant is state. Say what happens for one that the program never exports and never writes.
4. Correct every text that calls this impossible. Report how the census moves.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/reads-across-foreign-code.test.ts packages/translate/test/reads-across-foreign-code.test.ts` → exit 0, red before the fix
- [ ] Each assumption text of the report is checked by a test that names a program it excludes
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of interleaving.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T03:12Z · obj-O1 · claimed (slice of O1)
- The way: a new pass over the finished TSIR finds, for each declaration, the values it reads after code the program does not show can have run and that other code can write, and records one located assumption for each. Nothing is refused.
- Shared, other sections: `mutation-scope.json`, its test, `vitest.config.ts`, EL-COMP-007 and the READMEs with T-P6-279, T-P6-277, T-P6-299 and T-P6-322. The regenerated artifacts it changes are added when they are known.
