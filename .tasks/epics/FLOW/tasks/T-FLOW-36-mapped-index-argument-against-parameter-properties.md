---
id: T-FLOW-36
title: "R7 relates a mapped record argument against every member of an index-signature parameter, not its index signatures alone (`{ a: [1, 2] }` into `{ readonly a?: Len; readonly [k: string]: unknown }`)"
phase: FLOW
lane: front
status: review
owner: wf17-impl-T-FLOW-36
claimed_at: "2026-12-01T03:18:41Z"
size: S
priority: critical-path
depends_on: [T-FLOW-33, T-FLOW-34]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/package/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.30]
fulfils: []
relates: [T-FLOW-11, T-FLOW-33]
---

# T-FLOW-36 — R7 relates a mapped record against the parameter's properties too

> **Filed 2026-12-01 under PROTOCOL §6 step 5** (`[wf16-impl-T-FLOW-33]`) from the T-FLOW-33 review (finding F3). Pre-existing on main (T-FLOW-11's `indexRule`); not T-FLOW-33's code. **Checked first:** `rg -n "indexRule|takesOptLenIdx|beside its index" .tasks/epics .plan/phases` finds only the T-FLOW-11 / T-FLOW-29 handoff mentions of `indexRule`, none open.

## Goal
A mapped record argument handed to a parameter that has properties beside its index signatures is related against every property, as against every index signature: `takesOptLenIdx({ a: [1, 2] })` and `(o: { readonly a: ReadonlyArray<number> }) => takesOptLenIdx(o)`, with `declare function takesOptLenIdx(x: { readonly a?: Len; readonly [k: string]: unknown }): void`, are refused TSL-E305 at the argument (at `a`).

## Why
`indexRule` (R7, `packages/front/src/lower/call-flows.ts`) relates the argument's property values against each of the parameter's index signatures only, and ignores the parameter's own properties. With `unknown` as the index value, every field is related vacuously, so `related R7` is answered while the callee reads `x.a` as a `Len`. The T-FLOW-33 reviewer reproduced it: both calls `related R7`, an end-to-end package probe extracts `p.takesOptLenIdx({ a: [1, 2] } satisfies Readonly<Record<string, ReadonlyArray<number>>>)`, and Node loses `length` (`({ ...x.a }).length === undefined`). T-FLOW-33 fixed the same shape for an argument the mapper does NOT map (its review F1: `relateUnmapped` relates an index-signature argument's values against every index signature and every property of the parameter).

## Findings addressed
- C01.30: closed.

## Decision
- D-02 (one relation, total) and D-09.

## Read first
- `indexRule`, `fieldRule` and `relateUnmapped`'s keyed branch (T-FLOW-33) in `call-flows.ts`; the T-FLOW-33 review rows `optLenIdxArrays` / `numIdxArrays` (`call-flows.test.ts`, "review round 1 of T-FLOW-33") and the fixture's `takesOptLenIdx` / `takesNumIdx`.

## Deliverables
- `call-flows.ts`: R7 relates each field of a mapped record argument against the parameter's property of that name (when it has one) as well as against its index signatures (a numeric index: the index fields only, as today).
- Rows (refused, with an accepted control and a Node witness): the two calls above; a `Len` control (`{ a: { length: 2 } }`) accepted.

## Acceptance criteria
- [x] `takesOptLenIdx({ a: [1, 2] })` and the `(o: { readonly a: ReadonlyArray<number> })` form are refused TSL-E305 at the argument, at `a`, with a Node witness; the `Len` control stays accepted
- [x] Every T-FLOW-11/22/29/33 row unchanged otherwise
- [ ] `node scripts/check-plan.mjs` exits 0; the full `pnpm check` exits 0 with the known baseline failures only

