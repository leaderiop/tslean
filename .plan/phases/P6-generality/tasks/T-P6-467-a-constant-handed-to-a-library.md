---
id: T-P6-467
title: 'A constant handed to a function of a library is accepted with an entry that names the function; one whose methods do not write `this` is accepted without'
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-455, T-P6-457, T-P6-466]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/module-state-doubt.test.ts"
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
kpis: [TSL-C3, TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-494
---

# T-P6-467 — two constants of qadi that T-P6-321 gave up

> **Filed 2026-12-28T04:05Z under PROTOCOL §16** by obj-O1, on the coordinator's order. Coverage, no false result: both are refused today. Meant for obj-O1 after the landing of T-P6-455 and T-P6-457.

## Goal
`UNTRUSTED_DECODE_OPTIONS` (Policy.ts) and `FAIL_CLOSED` (FieldLattice.ts) of qadi are judged by what happens to them. They are different cases, and one assumption must not cover both.

## Why
T-P6-321 refuses a constant (`TSL-E244`) that is handed to code nobody knows while some code that is not modelled writes such an object.
- `UNTRUSTED_DECODE_OPTIONS` goes to `Schema.decodeUnknownEffect` of Effect. That is a boundary: its code is not part of the program.
- `FAIL_CLOSED` is returned by `fieldStrategyLaws`, and a method taken out of a field runs with it as `this`. That is code of the program, so an assumption would be an excuse. `merge` of it is `() => []`.

## Read first
- `packages/front/src/lower/module-init.ts`: `callsStranger`, `namesStranger`, `knownFunction`, `choosesThisAt`
- `packages/front/src/foreign-writes.ts`: `sharedConstants`, `foreignWriteAssumptions`; EL-COMP-007 §9
- The handoffs of T-P6-321 (both losses, by name) and T-P6-466 (entries of the same kind for classes)

## Instructions
1. **A library.** A constant whose only way out is an argument of a function outside the program is accepted. Its entry says to which function of which library it was handed, and that this function is assumed not to write it: by name, one entry for each callee, on every theorem that rests on the constant.
2. "Outside" is what the callee is, never what its type says: an import of a package whose code is not in the program, called by that name. Not: a value that has a type of the library (a parameter, a field, a cast), a function of the program behind a `declare`, a local name that is given another value, a built-in (the catalogue judges those).
3. **A library that hands it back.** The entry speaks of the library alone. Where the call also gets a function of the program, or the library can hold one from before (a callback, a registered handler, a method of an object that is handed in), the library can call it with the constant, and the program writes it. Such a call stays refused unless no code of the program could write such an object.
4. **The program itself.** For a method that runs with the constant as `this`, ask what each function that can stand there writes to its `this`. Nothing, or an arrow function, which has no `this` of its own: accepted, without an entry. Unknown: refused as today.
5. Agree with T-P6-466 on one form of entry before writing one.

## Acceptance criteria
- [ ] The question of the coordinator is answered with programs: does rule 1 accept a program that is refused today, is false, and has no library in it? Each form under 2 and 3 is a row that stays refused, run in Node
- [ ] `UNTRUSTED_DECODE_OPTIONS` is extracted, and its entry names `decodeUnknownEffect` and Effect; `FAIL_CLOSED` is extracted without such an entry, or the handoff names the write that keeps it refused
- [ ] Hand-applied mutants are killed
- [ ] `node scripts/compare-outputs.mjs --base <base>`: no declaration is lost; the new entries are counted; qadi as one program, by name
- [ ] EL-COMP-005 §2.1, EL-COMP-007 §9 and EL-COMP-013 §3 state the rule and the entry
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
