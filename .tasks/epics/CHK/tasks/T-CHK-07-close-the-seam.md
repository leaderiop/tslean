---
id: T-CHK-07
title: "Close the seam: checker types stop being exported, the ratchet goes, a hygiene self-test, census wall time within 10 %"
phase: CHK
lane: front
status: claimed
owner: claude-impl-CHK07
claimed_at: 2026-10-05T04:13Z
size: S
priority: normal
depends_on: [T-CHK-05, T-P2-56]
human_gate: null
touches:
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/project.ts"
  - "scripts/check-front-hygiene.mjs"
  - "packages/front/test/front-hygiene.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C09.1]
fulfils: []
relates: []
---

# T-CHK-07 — Close the seam: checker types stop being exported, the ratchet goes, a hygiene self-test, census wall time within 10 %

## Goal
The checker adapter becomes a compile-time fact.
- **Closed brands:** `TypeRef`, `SymbolRef` and `SignatureRef` become closed opaque brands, so a caller cannot read a handle member.
- **Unexported raw types:** `tsapi.ts` stops exporting `Checker`, `Type`, `Symbol`, `Signature` and the flag enums (`TypeFlags`, `SymbolFlags`, `ObjectFlags`, `ElementFlags`, `SignatureFlags`, `SignatureKind`, `NodeFlags`), so a direct checker call outside `tsapi.ts` does not compile.
- **Transitional pieces deleted:** the `rawChecker` bridge, `LoadedProject.checker`, `LowerContext.checker`, and `makeLowerContext`'s legacy `{ checker }` input.
- **Hygiene:** the ratchet allowlist is deleted, and the hygiene self-test proves every rule fires with no exemption left.
- **Performance:** the qadi front bench stays within 10 % of T-CHK-01's pre-CHK baseline.
- **Test seams stay in tests (added 2026-10-05 under PROTOCOL §6.5, from the T-CHK-04 reviewer `[claude-filer12]`):** `probeNativeReads` (the T-CHK-04 seam in `tsapi.ts` that makes every contained native read injectable) is exported for `packages/front/test/lower-panic.test.ts` only; today that is a convention. A hygiene rule forbids any use of it outside `tsapi.ts` and `packages/*/test/**`, with a self-test case and a mutation proof.

## Why
- **C09.1:** until the raw types stop being exported, the seam is a convention. D-09 enforcement (i): "a direct checker call does not compile". Enforcement (ii), the hygiene rules, catches what types cannot see (numeric masks, API views).
- **D-09 Open risks, "Performance":** about 30 extra function hops per checker query, and the checkpoint copies (T-CHK-02). The 10 % budget on qadi front wall time is the epic's performance gate.

## Findings addressed
- **C09.1:** closed. The adapter is the only module that can reach the checker.

## Decision
- **D-09 "Consequences" CHK-05** (final id T-CHK-07, D-10 §12):
  - stop exporting the raw types and enums;
  - delete the ratchet;
  - a hygiene self-test proving each rule fires on a planted violation;
  - qadi front-census wall time before/after, where a regression above 10 % is a failure.
- **D-10 §7:** `tsapi.ts` is CHK-01 → **CHK-07**; the hygiene script is … → CHK-05 → **CHK-07**.
- The transitional pieces from T-CHK-01 (open brands, `rawChecker`, the `checker` fields) are removed here, as T-CHK-01's Decision states.

## File held by an in-flight `.plan` task
Removing `LowerContext.checker` and `makeLowerContext`'s legacy input edits `packages/front/src/lower/context.ts`, a file of the in-flight `.plan` task T-P2-56 at planning time. It is in `touches`, and `depends_on` lists T-P2-56 directly (V10); T-P2-56 is also in this task's closure through T-CHK-01, so it will be `done` long before this task is claimable. V8 holds: `context.ts`'s other open task, CHK-01, is in the closure.

