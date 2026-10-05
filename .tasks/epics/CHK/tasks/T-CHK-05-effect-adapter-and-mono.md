---
id: T-CHK-05
title: "The Effect library adapter and mono through the checker adapter"
phase: CHK
lane: adapters
status: claimed
owner: impl-chk05
claimed_at: 2026-10-05T02:38Z
size: M
priority: normal
depends_on: [T-CHK-04]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/mono.test.ts"
  - "scripts/check-front-hygiene.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C09.1]
fulfils: []
relates: []
---

# T-CHK-05 — The Effect library adapter and mono through the checker adapter

## Goal
`packages/front/src/adapters/effect.ts` (18 direct checker calls, plus the bridge and handle views) and `packages/front/src/mono.ts` (10 calls) call only `CheckerAdapter` queries.

What goes:
- the `rawChecker` bridge T-CHK-01 installed, and every raw handle view (`view(type).getSymbol?.()`, `symbol.flags & SymbolFlags.Class`, `declarations[].resolve`, `valueDeclaration`);
- the flag enums;
- `mono.ts`'s own `typeArgumentsOf`/`propertiesOf` checker helpers.

Both files leave the ratchet, after which only `lower/context.ts` (the transitional `LowerContext.checker`) remains on it, until T-CHK-07. Outputs are byte-identical.

