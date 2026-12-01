---
id: T-VAL-08
title: "The translator's alias-chain walks read declarations through the lens; the alias deletion check is restated as an allowlist"
phase: VAL
lane: translate
status: done
owner: wf23-impl-T-VAL-08
claimed_at: 2026-12-01T14:16:26Z
size: M
priority: normal
depends_on: [T-VAL-05, T-VAL-07, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-CHK-25, T-FLOW-24, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-28, T-OUT-14, T-OUT-23, T-P5-10, T-P2-36]
human_gate: null
touches:
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/test/alias-lens.test.ts"
kpis: []
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-04, D-10]
findings: [C04.9]
fulfils: []
relates: [T-VAL-04, T-SRC-05, T-VAL-EXIT]
---

# T-VAL-08 — The translator's alias-chain walks read declarations through the lens

> **Filed under PROTOCOL §6.5** by the T-VAL-EXIT implementer (`[impl-val-exit]`), from the exit measurement of 2026-10-11 on `main` `f83f54bd`.

## Goal
`packages/tsir/src/decls.ts` is the only code that follows an alias chain. Every place in `packages/translate/src` that today walks `decl.k === "alias"` with its own `seen` set, `stack` or `aliases` set to reach a target reads it through the lens (`typeTable(...).resolve`, `unaliased`, `resolveDecl`) instead. The walks that are not chain resolution (they dispatch on the kind of a declaration they emit) stay, are listed in the handoff with the reason, and form the allowlist the exit check reads.

