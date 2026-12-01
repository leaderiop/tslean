---
id: T-P6-35
title: "A generic instance's declaration id (`v:<rel>#<generic>__<key>`) is never checked against a user declaration that already has that name"
phase: P6
lane: front
status: done
owner: wf27-impl-T-P6-35
claimed_at: "2026-12-01T09:03:53Z"
size: S
priority: normal
depends_on: [T-P6-28]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/src/extract.ts"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/front/test/instance-id-user-collision.test.ts"
  - "packages/front/test/fixtures/instance-id-user-collision/**"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-271
---

# T-P6-35 — instance ids cannot collide with user declarations

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-28's review (wf24, 2026-12-01); filed by the orchestrator.

## Goal

Two different declarations never share a `DeclId`. A monomorphised instance is named `${generic.name}__${key}` with id `v:${rel}#${generic.name}__${key}` (`packages/front/src/mono.ts:523-524, 555-556`). T-P6-28 made the key injective over instance types, but nothing stops a user declaration in the same module from being literally named `g__<key>` (for example `g__num` next to a generic `g` instantiated at `number`). Then two declarations share an id, and a reference, an outcome row or a Lean name resolves to the wrong one.

## Read first

- `packages/front/src/mono.ts` (instance naming; the escape rules T-P6-28 added)
- how the front checks DeclId uniqueness today, if it does (search for a duplicate-id check in `extract` / the TSIR validator)

## Instructions

1. Test first: a fixture with `function g<T>(x: T) { return x }`, a use `g(1)`, and a user `function g__<the key g(1) gets>()` in the same module. Show on main what happens (wrong resolution, a duplicate id, or a Lean error) and record it in the handoff.
2. Make collisions impossible or loud: either check every instance id against the module's declared names and refuse the instance at its use site with a located code (allocated in the front block, spec 008 row), or choose a spelling a TypeScript identifier cannot take. Prefer the option that keeps committed corpus output byte-identical; justify the choice.
3. Add a program-wide assertion that DeclIds are unique (an internal error if not), unless one exists.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/instance-id-user-collision.test.ts` → exit 0, and the test fails on main
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` → pass (or regenerated with the reason)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Instance key injectivity over types (done in T-P6-28).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- From T-P6-28's reviewer open item (b).

