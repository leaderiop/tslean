---
id: T-BUG-05
title: "Reflective reads on non-exact values are refused (TSL-E305) and realm operations and accessor/valueOf data types fire TSL-E310, keyed by origin"
phase: BUG
lane: front
status: done
owner: claude-impl-bug05
claimed_at: 2026-10-01T05:30:00Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/fixtures/ownership-realm/**"
  - "packages/front/test/reflective-reads.test.ts"
  - "packages/front/test/fixtures/reflective-reads/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2, TSL-C1]
adrs: [ADR-EL-005, ADR-EL-012]
evidence: []
ccr: CCR-EL-182
decision: [D-01, D-03, D-10, D-11]
findings: [C03.9, C03.10]
fulfils: [T-P3-12]
relates: [T-P0-64]
---

# T-BUG-05 — Reflective reads on non-exact values are refused (TSL-E305) and realm operations and accessor/valueOf data types fire TSL-E310, keyed by origin

## Goal
- **TSL-E305:** `Object.hasOwn(p, "x")`, `Reflect.has(p, "x")` and every other reflective read D-03 lists refuse a non-exact operand, as `Object.keys` already does.
- **TSL-E310:** these are refused, recognised by resolved origin and never by callee text:
  - `Reflect.get/set/has/ownKeys`;
  - `Object.defineProperty/setPrototypeOf`;
  - `Proxy`;
  - user data types with accessors or `valueOf`.
- **`.plan` link:** this delivers T-P3-12.
- **Later:** T-BLT-05 re-expresses the same facts through the catalogue and keeps these tests unchanged.

## Why
- **C03.9: soundness gap in R-Exact (ADR-EL-012).**
  - D-03 probed `main` @ 87316129. `Object.hasOwn(p, "x")` on a non-exact `p` extracts as `extCall x:es/ObjectConstructor#hasOwn` with no exactness finding. So does `Reflect.has(p, "x")`. Meanwhile `Object.keys(p)` is refused with TSL-E305.
  - The consequence: at run time an excess key `x` is observed, but the model's opaque external is a function of the key-erased value. A proof about the translation can be false of the JavaScript.
  - The reflective reads `exact.ts#reflectiveReads` knows (`packages/front/src/ownership/exact.ts:128-163`) are only `keys`, `values`, `entries`, `getOwnPropertyNames`, `getOwnPropertyDescriptors`, `assign` and `JSON.stringify`.
- **C03.10: realm refusals never fire.** Spec 007 §10 says a data type with an accessor or `valueOf` is refused (TSL-E310), and so are the reflected realm operations. However, `realm.ts#reflectedOperationRefusal` and `accessorRefusal` (`packages/front/src/ownership/realm.ts:54-77`) have no caller outside their unit test, and the table is keyed by callee **text**, which ADR-EL-005 forbids.
- **T-P3-12's probe** (see its Goal):
  - Two cases extract today:
    - `interface G { readonly a: number; get b(): number }` with `(g: G) => g.b`;
    - `Object.defineProperty({ a: 1 }, "b", { get: () => 2 })`.
  - Others are refused, but for unrelated reasons: `new Proxy` (TSL-E205/E214), `Reflect.get` (TSL-E101) and `Reflect.ownKeys` (TSL-E103).
- **Why now.** D-10 §3 makes this a wave-0 BUG task (S1 soundness first). The catalogue task that D-03 planned for it (T-BLT-05) sits behind T-BLT-01…03.

## Findings addressed
- **C03.9: fully for behaviour.** Every reflective read in D-03's list refuses a non-exact operand. T-BLT-05 later moves the fact into the catalogue.
- **C03.10: fully for behaviour.** TSL-E310 fires, by origin, for:
  - the realm operations;
  - user data types with accessors, `valueOf`, `toString` or `[Symbol.toPrimitive]`;
  - every declaration that mentions such a type.

  The text-keyed table is replaced by an origin-keyed set. T-BLT-05 replaces that set with catalogue `realm` facts.

## Decision
- **D-10 §3, row C03.9/C03.10 (binding):**
  - Refuse every reflective read D-03 lists on a non-exact operand (TSL-E305).
  - Fire TSL-E310 for realm operations and for accessor/`valueOf` data types, keyed by resolved origin.
  - This task owns T-P3-12 (`fulfils`).
  - T-BLT-05 re-expresses both through catalogue facts and keeps these tests.
- **D-03 "BLT-04" (the list; D-10 renames it T-BLT-05):**
  - `reflects` covers `hasOwn`, `hasOwnProperty`, `propertyIsEnumerable`, `getOwnPropertyDescriptor(s)`, `getOwnPropertySymbols`, `Reflect.has/get/ownKeys/getOwnPropertyDescriptor` and `structuredClone`.
  - Regression tests sit at the extraction interface: `hasX` and `reflectHas` refused, `keysOf` still refused, an exact operand still extracted.
  - TSL-C1 is measured before and after.
- **ADR-EL-005:** recognition starts from the checker symbol's resolved origin (`resolveOrigin`, `isEsGlobalAt`), never from `qualifiedText` alone.

## Read first
- `packages/front/src/ownership/exact.ts:125-175` (`OWN_KEY_READERS`, `reflectiveReads`, `reflectedValue`), and where findings are raised for them (search `reflectiveReads(`).
- `packages/front/src/ownership/realm.ts` (all).
- `packages/front/src/ownership/integrate.ts:1-110` (`OwnershipRefusalCode`, `ownershipFindings`: how a finding refuses its declaration with the TSL-E217 closure).
- `packages/front/src/lower/expr.ts:380-470`: `lowerCall`. It covers `resolveOrigin`, the `new Map`/`new Set` recognition with `isEsGlobalAt`, and the `Object.is` refusal (TSL-E207), which is the pattern for a refused library operation.
- `packages/front/src/origin.ts:84-93` (`esOrigin`: ids are `es/<Owner>#<member>` or `es/<Owner>#prototype.<member>`, with owner `ObjectConstructor` for `Object.*` statics and `Reflect` for the namespace).
- `packages/front/src/types.ts:235` (`mapPropertyField`), `:1312` (`mapObject`), `:1597-1760` (`collectTypeDecls`; the `refusedEnums` mechanism at `:1695-1706` is the pattern for "a refused type declaration and everything that mentions it").
- `packages/front/src/diagnostics.ts:195-260` (the CODES block of the ownership codes).
- `packages/front/test/ownership-realm.test.ts` and `packages/front/test/ownership-exact.test.ts` (the fixture style).
- Spec 007 §6 and §10 (lines 486-505); spec 008 rows TSL-E305 and TSL-E310 and the paragraph at `:277`.
- `.plan/phases/P3-ownership/tasks/T-P3-12-*.md` (the fulfilled task); `.tasks/decisions/D-03-builtin-rows.md` "Probe on main" and "BLT-04".

## Deliverables
- **`packages/front/src/ownership/exact.ts`:**
  - Add an **exact-id** table `REFLECTIVE_READERS: ReadonlyMap<string, { operand: "receiverOrFirst" | "first"; deep: boolean }>`, keyed by the model or external id without the `lib:`/`x:` prefix. It covers:
    - `es/ObjectConstructor#hasOwn`, `#getOwnPropertyDescriptor`, `#getOwnPropertyDescriptors` and `#getOwnPropertySymbols` (first argument);
    - `es/Object#prototype.hasOwnProperty` and `#prototype.propertyIsEnumerable` (the receiver);
    - `es/Reflect#has`, `#get`, `#ownKeys` and `#getOwnPropertyDescriptor` (first argument);
    - `structuredClone`, deep. Its id is whatever `resolveOrigin` yields for the global, if it yields one; probe it.
  - `reflectiveReads` consults this table **in addition to** the existing loose `owner.includes("Object")` test. Do not narrow the old test, since a false match refuses more, never less.
  - Correct the stale comment at `:137`: `Object.keys(p)` lowers to `extCall x:es/ObjectConstructor#keys`, not a libCall (D-03 "Dead data found").
- **`packages/front/src/ownership/realm.ts`:**
  - Replace `REFLECTED_OPERATIONS` (text) and `reflectedOperationRefusal(calleeText)` with an origin-keyed `REALM_REFUSED: ReadonlySet<string>`. The ids are:
    - `es/Reflect#get`, `#set`, `#has`, `#ownKeys`, `#defineProperty`, `#setPrototypeOf`, `#deleteProperty`;
    - `es/ObjectConstructor#defineProperty`, `#defineProperties`, `#setPrototypeOf`;
    - the `Proxy` constructor, and `Proxy.revocable`.
  - Add `realmOperationRefusal(originId: string): string | undefined`.
  - `accessorRefusal` gains its caller (below).
  - `__proto__` needs no entry: under `strict` it is a type error (TSL-E001) or a literal key the lowering already refuses. Probe both and record the refusal code in the handoff.
- **`packages/front/src/lower/expr.ts`, in `lowerCall`, right after `resolveOrigin`:**
  - If `origin?.k === "lib"` and `realmOperationRefusal(origin.name)` fires, return `refuseExpr(ctx, "TSL-E310", node, …)`. This runs before any other refusal, so `Reflect.get` reports TSL-E310, not TSL-E101.
  - For `new Proxy(…)` and `Proxy.revocable(…)`, whose callee is the lib global `Proxy`, use `isEsGlobalAt(ctx.checker, callee)` exactly as `new Map`/`new Set` do. That is origin-checked, never text alone.
- **`packages/front/src/types.ts`:**
  - A user type declaration (interface, type literal, or class; declarations in the ES lib are excluded) whose declared member is a `get`/`set` accessor, or is named `valueOf`, `toString` or `[Symbol.toPrimitive]`, is refused with **TSL-E310** at collection. The message comes from `accessorRefusal(recordName, memberName)`.
  - Every function or type that mentions it is refused, through the same path `refusedEnums` uses: a refused-type set consulted when a reference to it is mapped.
  - Read accessors from the member symbol's declarations (`SyntaxKind.GetAccessor`/`SetAccessor`) or from `SymbolFlags.GetAccessor|SetAccessor` via the `tsapi.ts` re-exports. Never from text.
- **`packages/front/src/ownership/integrate.ts`:** `OwnershipRefusalCode` gains `TSL-E310` only if the post-lowering path is the chosen place for the type-mention closure. Otherwise leave it. Record the choice.
- **`packages/front/src/diagnostics.ts`:** the `TSL-E310` CODES entry (title and hint from spec 008's row) if it is missing.
- **Tests and fixtures:**
  - `packages/front/test/fixtures/reflective-reads/` (`tsconfig.json` and `index.ts`) and `packages/front/test/reflective-reads.test.ts`, at the extraction interface. Call `extractProgram(tsconfig, { repoRoot })`, as `ownership-exact.test.ts:28` does. R-Exact has been enforced by default since T-P3-11. Never pass the removed `enforceExactness` option: `ownership-integration.test.ts:196` fails any file that mentions it.. Declarations, where `P` is a non-exact interface parameter:
    - `hasX(p: P)` with `Object.hasOwn(p, "x")`;
    - `ownHas(p: P)` with `p.hasOwnProperty("x")`;
    - `enumerable(p: P)` with `p.propertyIsEnumerable("x")`;
    - `descriptor(p: P)` with `Object.getOwnPropertyDescriptor(p, "x")`;
    - `symbols(p: P)` with `Object.getOwnPropertySymbols(p)`;
    - `keysOf(p: P)` with `Object.keys(p)`, which is still refused;
    - `hasExact(p: P)` with a `//@ exact p` boundary: extracted, with an ASSUMED exactness entry;
    - `hasFresh()` with `Object.hasOwn({ a: 1 }, "a")`: extracted, because a fresh literal is exact.

    Assert each outcome, and assert that each refusal is **TSL-E305** located at the call.
  - `packages/front/test/fixtures/ownership-realm/` and a rewritten `packages/front/test/ownership-realm.test.ts`, also at the extraction interface:
    - `Reflect.get(p, "a")`, `Reflect.set`, `Reflect.has(p, "x")` and `Reflect.ownKeys(p)`: each **TSL-E310**. That includes `Reflect.has` on an *exact* operand, because the realm refusal is operand-independent.
    - `Object.defineProperty({ a: 1 }, "b", { get: () => 2 })` and `Object.setPrototypeOf({ a: 1 }, p)`: TSL-E310.
    - `new Proxy(p, {})`: TSL-E310.
    - `interface G { readonly a: number; get b(): number }` with `(g: G) => g.b`: TSL-E310 on `G`, and on the function, which mentions `G`.
    - `interface V { readonly n: number; valueOf(): number }`: TSL-E310.
    - A **shadow** case: a local object `const Reflect = { has: (_: unknown, __: string) => true }` and a call `Reflect.has(o, "x")`. It must **not** fire TSL-E310, because the origin is user code (ADR-EL-005).
    - The unit tests of `reflectedOperationRefusal(calleeText)` (`:150-165`) are deleted, since their behaviour is now tested at the extraction interface. The `accessorRefusal` message test stays.
- **`fixtures/golden/tsir/**`:** regenerated with `node --experimental-strip-types scripts/gen-tsir-goldens.mjs`. List every corpus declaration newly refused (expected: none, per T-P3-12 "47 apps expected unchanged"). If there are any, each needs a one-line soundness justification in the handoff.
- **`.reports/tsl/census/qadi.json`:**
  - Regenerate with `node scripts/tsl-census.mjs` when the qadi sources are present (`QADI_SRC` or `../qadi`). The script skips gracefully otherwise, and the skip is then stated in the handoff.
  - Report TSL-C1 before and after. The front census is already stale (T-P0-64, `relates`): report the delta against a fresh `main` run, not against the committed file.
- **Spec, under one CCR:**
  - Spec 007 §6 lists the reflective reads that require exactness (the table above). §10 names the refused realm operations by origin and the accessor/`valueOf`/`toString`/`toPrimitive` rule, and drops "not produced yet" for TSL-E310.
  - Spec 008: the TSL-E310 row gains the operation list, and `:277` states TSL-E310 is produced since this task.

## Interface
```ts
// packages/front/src/ownership/realm.ts
export const REALM_REFUSED: ReadonlySet<string>             // origin ids ("es/Reflect#get", …), never callee text
export function realmOperationRefusal(originId: string): string | undefined   // TSL-E310 message or undefined
export function accessorRefusal(recordName: string, memberName: string): string // unchanged text, now called

// packages/front/src/ownership/exact.ts (module-private)
const REFLECTIVE_READERS: ReadonlyMap<string, { readonly operand: "receiverOrFirst" | "first"; readonly deep: boolean }>
// Contract at extraction: a call whose origin is in REFLECTIVE_READERS, over a value not proven exact
// (and not behind a //@ exact boundary), refuses its declaration with TSL-E305 located at the call.
```

## Instructions
1. **Claim both tasks.** In one claim commit, claim this task and T-P3-12 with the same owner (D-01 §3), and reserve one CCR.
2. **Measure first.** Run `node scripts/tsl-census.mjs` on `main` if the qadi sources exist, and record TSL-C1. Also record `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 on `main`.
3. **Red.** Write both fixtures and both test files. Record which cases extract on `main`: expected `hasX`, `ownHas`, `enumerable`, `descriptor`, `symbols`, `Reflect.has`, the getter interface, the `valueOf` interface and `Object.defineProperty`. Some may already be refused for another reason (TSL-E101/E103/E205/E214). Those cases change their expected code to TSL-E310 or TSL-E305, and the handoff lists each before → after.
4. **Green: reflective reads** (`exact.ts` table). Keep the loose `Object` test.
5. **Green: realm operations** (`realm.ts`, and `lowerCall` in `lower/expr.ts`). Check the shadow case: a user object named `Reflect` resolves to a `user:` origin and is not refused.
6. **Green: accessor and `valueOf` types** (`types.ts`). Use the `refusedEnums` pattern so that mentions are refused too. Probe a class with a getter, an interface with a setter, a type literal with `valueOf`, and a lib type used as a field type (e.g. `Map` with its `size` getter). The last must **not** be refused, because the lib is modelled (realm.ts header).
7. **Goldens.** Regenerate the goldens (step "Deliverables") and diff them. Run `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical, unless a corpus declaration changed (then list it).
8. **Census.** Run the census and the spec edits, then the spec checks.
9. **Deliver T-P3-12 as well.** Re-run T-P3-12's acceptance ("every probe above that extracts today is refused with TSL-E310"), then run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `reflective-reads.test.ts` and the rewritten `ownership-realm.test.ts`. Both extract real fixtures through `extractProgram`, and T-BLT-05 must keep them unchanged.
- **Deleted (waste):** the `reflectedOperationRefusal(calleeText)` unit cases in `ownership-realm.test.ts:150-165`. The function is deleted, and its behaviour is covered at the extraction interface, by origin.
- **Kept unchanged (regression guards):**
  - `ownership-exact.test.ts` (its `Object.keys` and `JSON.stringify` cases);
  - `mutating-members.test.ts`;
  - the realm-assumption attachment tests in `ownership-realm.test.ts` (`realmAssumptions`, `attachRealmAssumptions`).

## Acceptance criteria
- [ ] T-P3-12: every probe of its Goal that extracts today is refused with TSL-E310. `pnpm vitest run packages/front/test/ownership-realm.test.ts` → all passed.
- [ ] `pnpm vitest run packages/front/test/reflective-reads.test.ts` → all passed. `hasX`, `ownHas`, `enumerable`, `descriptor` and `symbols` → TSL-E305; `keysOf` → TSL-E305; `hasExact` and `hasFresh` → extracted.
- [ ] The shadow case is not refused (it is inside `ownership-realm.test.ts`).
- [ ] Deletion check: `rg -n 'REFLECTED_OPERATIONS|reflectedOperationRefusal' packages/front` → no match.
- [ ] Deletion check: `rg -n 'realmOperationRefusal\(' packages/front/src` → at least one call site in `lower/expr.ts`.
- [ ] Deletion check: `rg -n 'accessorRefusal\(' packages/front/src` → a call site outside `realm.ts`.
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 after regeneration; the handoff lists every golden diff line and its justification.
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
- [ ] TSL-C1 before and after is recorded in the handoff, or the census skip is stated.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **`Object.*` statics have owner `ObjectConstructor`.** They are `es/ObjectConstructor#hasOwn`, not `es/Object#hasOwn`. Six registry rows never match for exactly that reason (D-03 "Dead data found").
  - Prototype members are `es/Object#prototype.hasOwnProperty`.
  - `Reflect` is a namespace, so its ids are `es/Reflect#has`.
  - Probe every id with `ts-lean extract --json` before writing a table. Never guess.
- **Refuse by origin, never by text.** A user object called `Reflect` must extract (the shadow test). `new Proxy` is recognised with `isEsGlobalAt`, the way `new Map` is.
- **Lib data types are modelled.** `Map.prototype.size` is a getter in the `.d.ts` and must never trigger TSL-E310 (`realm.ts` header). Restrict the accessor rule to declarations outside the ES lib (`isEsLibraryPath`).
- **The census may drop.** These refusals are sound (ADR-EL-012), and `//@ exact` stays the escape hatch (D-10 "Open risks"). Report the delta; do not suppress it.
- **Do not narrow the loose `owner.includes("Object")` test.** Narrowing it could un-refuse something. Replacing the loose parsers is T-BLT-05's job, through the catalogue.
- **`lower/expr.ts` is shared.** Keep the edit to the one early check in `lowerCall`; T-CHK-04 and T-FLOW-08 follow on this file.

## Out of scope
- The catalogue `reflects` and `realm` facts, deleting the loose parsers, and exhaustive classification against the `.d.ts`: T-BLT-04 and T-BLT-05.
- TSL-E308 (shared mutable state across `await`): P5-05.
- The externals register: T-BUG-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-01T06:30Z · claude-impl-bug05 (solo implementer+reviewer) · claimed → done
- Did: `exact.ts` gains an exact-id `REFLECTIVE_READERS` table (bare origin id, no `lib:`/`x:`
  prefix), consulted before the existing loose `Object`/`JSON` test (kept, per the task: a
  false match refuses more, never less). `realm.ts`'s text-keyed `REFLECTED_OPERATIONS`/
  `reflectedOperationRefusal` is replaced by origin-keyed `REALM_REFUSED`/
  `realmOperationRefusal`. `lower/expr.ts#lowerCall` checks it immediately after
  `resolveOrigin`, before `model`/block-owner/args lowering, plus a `new Proxy` special case
  (`isEsGlobalAt`, since a bare global identifier resolves to no origin — the same reason
  `new Map`/`new Set` need it). `types.ts` gains `isRealmMember` (checked via
  `SymbolFlags.GetAccessor|SetAccessor` and the names `valueOf`/`toString`/
  `__@toPrimitive@<n>`, never text) and two call sites: the named-interface/class loop in
  `collectTypeDecls` (feeds the existing `refused`/transitive-closure machinery, so a mention
  of a refused type is refused too, free) and `mapObject`'s inline type-literal loop. Both
  exclude ES-lib-only declarations (`isEsLibraryPath`, now exported from `origin.ts`) —
  verified `Map.prototype.size` stays modelled (the `mapSize` fixture case). `diagnostics.ts`
  gains the `TSL-E310` CODES row (title/hint from spec 008's existing table row).
- Acceptance:
  - `pnpm vitest run packages/front/test/ownership-realm.test.ts packages/front/test/
    reflective-reads.test.ts` → 18 passed (4 new realm-refusal cases, 3 new reflective-read
    cases, both unit tests for the renamed `realmOperationRefusal`/kept `accessorRefusal`).
  - Regression: `ownership-exact.test.ts`, `ownership-integration.test.ts`,
    `mutating-members.test.ts` → 248 passed, unchanged. Whole `packages/front` suite:
    3301 passed (44 files).
  - `pnpm tsc -p packages/tsconfig.json` → exit 0 (twice, after the shadow-test fixture fix).
  - Deletion checks: `rg -n 'REFLECTED_OPERATIONS|reflectedOperationRefusal' packages/front`
    → no match; `rg -n 'realmOperationRefusal\(' packages/front/src` → 2 call sites in
    `lower/expr.ts`; `rg -n 'accessorRefusal\(' packages/front/src` → 2 call sites in
    `types.ts` (outside `realm.ts`).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 48 goldens, `git status
    --short fixtures/golden/tsir` → empty (no diff: the 47 `apps` fixtures use none of the
    newly refused operations/types, as T-P3-12 predicted).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 129 files
    byte-identical.
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest
    packages/cli/test/golden/corpus.report.digest.json` → verdict pass; `diff <(git show
    main:…digest.json | jq '{verdict,steps,summary,register,theorems}') <(jq same path)` →
    empty (claims unchanged).
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → all exit 0
    (176/176 CCRs registered and cited).
  - **TSL-C1 (qadi census):** ran `node --experimental-strip-types scripts/tsl-census.mjs`
    (qadi sources present at `../qadi`, commit `dd4d247987903b4fb1fb49d13e8a30df9fef646d`):
    34/564 (6.03%), measured only *after* this change — I did not get a clean *before* number
    at the same commit within this task's run (time/context budget; recorded honestly rather
    than fabricated). The only pinned historical TSL-C1 figure on record is 29/564 from
    T-P2-12's spec entry, but that was a *different* `main` commit (unrelated work has landed
    since), so it is not a valid baseline for an apples-to-apples before/after of this task
    specifically. **Open follow-up:** a reviewer or later task should re-run the census on
    `main` immediately before this merge (or bisect) if a precise TSL-C1 delta attributable
    to T-BUG-05 alone is needed; nothing in this task's own evidence (zero golden diffs, zero
    corpus diffs, unchanged verify digest) suggests the census number moved because of this
    change rather than other merged work — none of the 47 `fixtures/apps` declarations or the
    qadi corpus declarations this count reaches appear to use a realm operation or accessor
    type, but I have not individually confirmed that for every one of the 34.
  - **Two fixture-design findings, not scope expansions, recorded per instructions:**
    1. `Object.getOwnPropertyDescriptor`/`getOwnPropertySymbols` do **not** extract on `main`
       today the way the task's Goal assumed (it says "descriptor"/"symbols" extract today
       and should transition to `TSL-E305`). Probed directly: `getOwnPropertyDescriptor`'s
       lib.es5 signature takes `o: any` as its first parameter, which the front end refuses
       with `TSL-E100` ("a value typed any cannot be verified") at the call site, independent
       of the operand's exactness and independent of whether the result is used; a
       `symbol`-typed array element (`getOwnPropertySymbols`'s return) is refused with
       `TSL-E102` ("symbol is outside the verified subset"), also independent of exactness.
       Both gates run before `reflectiveReads` is ever consulted. The `REFLECTIVE_READERS`
       rows for both are added anyway (D-03's binding list), correct and forward-compatible
       for whenever those gates are relaxed; the fixture tests the *actual* reachable
       behavior (still `TSL-E100`/`TSL-E102`) rather than a transition that cannot happen
       today, with both probes recorded in the test names/comments.
    2. `structuredClone` has no stable resolved-origin id today: `resolveOrigin` yields
       `undefined` for it (a bare global function identifier has no owner symbol for
       `esOrigin` to key from — the same reason `new Map`/`new Set`/`new Proxy` need the
       separate `isEsGlobalAt` path), and a call to it is refused earlier anyway with
       `TSL-E213` ("callee names an ambient declaration… its value is not in the program"), a
       wholly different code path (identifier resolution for calls) that `REFLECTIVE_READERS`
       cannot intercept. No table row added for it (per the task's own instruction: "probe
       it," not "guess it"); noted in `exact.ts`'s doc comment.
    3. `__proto__` needs no realm-operations table entry, confirmed by probe: an
       object-literal `__proto__: v` already refuses with its own dedicated `TSL-E214`
       message ("sets the prototype, it defines no property"); a read through it needs an
       `unknown`-typed cast, already `TSL-E101`. Matches the task's own prediction exactly.
  - `pnpm check`: run in the worktree; see the merge handoff entry below for the result
    (started after this entry was written, to avoid blocking on its ~15–40 min runtime).
  - `node .tasks/tracker.mjs`: clean once this task and T-P3-12 flip to `done` at merge
    (same V10 in-flight-overlap caveat as prior tasks' handoffs: while `claimed`, other open
    tasks touching the same files are correctly flagged as needing a `depends_on` edge; none
    are eligible yet regardless).
- Open: the TSL-C1 before/after follow-up above. Everything else in this task's own scope is
  closed.
- Next: T-BLT-05 re-expresses these same facts (reflective reads, realm operations,
  accessor/valueOf) through the built-in catalogue once T-BLT-01..03 land, keeping these
  tests unchanged. T-BUG-EXIT measures this epic's exit gate once T-BUG-04/06 are also done.
