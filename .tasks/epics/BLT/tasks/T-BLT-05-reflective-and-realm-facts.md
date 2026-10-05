---
id: T-BLT-05
title: "Reflective reads and realm refusals come from catalogue facts; the text-keyed tables are deleted"
phase: BLT
lane: front
status: done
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
  - "packages/front/test/fixtures/lowering-catalogue-mutants/**"
  - "packages/front/src/diagnostics.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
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

### 2026-10-05T10:05Z · impl-T-BLT-05 · in-progress → review
- Did: `exact.ts#reflectiveReads` now reads `builtinCallOf(expr).row.facts.reflects` (receiverOrArg0 / arg0 / restArgs, `deep` the fact's); `OWN_KEY_READERS`, the loose `owner.includes("Object"|"JSON")` parse, T-BUG-05's `REFLECTIVE_READERS` and `reflectedValue` are deleted and the stale "registered libCall" comment is rewritten. `lower/expr.ts#lowerCall`: `builtinRow(ref).facts.realm === "refused"` -> TSL-E310 (replaces the origin-name check; `new Proxy` through the constructor ref). `realm.ts`: `REALM_REFUSED` and the string-keyed `realmOperationRefusal(originId)` replaced by `realmOperationRefusal(ref: BuiltinRef): string` (spelled from the ref); `accessorRefusal` and the assumptions untouched. `ownership-realm.test.ts`: the old unit case replaced by one case per `realm: refused` row (12) plus a non-refused control. `integrate.ts`: T-BUG-05 had not wired tables there, unchanged. `builtins-parity.test.ts`: tables 15/18 sections were already gone (T-BLT-04), unchanged. Spec 007 rev 1.10 (§4a names the catalogue, §6 lists the `facts.reflects` rows, §10 the `facts.realm` rows), spec 008 rev 1.32 (E310 producer wording), spec/README.md rev 1.200, CCR-EL-201. `diagnostics.ts` comment. New `lowering-catalogue-mutants.test.ts` + fixture dir (R2, R11, R12, R15 and one reflects pin). `typeResolverOf`, `callShapeFacts`, `extCallReceiverNode` are now exported from `lower/expr.ts` (unit access). Regenerated `.reports/tsl/census/qadi.json`.
- Acceptance (cwd tsl-T-BLT-05):
  - `pnpm vitest run packages/front/test/reflective-reads.test.ts packages/front/test/ownership-realm.test.ts` exit 0; `git diff main...HEAD -- packages/front/test/reflective-reads.test.ts packages/front/test/fixtures/reflective-reads` empty
  - D-03 probe via extraction (T-BUG-05 suite, unchanged, green): `Object.hasOwn(p,"x")`, `p.hasOwnProperty`, `p.propertyIsEnumerable`, `Object.keys(p)` -> TSL-E305; `//@ exact p` and a fresh literal extract; `Reflect.*`/`Proxy` -> TSL-E310 (cases in ownership-realm.test.ts, unchanged)
  - deletion `rg -n "OWN_KEY_READERS|REFLECTED_OPERATIONS|reflectedOperationRefusal|includes\(\"Object\"\)|includes\(\"JSON\"\)" packages/front/src packages/front/test` -> no match (the only remaining mentions of `REALM_REFUSED`/`REFLECTIVE_READERS` are builtins-lib's own `REALM_REFUSED_IDS` constant and a comment in T-BUG-05's frozen fixture `reflective-reads/input.ts:22`)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (48 byte-identical); `gen-corpus-lean.mjs --check` exit 0 (129 identical); `git diff --stat -- fixtures packages/cli/test/golden` empty
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0; `rg -n mutating-members spec/` -> ONE match, `spec/README.md:56` (the append-only Change History row of CCR-EL-151, which cannot be edited)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0, verdict pass, 586/586 PROVEN; digest file unchanged (no diff)
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0
  - `pnpm vitest run packages/front packages/tsir tests/vitest-projects.test.ts tests/spec-gate.test.ts` exit 0, 81 files, 5781 tests
  - `node scripts/check-plan.mjs` exit 1 on the branch, see Open (1): not a code defect
  - Full `pnpm check`: NOT run (diff touches none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, tsir schema.ts)
- Tree: base 48b98f54 (claim commit)
- Baseline-only: not applicable (no full run)
- Probes (apply, tests fail, revert), 16 total, 16 killed (script `.tmp/mut.py`, not committed):
  - the four T-BLT-03 survivors, each killed by `lowering-catalogue-mutants.test.ts`: R2 recognition by callee text; R11 fallback assigns the receiver (two variants: the global-object branch of `extCallReceiverNode` returns `target`; a static `ref` returns `target`); R12 `signatures.length < 1` (accept the first signature); R15 `declares` always true
  - this task's code: realm fact ignored; `restArgs` `slice(0)`; `deep` dropped; `arg0` receiver fallback removed; `receiverOrArg0` ignoring the receiver (SURVIVED the existing suites until I added the located-message pin in the mutants file: T-BUG-05's suite only asks that some TSL-E305 exists and the key literal also produces one); `reflects` ignored
  - Equivalent / unreachable: none left over
