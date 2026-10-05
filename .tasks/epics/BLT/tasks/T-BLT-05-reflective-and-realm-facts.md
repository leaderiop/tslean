---
id: T-BLT-05
title: "Reflective reads and realm refusals come from catalogue facts; the text-keyed tables are deleted"
phase: BLT
lane: front
status: claimed
owner: impl-T-BLT-05
claimed_at: 2026-10-05T07:41Z
size: M
priority: normal
depends_on: [T-BLT-03, T-BUG-05, T-FLOW-05]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/builtins-parity.test.ts"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/007-ownership-tier1.md"
  - "packages/front/test/lowering-catalogue-mutants.test.ts"
kpis: []
adrs: [ADR-EL-012, ADR-EL-005]
evidence: []
ccr: CCR-EL-201
decision: [D-03, D-10, D-11]
findings: [C03.9, C03.10, C03.2]
fulfils: []
relates: [T-P3-12]
---

# T-BLT-05 — Reflective reads and realm refusals come from catalogue facts; the text-keyed tables are deleted

## Goal
Two refusals are driven by catalogue facts, keyed by resolved origin:
- **R-Exact (TSL-E305)** on a non-exact operand, by `row.facts.reflects`: `Object.keys/values/entries/getOwnPropertyNames/getOwnPropertyDescriptor(s)/getOwnPropertySymbols/hasOwn/assign`, `Object.prototype.hasOwnProperty/propertyIsEnumerable`, `Reflect.has/get/ownKeys/getOwnPropertyDescriptor`, `JSON.stringify` and `structuredClone`.
- **TSL-E310**, by `row.facts.realm === "refused"`.

These are deleted:
- `OWN_KEY_READERS` and the loose `owner.includes("Object"|"JSON")` parsing in `exact.ts`;
- `REFLECTED_OPERATIONS` and the dead `reflectedOperationRefusal` in `realm.ts`;
- whatever interim origin-keyed tables T-BUG-05 added for the same facts.

T-BUG-05's regression tests pass unchanged, and spec 007 refers to the catalogue.

## Why
T-BUG-05 closed the live soundness gaps now:
- `Object.hasOwn(p, "x")` and `Reflect.has(p, "x")` on a non-exact `p` extracted with no refusal (C03.9);
- TSL-E310 was never enforced (C03.10).

It had to key its lists by origin in front code, because the catalogue's consumers were not wired yet. This task re-expresses both through the catalogue, so the reflective and realm facts live in one row next to every other fact of the member. Two id-parsing idioms (C03.2) go with them:
- `exact.ts:143-151`: `lastIndexOf` plus `includes("Object")`;
- `realm.ts:54-65`: keyed by callee **text**, which ADR-EL-005 forbids.

## Findings addressed
- **C03.9 (full, with T-BUG-05):** reflective reads come from `facts.reflects`, one classification covering every Object, Reflect and JSON member (checked exhaustively by T-BLT-04).
- **C03.10 (full, with T-BUG-05):** TSL-E310 comes from `facts.realm` by origin. The text-keyed table and the dead function are deleted.
- **C03.2 (part):** removes parsing idioms 3 and 4 (`exact.ts`) and the text-keyed realm lookup. The remaining idioms are T-BLT-02's, T-BLT-03's and T-BLT-07's, and T-BLT-09 gates them.

## Decision
- **D-03 §7:** "`realm.ts`'s text-keyed table is replaced by `facts.realm`, enforced in `lowerCall` by origin … The dead `reflectedOperationRefusal` is deleted." Also: "`reflects` is classified exhaustively for Object, Reflect and JSON members … require R-Exact (TSL-E305) like `Object.keys`."
- **D-10 §3:** T-BUG-05 is the first fix; T-BLT-05 re-expresses it through catalogue facts and keeps T-BUG-05's tests.
- **D-10 §7:** `exact.ts` order … BLT-02 → **BLT-05** → FLOW-06. `lower/expr.ts` order … BLT-03 → **BLT-05** → BLT-06. `qadi.json` order: BUG-05 → **BLT-05** → CHK-06 → FLOW-11 → SRC-04. Spec 007 order: BUG-05 → FLOW-04 → **BLT-05** → FLOW-11 → SRC-04.
- **ADR-EL-012:** reflective operations require exactness. This task changes no rule, only where the facts are stated.

## Read first
- T-BUG-05's task file and handoff: the names and locations of the origin-keyed tables it added, its tests `packages/front/test/reflective-reads.test.ts` and `packages/front/test/fixtures/reflective-reads/**`, and the extraction cases it added to `ownership-realm.test.ts`.
- `packages/front/src/ownership/exact.ts` on the merged base (on 87316129: `OWN_KEY_READERS` :128, `reflectiveReads` :137-160 including the stale comment "`Object.keys(p)` lowers to a registered libCall", `reflectedValue`).
- `packages/front/src/ownership/realm.ts:54-77` (`REFLECTED_OPERATIONS`, `reflectedOperationRefusal`; `accessorRefusal` stays: it is about **user** data types).
- `packages/front/src/lower/expr.ts` `lowerCall` after T-BLT-03 (where `ref`/`row` are in hand).
- `packages/tsir/src/builtins/es/object.ts` (`reflects`, `realm`) and `es/misc.ts` (`Proxy`), from T-BLT-01 and T-BLT-04.
- `spec/components/007-ownership-tier1.md` §4a (:146 names `packages/front/src/mutating-members.ts`, deleted by T-BLT-02), §6 (the reflective list) and §10 (realm refusals).

