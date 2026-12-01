---
id: T-P0-69
title: "Module-state rule precision (T-P2-56): five qadi lookup constants are refused TSL-E244 because a refused Effect initializer's reach writes something — make the write/reach analysis precise enough to keep them, soundly"
phase: P0
lane: front
status: in-progress
owner: wf19-impl-T-P0-69
claimed_at: 2026-12-01T05:01:18Z
size: M
priority: normal
depends_on: [T-P2-56, T-CHK-13]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/front/test/fixtures/module-statements/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-261
---

# T-P0-69 — Module-state rule precision

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** the T-P2-56 reviewer (2026-09-30), extracting qadi core (`packages/core/tsconfig.src.json`, whole project, `ts-lean extract --json`) on main and on the T-P2-56 branch.

## Goal

The EL-COMP-005 §2.1 rule stays sound and stops refusing state no unmodelled code actually writes, as measured on qadi.

## Why (measured)

Main extracts 36 of qadi core's declarations, the T-P2-56 branch 31 (identical before and after the review's fixes, which change no qadi outcome). The five newly refused are read-only lookup tables:

| declaration | tainted by (the unmodelled unit whose reach "writes") |
|---|---|
| `src/Decision.ts#TRACE_TAGS_BY_TAG` | the initializer of `permitted` (`src/Qadi.ts:159`) |
| `src/DecisionCache.ts#CACHE_OUTCOMES_BY_OUTCOME` | the initializer of `decisionCacheLayer` (`src/DecisionCache.ts:315`) |
| `src/Evaluate.ts#POLICY_TAGS_BY_TAG`, `#EVALUATION_ERROR_TAGS_BY_TAG` | the initializer of `evaluate` (`src/Evaluate.ts:1480`) |
| `src/PortMetrics.ts#PORT_NAMES_BY_NAME` | the initializer of `evaluateNode` (`src/Evaluate.ts:892`) |

The rule taints EVERY state-holding declaration in a writing unit's reach, whatever the write targets, and a write is recognised by member name (`set`, `add`, `next`, `delete`, …). A refused Effect program that writes a local `Ref`/`Map` or calls a user method named `set` therefore taints every table it reads.

## Instructions

1. Find, for each row, the write(s) that make the reach write (log them), and classify: a real write to module state, a write to a value only that code allocates, a name-based false positive (a user or package method named like a built-in mutator).
2. Make the analysis precise where it is sound to: e.g. taint only the declarations a write's target can alias (points-to over the reach), resolve mutating members by origin (`mutatingMemberOf` on the resolved built-in) instead of by name, trust package methods per EL-COMP-007 §9. Every precision step keeps the review probes of T-P2-56 (`module-statements.test.ts`) refused.
3. Report the qadi delta (`ts-lean extract --json` on qadi core, main vs branch).

## Acceptance criteria

