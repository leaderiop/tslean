---
id: T-P6-700
title: "`analyze` reports an internal error of ts-lean for a function that calls one of another module"
phase: P6
lane: smt
status: done
owner: obj-O6
claimed_at: 2026-12-30T12:56Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode-flows.test.ts"
  - "packages/cli/test/analyze-call-of-another-module.test.ts"
  - "packages/cli/test/fixtures/analyze-call-of-another-module/**"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: [TSL-C3, TSL-C6]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-700 — a call into another module is no internal error

> **Filed 2026-12-30 under PROTOCOL §6 step 5** by obj-O6, on the coordinator's order, from the rows of tempo. No verdict is wrong: the row is `unknown` as it must be, for a false reason.

## Goal
The row of a function that calls one of another module says that the call is outside the encoded subset, and no internal error.

## Why
```ts
// half.ts
export function half(n: number): number { return n / 2 }
// use.ts
import { half } from "./half.ts"
export function quarter(n: number): number { return half(n) / 2 }
```

`ts-lean analyze` says of `quarter`: `flow enumeration failed: ts-lean internal error: call of unknown function v:half.ts#half`. So say 11 of the 58 rows of tempo. The encoder works on one module: `checkFlowSorts` (`packages/smt/src/encode.ts`) builds its flow context from that module alone, and there a function of another module has no signature. In the context of the whole program no callee is missing, in any corpus.

It is not T-P6-336: there a type predicate claims that a place holds a function, the callee is in the program, and the front end itself ends.

## Read first
- `packages/smt/src/encode.ts`: `checkFlowSorts`, the `call` case of `expr`
- `packages/tsir/src/flows.ts`: `Enumeration.parameter`, `programFlowContext`

## Instructions
1. Red first: the program above, a constant that holds a function, a re-export, two arguments.
2. The encoder has no term for a call, so the arguments of one into another module land at no site that it knows. The other sites of the function are still checked. A callee of the same module that nothing declares stays an internal error.
3. No verdict changes; run `analyze` on every corpus before and after.

## Acceptance criteria
- [x] `npx vitest run packages/cli/test/analyze-call-of-another-module.test.ts packages/smt/test/encode-flows.test.ts` → exit 0, red before the fix
- [x] No row of `analyze` on tempo has `internal error`, and no verdict of any corpus changes
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An encoding of calls.
- T-P6-336.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T13:03Z · obj-O6 · claimed → review
- Did: the encoder has one module, and its flow context gave a function of another no signature, so the walk of the flows ended with `call of unknown function` and the row carried that. In `checkFlowSorts` a callee of another module now has no parameter that the encoder knows: its arguments land at no site, the call itself is unsupported as before, and the other sites of the function are checked, which they were not. A callee of the same module that nothing declares stays an internal error.
- Acceptance: `analyze-call-of-another-module.test.ts` and `encode-flows.test.ts`: 24 passed, 2 red before. All tests of `packages/smt` and `analyze.test.ts`: 475 passed. Gate groups `static-steps`, `source-readers`, `guards`, `source-rows` green.
- Tree: 69b5cbe2b9f2e5ae2939125e41664b6634201974; on 620a71cbf
- Baseline-only: no
- Probes: 4 mutants, all killed.
- Regenerated artifacts: none
- Flakes: none
- Evidence: `analyze` on `fixtures/tsconfig.json`, `analyze-claims`, tempo, zod, std-semver and compare-versions, 334 rows, against T-P6-681 (c812029f9): no verdict differs, and the reason of 11 rows, all of tempo: `dayOfYear`, `diffDays`, `diffHours`, `diffMilliseconds`, `diffMinutes`, `diffMonths`, `diffSeconds`, `diffWeeks`, `diffYears`, `monthDays`, `yearDays`. They stay `unknown`: each reads a date, whose type is outside the encoded subset, and calls a function of another module. No row of any corpus has an internal error.
- Deviations: the coordinator asked for the priority `high`; the plan has `critical-path` and `normal`, and it is `critical-path`.
- Open: not T-P6-336, which stays filed: there the front end itself ends, at a place that a type predicate claims to be a function.
- Next: nothing.

### 2026-12-30T13:15Z · obj-O1-rev-430 · review → done (head a4ad3162b)
- **Did:** review of ba0e5e51d and a4ad3162b on 620a71cbf, approved. In `checkFlowSorts` a callee of another module has an empty signature, so its arguments land at no site; the call itself stays an unsupported form. A callee of the same module that nothing declares stays an internal error.
- **The question of the review:** can a row now be PROVEN, BOUNDED or REFUTED while an argument breaks something in the function of the other module? In none of my programs: the call is an unsupported form, and that alone keeps the row `unknown`.
- **Acceptance:** the first three criteria hold; the comparison of the corpora is the author's. Whole suites: in the gate.
- **Tree:** a4ad3162b, worktree /home/yopu/Project/Perso/tsl-O1-rev-448.
- **Probes:** two projects of my own through `analyze`.
  - 47 rows name a call into another module, at these places among others: statement, unused result, `&&`, ternary, array, object, lambda, `map`, loop, `try`, `throw`, argument, default, rest, template, `switch`, class constructor, re-export, default import, through a function of the same module. All `unknown`, no internal error.
  - The only rows of the calling module with a verdict are the control without a call and one whose call stands behind a `return` (BOUNDED).
  - Contracts: a callee with `requires`, one that throws, and callers where a path without the call breaks the `ensures`: all `unknown`.
- **Commands:** `analyze-call-of-another-module`, `encode-flows`, `vitest-projects`, `source-rows-guard`, `builtin-facts-guard` and four files on programs of several modules: green. The static steps of the gate: passed.
- **By the author, not repeated by me:** the 4 mutants; `analyze` on six corpora, 334 rows, 11 reasons changed and no verdict.
- **Not run by me:** `pnpm check`, whole suites.
- **Limits:** a counterexample on a path that does not reach the call is not looked for: `if (b) return 0; return need(n)` with `ensures __result > 0` is `unknown`, though `b = true` breaks it. Not a wrong answer, and the row was no better before.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** a4ad3162b, and a move of it whose `git range-diff` shows only equal patches.
