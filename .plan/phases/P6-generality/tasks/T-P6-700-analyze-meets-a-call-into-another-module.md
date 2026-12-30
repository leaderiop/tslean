---
id: T-P6-700
title: "`analyze` reports an internal error of ts-lean for a function that calls one of another module"
phase: P6
lane: smt
status: claimed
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
- [ ] `npx vitest run packages/cli/test/analyze-call-of-another-module.test.ts packages/smt/test/encode-flows.test.ts` → exit 0, red before the fix
- [ ] No row of `analyze` on tempo has `internal error`, and no verdict of any corpus changes
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An encoding of calls.
- T-P6-336.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
