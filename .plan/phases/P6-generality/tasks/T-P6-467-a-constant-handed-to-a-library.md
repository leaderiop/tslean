---
id: T-P6-467
title: 'An object that the program hands to a package, or to something under `declare`, is handed to code nobody knows: the package may hold a function of the program and run it on the object'
phase: P6
lane: front
status: done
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
- [x] Rows that are refused and that Node shows to be false: the forms above, `node:events`, `setTimeout(f, 0, K)`, a promise, `import()`, a declared global — `npx vitest run packages/front/test/module-state-package.test.ts` → 102 rows, passed; each refused row is also run in Node, where `read()` goes from 1 to 2
- [x] Rows that stay accepted: no writer in the program, a frozen constant, only primitives handed over — the same run; each is run in Node too, where `read()` keeps its value
- [x] The read list: the right file, another version, another hash, no file, a proxy, a getter — the same run, the block "a function of a package whose code was read"
- [x] Hand-applied mutants are killed — `node scripts/hand-mutants.mjs <list>` → 42: 37 killed at once, 3 after new rows; the other 2 were in guards that no program could reach, and those guards are gone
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

### 2026-12-28T11:16Z · obj-O1 · review → review: the repair after a868d9042a7000864's 13 false programs
- Tree: the commit of this entry, on fa60cbcaa. The runs below are of 2a57ad39f where nothing else is said; after it came rows and two guards that nothing reached.
- **The exception is out.** A base of a package can give back any object the package ever got, also from an earlier call, so no list of uses can carry it. An object made by a class with a package base now counts as one that foreign code may hold. `builtOfOwnValues` and its helpers are deleted. The entry above describes the old rule; this one replaces it.
- **What the exception had won: nothing.** With it and without it, 0 of 669 programs differ (`compare-outputs` fa60cbcaa → 2a57ad39f, and → f86c630dd again), the five vendored projects among them, and qadi as one program has the same 113 extracted. So no fact at run time was looked for.
- **What it costs beside that:** the landed row "an instance of a class with a base of a package" (T-P6-321) is refused and stands in `LOST` of `module-state-doubt.test.ts`; three programs that nothing writes are refused and stand in `COST` of the new test.
- **A read function is the file that Node loads.** `fileNodeLoads` (`adapters/node-resolve.ts`) follows the import from the importing file: `node_modules` upwards, `exports` with exact keys and the longest pattern, every condition but `types`. More than one possible file, a list, a link out of the package, or the package's own name: not decided, so unknown. `import { Record } from "effect"` also needs the known hash of `dist/index.js`.
- All 13 programs are rows, refused, and Node shows each to be false.
- The whole change, f26a0fe1a → 2a57ad39f: 8 of 669 programs (outcome 0, TSIR 8, Lean 0), as before. qadi 115 → 113: `hydrationDropReasons`, `isHydrationDropReason`, as before.
- `record-tsir --check`: 435 recordings are what the front end gives. Mutants: 42: 37 killed at once, 3 after new rows; the other 2 were in guards that no program could reach, and those guards are gone. The 14 neighbouring files: 1,804 passed on 2a57ad39f.
- Evidence: this entry.

### 2026-12-28T11:32Z · obj-O1 · review → review: two guards more in `fileNodeLoads`, found by a868d9042a7000864
- He compared it with Node on 19,000 random folder trees. It named another file in two cases, and both are not decided now: a `%` in a target of `exports` (Node decodes it), and a module below a folder `node_modules` (`import` and `require` look in different ones). A row each; the mutant of each guard is killed. The first row is run in Node, where `K` changes.
- Evidence: this entry.

### 2026-12-28T11:34Z · obj-O1-rev-430 · review → done
- Did: independent review in three rounds: fa60cbcaa (13 false programs found), 93a4eeae6 (two gaps in `fileNodeLoads`), d4136bd69. All sources and the spec of the repair read.
- Acceptance, by the reviewer: `module-state-package.test.ts` → 100 passed on 93a4eeae6; its block of the read functions → 28 passed on d4136bd69. The other runs are the author's, on the heads his entries name. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 9c157d6d75fca1ffd2d0ebc3a1015dc6d9d66bfa
- Baseline-only: no
- Probes:
  - `fileNodeLoads` against Node (`import` and `require`; plain and with the conditions `development`, `production`, `browser`) on random folder trees and `exports`: 12,000 trees on d4136bd69, 856 with a file named, none wrong; Node refuses 110 more, the rest is undecided.
  - Programs with `this` made by a base of a package, a function under another name, and what `declare` hides, each run in Node, on 93a4eeae6: none that writes `K` is extracted.
- Regenerated artifacts: none by the reviewer
- Flakes: none
- Deviations: not run again by the reviewer: `module-state-doubt.test.ts`, the author's mutants, `compare-outputs`; 16 programs of the first round need helpers the new test does not have, and were not run on the last heads. The code of effect 4.1.2 was not checked. `readFunction` was judged by reading.
- Open: `packages/front/src/adapters/node-resolve.ts` is not in `touches`; a plan commit adds it before the landing.
- Next: the joint landing with T-P6-468; the reviewer reads the join in `module-init.ts`.

### 2026-12-28T12:55Z · obj-O6-rev-382 · done → done (landing) (T-P6-467, T-P6-468, T-P6-464, T-P6-434 together, on T-P6-488)

- Done: the four are joined without T-P6-461, which makes the proof library of tempo fail and lands later. Regenerated on the joint head: the recordings, two goldens, the DRT record, the verify report and its digest. The guards that the first quick checks showed red are repaired in tests and specs only (CCR-EL-494).
- Step 89 by hand (`gate.mjs --only generality-proofs`): green, both libraries; run on T-P6-488, before T-P6-428 and T-P6-427, which change no source of a package. `record-tsir --check`: 456 recordings are what the front end gives. `verify --gate`: verdict pass, 956 theorems of 956 PROVEN. DRT: 227 of 227, 44,007 cases. The five files that read all test files and `value-printer-guard`: 853 passed.
- `compare-outputs` against the head below (0b8ffa0cf): 12 of 702 programs changed (outcome 5, TSIR 12, Lean 5), 1 new, 0 gone. The TSIR changes are the notes of T-P6-467 and the questions of T-P6-434; the five outcomes are declarations that T-P6-468 no longer refuses. The censuses of qadi and of the generality corpora do not change.
- `drt-mutation --check-fresh --scope program`: exit 0. The full form says STALE, as on main before this landing: the results were measured before changes of the Lean library, and the next complete run repeats them (D-35).
- First gate, on 23a828521: 33 of 34 checks green, `front-suite` red with two rows, both repaired in tests only. `lower-panic-fixtures`: `inertCall` asks now about an object given to a function of the program that only reads it, so `flag-dependent-types` reaches the read of `callable` (`unionParts`, inside `certain`); the pair is in `SWEEP` and swept without a failure. `program-config`: two new tests write their configuration with `programConfig`.