## Out of scope
- An argument the mapper does not map (T-FLOW-33).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:45Z · wf17-impl-T-FLOW-36 · in-progress → review
- Did: `indexRule` (R7, `packages/front/src/lower/call-flows.ts`) now relates each field of a mapped RECORD argument against the parameter's property of that name (when it has one), before the index signatures, which are related as before (a numeric index: the index fields only; arrays and tuples unchanged). The field is related with its checker type (`memberSource`), a flow carries the field name as its path step (`at \`a\``), and a residual there is kept (R9b), as in the index loop. A property whose checker type cannot be read (`typeOfSymbol` undefined: only on a contained checker panic) is a residual, not skipped.
- Tests (test-first: the 3 refused rows and the relation pin failed on main's code, 4 failed): new describe "a mapped record argument against a parameter with a property beside its index signatures (T-FLOW-36)" in `call-flows.test.ts`: refused `optLenIdxLiteral` (`takesOptLenIdx({ a: [1, 2] })`, span `{ a: [1, 2] }`), `optLenIdxRecord` (`(o: { readonly a: ReadonlyArray<number> }) => takesOptLenIdx(o)`, span `o`), `lenBesideNumIdxArray` (a property beside a NUMERIC index); accepted controls `optLenIdxLenLiteral` (`{ a: { length: 2 } }`), `optLenIdxOtherKey` (`{ b: [1, 2] }`: no property `b`), `lenBesideNumIdxLen`, `lenOrArrayBesideIdx` (`a?: Len | ReadonlyArray<number>`: the field's `number[]` is assignable to the array member, R2); each row with a Node witness (`({ ...[1, 2] }).length === undefined`, a `Len` keeps 2); relation pins (flow at `a`, R7 for the controls, residual "object type the mapper refuses" for `handledBesideIdx`). End to end: `generic-constraint/package` gains `optLenIdxLiteral` / `optLenIdxRecord` (refused TSL-E305) and the control `optLenIdxLen` (extracted) in the T-FLOW-22 end-to-end test (on main's code the two arrays extract: killed by M1 below).
- Acceptance:
  - refused rows + `Len` control: `npx vitest run packages/front/test/call-flows.test.ts` → exit 0, 349 passed (T-FLOW-36 block: 8 passed)
  - T-FLOW-11/22/29/33 rows unchanged: same run, no existing row edited (only the end-to-end lists gained the three new names)
  - `node scripts/check-plan.mjs` → exit 0 (572 tasks valid; 2 stale-tracker warnings, by design on a branch)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no scripts/**, package.json, lockfile, lakefile, lean-toolchain, schema.ts or vitest.config)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0; check-step `12-fixture-types` → exit 0 (baseline matches).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 96 files, 7147 passed; check-steps one at a time: `71-census-freshness` 0 (fresh), `71-tsir-determinism` 0, `72-tsir-goldens` 0 (51 byte-identical), `73-assumptions` 0, `74-corpus-lean` 0 (138 byte-identical; so 75/76 inputs unchanged).
- Implementer mutations (each run on the whole `call-flows.test.ts`):
  - M1 skip every property (`if (property === undefined) continue` → `continue`) → 5 failed: the 3 refused rows, the relation pin, the T-FLOW-22 end-to-end test
  - M2 drop the property flow's `return` → same 5 failed
  - M3 drop the property residual (`residual ??= verdict`) → relation pin (`handledBesideIdx` residual) failed
  - M4 no path step (`below(verdict, field.name)` → `verdict`) → 4 failed (the `at \`a\`` message and the `path: "a"` pins)
  - M6 no checker source for the field (`memberSource(…)` → `undefined`) → `lenOrArrayBesideIdx` row and relation pin failed
  - M5 SURVIVOR, equivalent on reachable inputs: `type === undefined ? residualOf(walk, param)` → `related("R7")`. `adapter.typeOfSymbol` returns undefined only when the checker call panics (`contain(..., undefined)` in `tsapi.ts`); no fixture makes the checker panic on a property's type. The conservative residual is kept on purpose (fieldRule `continue`s there instead).
  - M7 (not a guard; the `records.length === 0 ? [] :` short-cut before `properties(param)`) → no failure: equivalent (with no records the property loop has no field to look up).
- Deviations: none in scope. `git diff --stat main...HEAD`: 6 files, all inside `touches` (task file + call-flows.ts, call-flows.test.ts, fixtures/call-flows/input.ts, generic-constraint/package/{index.d.ts,input.ts}); no tracker edit on the branch.
- Load: `cat /proc/loadavg` → 5.70 7.60 9.44 during the runs; no flake seen.
- Open: none. / Next: reviewer §9 (full `pnpm check` once).