## Why
T-VAL-EXIT criterion 6 (`rg -n 'decl\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → no match outside `decls.ts`) is NOT met on `main`. drt, smt and cli are clean (T-VAL-04). The translator was excluded from T-VAL-04 ("`oracle.ts#resolveAlias` is the translator's and goes in T-VAL-05"); T-VAL-05 removed `resolveAlias` (criterion 5 of the exit holds) but six other alias-aware walks remain, found by the exit's `rg`:

| Site | What it does |
|---|---|
| `oracle.ts:223` `foreignCodecOwners` | follows `decl.target` through aliases with a `seen` set to collect the modules whose `<Module>.Codec` an oracle entry uses (on the value path) |
| `expr.ts:1083` `stringPart` | follows an alias target with an `aliases` set to find the string part of a `toString` argument |
| `shapes.ts:96` `derivable` | follows an alias with a `seen` set to decide whether `deriving` can see through the type |
| `convert.ts:125` `refLean` | follows an alias with a `stack` to the Lean key of the target |
| `program.ts:305` `mentionsFunction` | follows an alias with a `seen` set to find a function type |
| `type-decls.ts:130,145,174,198` `aliases`, `reachesAlias`, `expandAliases` | emission of alias declarations as abbreviations and the expansion of an alias that sits on a `mutual` cycle (a declaration-graph walk) |
| `program.ts:285` `typeParts` | names the parts of each declaration kind (a kind dispatch) |

D-10 §1 states one alias resolver. These walks differ from the lens in cycle handling (each invents its own `seen`/`stack`), which is the defect C04.3 named for the other packages.

## Findings addressed
- C04.9: closed.

## Decision
- D-10 §1 (one declaration lens, which VAL consumes) and D-04 (C04.3, "one alias resolver").

## Read first
- `packages/tsir/src/decls.ts` (the lens: `typeTable`, `resolve`, `unaliased`, `resolveDecl`, the `alias-cycle` reason).
- The six sites above; `packages/translate/test/` for the tests that pin each (`oracle.test.ts`, `fresh-shapes.test.ts`, `type-decls*.test.ts`).
- T-VAL-04's handoff entry (deviation 2): the precedent for a declaration-graph walk that is a kind switch, not a chain resolver.

## Deliverables
- `oracle.ts`, `expr.ts`, `shapes.ts`, `convert.ts`, `program.ts`: each chain-resolving walk calls the lens. An alias cycle keeps the behaviour it has today (the walk stops and the caller refuses or falls back as it does now); the lens names it `alias-cycle` and the caller maps that to the existing outcome, never to an error.
- `type-decls.ts`, `program.ts#typeParts`: either converted, or kept as kind dispatch with a one-line comment saying why the lens does not apply (the alias is the declaration being emitted, not a reference being resolved).
- `packages/translate/test/alias-lens.test.ts`: one table, one row per converted site, each over a chain of length 3, an alias cycle, an alias of a record and an alias of a container; each row compared with the output on `main` before the change (recorded in the handoff).
- The handoff lists the final allowlist: every remaining `k === "alias"` in the four packages, with file, line and reason.

## Instructions
1. Run the exit's `rg` and record the hits before changing anything.
2. Convert the five chain walks one at a time; after each, `pnpm vitest run packages/translate`.
3. Decide `type-decls.ts` and `typeParts` as in Deliverables.
4. Regenerate nothing by hand; run the five `scripts/gen-*.mjs --check` (the corpus must be byte-identical: this task changes no output).

## Tests replaced (deleted / moved)
- **New at the interface:** `alias-lens.test.ts`.
- **Deleted as waste:** none expected; a test that pinned a private `seen`/`stack` behaviour is rewritten over the lens and listed.
- **Kept unchanged (regression guards):** the DRT `pr` gate, `gen-corpus-lean --check`, `oracle.test.ts` conformance, `fresh-shapes.test.ts`.

## Acceptance criteria
- [x] `rg -n 'decl\??\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → only the allowlist recorded in the handoff (every hit is a declaration-kind dispatch, none resolves a reference).
- [x] `rg -n 'seen|stack|aliases' ` over the converted functions shows no private alias set (read the diff).
- [x] `pnpm vitest run packages/translate packages/tsir/test/decls.test.ts` passes.
- [x] Mutation: replacing the lens call in each converted site with the old walk's cycle behaviour reversed fails `alias-lens.test.ts` by row name (at least 10 mutations recorded).
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and the other four `gen-*.mjs --check` → exit 0, no file changes.
- [x] `pnpm check` exits 0; `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- `foreignCodecOwners` collects owners of records and unions through `referencedTypes`; keep the order of `out` (the oracle's imports are emitted in it).
- `stringPart` and `refLean` stop on a cycle without an error today; keep it.

## Out of scope
- The front end's alias walks (T-SRC-02, T-SRC-05, done).
- Changing `decls.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T14:30Z · wf23-impl-T-VAL-08 · in-progress → review
- Did: the six alias-chain walks of `packages/translate/src` read an alias through the lens (`typeTable(decls).resolve`): `oracle.ts#foreignCodecOwners`, `expr.ts#stringPart`, `shapes.ts#derivable`, `convert.ts#leanKey` (its `refLean`), `convert.ts#restMarks` (a sixth chain walk the task table did not list, found by step 1's `rg`), `program.ts#mentionsFunction`. `type-decls.ts` (the group's alias declarations, `reachesAlias`, `expandAliases`) and `program.ts#typeParts` stay kind dispatch, each with a comment naming why the lens does not apply. The five private walk functions are exported for `alias-lens.test.ts` (no other caller changes). New `packages/translate/test/alias-lens.test.ts`: one table, 6 sites × 20 cases = 120 rows (chain of 3 to str/num/rest fn/foreign record/enum, alias-only cycle from both entries, cycle in a container, chain into a cycle, alias of a local/foreign record, alias of an array of records/an option/an array of functions, a type recursive through a chain and an array/a function/an option, the inner alias, unknown id, alias of an unknown id).
- Step 1 (`rg` before any change, `main` `d0bd39d5`): `type-decls.ts:130`, `shapes.ts:96`, `program.ts:285`, `oracle.ts:223`, `expr.ts:1296`, `convert.ts:133`, `convert.ts:426` (7 hits; the task table's line numbers had drifted, and `convert.ts:426` is `restMarks`).
- Comparison with `main`: every expected value in the table is the output of the OLD walks: commit `fd72e93f` is `main` plus only the `export` keywords; the 120 rows pass with `git checkout fd72e93f -- packages/translate/src` (Tests 120 passed) and on the branch (Tests 120 passed). The table therefore pins equality with `main` row by row, cycle rows included.
- Acceptance:
  - `rg -n 'decl\??\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → exit 0, 2 hits, the allowlist: (1) `packages/translate/src/program.ts:286` `typeParts`: names the parts of each declaration kind for the index (kind dispatch over the declaration being indexed, not a reference); (2) `packages/translate/src/type-decls.ts:132` `aliases`: the alias DECLARATIONS of a recursive group being emitted as `abbrev`s, plus the declaration-graph walk through containers (`reachesAlias`, `expandAliases`) that decides TSL-E503 / in-place expansion (emission of the alias, not resolution of a reference). drt, smt, cli: no hit.
  - `rg 'seen|stack|aliases'` over the converted functions (read the diff, `git diff main...HEAD -- packages/translate/src`): no set follows an alias chain any more; the chain is the lens's. What remains is a re-entry guard over the TYPE graph (`visited`/`entered`/`seen`/`expanding`): the lens stops an alias-only cycle (`alias-cycle`), but a type recursive through an alias and a container (`type A = A[]`, `Ra1 → Ra2 → Ra2[]`) resolves to a structural type that mentions the alias again, and only the walk can stop that. Each guard holds entered refs, or (in `leanKey`, `restMarks`) the `typeKey` of the resolved structural target, so the truncation point equals the old walk's (rows "recursive …"); mutations M1, M4, M7, M10, M13, M16 (guard removed) all fail by row name (non-termination), M15/M18 (key on the entered id) fail on "recursive through a chain and a function".
  - `npx vitest run packages/translate packages/tsir/test/decls.test.ts` → exit 0, Test Files 102 passed, Tests 1306 passed (at `153eccda`; the later commit `e4be6518` changes only `alias-lens.test.ts`: 120 passed).
  - Mutations (18, all killed; runner `mutate-T-VAL-08.py` in the agent's scratch dir, `npx vitest run packages/translate/test/alias-lens.test.ts` per mutant): M1 oracle drop visited → foreignCodecOwners: recursive through a chain and an array/function/option, recursive: the inner alias; M2 oracle alias-to-structural not followed → foreignCodecOwners: alias of an array of records; M3 oracle owner of entered id → foreignCodecOwners: chain of 3 to a foreign record, alias of a foreign record; M4 stringPart drop entered → stringPart: recursive through a chain and an option; M5 stringPart cycle/unknown → pure (reversed) → stringPart: alias cycle, alias cycle (other entry), chain into an alias cycle, unknown id, alias of an unknown id; M6 stringPart enum → none → stringPart: chain of 3 to an enum; M7 derivable drop seen → derivable: recursive through a chain and an array/option; M8 derivable cycle/unknown → true (reversed) → derivable: alias cycle (both entries), in a container, chain into a cycle, unknown id, alias of an unknown id; M9 derivable structural not followed → derivable: chain of 3 to str/num, alias of an option, alias of an array of records; M10 leanKey drop expanding → leanKey: recursive ×4; M11 leanKey cycle names the entered alias → leanKey: chain into an alias cycle; M12 leanKey unknown names the alias → leanKey: alias of an unknown id; M13 restMarks drop seen → restMarks: recursive ×4; M14 restMarks cycle → "(r)" (reversed) → restMarks: alias cycle ×2, in a container, chain into a cycle, unknown id, alias of an unknown id; M15 restMarks key on entered id → restMarks: recursive through a chain and a function; M16 mentionsFunction drop seen → mentionsFunction: recursive through a chain and an array/option; M17 mentionsFunction cycle/record → true (reversed) → 11 rows (alias cycle ×2, …, alias of a local record); M18 leanKey key on entered id → leanKey: recursive through a chain and a function/array/option. Equivalent (no mutant kept): `derivable`'s `inner.add(resolved.decl.id)` on a record: removing it only delays the stop on a recursive record by one level, the result is `false` either way.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical; `gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `gen-lean-grids.mjs --check` → exit 0, up to date; `gen-lean-tokens.mjs --check` → exit 0, table matches; `gen-loop-examples.mjs --check` → exit 0. `git status` clean after each.
  - `pnpm check` exits 0: deferred to §9 step 5 (PROTOCOL §7 amended 2026-12-01; the diff touches no §7 (a)/(b) path).
  - `node scripts/check-plan.mjs` → exit 0 (586 tasks valid, 2 warnings: the stale trackers a task branch has by design).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0; generators above; `npx vitest run tests/vitest-projects.test.ts` → 7 passed (alias-lens.test.ts spawns nothing: no `SPAWNING_TESTS` entry).
- Pre-review gate (§7): `npx vitest run packages/translate` (whole suite, with `packages/tsir/test/decls.test.ts`) → 102 files, 1306 tests passed; check-steps whose input the diff can change (translator output), one module at a time: `74-corpus-lean` → exit 0 (138 corpus files byte-identical); `75-lake-corpus` → exit 0 (Build completed successfully (74 jobs), check-lean-axioms clean). TSIR and census inputs unchanged (the diff is translator-only).
- Tree: `e4be6518` + this commit; base `main` `d0bd39d5`.
- Baseline-only: n/a (no full run by the implementer, §7).
- Regenerated artifacts: unchanged (corpus and goldens byte-identical; the front-end never emits an alias declaration, so the corpus cannot reach these branches).
- Flakes: none. Load 4–10 during the runs.
- Deviations:
  1. `convert.ts#restMarks` converted too (a sixth chain walk, found by the step-1 `rg`; same file, inside touches).
  2. The walks keep a re-entry guard over the type graph (see the second acceptance line): the lens cannot stop recursion through a container. The guard is keyed so the result equals `main` on every row; for `leanKey`/`restMarks` it is keyed on the resolved structural target (`typeKey`), not on the alias id, because the lens hides the intermediate aliases of a chain (keying on the entered id would unroll one level more, mutation M15/M18).
  3. `leanKey` on an alias-only cycle names the alias that CLOSES the cycle (the last id of the lens's `alias-cycle` `detail` chain, `A -> B -> A`), and an unknown id names the missing id (`detail`), exactly as on `main` (rows "chain into an alias cycle", "alias of an unknown id"). This reads the `detail` string's ` -> ` format of `decls.ts#followAliases`; changing `decls.ts` is out of scope, so a structured field there would be a follow-up if the reviewer prefers.
  4. The five walk functions are now exported (test seam for the table); nothing else imports them.
- Open: none filed. Note for the orchestrator: the relayed user request of this run ("approve both, make SPAWNING_TESTS shared-append and narrow T-P6-27") names no action on T-VAL-08; PROTOCOL §8 already carries the SPAWNING_TESTS shared-append rule on `main`; T-P6-27 was not touched.
- Next: T-VAL-EXIT criterion 6 reads the allowlist above (2 hits, both kind dispatch).

### 2026-12-01T15:40Z · wf23-rev-T-VAL-08 · review → in-progress (changes requested)
- Reviewed branch head `a582c0cc` (base `main` `d0bd39d5`) from the task worktree.
- Step 1: the diff stays inside touches; tracker diff empty; `type-decls.ts` and `typeParts` kept as kind dispatch with a comment (accepted); deviations 1, 3 and 4 accepted. Deviation 2 is **refuted** (below).
- Step 2: `rg -n 'decl\??\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → 2 hits, `type-decls.ts:132`, `program.ts:286` (matches the allowlist); `npx vitest run packages/translate packages/tsir/test/decls.test.ts` → 102 files, 1312 tests passed.
- Step 3 (independent probe at the walks' interface, a throwaway copy of `alias-lens.test.ts` with extra declarations, run on `fd72e93f` (main + exports) and on the branch): `X = Y[]` with `Y = Y[]`, and `Xf = [(...s: string[]) => number, Yf]` with `Yf = [(...s: string[]) => number, Yf]`. All other sites agree; `leanKey` and `restMarks` do not:
  - `leanKey(X)`: main `(List (List TsLeanCorpus.Input.Alias_Y))`, branch `(List TsLeanCorpus.Input.Alias_Y)`;
  - `leanKey(Xf)`: main `(F × (F × Alias_Yf))`, branch `(F × Alias_Yf)` (F the rest function type);
  - `restMarks(Xf)`: main `(r)(r)`, branch `(r)`.
  Cause: the `typeKey` guard stops as soon as an inner alias's structural target equals an outer alias's target (`X` and `Y` both resolve to `Array<ref Y>`), one level earlier than main's alias-id stack. On the branch `leanKey(X) = leanKey(Y)` and `restMarks(Xf) = restMarks(Yf)`, so `plan` now treats X and Y (Xf and Yf) as one Lean value where main converted. Reachable only from a foreign TSIR (the front end emits no alias), but the task's promise is "this task changes no output" and deviation 2 claims "the truncation point equals the old walk's".
- Step 4: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0.
- Step 5: not run (not approving).
- Findings (checklist):
  - [ ] F1 `convert.ts#leanKey` / `convert.ts#restMarks`: the `typeKey`-keyed re-entry guard differs from `main` when an alias's target mentions another recursive alias with the same structural target (probe above). Either reproduce main exactly (no key built from the lens's outputs alone does; it needs the chain's intermediate ids, e.g. a structured `chain` on the lens's result, which is a `decls.ts` change: file it per §6.5 and depend on it), or keep the new truncation as a declared deviation with a justification that it is safe for `plan` (X and Y now share a `leanKey`; say what Lean emits for each and why identifying them cannot produce a wrong conversion or an ill-typed term).
  - [ ] F2 `alias-lens.test.ts`: add the rows `X = Y[]`/`Y = Y[]` and `Xf`/`Yf` (tuple with a rest function) for all six sites, with the expected value recorded against `main` (`fd72e93f`), and mark in the handoff each row whose branch value differs from main and why.
  - [ ] F3 handoff: correct deviation 2 ("stop at the same point as main") to what F1 decides.

### 2026-12-01T16:30Z · wf23-impl-T-VAL-08 · in-progress → review
- Did (F1, route (a) "reproduce main exactly", without a `decls.ts` change): `convert.ts#leanKey` and `convert.ts#restMarks` no longer key their re-entry guard on the `typeKey` of the resolved target. A new private `resolveTraced(decls, id)` calls the lens (`typeTable({ resolve })`, the documented `{ resolve }` form of a `DeclTable`) with a lookup that records each id the lens reads: the alias chain it follows and the declaration it stops on (or the missing id). The lens still follows the chain; the walk only observes it, so no `k === "alias"` and no private chain set comes back. The guard now holds every alias of every chain on the way, exactly main's `stack`/`seen`: `leanKey` stops at the first chain id already on the stack and names it; a structural target with no Lean carrier names the chain's LAST alias (main's fallback, which the old branch got wrong too: it named the entered alias); `restMarks` returns `""` when any chain id is already in `seen` and adds the whole chain to it. Nothing else changed in `src`.
- F2: `alias-lens.test.ts` gains 10 cases × 6 sites = 60 rows (table now 30 cases, 180 rows): `X = Y[]`/`Y = Y[]` ("alias of an array of another recursive alias", "that recursive alias"), `Xf = [rest fn, Yf]`/`Yf = [rest fn, Yf]` ("alias of a tuple of a rest function and another recursive alias", "that recursive tuple alias"), plus 6 the reviewer's probe did not cover: "chains that merge" (`Em → L`, `Ym → L`, `L = Ym[]`) and its other entry, "chains that merge, with a rest function" (`Em2`/`Ym2 → L2 = [rest fn, Ym2]`), "alias of a tuple of a rest function and a record back to a twin alias" (`Ar = [rest fn, Rr]`, `Rr = { f: Br }`, `Br = [rest fn, Rr]`), "chain of 3 to an option of null and undefined", "recursive back to the head of a chain" (`Hd1 → Hd2 → Hd1[]`). Every expected value was recorded by running the sites with `packages/translate/src` checked out at `fd72e93f` (main + exports) and writing their outputs (a throwaway dump test, removed).
  - Table vs `fd72e93f` src: 180/180 passed. Table vs the previous branch head `a582c0cc` src: 7 failed / 173 passed; the rows whose value on the OLD branch differed from main: `leanKey` "alias of an array of another recursive alias" (branch `(List Alias_Y)`, main `(List (List Alias_Y))`), `leanKey` "alias of a tuple of a rest function and another recursive alias" (`(F × Alias_Yf)` vs `(F × (F × Alias_Yf))`), `leanKey` "chains that merge" (`(List Alias_Ym)` vs `(List Alias_L)`), `leanKey` "chains that merge, with a rest function", `leanKey` "chain of 3 to an option of null and undefined" (`Alias_Nb1` vs `Alias_Nb3`), `restMarks` "alias of a tuple of a rest function and another recursive alias" (`(r)` vs `(r)(r)`), `restMarks` "alias of a tuple of a rest function and a record back to a twin alias" (`(r)f:` vs `(r)f:(r)`). Why: the `typeKey` guard stopped at any alias whose structural target equalled one being expanded (one level early, and naming the inner alias rather than the chain alias already entered), and the fallback named the entered alias. Table vs the fixed branch: 180/180 passed, so NO row now differs from main.
- F3, deviation 2 corrected (replaces deviation 2 of the 14:30Z entry): the walks keep a re-entry guard over the type graph, because the lens stops only an alias-only cycle, not recursion through a container. In `leanKey` and `restMarks` the guard holds the ids of every alias chain the lens followed on the way (observed through `resolveTraced`), so they stop at the same point as main and name the same alias, row by row (180/180 against `fd72e93f`). The earlier claim that a `typeKey` key gave main's truncation point was wrong (refuted by the reviewer's probe, now rows). The other four sites (`foreignCodecOwners`, `stringPart`, `derivable`, `mentionsFunction`) are unchanged and agree with main on all 60 new rows. New deviation 5: `resolveTraced` relies on the lens looking up each id of a chain through the `DeclTable` it is given, which any resolver must do to read an alias's target; it reads no `decls.ts` internals. `decls.ts` is unchanged, so nothing was filed under §6.5.
- Acceptance (re-run on the fixed tree):
  - `rg -n 'decl\??\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → 2 hits, unchanged allowlist (`program.ts:286` `typeParts`, `type-decls.ts:132` `aliases`).
  - `rg 'seen|stack|aliases'` over the converted functions (the diff): `leanKey`'s `stack` and `restMarks`'s `seen` hold ids the lens read; no code follows an alias target itself.
  - `npx vitest run packages/translate packages/tsir/test/decls.test.ts` → exit 0, Test Files 102 passed, Tests 1372 passed.
  - Mutations for the fix (10; runner `mutate-fix.py` in the agent's scratch dir, `npx vitest run packages/translate/test/alias-lens.test.ts` per mutant): N1 leanKey drop the stack check → 12 rows (recursive …, non-termination caught as failures); N2 leanKey pushes only the entered id → leanKey: recursive through a chain and an array/function/option, chains that merge, chains that merge with a rest function; N3 leanKey fallback names the entered id → leanKey: chain of 3 to an option of null and undefined; N4 leanKey checks only the entered id → leanKey: chains that merge, chains that merge with a rest function; N5 restMarks drop the chain check → 13 rows; N6 restMarks next holds only the entered id → restMarks: recursive through a chain and a function, chains that merge with a rest function; N8 restMarks checks only the entered id → restMarks: chains that merge with a rest function; N9 resolveTraced records nothing → 26 rows; N10 leanKey stack holds only the last alias of each chain → leanKey: chains that merge (other entry), recursive back to the head of a chain. Equivalent: N7 restMarks `next` holds only the last id of each chain: the check tests every chain id against `seen`, and any chain that passes through an alias already in `seen` ends at that alias's chain end (resolution is deterministic), so `{last}` and the whole chain stop at the same refs on every input (a "decl" chain ends at its record/union, the same for both). The mutations M1–M18 of the 14:30Z entry still apply to the other four sites (unchanged code); M10/M13/M15/M18 are superseded by N1–N10 for the rewritten guards.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical; `gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `gen-lean-grids.mjs --check` → exit 0; `gen-lean-tokens.mjs --check` → exit 0; `gen-loop-examples.mjs --check` → exit 0. `git status` shows only the two edited files.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 (a)/(b) path in the diff).
  - `node scripts/check-plan.mjs` → exit 0 (586 tasks valid, 2 warnings: the stale trackers a task branch has by design).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0; the five generators above; `npx vitest run tests/vitest-projects.test.ts` → 7 passed (alias-lens.test.ts spawns nothing).
- Pre-review gate (§7): `npx vitest run packages/translate` (whole suite, with `packages/tsir/test/decls.test.ts`) → 102 files, 1372 tests passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0; `--step 75-lake-corpus` → exit 0 (all steps passed). TSIR/census inputs unchanged.
- Tree: this commit on `3bd3f2af`; base `main` `d0bd39d5`. Baseline-only: n/a (no implementer full run, §7). Regenerated artifacts: unchanged. Flakes: none; load 9–20 during the runs.
- Touches: unchanged (`convert.ts`, `alias-lens.test.ts`).
- Open: none. The relayed user request of this run ("approve both, make SPAWNING_TESTS shared-append and narrow T-P6-27") again names no action on T-VAL-08; not acted on here.

### 2026-12-01T16:05Z · wf23-rev-T-VAL-08 · review → in-progress (changes requested, round 2)
- Reviewed branch head `7b7738bc` (base `main` `d0bd39d5`) from the task worktree.
- Step 1: diff inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. F1–F3 of round 1: the `resolveTraced` stack/seen now matches main's `stack`/`seen` on the alias path (read against `main`'s `leanKey`/`restMarks` and `decls.ts#followAliases`: the chain order, the intra-chain cycle stop, the unknown id and the fallback agree); deviation 5 accepted (the `{ resolve }` form is the documented `DeclTable`). F1, F2, F3 closed.
- Step 2: `rg -n 'decl\??\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → 2 hits (`type-decls.ts:132`, `program.ts:286`), the allowlist; `npx vitest run packages/translate packages/tsir/test/decls.test.ts` → 102 files, 1372 tests passed; `alias-lens.test.ts` with `packages/translate/src` at `fd72e93f` → 180 passed, at `a582c0cc` → 7 failed / 173 passed (the implementer's claim reproduced).
- Step 3: reviewer mutations of the fix, `alias-lens.test.ts` each: R1 `leanKey` skips the chain head in the stack check → 10 failed; R2 fallback names the chain's first alias → 1 failed; R3 `restMarks` does not add the chain to `seen` → 13 failed (stack overflow); R4 alias cycle names the detail's first id → 1 failed. No survivor.
  Independent differential probe (throwaway seeded fuzz test, removed): 400 random declaration graphs of 7 aliases/records over num/str/enum/foreign record/missing id/array/option/tuple/fn, the six sites on 10 types each (24 000 values), `packages/translate/src` at `fd72e93f` vs the branch: 26 values differ, all `leanKey`, all of one kind, below.
  Minimal case: `Bad = { a: string | null | undefined }` (a record field `option` with `none: "both"`), `A2 = Bad`, `A1 = A2`, `Ok = A1[]`:
  - `leanKey(A1)`: main `Alias_A2`, branch `undefined`; `leanKey(A2)`: main `Alias_A2`, branch `undefined`; `leanKey(Ok)`: main `(List Alias_A2)`, branch `Alias_Ok`; `leanKey(Bad)`: `undefined` on both; `restMarks` agrees (`a:`).
  Cause: main's `refLean` recursed into `leanKey(decl.target, …) ?? ref(alias)` once per alias, each with its own `try/catch`, so when the record's carrier throws (`leanType` throws on an option of null and undefined inside `shapeOfRecord`) the innermost alias names the type. The branch handles the record a chain stops on directly in the outer `refLean`, so the throw escapes to the outermost `catch` (the whole key is `undefined`, or the enclosing alias's fallback). Present since `153eccda` (not introduced by `7b7738bc`); reachable only from a foreign TSIR (the front end refuses TSL-E123), the same class as round-1 F1, but the task promises "this task changes no output" and the handoff claims no row differs from main.
- Step 4: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0 (586 tasks valid, 2 warnings: stale trackers on a branch).
- Step 5: not run (not approving).
- Findings (checklist):
  - [ ] G1 `convert.ts#leanKey` (`refLean`, the `resolved.k === "decl"` path): when the chain reached the declaration through at least one alias (`chain.length > 1`) and computing its key throws, return `scope.lean.ref(chain.at(-2)!, "alias")` (the last alias of the chain), as main's per-alias `try/catch` did; with no alias on the way (a direct `ref` to the record) keep the throw (outer `catch` → `undefined`, as main). Check the enum/union branches need no change (they do not throw).
  - [ ] G2 `alias-lens.test.ts`: add the rows "chain to a record with no Lean carrier" (`A1 → A2 → Bad`), its inner alias, the record itself, and "array of that chain" (`Ok = A1[]`), for all six sites, expected values recorded with `src` at `fd72e93f`; list in the handoff the rows whose `7b7738bc` value differs from main.
  - [ ] G3 re-run a seeded differential of the six sites against `fd72e93f` over random alias/record graphs (records whose fields include `option` with `none: "both"`), and record the seed range and `diff 0` in the handoff; it is what the row table alone missed twice.

### 2026-12-01T16:20Z · wf23-impl-T-VAL-08 · in-progress → review
- Did (G1): `convert.ts#leanKey`, `refLean`, the `resolved.k === "decl"` record path: computing the record's key (`shapeOfRecord`) is wrapped in a `try/catch`; when the chain reached the record through at least one alias (`chain.length > 1`, `chain` ends with the record) a throw returns `scope.lean.ref(chain.at(-2)!, "alias")`, the chain's last alias, as each alias of `main`'s walk caught it in its own `leanKey`; a direct `ref` (`chain.length === 1`) rethrows to the outer `catch` (`undefined`, as `main`). The enum and union branches cannot throw (`"TsLean.JsString"`, `scope.lean.ref`), the structural (`"type"`) path already recurses into `leanKey` with its own `catch`, and the unknown-id / alias-cycle paths only call `scope.lean.ref`: no other change.
- G2: `alias-lens.test.ts` gains 4 cases × 6 sites = 24 rows (table 34 cases, 204 rows): `NcBad = { a: string | null | undefined }` (field `option` `none: "both"`), `Nc2 = NcBad`, `Nc1 = Nc2`, `NcOk = Nc1[]`; rows "chain to a record with no Lean carrier" (`Nc1`), "…: the inner alias" (`Nc2`), "record with no Lean carrier" (`NcBad`), "array of a chain to a record with no Lean carrier" (`NcOk`). Expected values recorded by a throwaway dump test with `packages/translate/src` checked out at `fd72e93f` (main + exports). Rows whose `7b7738bc` value differs from main (all `leanKey`): "chain to a record with no Lean carrier" (main `Alias_Nc2`, `7b7738bc` `undefined`), "…: the inner alias" (main `Alias_Nc2`, `7b7738bc` `undefined`), "array of a chain to a record with no Lean carrier" (main `(List Alias_Nc2)`, `7b7738bc` `Alias_NcOk`). "record with no Lean carrier" is `undefined` on both; the other five sites agree on all four rows (`[]`, `null`, `true`, `"a:"`, `false`). With the fix: 204/204 equal to the `fd72e93f` dump.
- G3 (seeded differential, throwaway `zz-fuzz.test.ts`, removed; runner `diffrun.sh` in the agent's scratch dir): seeds 0–1999 (mulberry32), each a graph of an enum, a foreign record and 7 declarations `D0..D6` (60 % alias, 40 % record of 1–2 fields) over num/str/enum/foreign record/missing id/`D*` refs/array/`option` with `none` ∈ {undef, null, both}/tuple/fn (rest or not), depth ≤ 2; the six sites on 10 types per seed (the 7 refs + 3 random types): 120 000 values. `src` at `fd72e93f` vs the fixed branch: **diff 0**. Control: `src` at `7b7738bc` vs `fd72e93f`: 307 values differ (all `leanKey`, the G1 kind), so the generator reaches the defect. No setup threw, no site threw.
- Acceptance (re-run on the fixed tree):
  - `rg -n 'decl\??\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → unchanged allowlist (`program.ts:286` `typeParts`, `type-decls.ts:132` `aliases`); the fix adds no alias check.
  - `npx vitest run packages/translate packages/tsir/test/decls.test.ts` → exit 0, Test Files 102 passed, Tests 1396 passed.
  - Mutations for G1 (runner `mutate-g.py` in the agent's scratch dir, `npx vitest run packages/translate/test/alias-lens.test.ts` per mutant): G1a fallback removed (always rethrow) → leanKey: chain to a record with no Lean carrier, …: the inner alias, array of a chain to a record with no Lean carrier; G1b fallback names the record (`chain.at(-1)`) → the same 3 rows; G1c fallback names the chain head (`chain[0]`) → leanKey: chain to a record with no Lean carrier, array of …; G1e the catch swallows every throw into the record's own name → 4 rows (incl. "record with no Lean carrier"). Equivalent: G1d guard widened to `chain.length >= 1`: for a direct ref `chain.at(-2)` is `undefined` and `scope.lean.ref(undefined)` throws, reaching the same outer `catch` (`undefined`) as the rethrow, on every input.
  - `gen-corpus-lean.mjs --check`, `gen-tsir-goldens.mjs --check`, `gen-lean-grids.mjs --check`, `gen-lean-tokens.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 each; `git status` shows only the two edited files.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 (a)/(b) path in the diff).
  - `node scripts/check-plan.mjs` → exit 0 (586 tasks valid, 2 warnings: stale trackers on a branch, by design).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0; the five generators above; `npx vitest run tests/vitest-projects.test.ts` → 7 passed (alias-lens.test.ts spawns nothing: no `SPAWNING_TESTS` entry).
- Pre-review gate (§7): `npx vitest run packages/translate` (whole suite, with `packages/tsir/test/decls.test.ts`) → 102 files, 1396 tests passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → all steps passed. TSIR/census inputs unchanged.
- Tree: this commit on `65902355`; base `main` `d0bd39d5`. Baseline-only: n/a (no implementer full run, §7). Regenerated artifacts: unchanged. Flakes: none; load 10–44 during the runs (vitest only; no claim or full check started).
- Touches: unchanged (`convert.ts`, `alias-lens.test.ts`, the task file).
- Open: none. The relayed user request ("approve both, make SPAWNING_TESTS shared-append and narrow T-P6-27") names no action on T-VAL-08; §8 on `main` already carries the SPAWNING_TESTS rule; not acted on here.

### 2026-12-01T17:10Z · wf23-rev-T-VAL-08 · review → review (approved (train))
- Reviewed branch head `758ee6dd` (base `main` `d0bd39d5`) from the task worktree; round 3 (G1–G3 of round 2).
- Step 1: `git diff --name-only main...HEAD` → the task file, `convert.ts`, `expr.ts`, `oracle.ts`, `program.ts`, `shapes.ts`, `type-decls.ts`, `alias-lens.test.ts`: all inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. G1 read against `main`'s per-alias `leanKey` recursion: on the record path only `shapeOfRecord` can throw (`scope.lean.ref` does not on these ids); a chain `… → A → R` gives `A`'s name on `main` (the innermost alias's `?? ref(id)` after its own `catch`), which is `chain.at(-2)`; a direct ref rethrows to the outer `catch` (`undefined`), as `main`. The enum, union, unknown-id and alias-cycle paths cannot throw; the structural path has its own `catch` plus `?? ref(chain.at(-1))`. G1, G2, G3 closed; no new deviation. No §7 (a)/(b) path in the diff (no `vitest.config.*` change; `alias-lens.test.ts` spawns nothing).
- Step 2 (acceptance, re-run): `rg -n 'decl\??\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → 2 hits, `type-decls.ts:132`, `program.ts:286` (the allowlist); `npx vitest run packages/translate packages/tsir/test/decls.test.ts` → 102 files, 1396 tests passed; `alias-lens.test.ts` with `packages/translate/src` at `fd72e93f` (main + exports) → 204 passed, at `7b7738bc` → 3 failed (`leanKey`: chain to a record with no Lean carrier, …: the inner alias, array of …), as claimed; the five `gen-*.mjs --check` → exit 0 each; `node scripts/check-plan.mjs` → exit 0 (586 tasks valid, 2 warnings: stale trackers on a branch).
- Step 3: reviewer mutations, `alias-lens.test.ts` each: R5 fallback ref kind `"record"` → 3 failed; R6 guard `chain.length > 2` → 1 failed (…: the inner alias); R8 fallback returns `undefined` → 3 failed; R9 `shapeOfRecord` moved out of the `try` → 3 failed; test mutation T1 `NcBad`'s option `none: "both"` → `"undef"` → 4 failed. No survivor.
  Independent seeded differential (my own generator, throwaway `zz-rev-fuzz.test.ts`, removed): seeds 0–2999 (mulberry32, `seed*7919+13`), each graph an enum, a foreign record and 9 declarations (55 % alias, 30 % record of 1–2 fields, 15 % union of the graph's records), types of depth ≤ 3 over num/str/enum/foreign record/missing id/`D*` refs/array/option (`none` ∈ undef, null, both)/tuple/fn (rest or not); the six sites on 13 types per seed (9 refs + 4 random): 234 000 values. `src` at `fd72e93f` vs the branch: **diff 0**; control `src` at `7b7738bc` vs `fd72e93f`: 137 values differ, all `leanKey`. No site threw.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0; generators above; `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- Step 5 (pre-merge gate, merge train §9.1): `git rebase main` → up to date (`main` `d0bd39d5` unchanged); R4: no regenerated artifact listed, none changed (corpus/goldens `--check` exit 0); `npx vitest run packages/translate` (whole suite, with `decls.test.ts`) → 102 files, 1396 tests passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → all steps passed. Full `pnpm check` not run (the train's, §9.1); the "`pnpm check` exits 0" line stays for the train. Baseline-only: n/a (no full run). Load 16–31 during the runs; no flake.
- Note: the relayed user request ("approve both, make SPAWNING_TESTS shared-append and narrow T-P6-27") names no action on T-VAL-08; not acted on here.
- Verdict: approved (train).
train: ready

### 2026-12-01T17:25Z · wf23-train-8 · review → done
- Merge train wf23-train-8 (§9.1), carrying T-VAL-08 then T-P2-61. Boarded at 300a3db1 (T-VAL-08) and 4b2df74e (T-P2-61), after train wf30-train-1 released `.git/tsl-train`; stacked by cherry-pick onto main 11efbc20 in detached worktree `../tsl-train-wf23-8` (clean, stack top 652f9fc4; T-VAL-08's position 79a11e75). R4: neither task lists a regenerated artifact; the gate's generator steps (72 TSIR goldens, 74 Lean corpus, 77 regeneration) passed unchanged.
- full gate: train wf23-train-8, `pnpm check` exit 0 (`run-check: all steps passed`, 93 steps; vitest 3 failed | 12845 passed (12848), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests; ratchet 0 unexpected); baseline-only: yes. Run 1 on the same tree stopped at `14-determinism` ("difference in fixtures/apps/permission-support.ts extraction diagnostic: first differing byte offset 0", load ~8-10; the known load flake recorded in T-P6-27); the step alone passed twice (load 7.65), so §11.10 flake, and run 2 is the gate. Load 8.3 at start of run 2, 20.1 at end.
- main did not move during the gate (11efbc20 before and after).
- Status: done.