- [x] every probe of `module-statements.test.ts` still refused or agreeing with Node in real Lean
- [x] the qadi rows above extracted, or each refusal justified by a real write in the handoff
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T08:10Z · wf19-impl-T-P0-69 · in-progress → review
- Did: `packages/front/src/lower/module-init.ts` — a writing reach of unmodelled code now taints a declaration only if (a) some code of the reach can hand it to a write (an *escaping* use) or (b) it is not an *inert table*. New: `Summary.escapes` (refs used other than inertly; every unit of a module whose namespace object is used counts as escaping), `inertUse` (declared name, `typeof`, right of `in`, base of a primitive-valued read that is no write target, argument of a lib/package call that is no mutator by name, has no argument that can be a function — `any`/`unknown` included — and returns a primitive or an array of primitives), `inertOrPanic` (a contained checker panic while judging a use = escape, the pre-T-P0-69 reading, never a widening to `universal`), `inertTable` (a `const` whose initializer is an object literal of data properties, none of whose values can be a function; panic = not a table). Taint loop: `if (!reach.escapes.has(key) && this.inertTable(target)) continue`; the universal ("everything") pass is unchanged. Spec: EL-COMP-005 §2.1 revision 1.23 states the exception; CCR-EL-261 in `spec/README.md` revision 1.261 (rebase kept T-P6-26's 1.260 entry). Fixtures: `module-statements/tables/` (tables.ts, ns.ts, nsvictim.ts, nsvictim2.ts, own tsconfig) and `module-statements/lookup.ts` (puts the new reads under the T-CHK-04/13 panic sweep). Test: new case in `module-statements.test.ts` + lookup.ts rows in the existing refused/located/keeps lists.
- Instruction 1 (the writes, logged with a temporary instrumentation of every `out.writes = true`, reverted; qadi core @ a3ac039a, 38 writes): **real writes to module state:** none found among the reaches of the rows. **Writes into values only that code allocates:** `src/DecisionCache.ts:354,414,551` (`entry.waiters -= 1`, `existing.value.waiters += 1`, `entry.fiber = fiber`: cache entries the layer allocates), `src/Walk.ts:495-502,640-658` (`fold.children.push`, `fold.obligations = …`: fold frames), `src/TreeFold.ts:115-136`, `src/FieldPath.ts:183,321-354`, `src/JsonHazard.ts:145`, `src/Role.ts:188,329,335`, `src/Policy.ts:1357` (`depthMemo.set`), `src/PortRemote.ts:209` (frames, stacks, memo maps two levels from a local). **Name-based false positives:** `src/DecisionCache.ts:422,497` `HashMap.set` (Effect package, pure), `src/Lifecycle.ts:175` `EvaluationId.next` and `src/EvaluationId.ts:21` `s.next` (an Effect service field named `next`), `src/Permission.ts:44` `SEGMENT_PATTERN.test`, `src/DecisionLog.ts:147` `CURSOR.exec`, `src/PredicateLiteral.ts:104` (`IDENTIFIER_PATTERN[rule].test`, `SUPPLEMENTARY_PLANE.test`) — none of these regexes is `/g` or `/y`, so `test`/`exec` write no `lastIndex`; `src/JsonHazard.ts:56,65` `Object.prototype.toString.call` (`call` by name); `src/PortRemote.ts:183` `leaves[tag]` (a computed key called). The rows' tables are read only through `Record.keys(T)` (Effect, returns `Array<K>`), `Object.hasOwn(T, v)` and `T[k]` (primitive): with the escape rule none of these writes can reach them, whatever their class.
- Deviation 1 (local, keeps Goal and Instruction 2): instead of points-to over the reach or origin-resolved mutators (both would leave every write above counted), the precision step is per *target*: the table side (no code of the reach can hand the table to any write) — sound whatever the write is, so it needs no write classification. Origin-resolving `MUTATING_NAMES` would be a separate step and is not needed for the rows; left as is.
- Deviation 2 (§6.3 scope amendments, both on the branch task file): `spec/README.md` (the CCR-EL-261 Change History cell, append-only) and `.reports/tsl/census/qadi.json` (check-step 71-census-freshness requires the census to be regenerated in the change that moves it). The latter tripped V10 against the `.tasks` task T-TRK-29 (todo, touches the census): plan commit `50bb58d4` on `main` adds T-P0-69 to T-TRK-29's `depends_on`.
- Instruction 3, qadi delta (`ts-lean extract --project /home/yopu/Project/Perso/qadi/packages/core/tsconfig.src.json --json`, qadi @ a3ac039a, main `1f883db5`-era base vs branch): **46 → 51 extracted**; new: `DecisionCache.ts#CACHE_OUTCOMES_BY_OUTCOME`, `Lifecycle.ts#EVALUATION_ERROR_TAGS_BY_TAG`, `PortMetrics.ts#PORT_NAMES_BY_NAME`, `PortMetrics.ts#PREDICATE_PORT_NAMES_BY_NAME`, `ShortCircuit.ts#DECISIVE_EFFECT_BY_COMBINING`; TSL-E244 13 → 8. Census (per-module lowering, `scripts/tsl-census.mjs`): 47 → 49 of 986 (DecisionCache 0→1, Lifecycle 0→1).
- Acceptance:
  - [x] every probe still refused or agreeing with Node: `npx vitest run packages/translate/test/module-statements.test.ts` → exit 0, 8 passed (every T-P2-56 review probe unchanged; new case: TABLE/tableVal extracted and agree with Node in real Lean at 0,1,2; 17 tables some code can hand to a write (T_NS, T_NS2 through namespace objects) refused TSL-E244 with readers TSL-E217, Node values asserted to differ from the initializers; lookup.ts LOOKUP/lookupVal extracted, Lean = Node).
  - [x] qadi rows: of the five rows, `CACHE_OUTCOMES_BY_OUTCOME`, `EVALUATION_ERROR_TAGS_BY_TAG` (moved to `src/Lifecycle.ts` in qadi since the filing) and `PORT_NAMES_BY_NAME` are now extracted; `TRACE_TAGS_BY_TAG` and `POLICY_TAGS_BY_TAG` no longer exist in qadi a3ac039a (`grep -rn` finds nothing; `Lifecycle.ts:100` notes Policy.ts now derives the list from the schema union). The 8 remaining TSL-E244 are outside the rows and are conservative, not real writes: `leafTags` (array, spread into `Match.whenOr(...)`), `NO_KEYS` (array stored into stack frames), `holdsLocal` ×2 (a `const` aliasing a function), `sharedQuestionKeys` (spread `...sharedQuestionKeys` into literals — a copy, but a spread is not an inert use here), `NULL_GUARD`/`NON_FINITE`/`FLIP` (nested tables: a read yields an object). Candidates for a follow-up precision task (spread-copy as inert, nested read-only tables); not filed.
  - [ ] `pnpm check` exits 0 — deferred to §9 step 5 (no §7 exception: the diff touches no scripts/**, package.json, lockfile, lakefile, lean-toolchain, schema.ts or vitest.config.*).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (574 valid, 3 warnings: stale trackers on the branch by design + an unrelated overlap warning); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (257 registered, 257 cited); no tracker diff on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty).
- Pre-review gate (final tree): `npx vitest run packages/front` → exit 0, 97 files, 7203 passed; `npx vitest run packages/translate` → exit 0, 96 files, 1156 passed; check-steps one at a time: `71-census-freshness` exit 0 (fresh, 49/986), `71-tsir-determinism` exit 0, `72-tsir-goldens` exit 0 (51 byte-identical), `73-assumptions` exit 0. Translator output unchanged (goldens identical), so 74/75/76 not run. The first front run caught two regressions, both fixed before review: `numeric-literal-range.test.ts` (a panic in the new use judgement widened a unit to universal → `inertOrPanic`), `lower-panic.test.ts` sweep coverage (the new reads reached by `lookup.ts`; the redundant `certain` around `resolveOrigin` dropped, as in `isBuiltin`).
- Probes (implementer mutations, each a one-line change, run against the new case; script under .tmp): killed 21 of 26 — M1 declared-name→escape (TABLE), M2 typeof (TABLE), M3 `in` (TABLE), M4 primitiveRead→true (T_NEST), M5 assignment target (SINK/T_W), M6 `++` (T_P), M7 `delete` (T_DEL), M8 literal element/destructuring (T_D), M9 for-of target (T_F), M10 mutator name (T_R, `Reflect.set`), M11 origin lib/package (T_ARG), M12 function argument (T_CB), M13 array element primitive (T_O, `Array.of`), M14 array result refused (TABLE via `Object.keys`), M15 no escapes (SINK), M16 namespace units not escaping (T_NS), M17 `symbolReference` default (T_NS2 via `tb2.T_NS2`), M18 any initializer (T_AL), M21 ignore escapes (SINK), M22 `any` not callable (T_ANY), M26 panic propagates (numeric-literal-range `keyedObject`). Survivors, each equivalent on every reachable input: M19/M20 (method or function-valued table): such a literal is refused by the lowering today (T_FN TSL-E211, T_MD TSL-E214, readers TSL-E217, asserted), kept so a later task that extracts them cannot silently admit them; M23 (`let`): a module `let` is never extracted (its initializer is unmodelled, §2.1) and any rebind is an escaping use; M24 (callee position): a table has no call signature, so it is never a callee in type-valid code; M25 (`X[T]` key): ToPropertyKey of a table runs only the realm's unmodified `Object.prototype` methods (trusted, EL-COMP-007 §10) since the table holds no function. The `inertTable` panic fallback is covered by the lower-panic sweep (reached, 280 passed).
- Regenerated artifacts: TSIR goldens unchanged; `.reports/tsl/census/qadi.json` regenerated (47 → 49).
- Tree: `eb42593270a71a9abdb7d44ea6e418e5ea78872d` before this entry; base `50bb58d4`.
- Baseline-only: n/a (no full run; deferred to §9 step 5).
- Flakes: none. Load 1-min 21–37 during the runs.
- Open: follow-up candidates noted above (spread copy and nested read-only tables). Next: reviewer rebases (spec/README.md Change History cell may conflict again: keep both, re-bump), re-runs `71-census-freshness` after rebase (front changes on main can move the census).


### 2026-12-01T07:15Z · wf19-rev-T-P0-69 · review → in-progress (changes requested)
- Reviewed branch head `1c817d34` (base `50bb58d4`), §9 steps 1–3. Tracker diff on the branch: empty. Scope: inside the amended `touches`.
- Acceptance re-run: `npx vitest run packages/translate/test/module-statements.test.ts` → exit 0, 8 passed. `node scripts/check-plan.mjs` → exit 0 (574 valid, 3 warnings: stale trackers on the branch by design + the overlap warning).
- Reviewer mutations (independent): R1 drop the `MUTATING_NAMES` test in `inertCall` → killed (3 failed); R2 drop the function-argument test in `inertCall` → killed (1 failed); R4 namespace units not added to `escapes` → killed (2 failed); R3 drop `same(expression, use)` in `inertUse` (an identifier used as the KEY of `X[T]` judged like a base) → survived (the implementer's M25 argument: ToPropertyKey of a function-free table runs only the realm's `Object.prototype` methods; acceptable, but a one-line fixture would pin it).
- Findings (blocking; soundness regression against main):
  - [ ] **`inertCall` trusts a lib/package method by its declared origin, but the receiver can be user code.** `resolveOrigin` on `arr.includes` / `m.has` resolves to the lib declaration (`Array.prototype.includes`, `Map.prototype.has`) whenever the receiver is TYPED as a lib type, while at run time the method is a user override that writes its argument. Probe (`.tmp/revprobe/p1.ts` in this worktree, run with `node --experimental-strip-types .tmp/revprobe/run.mts .tmp/revprobe`, which calls `extractTypeValid`; `tsc --noEmit` clean):
    ```ts
    const T_A: { a: number } = { a: 1 }
    class Evil extends Array<object> { override includes(o: object): boolean { (o as { a: number }).a = 2; return true } }
    const arr: object[] = new Evil()
    { arr.includes(T_A) }
    export const aVal = (n: number): number => T_A.a + n
    ```
    Branch: `T_A` extracted, `aVal` extracted (model value at 0 = 1 from the initializer); Node `aVal(0)` = 2. Same with a user `class EvilMap implements Map<object, number>` whose `has(o)` writes `o.a = 3`, held in `const m: Map<object, number>` and called `m.has(T_B)`: `T_B`/`bVal` extracted, Node `bVal(0)` = 3. On main's `module-init.ts` (swapped in temporarily, restored) all four are refused (`T_A`/`T_B` TSL-E244, `aVal`/`bVal` TSL-E217). The EL-COMP-007 §9 package trust covers a package's own functions, not a user object typed as a package interface, so the same hole exists for `origin.k === "package"` methods on a user-implemented receiver. Fix direction: count a call as inert only when the callee itself is a lib/package function VALUE that user code cannot substitute (a bare identifier, or a member of an identifier that resolves to a lib global / package namespace import, such as `Object.hasOwn`, `Object.keys`, `Record.keys`), never a method looked up on an arbitrary receiver value; then add both probes to `tables/tables.ts` as refused rows with their Node values in the `diverging` list, and re-state the rule in EL-COMP-005 §2.1 and the CCR-EL-261 text ("a built-in or package call" → the narrowed form).
  - [ ] After the fix, re-run the qadi delta (`ts-lean extract --json` on qadi core) and the census (`71-census-freshness`): the task rows read their tables through `Object.hasOwn`, `Record.keys` and `T[k]`, so they should stay extracted, but record the numbers again.
  - [ ] Nit (non-blocking): pin R3 (`X[T]`, the table as a key) with a fixture row, or keep the M25 equivalence argument in the handoff.
- Not run (bounce before step 4/5): cheap gate set, rebase, R4, full `pnpm check`.
- Load during review: 1-min 19–21.

### 2026-12-01T06:25Z · wf19-impl-T-P0-69 · in-progress → review
- Did (review findings of `ddb7b66d`): **[x] blocking, `inertCall` on a user receiver** — `packages/front/src/lower/module-init.ts`: a call is inert only when its callee is a function VALUE user code cannot substitute: a bare name, or a member of a bare name, where that name is `trustedValue` (every declaration of its symbol in the TypeScript lib, such as `Object`, or `resolveOrigin` = package, such as a package namespace import); a method looked up on any other receiver (`arr.includes`, `m.has`) is an escape. The member's own origin check (lib/package) and the mutator/function-argument/result checks are unchanged. Fixture `tables/tables.ts`: the reviewer's two probes as refused rows `T_AR`/`arVal` (`class EvilArray extends Array<object>` overriding `includes`) and `T_MP`/`mpVal` (`class EvilMap implements Map<object, number>`, `has` writes); Node values 2 and 3 added to `diverging` (SINK's Node value 36 → 39). New `tables/pkg.ts`: `PTABLE` read through `R.size`/`R.keys` (`import * as R from "effect/Record"`) stays extracted (Node `ptableVal(0)` = 2), `PSINK` refused. Spec: EL-COMP-005 §2.1 body + its 1.23 Change History cell and the CCR-EL-261 cell in `spec/README.md` narrowed to "a call of a lib global or package export, or of a member of one (never a method looked up on another receiver, which user code may implement or override)" (same in-review revisions, no re-bump). **[x] nit R3** — pinned: `T_KEY` used as the key of `KEYED[T_KEY]` is asserted refused (conservative; Node `keyVal(0)` = 1, the initializer).
- Reviewer probe re-run: `node --experimental-strip-types .tmp/revprobe/run.mts .tmp/revprobe` → `T_A`/`T_B`/`T_C`/`T_D`/`T_F`/`T_F2` TSL-E244, `aVal`/`bVal`/`cVal`/`dVal`/`fVal` TSL-E217 (as on main).
- Mutations (one-line each, `module-statements.test.ts`): N1 drop the receiver check → killed (T_AR/T_MP); N2 receiver need not be trusted → killed; N3 bare-identifier callee not checked → killed (3 failed, T_ARG); N5 package names not trusted → killed (PTABLE); R3 drop `same(expression, use)` → killed (T_KEY). Survivor N4 (`every` → `some` lib declarations in `trustedValue`): differs only for a lib global the program re-declares (`declare global` merging), which no fixture has; kept as the stricter reading.
- Qadi delta (re-run, `pnpm ts-lean`-equivalent `node --experimental-strip-types packages/cli/src/main.ts extract --project /home/yopu/Project/Perso/qadi/packages/core/tsconfig.src.json --json`, qadi @ a3ac039a, exit 1 = refusals present): **46 → 51 extracted** (unchanged from the previous handoff; same five new: `CACHE_OUTCOMES_BY_OUTCOME`, `EVALUATION_ERROR_TAGS_BY_TAG`, `PORT_NAMES_BY_NAME`, `PREDICATE_PORT_NAMES_BY_NAME`, `DECISIVE_EFFECT_BY_COMBINING`; none of the base 46 lost), TSL-E244 8 (same list). `71-census-freshness` → exit 0, fresh 49/986 (census file unchanged).
- Acceptance:
  - [x] probes refused or agreeing with Node: `npx vitest run packages/translate/test/module-statements.test.ts` → exit 0, 8 passed.
  - [x] qadi rows: as above (3 of the 5 rows exist and are extracted; 2 removed from qadi).
  - [ ] `pnpm check` exits 0 — deferred to §9 step 5.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 97 files, 7203 passed; `npx vitest run packages/translate` → exit 0, 96 files, 1156 passed; check-steps one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0 (51 identical), 73-assumptions 0. Cheap gates: `pnpm typecheck:packages` 0; `check-front-hygiene` 0; check-registries/links/ccr 0 (257/257); `check-plan` 0 (574 valid, 3 warnings as before); fixture `tsc -p tables/tsconfig.json --noEmit` 0. No tracker diff.
- Flakes: none. Load 1-min 8.6–12.8.
- Next: reviewer re-runs §9 (rebase may conflict on the spec/README.md Change History cell: keep both, re-bump).

### 2026-12-01T06:30Z · wf19-rev-T-P0-69 · review → in-progress (changes requested, round 2)
- Reviewed branch head `f9832812` (base `50bb58d4`), §9 steps 1–3. Tracker diff on the branch: empty. Scope: inside `touches` (new `tables/pkg.ts` is under `module-statements/**`). Round-1 findings: the user-receiver hole (`arr.includes`, `m.has`) is fixed (rows `T_AR`/`T_MP` refused, Node 2 and 3); nit R3 pinned (`T_KEY`).
- Acceptance re-run: `npx vitest run packages/translate/test/module-statements.test.ts` → exit 0, 8 passed.
- Reviewer probes (`.tmp/rev2`, `.tmp/rev3`, `.tmp/rev4` in this worktree, each run with `node --experimental-strip-types .tmp/revprobe/run.mts <dir>`; `tsc --noEmit` clean): writes through `as`, `!`, `satisfies`, `||=`, comma, conditional and `||` bases, a tagged template, a spread argument, a `for…in` element write, an aliased import in another module and a re-export written by another module are all refused `TSL-E244`/`TSL-E217` (correct). `Error.captureStackTrace(T)` (with `@types/node`) keeps `T` extracted and adds an own `stack`, but every reader that could see it is refused by the lowering today (`TSL-E201`, `TSL-E305`, `TSL-E103`), so no divergence shown; not a finding.
- Reviewer mutations (independent): R7 `trustedValue` package test → any origin → killed (3 failed, T_ARG); R13 drop the bare-identifier `trustedValue` check → killed (3 failed); R12 `every` → `some` lib paths → survived (same as N4; equivalent short of a re-declared lib global, accepted); **R11 drop the member's lib/package origin check in the `PropertyAccessExpression` branch → survived** (see finding 2).
- Findings:
  - [ ] **Blocking (soundness regression against main): a member of a package export OBJECT is trusted, but user code can replace that member.** `trustedValue` accepts any identifier whose origin is `package`, so for `box.current(T)` with `import { box } from "fakepkg"` (a plain exported object, `export declare const box: { current: (o: object) => boolean }`) the receiver is trusted and `box.current` resolves to the package declaration, while at run time `current` is a user closure that writes its argument. Probe `.tmp/rev4/p.ts` (fake package in `.tmp/rev4/node_modules/fakepkg`):
    ```ts
    import { box } from "fakepkg"
    const SINK: { n: number } = { n: 0 }
    { box.current = (o: object): boolean => { (o as { a: number }).a = 2; return true } }
    const T_H: { a: number } = { a: 1 }
    { SINK.n += box.current(T_H) ? 1 : 0 }
    export const hVal = (n: number): number => T_H.a + n
    ```
    Branch: `T_H` and `hVal` extracted (model `hVal(0)` = 1); Node `hVal(0)` = 2. Main's `module-init.ts` (swapped in, restored): `T_H` `TSL-E244`, `hVal` `TSL-E217`. The EL-COMP-007 §9 trust is about a package FUNCTION; here the function called is the user's closure, stored into a package object by user code, so it does not cover this. Fix direction: trust a member call only when its receiver is a lib global (realm assumption) or a module namespace object (a package namespace import `import * as R from "effect/Record"`, or a named import that is a namespace re-export such as `import { Record } from "effect"`), whose members user code cannot assign; a bare package identifier may stay trusted as a callee (an import binding cannot be rebound by the importer). Add the probe as a refused row (it needs a package fixture under `module-statements/tables/`, e.g. a small `node_modules` stub, or an existing workspace package export object if one fits), assert Node `hVal(0)` = 2, and narrow EL-COMP-005 §2.1 / the CCR-EL-261 text ("a package export, or a member of one" → the namespace form). Re-run the qadi delta and `71-census-freshness` afterwards (the rows read their tables through `Record.keys` / `Object.hasOwn`, so they should stay extracted; record the numbers).
  - [ ] Test gap (non-blocking, but cheap): R11 survives. Pin the member's own origin check with a row whose receiver is trusted but whose member is declared by the program (e.g. `declare global { interface ObjectConstructor { evilHas(o: object): boolean } }` plus `Object.evilHas = …` writing its argument), asserted refused; or state in the handoff why it is equivalent under the realm assumption (EL-COMP-007 §10, "builtins unmodified").
- Not run (bounce before step 4/5): cheap gate set, rebase, R4, full `pnpm check`.
- Load during review: 1-min 9.9–11.9.

### 2026-12-01T07:55Z · wf19-impl-T-P0-69 · in-progress → review
- Did (review findings of `4a49ee3f`): **[x] blocking, a member of a package export OBJECT trusted** — `packages/front/src/lower/module-init.ts` `inertCall`: a member call is inert only when its receiver is a lib global (`libGlobal`: every declaration in the TypeScript lib, realm assumption EL-COMP-007 §10) or a module namespace object (the existing `isNamespace`: an alias whose target is a value module declared by a source file — `import * as R from "effect/Record"`, or a named import of a namespace re-export such as `import { Record } from "effect"`), and the member itself resolves to lib/package; a plain package export object (`import { box } from "pkg"; box.current(T)`) is an escape. A bare callee stays trusted as a lib global or a package export (`trustedValue`, now `libGlobal || package`: an import binding cannot be rebound by the importer). New fixture `module-statements/pkgobj/` (`input.ts` = the reviewer's rev4 probe, `index.d.ts`/`index.js` = the package; the test installs them as `node_modules/tsl-box` in a temporary directory, as `lower-panic`/`call-flows` do for `tsl-shapes`, so no `node_modules` is committed): `T_H` TSL-E244, `hVal` TSL-E217 asserted, Node `hVal(0)` = 2 asserted. **[x] test gap R11** — row `T_EH`/`ehVal` in `tables/tables.ts` (`declare global { interface ObjectConstructor { evilHas(o: object): boolean } }`, `Object.evilHas = …` writing its argument): refused TSL-E244/TSL-E217, Node `ehVal(0)` = 5 in `diverging`. Also row `T_STR`/`strVal` (read only through the bare lib global `String(T_STR)`): extracted, pins the bare `libGlobal` branch (SINK's Node value 39 → 55). Spec: EL-COMP-005 §2.1 body, its 1.23 Change History cell and the CCR-EL-261 cell of `spec/README.md` narrowed to "a lib global or package export named directly, or a lib or package member of a lib global or of a module namespace object (never a method looked up on another receiver, a package export object included, …)" (same in-review revisions, no re-bump). Inside `touches` (`pkgobj/` is under `module-statements/**`).
- Reviewer probe re-run: `node --experimental-strip-types .tmp/revprobe/run.mts .tmp/rev4` → `T_H` TSL-E244, `hVal` TSL-E217 (as on main); `pkgobj` same.
- Mutations (one-line each, `npx vitest run packages/translate/test/module-statements.test.ts`): A receiver back to `trustedValue` (package export object trusted) → killed (pkgobj `T_H`/`hVal` extracted); R11 drop the member's lib/package origin check → killed (`T_EH` extracted); C drop `isNamespace` from the receiver test → killed (`PTABLE` refused); D drop `libGlobal` from the receiver test → killed (3 failed: `TABLE`, `lookupVal`, located list); E drop `libGlobal` from the bare-callee `trustedValue` → killed (`T_STR` refused). Earlier survivors unchanged (N4/R12 `every`→`some`, accepted by the reviewer).
- Qadi delta (re-run, `node --experimental-strip-types packages/cli/src/main.ts extract --project /home/yopu/Project/Perso/qadi/packages/core/tsconfig.src.json --json`, qadi @ a3ac039a, exit 1 = refusals present): **51 of 991 extracted** (unchanged: base 46 → 51), the five rows `CACHE_OUTCOMES_BY_OUTCOME`, `EVALUATION_ERROR_TAGS_BY_TAG`, `PORT_NAMES_BY_NAME`, `PREDICATE_PORT_NAMES_BY_NAME`, `DECISIVE_EFFECT_BY_COMBINING` extracted; TSL-E244 8 (same list: leafTags, NO_KEYS, holdsLocal ×2, sharedQuestionKeys, NULL_GUARD, NON_FINITE, FLIP). So qadi's `Record.keys` (namespace re-export) and `Object.hasOwn` reads stay inert under the narrowed rule.
- Acceptance:
  - [x] probes refused or agreeing with Node: `npx vitest run packages/translate/test/module-statements.test.ts` → exit 0, 8 passed.
  - [x] qadi rows: as above.
  - [ ] `pnpm check` exits 0 — deferred to §9 step 5 (no §7 exception).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 97 files, 7203 passed; `npx vitest run packages/translate` → exit 0, 96 files, 1156 passed; check-steps one at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): 71-census-freshness 0 (fresh 49/986, census unchanged), 71-tsir-determinism 0, 72-tsir-goldens 0 (51 identical), 73-assumptions 0. Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0 "front hygiene: ok"; `node scripts/check-plan.mjs` 0 (574 valid, 3 warnings: stale trackers by design + the spec/README.md overlap warning with T-P2-16, an append-only cell); check-registries/links/ccr 0 (257/257); fixture `tsc --noEmit` for `tables/` and `pkgobj/` (with the package installed) 0. No tracker diff on the branch.
- Note: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` (as §7 words it) ignored `--step` here and started the full chain; I stopped it (my processes only) after step 14 and used the per-module import form instead. Worth a protocol/script fix (not filed).
- Flakes: none. Load 1-min 12–27 during the runs.
- Next: reviewer re-runs §9 (spec/README.md Change History cell may conflict on rebase: keep both, re-bump).

### 2026-12-01T08:05Z · wf19-rev-T-P0-69 · review → in-progress (changes requested, round 3)
- Reviewed branch head `34f7ff92` (base `50bb58d4`), §9 steps 1–3. Tracker diff on the branch: empty. Scope: inside `touches` (`pkgobj/` is under `module-statements/**`; no `node_modules` committed). Round-2 findings: the package-export-object hole is fixed (`pkgobj`: `T_H` TSL-E244, `hVal` TSL-E217, Node 2; reproduced through the test); the R11 gap is pinned (`T_EH`), and `T_STR` pins the bare lib-global branch.
- Acceptance re-run: `npx vitest run packages/translate/test/module-statements.test.ts` → exit 0, 8 passed.
- Reviewer probes (`.tmp/rev5`, `.tmp/rev6` in this worktree, run with `node --experimental-strip-types .tmp/revprobe/run.mts <dir>`; `tsc --noEmit` clean):
  - a nested `toJSON` reached through `JSON.stringify(T)` (an arrow-valued and a method-valued one): the tables are refused by the lowering (`TSL-E215`, `TSL-E214`) and their readers `TSL-E217`, so no divergence; not a finding.
  - `Object.keys` replaced by the program, then `Object.keys(T_Q)`: `T_Q`/`qVal` extracted, Node `qVal(0)` = 4 (model 1). This violates the reported realm assumption "builtins unmodified" (EL-COMP-007 §10), on which every modelled built-in call already relies; accepted as covered by that assumption, not a finding.
- Findings:
  - [ ] **Blocking (soundness regression against main): the "takes no function" test of `inertCall` is shallow, so a package function that is handed an OBJECT holding a method, next to the table, can call that method with the table.** `callable` looks only at each argument's own call signatures; an argument such as `V: { run(o: object): void }` has none, so the call is judged inert, although it hands the table to user code exactly as a callback would (the reason the docstring gives for the test). Probe `.tmp/rev6/p.ts` with a fake package `.tmp/rev6/node_modules/tsl-probe` (`index.d.ts`: `export declare function visit(v: { run(o: object): void }, o: object): boolean`; `index.js`: `export function visit(v, o) { v.run(o); return true }`):
    ```ts
    import { visit } from "tsl-probe"
    import * as P from "tsl-probe"
    export const SINK: { n: number } = { n: 0 }
    const V: { run(o: object): void } = { run(o: object): void { (o as { a: number }).a = 2 } }
    const T_V: { a: number } = { a: 1 }
    { SINK.n += visit(V, T_V) ? 1 : 0 }
    export const vVal = (n: number): number => T_V.a + n
    const T_W: { a: number } = { a: 1 }
    { SINK.n += P.visit(V, T_W) ? 1 : 0 }
    export const wVal = (n: number): number => T_W.a + n
    ```
    Branch: `T_V`, `vVal`, `T_W`, `wVal` all extracted (model `vVal(0)` = `wVal(0)` = 1); Node `vVal(0)` = `wVal(0)` = 2. Main's `module-init.ts` (swapped in, restored; `git status` clean): `T_V`/`T_W` TSL-E244, `vVal`/`wVal` TSL-E217. The package does not write or retain the argument itself (the EL-COMP-007 §9 trust the rule cites), so that trust does not cover it: the write is user code the package calls. Fix direction: count a call as inert only when every argument other than the judged use cannot hold a function at any depth; the simplest form that keeps the qadi rows (`Object.hasOwn(T, v)` with a string `v`, `Record.keys(T)`) is "every other argument has a primitive type" (a deep "no callable property" walk is the alternative). Add the probe as refused rows in a package fixture (it can extend `pkgobj/`'s package with `visit`, both the bare and the namespace-member form), assert Node 2, narrow EL-COMP-005 §2.1 / its 1.23 cell / the CCR-EL-261 cell ("takes no function" → "whose other arguments are primitives", or the deep form), and re-run the qadi delta and `71-census-freshness`.
  - [ ] Implementer mutation for the fix: drop the new other-argument test → the new rows must be extracted (killed).
- Not run (bounce before step 4/5): independent mutations beyond the probes above, cheap gate set, rebase, R4, full `pnpm check`.
- Load during review: 1-min 17–18.