## Why
- **C09.1:** these are the last two front modules with direct checker calls (D-09's table: `adapters/effect.ts` 18, `mono.ts` 10).
- The Effect library adapter (ADR-EL-016) recognises Effect constructs by declaration origin (ADR-EL-005). Its symbol and declaration reads are exactly the "API-shape adaptation" ADR-EL-003 puts in the adapter. After this task a TypeScript upgrade cannot break the Effect adapter except through `tsapi.ts`.

## Findings addressed
- **C09.1:** the last two unmigrated files. The finding is closed when T-CHK-07 unexports the raw types.

## Decision
- **D-09 "Consequences" CHK-04** (final id T-CHK-05, D-10 §12): `adapters/effect.ts` and `mono.ts` go through the adapter.
- **D-10 §7:** `adapters/effect.ts` is **CHK-05** → FLOW-08 → BLT-03; the hygiene script is CHK-04 → **CHK-05** → CHK-07.
- **ADR-EL-005 is unchanged.** Origin recognition keeps following the canonical symbol, now through `canonicalSymbol`/`declarationsOf`/`sourceFileOf`.

## Read first
- `packages/front/src/tsapi.ts` (T-CHK-01) and T-CHK-01's inventory rows for `adapters/effect.ts` and `mono.ts`.
- `packages/front/src/adapters/effect.ts`, as T-CHK-01/T-CHK-02 left it:
  - `effectNameAt` (`:99`), `serviceTable` (`:215`), `constFormPort`/`classFormPort` (`:250`, `:284`), `portOfTagReference` (`:347`);
  - `dataClassOf`/`computeDataClass` (`:369`, `:378`), `dataClassOfType` (`:438`), `factsOf` (`:518`), `mapEffectType` (`:536`);
  - the lowering-side functions around `:702` and `:746`.
- `packages/front/src/mono.ts:60-600`: `PlanMonomorphizationInputs`, `typeArgumentsOf`, `propertiesOf`, and the planners that take a checker at `:164`, `:335`, `:508`, `:560`.
- `packages/front/test/adapter-effect.test.ts`, `mono.test.ts`, `origin.test.ts` (the EV-18 rows), `effects-trust.test.ts`.

## Deliverables
- **`adapters/effect.ts`:** no `rawChecker`, `.checker`, flag enum, numeric mask, or `as unknown as { … }` naming a handle member. Every internal function takes the `CheckerAdapter` (threaded from the public entry points, or `ctx.adapter`/`ctx.types.adapter`).
  - Symbol-flag tests (`SymbolFlags.Class`, `Alias`, …) → `symbolFacts`.
  - Declaration reads (`valueDeclaration`, `declarations[].resolve()`) → `declarationsOf`.
  - `typeToString` → `typeText`.
- **`mono.ts`:** likewise.
  - `PlanMonomorphizationInputs.adapter` is used directly.
  - `typeArgumentsOf(checker, type)` → `adapter.typeArguments(type) ?? []`, preserving today's empty-on-failure reading.
  - `propertiesOf` → `adapter.properties` + `adapter.typeOfSymbol`.
- **`packages/front/test/adapter-effect.test.ts`:** one new case, "a renamed/re-exported Effect import is recognised through the adapter's canonical symbol", which re-asserts an EV-18 row through the Effect adapter's own entry point (`serviceTable` or `mapEffectType` on the fixture).
- **`packages/front/test/mono.test.ts`:** one new case, "instances are keyed by type id, not by handle identity", which maps the same generic instantiated twice at the same type from two call sites and gets one instance.
- **`scripts/check-front-hygiene.mjs`:** the `adapters/effect.ts` and `mono.ts` ratchet entries are removed. Only `lower/context.ts`'s entry remains.

## Interface
No new interface. The public entry points keep T-CHK-01's adapter-taking signatures.

## Instructions
1. **Claim**, and record the goldens, corpus and census baselines (T-SRC-02 Instruction 1).
2. **Migrate `mono.ts`** (smaller). After it, run `pnpm vitest run packages/front/test/mono.test.ts` and goldens `--check`.
3. **Migrate `effect.ts`** function by function, starting from the leaves (`factsOf`, `effectNameAt`, `computeDataClass`) up to the entry points. Replace each `const checker = rawChecker(adapter)` by adapter queries until no `rawChecker` remains. After each function, run `pnpm vitest run packages/front/test/adapter-effect.test.ts`.
4. **Add the two test cases.**
5. **Hygiene:** delete both ratchet entries; `node scripts/check-front-hygiene.mjs` → ok.
6. **Byte-identity:** goldens `--check`, corpus `--check`, census `cmp`. The census exercises Effect-heavy qadi modules, so this is the adapter's strongest regression guard. Then `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** the two cases above.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing case of `adapter-effect.test.ts`, `mono.test.ts`, `origin.test.ts` and `effects-trust.test.ts`; the goldens (Effect fixtures such as `apps/authorization-service`, `apps/class-service-port`); the census.

## Acceptance criteria
- [ ] Off the checker: `rg -nE "\.checker\b|checker\s*\.|rawChecker|(TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind)\.|flags[^;]*& *[0-9]|1 << [0-9]" packages/front/src/adapters/effect.ts packages/front/src/mono.ts` → no match; `rg -nU "as unknown as \{[^}]*\b(getSymbol|getTarget|getAliasSymbol|flags|valueDeclaration|declarations|resolve|value)\b" packages/front/src/adapters/effect.ts packages/front/src/mono.ts` → no match.
- [ ] Ratchet down to one entry: the ratchet in `scripts/check-front-hygiene.mjs` has exactly the `packages/front/src/lower/context.ts` entry; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
- [ ] Only `tsapi.ts` and `lower/context.ts` still reach the raw checker: `rg -ln "checker\.[A-Za-z]+\(|rawChecker\(" packages/front/src` → `packages/front/src/tsapi.ts`, `packages/front/src/lower/context.ts`.
- [ ] `pnpm vitest run packages/front/test/adapter-effect.test.ts packages/front/test/mono.test.ts packages/front/test/origin.test.ts packages/front/test/effects-trust.test.ts` → all pass, including the two new cases.
- [ ] Byte-identical: goldens `--check`, corpus `--check`, census `cmp`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The service table is cached per checker today.** `serviceTable` memoises on its first argument; that is the adapter since T-CHK-01. Keep one table per project, keyed by the adapter object (stable for the `withProject` scope), not per call.
- **`dataClassOfType` reads the class symbol through the type's symbol.** Keep `SymbolFacts.has("class")` and `declarationsOf` equivalent to `symbol.valueDeclaration ?? declarations[0]`. `declarationsOf` puts the value declaration first by contract.
- **Mono instances must stay deterministic.** Key maps by `typeId`/`symbolId`, never by ref identity (D-09 Open risks).

## Out of scope
- Removing `LowerContext.checker`, `LoadedProject.checker` and the bridge, and unexporting the raw types: T-CHK-07.
- `lowerOpaqueCall` in the Effect adapter's call path: T-FLOW-08.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
