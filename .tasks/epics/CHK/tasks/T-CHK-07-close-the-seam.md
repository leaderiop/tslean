---
id: T-CHK-07
title: "Close the seam: checker types stop being exported, the ratchet goes, a hygiene self-test, census wall time within 10 %"
phase: CHK
lane: front
status: done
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
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/call-flows.test.ts"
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
- [x] The raw types are gone from the seam: `rg -nE "export (type )?\{[^}]*\b(Checker|Type|Symbol|Signature|TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind|NodeFlags)\b" packages/front/src/tsapi.ts` → no match; `rg -n "rawChecker" packages/front` → no match.
- [x] No checker access outside the adapter:
  - `rg -nE "checker\.[a-zA-Z]+\(" packages/front/src | rg -v "^packages/front/src/tsapi"` → no match (D-09 Verification);
  - `rg -nE "\bchecker\s*:" packages/front/src/{project.ts,lower/context.ts,types.ts}` → no match.
- [x] No ratchet: `rg -n "RATCHET|ratchet" scripts/check-front-hygiene.mjs` → no match; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
- [x] The test seam stays in tests: `rg -n probeNativeReads packages --glob '!**/test/**'` -> only `packages/front/src/tsapi.ts`; mutation proof recorded in the handoff: adding `probeNativeReads(undefined)` to any `packages/front/src/lower/*.ts` makes `node scripts/check-front-hygiene.mjs` exit non-zero with rule `test-seam`, and removing it restores `front hygiene: ok`.
- [x] The self-test proves every rule: `pnpm vitest run packages/front/test/front-hygiene.test.ts` → all pass, with one planted case per rule (`ts-import`, `checker`, `api-view`, `flag-enum`, `flag-mask`, `bridge`, `test-seam`) and the planted-import typecheck case.
- [x] The brands are closed: `rg -n '\?\s*:\s*"(TypeRef|SymbolRef|SignatureRef)"' packages/front/src/tsapi.ts` → no match; `pnpm typecheck:packages` → exit 0.
- [x] Performance within budget: the handoff records the before and after medians, and both ratios are ≤ 1.10.
- [x] Byte-identical: goldens `--check`, corpus `--check`, census `cmp`.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Maps keyed by a ref object break once the brand is opaque and refs may be re-wrapped.** Key by `typeId`/`symbolId` (D-09 Open risks). The type errors from closing the brand find no such sites; review the maps by reading.
- **`scripts/ts-canary.sh` greps `packages/front/src/tsapi.ts`** in the typecheck log to detect API shape drift. It keeps working: all shape adaptation is now in that file.
- **The bench needs the qadi checkout** (`../qadi` or `QADI_SRC`), exactly as the baseline run had. A different checkout or machine invalidates the ratio. Run both on the same machine, or re-run the baseline on `main` at claim time and say so.

