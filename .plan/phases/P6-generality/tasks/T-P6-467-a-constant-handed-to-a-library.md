---
id: T-P6-467
title: 'An object that the program hands to a package, or to something under `declare`, is handed to code nobody knows: the package may hold a function of the program and run it on the object'
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T07:23Z
size: M
priority: critical-path
depends_on: [T-P6-455, T-P6-457, T-P6-466]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/adapters/node-resolve.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/module-state-package.test.ts"
  - "packages/front/test/module-state-chosen-this.test.ts"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/front/test/fixtures/refused-writers/**"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "spec/changes/CCR-EL-494.md"
  - "fixtures/golden/tsir/apps__class-service-port.tsir.json"
  - "fixtures/golden/tsir/apps__signature-history.tsir.json"
  - "packages/tsir/test/spread-calls.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "vitest.config.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi-e2e.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-C3, TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-494
---

# T-P6-467 — An object handed to a package is handed to code nobody knows

> **Filed 2026-12-28T04:05Z under PROTOCOL §16** by obj-O1 as coverage (two constants of qadi). **Turned round 2026-12-28T06:46Z** on the coordinator's order: the study before the rule found a false result on `main`. An edge of T-P6-316.

## Goal
A module constant that the program itself changes through a package, or through something under `declare`, is refused.

## Why
The rule of module state trusted a function of a package without a word: it "neither writes nor retains" what it is given. A package may hold a function of the program from before and run it on the object, or give the object back, and does nothing wrong:
```ts
import { on, emit } from "p"
const K = { x: 1 }
export const read = (): number => K.x  // 1 in Lean
on((o) => { o.x = 2 })                 // a refused statement
export function go(): void { emit(K) } // a refused function
```
`read()` is 2 after `go()`, run in Node. The entry of `K` "assumed" that our own statement does not write it. The same with a class of the package, a subclass, store-then-take, `import()`, and with `declare function`, `declare class`, `declare global` and `declare namespace`, whose code counted as read; and with a base class of a package that returns its argument.

## Read first
- `packages/front/src/lower/module-init.ts`: `storesObject`, `inertCall`, `programFile`, `ofPackage`, `baseMakesThis`
- `packages/front/src/foreign-writes.ts`; EL-COMP-005 §2.1, EL-COMP-007 §9

## Instructions
1. Code of a package, or of anything under `declare`, that gets an object counts as code that is not shown: the object is refused where code of the program that is not modelled could write it.
2. A package function stays known only when its code was read: a list with the package, the version and the hash of the file, and what the function calls. Another version or hash is unknown again and the refusal says so. The entry of the constant names the function. Only for a constant that is a plain table.
3. The entry names each package function a constant is handed to.
4. The refusal names the way out (`Object.freeze`) where there is one.

`UNTRUSTED_DECODE_OPTIONS` and `FAIL_CLOSED` of qadi stay refused. Accepting the first with an entry would accept the program above. The second needs one constant to be followed through the whole program, which is coverage and is not built for one constant.

## Acceptance criteria
- [ ] Rows that are refused and that Node shows to be false: the forms above, `node:events`, `setTimeout(f, 0, K)`, a promise, `import()`, a declared global
- [ ] Rows that stay accepted: no writer in the program, a frozen constant, only primitives handed over
- [ ] The read list: the right file, another version, another hash, no file, a proxy, a getter
- [ ] Hand-applied mutants are killed
- [ ] `node scripts/compare-outputs.mjs --base <base>` over the fixtures and qadi as one program: each lost declaration by name, and why it is a true doubt
- [ ] EL-COMP-005 §2.1 and EL-COMP-007 §9 state the rule and the entry
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T07:23Z · obj-O1 · todo → claimed
- Branch `tsl/O1-library-constant`, begun on the landing branch of T-P6-466 on the coordinator's order. The last rebase follows T-P6-453. Reviewer: a868d9042a7000864. T-P6-468 edits `module-init.ts` too; its author and I agreed on who edits what.