- Regenerated artifacts: TSIR goldens, Lean corpus, digest: unchanged (claims-part diff empty). Census `qadi.json` regenerated.
  - Command: `QADI_SRC=/Users/mohammadalmechkor/Projects/Perso/qadi/packages/core/src node scripts/tsl-census.mjs` (default mode, no `--translate`), exit 0, 24 s. Committed file recorded qadi `dd4d247` 34/564 declarations extract (6.03%); now qadi `c75220e` 31/560 (5.54%), 42 modules, refused 353, type-only 176, advisories 0.
  - Attribution: a census of a clean detached worktree at the claim commit (same ../qadi c75220e) is `==` the branch's (parsed JSON equal), so this task moves the census by nothing; the whole delta is qadi source drift (DecisionCache and Evaluate gain new `*_BY_TAG`/`*_BY_OUTCOME` declarations that refuse TSL-E244; Policy loses 4 declarations; loc changes). The delta of the file versus committed is therefore not the step-2 additions the task predicted (there are none: goldens identical and no new TSL-E305).
  - Writes outside the repo: `../qadi/node_modules/.cache/tsl-census/<File>.ts.json` (42 per-file ephemeral tsconfigs, rewritten in place; the dir and its `e2e`, `tsl-census-e2e`, `tsl-probe` siblings already existed) twice (branch run, baseline run). Nothing else under ../qadi was touched (`git -C ../qadi status` shows only its pre-existing untracked files). T-TRK-16 will move this.
- Flakes: none (test-tree-purity not hit)
- Evidence: n/a
- Deviations:
  1. `reflectiveReads` `arg0` falls back to the receiver kept on the node (`args[0] ?? receiver`), where the task says `arg0` -> `args[0]` only. `ownership-exact.test.ts` (required unchanged) builds registered-libCall-shaped `lib:es/Object#keys` nodes carrying the value as receiver with no args; strict `args[0]` made 59 of its tests fail. The fallback is the old `reflectedValue` behaviour, only widens refusal, and is pinned (mutant B4 killed). Candidate cleanup if those synthetic nodes are ever rewritten to the real `extCall` shape (not filed: tests are required unchanged).
  2. `structuredClone`: the task Goal lists it, but it is a global function with no catalogue member (a bare global identifier has no owner symbol), refused earlier with TSL-E213; T-BUG-05 found the same and added no row. Spec 007 says so. Nothing to read from facts.
  3. `touches` amended (no in-flight owner): `packages/front/src/diagnostics.ts` (comment naming the deleted set), `spec/components/008-tsl-diagnostics.md` (E310 producer wording, rev 1.32), `spec/README.md` (the register must carry CCR-EL-201), the fixture dir `packages/front/test/fixtures/lowering-catalogue-mutants/**`.
  4. `typeResolverOf`, `callShapeFacts`, `extCallReceiverNode` exported for the R11/R12/R15 unit tests (R12 is unreachable through extraction: overloads/unions refuse earlier; the test says so).
  5. R2: the aliased/detached/shadowed spellings are TSL-E213 (a local origin), so the observable difference from a text-keyed rule is the code (E213 vs E207), pinned.
  6. `rg mutating-members spec/` has the one append-only history hit (see above).