## Deliverables
- **`packages/front/src/ownership/exact.ts`.** `reflectiveReads(expr)` becomes:
  - `const call = builtinCallOf(expr)`;
  - `reflects` undefined → `[]`;
  - `receiverOrArg0` → the receiver the lowering keeps, else `args[0]`;
  - `arg0` → `args[0]`;
  - `restArgs` → `args.slice(1)` (`Object.assign` sources);
  - `deep` is the fact's.

  `OWN_KEY_READERS`, the loose owner test and T-BUG-05's reflective table are deleted, and the stale comment is fixed.
- **`packages/front/src/lower/expr.ts`.** In `lowerCall`, once `ref` resolves: `row.facts.realm === "refused"` → `refuseExpr(ctx, "TSL-E310", node, <message from realm.ts>)`. This covers `new Proxy(…)` (constructor placement) and the static calls. T-BUG-05's origin-keyed realm check is deleted.
- **`packages/front/src/ownership/realm.ts`.** `REFLECTED_OPERATIONS` and `reflectedOperationRefusal` are deleted. It gains `realmOperationRefusal(ref: BuiltinRef): string`, the message, spelled from the ref rather than the source text. `accessorRefusal` and the realm assumptions stay.
- **`packages/front/src/ownership/integrate.ts`:** only if T-BUG-05 wired its tables there. Remove that wiring and read the facts instead.
- **`packages/front/test/ownership-realm.test.ts`:** delete the old unit cases of `reflectedOperationRefusal` (on 87316129 `:155-165`), and add one unit case per `realm: "refused"` row for `realmOperationRefusal`. The extraction cases T-BUG-05 added stay byte-identical.
- **`packages/front/test/builtins-parity.test.ts`:** delete the sections for tables 15 and 18.
- **`spec/components/007-ownership-tier1.md` (CCR):**
  - §4a names the catalogue (`packages/tsir/src/builtins/`, `facts.writes`) instead of `mutating-members.ts`;
  - §6's reflective list is the catalogue's `reflects` members, listed and referenced;
  - §10's refused operations are the `realm: "refused"` rows, recognised by origin.
- **`fixtures/golden/tsir/**` and `.reports/tsl/census/qadi.json`:** regenerated. See step 5.

## Interface
```ts
// packages/front/src/ownership/realm.ts (after)
export function realmOperationRefusal(ref: BuiltinRef): string   // "`Reflect.get` is refused (TSL-E310): …" — spelled from the ref, not the source text
export function accessorRefusal(recordName: string, memberName: string): string   // unchanged
export const REALM_ASSUMPTIONS: readonly string[]                                 // unchanged
```

## Instructions
1. **Claim.** Confirm T-BLT-03 and T-BUG-05 are merged. From T-BUG-05's handoff, list every table and function it added for reflective reads and realm refusals. They are this task's deletion targets.

   Run `pnpm vitest run packages/front/test/reflective-reads.test.ts packages/front/test/ownership-realm.test.ts` on the base: green.
2. **Reflective reads.** Rewrite `reflectiveReads` over `builtinCallOf(expr).row.facts.reflects`, and delete the old sets and parsing.

   Run the goldens check. It must be byte-identical to the base, because T-BUG-05 already refuses the same set. If the catalogue's exhaustive classification (T-BLT-04) refuses a member T-BUG-05 did not list, the diff is a new TSL-E305. That is sound (ADR-EL-012); list each one in the handoff with its ECMA-262 section.
3. **Realm refusals.** Enforce `facts.realm` in `lowerCall` by origin, and delete T-BUG-05's origin table plus `REFLECTED_OPERATIONS` and `reflectedOperationRefusal`.

   `__proto__` is not a catalogue member (it is a property key, not a call). Keep T-BUG-05's handling of it, if it has one, exactly as it is, and name it in the handoff.
4. **Spec 007** (reserve a CCR at claim): update §4a, §6 and §10 as in "Deliverables". Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
5. **Regenerate.**
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs`.
   - `QADI_SRC=<qadi checkout> node scripts/tsl-census.mjs`. If `QADI_SRC` is unavailable, say so in the handoff and leave `qadi.json` for the reviewer to regenerate; never commit a hand-edited census.

   The census delta against the committed file is the step-2 additions plus any T-BLT-03 constructor refusals (from its handoff). Report TSL-C1 before and after.
6. `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - one `realmOperationRefusal` unit case per `realm: "refused"` catalogue row, in `ownership-realm.test.ts`;
  - the extraction-level coverage is T-BUG-05's existing suite.