## Read first
- `packages/front/src/tsapi.ts`: the transitional block T-CHK-01 marked (open brands, `rawChecker`, the still-exported raw types and enums).
- `packages/front/src/project.ts` (`LoadedProject.checker`) and `packages/front/src/lower/context.ts` (`LowerContext.checker`, `makeLowerContext`'s `{ checker }` form).
- `scripts/check-front-hygiene.mjs` (the ratchet, down to `lower/context.ts`'s entry after T-CHK-05) and `packages/front/test/front-hygiene.test.ts` (T-CHK-01's self-test).
- T-CHK-01's handoff: the bench baseline (three-run medians of `fixtures.totalMs`, `qadi.totalMs` and `qadi.msPerKloc`).

## Deliverables
- **`packages/front/src/tsapi.ts`:**
  - `TypeRef = { readonly [typeBrand]: "TypeRef" }` (and the same for symbols and signatures), with private `unwrapType`/`wrapType` conversions inside the module;
  - `export type { Checker, … }` and the enum re-exports are reduced to the typed AST (`Node`, `SourceFile`, `SyntaxKind`, the node interfaces, `skipTrivia`), `API`, `withApi`, `DiagnosticCategory`, `CompilerOptions`/`Program`/`TypeScriptDiagnostic` (what `project.ts` needs), and the adapter;
  - `rawChecker` is deleted;
  - the header documents the final rule list.
- **`packages/front/src/project.ts`:** `LoadedProject.checker` is removed. `withProject` creates `adapter` from the snapshot's checker, whose type is inferred, never named outside `tsapi.ts`.
- **Amended, `packages/front/src/lower/context.ts`:** `LowerContext.checker` and the `{ checker }` input form are removed; `makeLowerContext` takes `adapter` only.
- **`scripts/check-front-hygiene.mjs`:** the ratchet list and its exemption and stale-entry code are deleted, and every adapter rule applies to all of `packages/front/src/**` except `tsapi.ts`/`tsapi/**`. The `bridge` rule stays, so that a new bridge cannot be reintroduced.
- **`scripts/check-front-hygiene.mjs` (test-seam rule):** a rule `test-seam` (`/\bprobeNativeReads\b/g`) over every non-test source under `packages/**` (not `packages/*/test/**`), exempting only `packages/front/src/tsapi.ts`, where it is defined. A production call or import fails the gate. Any future test-only seam is added to the same rule list, so the convention is one place.
- **`packages/front/test/front-hygiene.test.ts`:**
  - a planted `import { probeNativeReads } from "./tsapi.ts"` in a non-test file under `packages/front/src/` fails the `test-seam` rule, while `tsapi.ts` and `packages/front/test/lower-panic.test.ts` do not;
  - the ratchet cases are removed;
  - each rule fires on a planted violation;
  - a planted `import type { Checker } from "./tsapi.ts"` fails `tsc` (run via the TypeScript API the repo already uses, or by asserting the export set of `tsapi.ts` with the typecheck of a planted file in a temporary project);
  - `tsapi.ts` itself stays exempt.

## Interface
```ts
// packages/front/src/tsapi.ts (final)
declare const typeBrand: unique symbol
export type TypeRef = { readonly [typeBrand]: "TypeRef" }           // opaque: only the adapter looks inside
export type SymbolRef = { readonly [symbolBrand]: "SymbolRef" }
export type SignatureRef = { readonly [signatureBrand]: "SignatureRef" }
export interface CheckerAdapter { /* unchanged from T-CHK-01 */ }
type TsChecker = import("typescript/unstable/sync").Checker          // module-private alias, not exported
export function checkerAdapter(checker: TsChecker): CheckerAdapter   // project.ts passes the snapshot's checker without naming its type
// NOT exported any more: Checker, Type, Symbol, Signature, TypeFlags, SymbolFlags, ObjectFlags, ElementFlags,
// SignatureFlags, SignatureKind, NodeFlags, rawChecker.
```
(An equivalent is moving adapter creation into `tsapi.ts` itself, as a `withApi` variant that yields the adapter. Pick one, and say which in the handoff.)

## Instructions
1. **Claim**, with the front-matter amendment, and record the goldens, corpus and census baselines.
2. **Close the brands.** Compile (`pnpm typecheck:packages`). Every error names a place that still reads a raw handle: it is a missed migration. Fix it through an adapter query. If the query is missing, stop under PROTOCOL §10 (the surface was declared complete in T-CHK-01).
3. **Unexport** the raw types and enums, **delete** `rawChecker`, **remove** the three transitional `checker` fields and the legacy input, and compile again.
4. **Hygiene:** delete the ratchet, and update the self-test.
5. **Bench:** run `node scripts/bench-front.mjs --qadi` three times on the branch and take the medians. The gate is `qadi.totalMs` ≤ 1.10 × the T-CHK-01 baseline median, and `fixtures.totalMs` ≤ 1.10 × its baseline. Record both pairs in the handoff, then `git checkout -- .reports/tsl/bench/front.json` (the bench file is a record, not a determinism surface, and is not in `touches`). If the gate fails, profile: the usual suspect is a lost batch (`typesAt`/`symbolsAt`) or T-CHK-02's checkpoint copies. Fix before handing off; the budget is not waived.
6. **Byte-identity:** goldens `--check`, corpus `--check`, census `cmp`. Then `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** the planted-import typecheck case in `front-hygiene.test.ts`.
- **Deleted as waste:** the ratchet cases of `front-hygiene.test.ts` (exempt pair, stale entry). The mechanism no longer exists.
- **Kept unchanged (regression guards):** `tsapi.test.ts`, `types.test.ts`, `call-flows.test.ts`, `adapter-effect.test.ts`, `mono.test.ts`, `hardening.test.ts`, the goldens, the corpus, the census.

## Acceptance criteria
- [ ] The raw types are gone from the seam: `rg -nE "export (type )?\{[^}]*\b(Checker|Type|Symbol|Signature|TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind|NodeFlags)\b" packages/front/src/tsapi.ts` → no match; `rg -n "rawChecker" packages/front` → no match.
- [ ] No checker access outside the adapter:
  - `rg -nE "checker\.[a-zA-Z]+\(" packages/front/src | rg -v "^packages/front/src/tsapi"` → no match (D-09 Verification);
  - `rg -nE "\bchecker\s*:" packages/front/src/{project.ts,lower/context.ts,types.ts}` → no match.
- [ ] No ratchet: `rg -n "RATCHET|ratchet" scripts/check-front-hygiene.mjs` → no match; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
- [ ] The test seam stays in tests: `rg -n probeNativeReads packages --glob '!**/test/**'` -> only `packages/front/src/tsapi.ts`; mutation proof recorded in the handoff: adding `probeNativeReads(undefined)` to any `packages/front/src/lower/*.ts` makes `node scripts/check-front-hygiene.mjs` exit non-zero with rule `test-seam`, and removing it restores `front hygiene: ok`.
- [ ] The self-test proves every rule: `pnpm vitest run packages/front/test/front-hygiene.test.ts` → all pass, with one planted case per rule (`ts-import`, `checker`, `api-view`, `flag-enum`, `flag-mask`, `bridge`, `test-seam`) and the planted-import typecheck case.
- [ ] The brands are closed: `rg -n '\?\s*:\s*"(TypeRef|SymbolRef|SignatureRef)"' packages/front/src/tsapi.ts` → no match; `pnpm typecheck:packages` → exit 0.
- [ ] Performance within budget: the handoff records the before and after medians, and both ratios are ≤ 1.10.
- [ ] Byte-identical: goldens `--check`, corpus `--check`, census `cmp`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Maps keyed by a ref object break once the brand is opaque and refs may be re-wrapped.** Key by `typeId`/`symbolId` (D-09 Open risks). The type errors from closing the brand find no such sites; review the maps by reading.
- **`scripts/ts-canary.sh` greps `packages/front/src/tsapi.ts`** in the typecheck log to detect API shape drift. It keeps working: all shape adaptation is now in that file.
- **The bench needs the qadi checkout** (`../qadi` or `QADI_SRC`), exactly as the baseline run had. A different checkout or machine invalidates the ratio. Run both on the same machine, or re-run the baseline on `main` at claim time and say so.

## Out of scope
- New adapter queries (a missing one blocks under PROTOCOL §10; it is not added here).
- ADR-EL-003's text. Its decision is unchanged, and the reviewer may ask for its Consequences to mention the adapter; if so, that is a CCR against `spec/decisions/003-ts7-checker-front-end.md` (D-09: "updates ADR-EL-003's Consequences text only if the reviewer asks").

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
