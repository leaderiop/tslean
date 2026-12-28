---
id: T-P6-467
title: 'An object that the program hands to a package, or to something under `declare`, is handed to code nobody knows: the package may hold a function of the program and run it on the object'
phase: P6
lane: front
status: review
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
- [x] Rows that are refused and that Node shows to be false: the forms above, `node:events`, `setTimeout(f, 0, K)`, a promise, `import()`, a declared global — `npx vitest run packages/front/test/module-state-package.test.ts` → 69 passed; each refused row is also run in Node, where `read()` goes from 1 to 2
- [x] Rows that stay accepted: no writer in the program, a frozen constant, only primitives handed over — the same run; each is run in Node too, where `read()` keeps its value
- [x] The read list: the right file, another version, another hash, no file, a proxy, a getter — the same run, the block "a function of a package whose code was read"
- [x] Hand-applied mutants are killed — `node scripts/hand-mutants.mjs <list>` → 41 of 43, and the other two after two new rows
- [x] `node scripts/compare-outputs.mjs --base <base>` over the fixtures and qadi as one program: each lost declaration by name, and why it is a true doubt — 8 of 669 programs changed, outcome 0, TSIR 8, Lean 0; qadi loses two declarations, named in the handoff
- [x] EL-COMP-005 §2.1 and EL-COMP-007 §9 state the rule and the entry — both, with CCR-EL-494
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T07:23Z · obj-O1 · todo → claimed
- Branch `tsl/O1-library-constant`, begun on the landing branch of T-P6-466 on the coordinator's order. The last rebase follows T-P6-453. Reviewer: a868d9042a7000864. T-P6-468 edits `module-init.ts` too; its author and I agreed on who edits what.

### 2026-12-28T08:45Z · obj-O1 · claimed → review
- Tree: d35ac4365 on `tsl/O1-library-constant`, six commits on f26a0fe1a (the joint head of T-P6-429, 439, 466 and 471, now on main).
- Rule: code of a package, or of anything under `declare` or in a declaration file, that gets an object is code nobody shows (`handsToPackage`, `isAmbient`). A constant it can reach is refused where code that is not modelled could write it. A class with a package base makes its own `this` only if every use of the class gives that base nothing of others (`builtOfOwnValues`).
- Read functions: `Record.keys` and `Record.size` of effect 4.0.0-rc.117 and 4.1.2, bound to the SHA-256 of `dist/Record.js` (`READ_FILES`). Another version or file is unknown again and the refusal says so.
- False before, refused now: the 44 FALSE rows of the test. The first version of the base-class rule judged call sites and missed five forms (class expression, alias, class handed on, `Reflect.construct`, `new this(o)`); all are rows.
- Outputs: f26a0fe1a → 07a26098a, 8 of 669 programs changed (TSIR only): five by the new sentence of an entry, three by the message. The commit after it adds two test rows and no source. `record-tsir --check`: 435 recordings are what the front end gives; three were made again.
- qadi as one program: 115 → 113 extracted. Lost: `hydrationDropReasons` and `isHydrationDropReason`, which reads it. True doubt: the list is given to a metric of Effect, which may keep it, and refused code of qadi writes objects it is given. Way out: `Object.freeze`.
- Runs: 14 neighbouring test files, 1,804 passed; `typecheck:packages` clean.
- Not made here, for the joint landing with T-P6-468 (a4acaf9379d5cf3d7): the report, the digest, the DRT record, the qadi census, and the spec rows in the form of T-P6-453.
- Deviations: the two constants of qadi of the first title stay refused, on the coordinator's order. `touches` lists files that needed no change.
- Evidence: this entry.