- **Deleted:**
  - the `reflectedOperationRefusal(calleeText)` unit cases, whose function is deleted;
  - the parity sections for tables 15 and 18.
- **Kept unchanged (regression guards):**
  - `packages/front/test/reflective-reads.test.ts` and `fixtures/reflective-reads/**` (T-BUG-05);
  - T-BUG-05's extraction cases in `ownership-realm.test.ts`;
  - `ownership-exact.test.ts`;
  - `builtins-lib.test.ts` (T-BLT-04).

## Added deliverables: tests for the four surviving mutants of T-BLT-03

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-03 reviewer's report (`[claude-filer19]`). T-BLT-03 (merged 631f504f) is correct today; four of the reviewer's 16 mutations survived because no test pins them. This task already edits `lower/expr.ts` and the ownership tests, so it carries the pins. **Checked first:** T-BLT-09 deletes the parity test and adds the id-literal gate and touches no lowering test; T-BLT-08 adds constructor tests only. No other open task covers them.

New file `packages/front/test/lowering-catalogue-mutants.test.ts`, each case with the mutation it kills recorded in the test title and proven in the handoff (apply the mutant, the test fails; revert, it passes):
- **R2** `Object.is` is recognised by the callee's resolved origin, not its text: a user value or import aliased `Object` / `const is = Object.is` calls resolve by origin (the aliased global lowers, a user value named `Object` is refused with the code the origin rule gives). Mutant: recognition by callee text.
- **R11** the extCall receiver fallback for an uncatalogued lib origin: a call on a receiver whose lib origin has no catalogue row stays opaque and is not given a receiver by fallback. Mutant: the fallback assigns the receiver.
- **R12** `callShapeFacts` refuses a multi-signature callback. Overloads are refused earlier (E232/E103), so the case is unreachable through `extractProgram`; pin it by a direct unit test of `callShapeFacts` over a constructed checker type, or record it in the file as unreachable with the reason and a test that fails if the earlier refusal is removed. Mutant: accept the first signature.
- **R15** `typeResolverOf.declares` is not always true: a name the program does not declare (an alias of `number | undefined` that `sortAlias` must keep opaque) is not resolved. Mutant: `declares` returns `true`.


## Acceptance criteria
- [ ] T-BUG-05's tests unchanged and green: `git diff main...HEAD -- packages/front/test/reflective-reads.test.ts packages/front/test/fixtures/reflective-reads` → empty, and `pnpm vitest run packages/front/test/reflective-reads.test.ts packages/front/test/ownership-realm.test.ts` → pass.
- [ ] The D-03 probe re-run through extraction:
  - `Object.hasOwn(p, "x")` → TSL-E305;
  - `Reflect.has(p, "x")` → TSL-E310 (realm refused), with the R-Exact refusal where both apply;
  - `Object.keys(p)` → TSL-E305;
  - an exact operand (`//@ exact p`) still extracts.

  All four are asserted in T-BUG-05's suite; paste the run into the handoff.
- [ ] Deletion check: `rg -n "OWN_KEY_READERS|REFLECTED_OPERATIONS|reflectedOperationRefusal|includes\(\"Object\"\)|includes\(\"JSON\"\)" packages/front/src packages/front/test` → no match. T-BUG-05's interim table names (from its handoff) also → no match.
- [ ] Goldens: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exits 0. `git diff --stat main...HEAD -- fixtures/golden/tsir` is empty, or lists only the new sound refusals of step 2, each named in the handoff.
- [ ] Spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0; `rg -n "mutating-members" spec/` → no match.
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Keep T-BUG-05's tests byte-identical.** D-10 §3 relies on the bug tests surviving the deepening ("replace, don't layer"). If one must change, the catalogue is wrong: fix the data under PROTOCOL §6.3 (a touches amendment on `packages/tsir/src/builtins/es/object.ts`), never the test.
- **`Object.assign`** reflects its **sources** (`restArgs`), and its target is a *write* (TSL-E313, `facts.writes`). Don't merge the two.
- **`JSON.stringify` is deep.** It serialises every nested own key (`exact.ts:139-141`), and `structuredClone` is deep too.
- **The census needs a qadi checkout** (`QADI_SRC`, `scripts/tsl-census.mjs:82`). Without it the script "skips gracefully" and writes nothing; don't mistake that for "no delta".
- **The census is shared with later tasks.** CHK-06, FLOW-11 and SRC-04 regenerate `qadi.json` after this task (D-10 §7). Never merge a census computed on a base that lacks this task's predecessors.

## Out of scope
- The accessor/`valueOf` refusal on **user** data types (`accessorRefusal`, `types.ts`): T-BUG-05 owns it, and it is not a built-in fact.
- Recording the form in TSIR: T-BLT-06.
- New exactness positions (flow sites): FLOW.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