### 2026-12-01T10:45Z · wf27-impl-T-P6-35 · in-progress → review
- Main behaviour (instruction 1, fixture `packages/front/test/fixtures/instance-id-user-collision/`): with `g<T>` called at `number` beside a user `function g__num()`, the TSIR held **two** functions `v:<rel>#g__num` (both outcomes `extracted`), `decodeTsirProgram` accepted it, and `useInstance` and `useUser` both called `v:<rel>#g__num`. The translator emitted one `def g__num` (the user's, nullary) and `useInstance` called `g__num n` (a Lean elaboration error), and the oracle listed the key twice. Worse, in `capped.ts` (17 tuples > cap 16, so `k` is refused) the call `k(n)` kept its planned instance id `v:<rel>#k__num`, and `useCapped` was **extracted** as a well-typed call of the user's `k__num`: a silent wrong translation.
- Did (instruction 2, refuse option, chosen because it keeps committed corpus output byte-identical; a non-identifier spelling would rename every instance in the goldens, the Lean corpus and the census): `planMonomorphization` (`packages/front/src/mono.ts`) computes each module's top-level value names (`moduleValueNames`: functions, classes, enums, every variable binding through destructuring patterns). A call whose instance name `<generic>__<key>` is one of them gets **no** `instanceByCall` entry, whatever else happens to the generic (so a cap or polymorphic-recursion refusal can no longer hand the call the user's id). The generic is refused `TSL-E122` at its declaration with the reason `its instance g__num would take the id v:<rel>#g__num, the id of a declaration of this module of that name: rename that declaration`. The clashing call then resolves to the refused base `v:<rel>#g`, so its caller is refused `TSL-E217` at its own line, naming `g` and `TSL-E122`. Classes and enums have `t:` ids, so they do not collide in TSIR, but they are TypeScript values and their names share the module's Lean namespace with the instance's `def`, so they are reserved too (conservative).
- Did (instruction 3): no duplicate-id check existed (searched `extract`, `lower/module.ts`, the TSIR schema/validator). Added `assertUniqueDeclIds(program)` (`packages/front/src/extract.ts`), called first thing in `annotate`: function and constant ids unique program-wide, type ids unique within each module's table (a module may list an imported type). It throws `ts-lean/front: internal error: the declaration id … names two declarations (T-P6-35)`. A scan of the 51 TSIR goldens found no duplicate, and both census steps (71, 88) pass, so no corpus program trips it.
- Deviations (for the reviewer): (1) **no new code.** The instruction suggested allocating a front-block code for a refusal at the use site. The use-site lowering (`lower/expr.ts`) belongs to in-flight T-P6-27 and the module lowering (`lower/module.ts`) to T-P0-70, so I could not add a producer there. The refusal reuses the existing `TSL-E122` path that `refusalsByDecl` already feeds (as the cap and polymorphic recursion do), located at the generic's declaration, and the use site carries `TSL-E217`. Spec 008's `TSL-E122` row now lists every generic trigger, this one included (revision 1.56, CCR-EL-271). (2) **touches amended (§6.3)**, none overlapping an in-flight non-append-only touch: `packages/front/src/extract.ts` (the program-wide assertion needs the whole program; T-P6-34 touches `packages/cli/src/commands/extract.ts`, a different file), `spec/README.md` (the CCR-EL-271 register entry, revision 1.267, prepended to Change History), `fixtures/README.md` (provenance row, append-only).
- Acceptance:
  - `npx vitest run packages/front/test/instance-id-user-collision.test.ts` → exit 0, 12 passed. On main's code (test committed first, dca13edd) → 9 failed | 1 passed (the passing one is the no-clash control `h__str`). With the assertion in and no mono guard → 6 failed (the extraction throws the internal error).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, `51 goldens byte-identical`; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, `138 corpus files byte-identical` (no regeneration).
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, `packages/tsir/src/schema.ts` or `vitest.config.*`).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok` (first run flagged an `as unknown as { declarationList … }` view, fixed with the typed `VariableStatement`); `node scripts/check-plan.mjs` → exit 0, `584 tasks valid` (warnings are the active-overlap ones on append-only spec files); `node spec/scripts/check-registries.mjs`, `check-links.mjs` → exit 0; `node spec/scripts/check-ccr.mjs` → `263 registered, 263 cited, coverage OK`.
- Pre-review gate (front is the only touched package): `npx vitest run packages/front` → exit 0, 100 files, 7220 passed (an earlier run failed only the new wiring test, which used a hoisted `vi.mock`; with `isolate: false` that mock does not bind once another file has loaded `extract.ts`, so it now uses a scoped `vi.spyOn` on the shared `lower/module.ts` namespace, restored in `finally`, and was also checked in one worker after `instance-id-schema.test.ts` and `mono.test.ts`: 25 passed). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` one module at a time: `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `71-census-freshness`, `88-census-generality-fresh`, `85-extract-callers`, `12-fixture-types` → each exit 0 (`all steps passed`). 74/75 are covered by the corpus-lean `--check` above (translator output unchanged).
- Implementer mutations (each applied alone to the committed tree, `npx vitest run packages/front/test/instance-id-user-collision.test.ts`; all killed):
  - M1 call-site clash check removed (instance always planned) → 7 fail, e.g. "a generic whose instance name is a declaration of its module is refused TSL-E122…"
  - M2 clash recorded but the generic not refused → 7 fail (same tests)
  - M3 clashing call keeps its `instanceByCall` entry → "the instance's call site does not resolve to the user's declaration…", "a generic refused for its instance cap never lends a call site the user's id"
  - M4 binding patterns bind nothing → "a name bound by a destructuring declaration counts…"
  - M5 classes not reserved / M6 enums not reserved → "a class or an enum named like an instance reserves its name too"
  - M7 variable statements not reserved → "a name bound by a destructuring declaration counts…"
  - M8 function declarations not reserved → 7 fail
  - M9 `assertUniqueDeclIds` not called by extraction → "extraction runs it: a lowering that lists a declaration twice is an internal error"
  - M10 value-id check removed → 3 fail (unit + wiring); M11 value ids per module, not program-wide → "…and across modules"; M12 type-id check removed → "throws on two type declarations with one id"; M13 constants not checked → "throws on a function and a constant with one id…"
  - Equivalent, not tested: `if (clashByDecl.has(generic.node) === false)` (keep the first clash). Dropping it only changes which clashing instance name the message names when several instances of one generic clash (a deterministic walk order either way); the refusal, its code and its location are the same on every input.
- No tracker edits on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing). `git diff --stat main...HEAD`: the task file, `packages/front/src/{mono,extract}.ts`, the test, its fixture dir, `spec/README.md`, `spec/components/008-tsl-diagnostics.md`, `fixtures/README.md`: all inside the amended touches. No Lean code changed. Load during the gates was 20 to 98 (shared machine).
- Rebase note for the reviewer: `spec/README.md` (revision 1.267) and spec 008 (revision 1.56) Change History cells are append-only; T-P6-27, T-P3-10 and T-P2-36 also edit them, so on a conflict keep both entries and re-bump.
- Open: none.


### 2026-12-01T11:00Z · wf27-rev-T-P6-35 · review → in-progress (changes requested)
- §9.1 diff: inside the amended touches; tracker diff empty; deviations (1) reuse of TSL-E122 at the generic's declaration, (2) touches amended, (3) classes/enums reserved, accepted: the refusal keeps committed output byte-identical, and a probe showed type aliases/interfaces need no reservation (the translator spells them `Record_<name>`, no Lean clash with the instance `def`).
- §9.2 acceptance re-run: `npx vitest run packages/front/test/instance-id-user-collision.test.ts` → 12 passed; with `mono.ts` from main (the assertion kept) → 7 failed | 5 passed. `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical.
- §9.3 probes (throwaway fixture under `.tmp/probe`): cross-module (generic `k` + user `k__num` in c.ts, call `k(n)` in b.ts) → `k` TSL-E122, `useK` TSL-E217: correct. Nested destructuring `{ a: { p__num } }` → `p` refused TSL-E122: correct. Reviewer mutations, each alone, `npx vitest run packages/front/test/instance-id-user-collision.test.ts`:
  - R1 clash looked up in the **caller's** module (`declaredByRel.get(relOf(file))`) instead of the generic's (`generic.rel`) → **survives** (12 passed). On the cross-module probe it makes extraction throw the internal duplicate-id error, and with the generic past the cap it is exactly the silent wrong translation this task closes (the call keeps `v:<A>#k__num`, the user's id).
  - R3 drop the `continue` after the clash refusal → **survives**. The generic is then added to `genericDeclIds`, so its callers are refused **TSL-E122** at the call (`lower/expr.ts:683`) instead of the **TSL-E217** the handoff and the spec 008 row state; no test pins the caller's code.
  - R2 binding patterns bind only direct identifiers (no recursion into nested patterns) → survives (low: destructured module constants are refused TSL-E230 anyway; nit).
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0; spec `check-registries`, `check-links` → 0, `check-ccr` → 263/263 OK.
- Findings (fix, then re-request review):
  - [ ] F1 (R1): add a cross-module case to the fixture (a generic and a user `<generic>__<key>` declaration in module A, the call in module B; ideally also one past the instance cap) asserting the generic is refused TSL-E122 and B's caller is refused, not extracted; it must kill R1.
  - [ ] F2 (R3): assert the use-site code, e.g. `useInstance` / `useCapped` outcomes `toMatchObject({ status: "refused", codes: ["TSL-E217"] })`; it must kill R3.
  - [ ] F3 (nit, R2): optionally a nested-pattern name (`const { a: { x__str } } = …`) in `destructured.ts`.

### 2026-12-01T11:40Z · wf27-impl-T-P6-35 · in-progress → review
- Did (findings of wf27-rev-T-P6-35; test and fixture only, `packages/front/src/mono.ts` unchanged):
  - [x] F1 (R1): cross-module fixture `cross-decl.ts` (generic `m` + user `m__num`) and `cross-use.ts` (the only call `m(n)`), added to `tsconfig.json` (now `allowImportingTsExtensions`); and the past-the-cap variant `cross-capped-decl.ts` (`q`, 17 tuples, user `q__num`) + `cross-capped-use.ts` (`q(n)`) under its own `tsconfig.cross-capped.json`, so the R1 mutant cannot hide behind the duplicate-id throw there. Tests "the clash is judged in the generic's module, not the caller's…" and "a capped generic called from another module never lends that call the user's id…": the generic refused `TSL-E122`, the user's `<g>__num` extracted, the caller absent from the TSIR and refused `TSL-E217`.
  - [x] F2 (R3): `useInstance`, `useCapped`, `useCross`, `useCrossCapped` outcomes asserted `toMatchObject({ status: "refused", codes: ["TSL-E217"] })`.
  - [x] F3 (R2): `nested.ts` (`const { a: { p__str } } = …` beside a generic `p`): `p` refused `TSL-E122`, `useNested` not extracted. In its own module because a second destructuring declaration in `destructured.ts` gave **two outcome rows with one decl `v:…/destructured.ts#anonymous`** (both TSL-E230), which the existing "outcome decls are unique" assertion caught. That is pre-existing module-lowering behaviour (`lower/module.ts`, outside this task's touches, owned by T-P0-70), not caused by this task: reported here for the orchestrator to file, not fixed.
  - `fixtures/README.md`: this task's own provenance row (added on this branch) lists the new files.
- Mutations (each alone on `mono.ts`, `npx vitest run packages/front/test/instance-id-user-collision.test.ts`, tree restored after each; `git diff -- packages/front/src/mono.ts` empty):
  - R1 `declaredByRel.get(relOf(file))` → 9 failed | 5 passed (killed); alone, `-t "capped generic called from another"` → 1 failed: `useCrossCapped` is in the TSIR (the silent wrong translation), not a throw.
  - R3 `continue` after the clash refusal dropped → 2 failed: "the instance's call site does not resolve…" and "the clash is judged in the generic's module…" (caller got TSL-E122, not TSL-E217). `useCapped` stays TSL-E217 under R3 because the cap check refuses `k` again and `continue`s before `genericDeclIds`.
  - R2 binding-pattern elements bound only when their name is an identifier → 1 failed: "a name bound by a destructuring declaration counts…" (nested case).
  - Earlier M1–M13 unchanged (no source change).
- Acceptance:
  - `npx vitest run packages/front/test/instance-id-user-collision.test.ts` → exit 0, 14 passed.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → `51 goldens byte-identical`; corpus-lean unchanged (no source change since the previous entry's `138 corpus files byte-identical`).
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, `584 tasks valid (10 warning(s))`. No `spec/` change in this round.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 100 files, 7222 passed. No check-step input changed in this round (only `packages/front/test/**` fixtures, which no corpus, census or golden step reads); the previous entry's step runs stand.
- No tracker edits on the branch; all changes inside touches (`packages/front/test/fixtures/instance-id-user-collision/**`, the test, `fixtures/README.md`, this file). Load 15 to 20 during the runs.
- Open: the duplicate `#anonymous` outcome rows for two destructuring declarations of one module (above), to be filed.

### 2026-12-01T12:30Z · wf27-rev-T-P6-35 · review (approved (train))
- §9.1 diff (round 2, 34e0284f..744e3bcc): test and fixtures only (`packages/front/test/fixtures/instance-id-user-collision/**`, the test, the task's own `fixtures/README.md` row); `mono.ts` unchanged since round 1. All changes inside touches; tracker diff vs main empty. Deviation "nested case in its own module" accepted: reproduced independently (`export const { a } = …` + `export const { b } = …` in one module → two outcome rows `v:<rel>#anonymous`, both TSL-E230); it is module lowering (`lower/module.ts`), not this diff. No spawning test added (in-process `extractProgram` only), so no `SPAWNING_TESTS` classification needed.
- Findings of round 1: [x] F1 (R1) killed, [x] F2 (R3) killed, [x] F3 (R2) killed, each re-applied by me alone on `mono.ts`, `npx vitest run packages/front/test/instance-id-user-collision.test.ts`: R1 `declaredByRel.get(relOf(file))` → 9 failed | 5 passed (both cross-module tests among them); R3 `continue` after the clash refusal dropped → 2 failed (useInstance, useCross get TSL-E122 not TSL-E217); R2 no recursion into nested patterns → 1 failed (nested case).
- §9.2 acceptance (clean branch): the test → 14 passed; with `mono.ts` from main → 9 failed | 5 passed (fails on main); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical.
- §9.3 independent probes (each alone, tree restored):
  - V1 clash refusal moved after the cap check → survives; equivalent for soundness (a capped clashing generic is refused TSL-E122 with no instance either way; only the reason text differs).
  - V2 only the first declarator of a `const a = …, b = …` list reserved → survives the task test. Throwaway probe (`export const zero = 0, k__num = 7` beside capped `k`): the real code refuses `k` TSL-E122 and `useCapped` TSL-E217; under V2 extraction throws `internal error: call of unknown function …#k__num` (loud, not silent). Nit, non-blocking: no fixture pins a multi-declarator statement.
  - V3 instance id built from the caller's module → killed by `mono.test.ts` "call sites in a second module instantiate the imported generic".
  - V4 clash refusal message replaced → killed (message test).
  - T1 (test) `nested.ts` renamed to `p__num` (no clash) → killed. T2 (test) `cross-capped-decl.ts` down to 16 tuples → the test still passes (the clash refusal does not need the cap; the 17th tuple matters only against R1, which kills it as shown).
- §9.4 cheap gates (pre-rebase and again post-rebase): `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0 (584 tasks valid); spec `check-registries`, `check-links` → 0; `check-ccr` → 264 registered, 264 cited, coverage OK (post-rebase).
- §9.5 rebased onto main d3fa4486: one conflict in the `spec/README.md` Change History cell (T-P4-09's CCR-EL-269 took 1.267); kept both, this task's CCR-EL-271 entry renumbered 1.268 and Revision bumped to 1.268. R4: no regenerated artifact listed; goldens/corpus `--check` byte-identical. Pre-merge gate on the rebased tree: `npx vitest run packages/front` → exit 0, 100 files, 7222 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` one at a time: 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 71-census-freshness, 88-census-generality-fresh, 85-extract-callers, 12-fixture-types → each exit 0. Load 12 to 26.
- Not a solo exception (priority normal; no §7 (a)/(b) path): full gate left to the merge train (§9.1); "`pnpm check` exits 0" stays unticked until then. baseline-only: n/a (no full run by the reviewer).
- Open (for the orchestrator to file, not this task): two destructuring declarations of one module give two outcome rows with the same decl `v:<rel>#anonymous` (`lower/module.ts`).
- Verdict: approved (train).
train: ready

### 2026-12-01T10:28Z · wf27-train-1 · review → done
- Merge train wf27-train-1 (PROTOCOL §9.1), carrying T-P6-34 then T-P6-35, stacked on main d3fa4486 by cherry-pick, both applied cleanly. Position 2 of 2 (on top of T-P6-34).
- R4: no carried task lists a regenerated artifact; nothing regenerated (the full gate's generator steps 72/74/77 and verify digest test passed on the stack).
- full gate: train wf27-train-1, `pnpm check` exit 0 on the stack top f6b24d0d (93 steps, run-check: all steps passed; vitest 3 failed | 12456 passed, the 3 failures being the KNOWN-FAILURE evaluate-decision.differential tests; baseline-only: yes). Load at start 21.68, 13.74 at the end. main did not move during the gate.
- Ticked "`pnpm check` exits 0"; status done.