- Open:
  1. CCR ORDER (blocks `check-plan` on the branch, resolves on merge order): spec/README.md now registers CCR-EL-201, while T-CHK-12 (CCR-EL-199) and T-RUN-03 (CCR-EL-198) hold reserved, unregistered numbers; `check-plan` errors "CCR-EL-199 is not above the register high-water CCR-EL-201". Merge T-VAL-05 (200), T-CHK-12 (199), T-RUN-03 (198) first, or renumber; the filer/orchestrator decides. Nothing for this task to change.
  2. The spawn-detector: none needed; the new test uses `withProject` like `lower-expr.test.ts` (not in SPAWNING_TESTS there either).
- Next: T-BLT-06 can read `row.facts.realm` at the same site; T-BLT-09 can drop the leftover `REALM_REFUSED_IDS` comment wording in builtins-lib.test.ts if it reworks it. Remaining `.lake/.lake` nested dir in the worktree is from the warm-lake copy and is not committed.

### 2026-10-05T10:30Z · reviewer-T-BLT-05 · review → done
- Verdict: approved. Rebased onto 57f85cd1 (T-TRK-17 hotfix merged; check-plan accepts the CCR order again); no conflicts.
- Differential (tree 48b98f54 vs branch, harness outside the repo): 50 reflective/realm expressions (Object.keys/values/entries/getOwnPropertyNames/Descriptor(s)/Symbols/hasOwn/assign, hasOwnProperty/propertyIsEnumerable (+ `.call`), Reflect.*, Object.defineProperty/setPrototypeOf, new Proxy/Proxy.revocable, JSON.stringify direct and nested, structuredClone, spread, for-in, aliases/destructuring/element access, Map/Array keys/entries) x 7 operands (non-exact interface, nested record, union, array, `//@ exact`, fresh literal, local literal) = 352 functions: outcome and code IDENTICAL for every one (31 TSL-E305, 72 TSL-E310, structuredClone/aliases/destructuring TSL-E213, 33 extract). No newly accepted, no newly refused. Corpus: goldens 48, Lean corpus 129, digest byte-identical. qadi core: census regenerated on the branch is cmp-identical to the census of a clean 48b98f54 worktree, so the committed qadi.json delta (qadi dd4d247 34/564 -> c75220e 31/560) is qadi drift only.
- `arg0` receiver fallback: sound. Every `arg0` row is `placement: static` and `extCallReceiverNode` gives a static ref no receiver, so on real nodes the fallback never fires; with args[0] present the value is args[0]; with no args a receiver can only add a refusal, never skip one. `receiverOrArg0` rows: `hasOwnProperty`/`propertyIsEnumerable` are instance (receiver = reflected value), `JSON.stringify` is static (args[0]).
- structuredClone: spec 007 rev 1.10 says it has no catalogue member and is refused earlier (TSL-E213); the sweep confirms.
- Acceptance (exit codes, no pipes): vitest packages/front packages/tsir tests/vitest-projects.test.ts tests/spec-gate.test.ts 0 (81 files, 5781); typecheck:packages 0; hygiene 0; goldens --check 0; corpus --check 0; `ts-lean verify --gate --digest` 0, digest identical; check-registries/links/ccr 0; deletion rg no match; `rg mutating-members spec/` one append-only CCR-EL-151 hit; T-BUG-05 tests and ownership-exact diff empty.
- Mutations: 24 run (the 16 re-created plus 8 of mine), 23 killed, 1 survivor: `arg0` reading the receiver before args[0], equivalent on real nodes.
- Census writes outside the repo: 42 files under `../qadi/node_modules/.cache/tsl-census` (T-TRK-16); nothing else.
- Gaps for the filer: (1) stale comments in `packages/tsir/src/builtins/catalogue.ts` (~:236, :260) still cite OWN_KEY_READERS/REFLECTIVE_READERS/REALM_REFUSED; (2) `ownership-exact.test.ts` synthetic `lib:es/Object#keys` nodes carry a receiver, which is why the arg0 fallback exists; (3) census writes under ../qadi.