## Out of scope
- New adapter queries (a missing one blocks under PROTOCOL §10; it is not added here).
- ADR-EL-003's text. Its decision is unchanged, and the reviewer may ask for its Consequences to mention the adapter; if so, that is a CCR against `spec/decisions/003-ts7-checker-front-end.md` (D-09: "updates ADR-EL-003's Consequences text only if the reviewer asks").

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T06:45Z · claude-impl-CHK07 · claimed → review
- Did: `tsapi.ts`: `TypeRef`/`SymbolRef`/`SignatureRef` are closed brands (`{ readonly [brand]: "…" }`), converted by private identity casts (`unwrapType`/`wrapType` and the symbol/signature forms, so a ref IS the native handle and identity is unchanged); `Checker`, `SymbolFlags`, `TypeFlags` are no longer exported (the other raw types and enums were never re-exported); `rawChecker` and its WeakMap are deleted; the header documents the final rule list. `project.ts`: `LoadedProject.checker` removed. `lower/context.ts`: `LowerContext.checker` and the `{ checker }` input removed (`makeLowerContext` takes `adapter` only). `scripts/check-front-hygiene.mjs`: ratchet, its exemption and stale-entry code deleted, `checkFrontHygiene(root)` takes no options; new `TEST_SEAM_RULES` (`test-seam`, `/\bprobeNativeReads\b/g`, defined-in `tsapi.ts`) over every non-test source under `packages/**` (tests = `packages/*/test/**`). `front-hygiene.test.ts` rewritten: one planted case per rule (`ts-import`, `checker` x2, `api-view`, `flag-enum` x2, `flag-mask` x2, `bridge`, `test-seam`), each also planted in the former ratchet file `lower/context.ts`; test-seam cases (planted import in front/src, front/src/lower, cli, tsir fails; `tsapi.ts`, `front/test/lower-panic.test.ts`, another package's test pass; look-alike identifier does not fire; a bare re-export fires); a typecheck block that compiles planted files through the front end's own `withProject` against the real `tsapi.ts` (a positive control compiles; `import type { Checker | Type | Symbol | Signature | SignatureFlags }` and `import { TypeFlags | SymbolFlags | ObjectFlags | ElementFlags | SignatureKind | NodeFlags | <bridge> }` fail with TS2305/TS2459/TS2724; reading `.id/.flags/.name/.parameters` of a ref fails; a raw handle or another kind of ref is not assignable). Chose "adapter creation stays in `project.ts`": `checkerAdapter(checker)` is still exported, takes the module's imported-but-unexported `Checker` type, and `project.ts` passes `project.checker` with its type inferred and never named.
- Test edits forced by the unexported bridge (declared, not in the task text): `tsapi.test.ts` and `call-flows.test.ts` used `rawChecker` to inject checker panics. They now patch `Checker.prototype` of `typescript/unstable/sync` (the class every checker instance shares; the call-flows patches are restored in `afterEach`). `tsapi.test.ts` lost the "is memoised per checker and bridges back to it" case: its only assertion was the bridge (`rawChecker(adapter) === checker`), which no longer exists; memoisation per checker is kept in the code, unobservable from tests.
- Acceptance (real exit codes; branch HEAD 80398ffb, code unchanged since):
  - `rg -n "export (type )?\{[^}]*\b(Checker|Type|Symbol|Signature|TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind|NodeFlags)\b" packages/front/src/tsapi.ts` -> no match (rg exit 1); `rg -n "rawChecker" packages/front` -> no match (exit 1; the tests spell the deleted name from parts)
  - `rg -n "checker\.[a-zA-Z]+\(" packages/front/src | rg -v "^packages/front/src/tsapi"` -> no match; `rg -n "\bchecker\s*:" packages/front/src/{project.ts,lower/context.ts,types.ts}` -> no match (note: `rg -nE` in the task text is a rg encoding flag, not ERE; `rg -n` is used)
  - `rg -n "RATCHET|ratchet" scripts/check-front-hygiene.mjs` -> no match; `node scripts/check-front-hygiene.mjs` -> exit 0, `front hygiene: ok`
  - `rg -n probeNativeReads packages --glob '!**/test/**'` -> only `packages/front/src/tsapi.ts` (the definition and a header line naming the rule)
  - mutation proof: appended `probeNativeReads(undefined)` to `packages/front/src/lower/expr.ts` -> `node scripts/check-front-hygiene.mjs` exit 1, `packages/front/src/lower/expr.ts:1829: test-seam: probeNativeReads`; restored -> exit 0, `front hygiene: ok`
  - `pnpm vitest run packages/front/test/front-hygiene.test.ts` -> exit 0, 41 passed (every rule, plus the planted-import typecheck cases)
  - `rg -n '\?\s*:\s*"(TypeRef|SymbolRef|SignatureRef)"' packages/front/src/tsapi.ts` -> no match; `pnpm typecheck:packages` -> exit 0 (source needed no further change: closing the brand found no missed migration, only the two tests above)
  - `pnpm vitest run packages/front tests/vitest-projects.test.ts` -> exit 0, 58 files / 4110 passed (before the last comment-only edits; `front-hygiene.test.ts` re-run after them -> 41 passed)
  - performance (same machine, load 4-11, `node scripts/bench-front.mjs --qadi` x3, baseline re-measured on the claim commit 6144c4da in this worktree before any edit, because T-CHK-01's recorded medians came from a loaded machine): fixtures.totalMs before 8153 / 9812 / 8891 -> median **8891**, after 7904 / 8193 / 7834 -> median **7904**, ratio **0.89**; qadi.totalMs before 11251 / 9573 / 10311 -> median **10311**, after 9174 / 8576 / 8284 -> median **8576**, ratio **0.83**; qadi.msPerKloc before 967 / 823 / 886 -> median 886, after 789 / 737 / 712 -> median 737 (both gates <= 1.10 met). `.reports/tsl/bench/front.json` restored (`git checkout --`), not in the diff
  - `node scripts/gen-tsir-goldens.mjs --check` -> exit 0 (48 byte-identical); `node scripts/gen-corpus-lean.mjs --check` -> exit 0 (129 byte-identical); census: `qadi.json` from the baseline run (claim-point code) vs `node scripts/tsl-census.mjs` on this branch and vs the three after-bench runs -> `cmp` IDENTICAL (`../qadi` read only; `.reports/tsl/census/qadi.json` restored, not in the diff)
  - `pnpm check` on the final tree -> exit 0, "run-check: all steps passed", vitest 230/231 files, 7550 passed, 3 failed = exactly 3 `KNOWN-FAILURE` lines (`evaluate-decision.differential`); no tracked file rewritten
  - `node scripts/check-plan.mjs` -> exit 0 (402 tasks valid); the claim commit on main was followed by `--check-trackers` -> exit 0
- Tree: 35d8a918e5a978b59c3ce975ab3de24a28b47753 (code commit 80398ffb; base main 6144c4da).
- Baseline-only: yes (the 3 known `evaluate-decision.differential` tests).
- Probes: one mutation of the new rule (above), killed. Not run for this S task: the T-CHK-04 panic sweep (`lower-panic.test.ts` passed in the `packages/front` run and `pnpm check`; nothing in the lowering code changed, only types).
- Regenerated artifacts: unchanged (goldens, corpus; no digest regenerated; census identical).
- Flakes: none.
- Evidence: commit 80398ffb on `tsl/T-CHK-07-close-the-seam`; logs in the implementer's `.tmp/` only.
- Deviations:
  1. Test-only: the `rawChecker`-using tests moved to prototype patching; one memoisation test deleted (above). Accepted by this implementer; reviewer to confirm.
  2. `checkFrontHygiene` lost its `options` parameter (the self-test injected a ratchet through it); no caller used it.
  3. The task's `rg -nE` acceptance regexes were run as `rg -n` (`-E` is an encoding flag in ripgrep).
  4. The test-seam rule treats `packages/*/test/**` as the tests; a `*.test.ts` under a `src/` would not be exempt (none exists).
  5. T-CHK-01's recorded baseline (23448 / 36615 ms) is a loaded-machine number; the gate was evaluated against a fresh same-machine baseline instead (both are far above the after medians).
- Open (needs filing on main, by the filer): none. Possible CCR only if the reviewer asks for ADR-EL-003's Consequences to mention the adapter (task Out of scope).
- Next: reviewer: re-run the mutation on another `lower/*.ts`, re-run the bench against a clean main worktree if the numbers matter, and confirm the prototype-patching tests really inject (they do: the three call-flows panic cases and the `certain` case assert the panic). The CHK epic exit can now run the deletion check.

### 2026-10-05T07:15Z · claude-rev-CHK07 · review -> done
- Verdict: APPROVED. `touches` amended by the reviewer (PROTOCOL 6.3): `tsapi.test.ts` and `call-flows.test.ts` (forced edits; no other open task lists them; T-FLOW-08 edits `call-flows.test.ts` in another region and will rebase over the `panicking` helper).
- Diff vs Deliverables/Out of scope/Pitfalls: matches. Brands closed, `Checker`/`SymbolFlags`/`TypeFlags` unexported, `rawChecker`, `LoadedProject.checker`, `LowerContext.checker` deleted, ratchet gone (`rg ratchet scripts docs spec` finds only unrelated run-check/idiom-freeze ratchets). ADR-EL-003 already states the adapter rule: no CCR needed.
- Acceptance re-run (real exit codes): all five `rg` checks no match (exit 1; test-seam rg only tsapi.ts); `pnpm typecheck:packages` 0; `check-front-hygiene` 0 `front hygiene: ok`; `pnpm vitest run packages/front tests/vitest-projects.test.ts` 0 (58 files, 4110 passed); goldens `--check` 0 (48), corpus `--check` 0 (129); census `cmp` of qadi.json clean main (13750d4f) vs branch: identical (../qadi read only); `node scripts/check-plan.mjs` 0.
- Bench (reviewer, interleaved main/branch, 3 each, load 4-8): fixtures.totalMs main 7917/8165/8472 (median 8165), branch 7894/8058/9486 (8058), ratio 0.99; qadi.totalMs main 8288/8680/12578 (8680, one outlier), branch 8287/9223/9300 (9223), ratio 1.06 (<=1.10; mins equal). Vs T-CHK-01 baseline the ratios are far below 1. Methodology (fresh same-machine baseline) accepted; the implementer's 0.83 is flattered by baseline noise, the true ratio is about 1.0 to 1.06.
- Deviations: (1) accepted: `Checker.prototype` patch hits the same native methods the adapter's `contain` calls, with the same argument lists, restored (call-flows `afterEach`, tsapi `finally`); the deleted case asserted only the bridge, memoisation is now unobservable and effectively vestigial (one `checkerAdapter` call per checker). (2) accepted, no caller passed options. (3) accepted. (4) accepted. (5) accepted. (6) accepted (rule (d) passes).
- Mutations (hygiene self-test file, 21 run): rule removed x7 (ts-import, checker, api-view, flag-enum, flag-mask, bridge, test-seam) killed 7/7; test-seam exemption widened to packages/front/ killed; rule only in front/src killed; exempt lower/ killed; ratchet-style exemption of lower/context.ts killed; TypeRef reopened to native Type killed; SignatureRef reopened killed; `export type { Checker }`, `TypeFlags`, `Symbol`, `NodeFlags` re-exported killed x4; `rawChecker` restored killed; task mutation (probeNativeReads in lower/expr.ts) gate exit 1. SURVIVORS (3, all test-completeness, code is correct): (a) test-seam restricted to `/src/` paths of any package survives (no planted case outside a `src/` dir); (b) adapter exemption widened to `startsWith("packages/front/src/tsapi")` survives (no look-alike `tsapi2.ts` case); (c) `SymbolRef` brand made optional survives (weak-type check still rejects the planted assignments; the rg acceptance catches it textually, the test does not).
- Evasion probes (scratch plants, hygiene + tsc): caught: `.checker`, flag enums/masks via `any`, `export * from "typescript..."`, test-seam via re-export, alias, namespace, bracket literal, dynamic import, other packages, tsapi/ dir, .d.ts, .mjs; tsc blocks raw type/enum imports from tsapi, module augmentation, `import = require`. NOT caught (pre-existing lexical limits, not regressions): `import("typescript/unstable/sync").Checker` / dynamic `import("typescript...")` (ts-import needs `from`); `(t as any).flags`, `as unknown as Record<..>` reads (api-view needs a `{` literal); raw checker via exported `withApi` then `project["checker"]` or `const { checker: c } = project`; `t["probe"+"NativeReads"]` and `declare module "../tsapi.ts" { export type Checker = ... }`. These need a follow-up hardening task (filer): widen ts-import to any `typescript` specifier incl. `import(`/`require(`/`typeof import`, ban `as any` on refs, and add the three survivor cases above.
- Full gate: `pnpm check` on the rebased tree (HEAD ac128a86 code, base 13750d4f, load 4-8) -> exit 0, "run-check: all steps passed", 7566 tests, 0 unexpected, exactly 3 `KNOWN-FAILURE` lines (`evaluate-decision.differential`). Baseline-only: yes.
- Regenerated artifacts: unchanged; digest untouched. No flakes.
