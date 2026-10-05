---
id: T-CHK-05
title: "The Effect library adapter and mono through the checker adapter"
phase: CHK
lane: adapters
status: done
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
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/mono/**"
  - "packages/front/test/fixtures/panic-packages/**"
  - "packages/front/test/fixtures/effect-alias/**"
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

### 2026-10-05T05:50Z · impl-chk05 · claimed → review
- Did: `mono.ts` and `adapters/effect.ts` read only through `CheckerAdapter` (no `rawChecker`, `.checker`, flag enum, handle view). Every read is `certain(...)` (T-CHK-04 doctrine: a contained panic refuses the declaration/call site instead of reading as "nothing there"), except pure decodes (`typeFacts` flag facts, `symbolFacts`, `symbolName`, `symbolId`, `typeId`, `declarationPaths`). Details: mono keys `seen`/`collected` by `typeId`/`symbolId` (was handle identity); `typeArgumentsOf` -> `adapter.typeArguments ?? []`; `propertiesOf` -> `properties` + `typeOfSymbol`; the alias step -> `symbolFacts.has("alias")` + `canonicalSymbol`; the dead `getResolvedSignature` read in the call walk is dropped (its result was unused). effect.ts: `serviceTable`/`typeFacts` caches keyed by the adapter (stable per project), `effectNameOfSymbol`/`identityOfType` use `declarationPaths[0]` + `symbolName`, `dataClassOfType` uses `symbolFacts.has("class")` + `primaryDeclaration`, `typeToString` -> `typeText`, union reads -> `unionParts` gated on the `union` fact, `stringLiteral`/`memberKey` take the adapter (`sourceFileOf`), `ctx.checker` reads -> `ctx.adapter`. Ratchet in `scripts/check-front-hygiene.mjs` is down to the `lower/context.ts` entry. New cases: adapter-effect "a renamed/re-exported Effect import is recognised through the adapter's canonical symbol" (new fixture `effect-alias`), mono "instances are keyed by type id, not by handle identity" (fixture `mono` gains `same`, `sameFromA`, `sameFromB`). `lower-panic.test.ts` sweeps two more fixtures (`mono`, `effect-adapter` with `keepEffectComputations`), `panic-packages` gains two same-identity ports (reaches the "names several ports" refusal); one `UNREACHED` entry (below). `touches` amended with those test/fixture paths (no in-flight task owns them).
- Acceptance:
  - `rg -n -e "<acceptance regex>" packages/front/src/adapters/effect.ts packages/front/src/mono.ts` -> no match (the task's command spells `rg -nE`, which ripgrep reads as an encoding flag; `-e` used); the `as unknown as {...}` multiline rg -> no match
  - `rg -ln "checker\.[A-Za-z]+\(|rawChecker\(" packages/front/src` -> `lower/context.ts`, `tsapi.ts` only
  - `node scripts/check-front-hygiene.mjs` -> exit 0 (`front hygiene: ok`); ratchet has only the `lower/context.ts` entry
  - `pnpm typecheck:packages` -> exit 0
  - `pnpm vitest run packages/front/test/adapter-effect.test.ts mono.test.ts origin.test.ts effects-trust.test.ts front-hygiene.test.ts` -> exit 0 (192 passed before the two new cases; new cases pass, mono 8, adapter-effect incl. T-CHK-05 case)
  - `pnpm vitest run packages/front/test/lower-panic.test.ts` -> exit 0, 84 passed (about 75 s at load 5-12)
  - `node scripts/gen-tsir-goldens.mjs --check` -> exit 0 (48 byte-identical); `node scripts/gen-corpus-lean.mjs --check` -> exit 0 (129)
  - census: `node scripts/tsl-census.mjs` on a clean main worktree (@ e4dd735f) vs this branch, `cmp qadi.json` -> IDENTICAL (qadi.json restored both sides; `../qadi` read only)
  - `pnpm check` (required: the diff touches `scripts/check-front-hygiene.mjs`) -> exit 0, `run-check: all steps passed`, exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential), 7508 passed / 3 known failed
  - `node scripts/check-plan.mjs` -> see the closing line of this entry
- Tree: rebased onto main `e4dd735f` (no conflicts); tree id in the commit.
- Baseline-only: yes (the 3 known failures).
- Probes (census tools in the implementer scratchpad, not committed; each `certain(() => X)` -> `(X)`, one at a time, 41 wraps: 13 in `mono.ts`, 28 in `effect.ts`):
  - Source scan (`every contained read ... is certain`): **41/41 killed**.
  - Fault injection alone (`PANIC_STATIC=0`, `PANIC_SITE` + `PANIC_SITE_ALL=1`, every read of the site one-shot and recurring, on the fixtures that reach it): **16/41 killed** (bounded default picks: 6). 25 survive injection, all pinned by the scan, each by equivalence: `mono.ts` (12): an undefined/empty read gives a null tuple or an unpaired type, so the call site binds nothing and the generic keeps TSL-E122 (the same refusal `certain` produces; a mutant differs only for the polymorphic-recursion self-call message); `effect.ts:489, 493, 533, 572` (`typeText`): only the wording of a refusal raised either way (could be BARE message-only; kept `certain`, stricter); `effect.ts:101, 343, 109, 131, 156` and `692, 771, 826, 964`: a miss reads as "not an Effect/port/data class" or yields the type-less internal error, and every such declaration is refused or its fragment is unchanged under both fault models on `effect-adapter` and `panic-packages`.
  - New test cases: mutation of `effectNameOfSymbol`'s canonical-symbol step is covered by the scan and by the adapter-effect alias case (renamed re-export maps to the Effect lib type); the mono case pins one instance per type.
- Regenerated artifacts: unchanged (goldens, corpus; no digest regenerated).
- Flakes: none.
- Evidence: none under `.reports/`.
- Deviations:
  1. `mono.ts` drops the unused `getResolvedSignature(node)` read (outputs identical per goldens and census). A panic there used to skip the call site; it cannot happen now.
  2. On a native panic, mono now refuses the call site (or the whole plan for the collection phase) where `typeArgumentsOf`/`unionConstituents`/`propertiesOf` used to degrade to "no arguments"/"not a union"/`[]`: stricter, never more accepting.
  3. `declarationPaths(symbol)[0]` replaces `declarations?.[0]?.path`: differs only for a symbol with no declaration but a value declaration, which TS does not produce.
  4. `touches` amended (above); acceptance regex typo `rg -nE` noted.
- Open (needs filing on main, by the filer):
  1. **Latent defect in `mono.ts` `defaultOfType`**: it reads `typeParameter.default`, but the TypeScript 7 AST names the property `defaultType`, so a generic whose type parameter has a default (`function f<T = string>(v?: T)`, called as `f()`) always refuses TSL-E122 ("no monomorphic call site resolved"). Fixing it changes accepted programs (not byte-identical), so it is a separate task with its own goldens/census delta. Pinned in `UNREACHED` of `lower-panic.test.ts` (`mono.ts` `defaultType` read) with this reason; the entry must be removed by the fix.
  2. The same file keeps `LowerContext.checker` (T-CHK-07 as planned).
- Next: T-CHK-07 removes `lower/context.ts`'s checker and the bridge. T-FLOW-08/BLT-03 edit `adapters/effect.ts` against the adapter-only reads; new reads there must be `certain` and reached by a sweep fixture or the scan test fails.

### 2026-10-05T06:10Z · reviewer-chk05 · review → done
- Verdict: **approved**. Reviewer is not the implementer.
- Diff vs Deliverables / Out of scope / Pitfalls: matches. Own grep (the task's two regexes plus `as any`, `as unknown as`, `flags`, `getTypeChecker`, `valueDeclaration`, `.declarations`, `getSymbol`, `getAliased`, `getTypeArguments`, `getPropertiesOfType`, `isUnionType`, `getTypes(`): no raw read left in `mono.ts` or `adapters/effect.ts`; the only `as unknown as {…}` casts left name syntax-node members (`typeParameters`, `expression`, `arguments`, `modifiers`, `text`). `rg -ln "checker\.[A-Za-z]+\(|rawChecker\("` -> `lower/context.ts`, `tsapi.ts` only. Both files import only `certain`, `SyntaxKind` and types from `tsapi.ts`.
- Keying: `typeId`/`symbolId` are the native `type.id`/`symbol.id` (`tsapi.ts` `typeId: (type) => type.id`), unique per checker, so keying cannot merge two types; a split of one type needs two ids for one type, which the checker does not mint (the same/sameFromA/sameFromB case, goldens and census show one instance). Mutant "key mono by handle again" survives (equivalent: the native API returns one handle per type/symbol), so the new mono case does not discriminate id from handle keying; it pins the single instance. Noted, not a blocker (the pitfall is met by construction).
- Rulings: (1) "stricter on panic": accepted. `certain` inside the per-call `try` skips the call site, which the lowering then refuses (`expr.ts` TSL-E122 for a `genericDeclIds` callee); a `collectGenerics` panic empties the plan, as the raw `getSymbolAtLocation` throw did before. Never accepts more. (2) dropped `getResolvedSignature` read: accepted (result unused; goldens and census byte-identical; a read that is not made cannot panic). (3) `declarationPaths[0]`: accepted.
- Defect claim (`defaultOfType` reads `typeParameter.default`): **verified**. `typescript@7.0.2` `ast.generated.d.ts` `TypeParameterDeclaration` has `defaultType`, not `default`. Severity: **over-refusal only, not unsound**. `defaultOfType` returns null, `resolveTuple` returns null, the call site gets no `instanceByCall` entry, and `expr.ts` refuses the call (TSL-E122) because the callee is in `genericDeclIds`; a generic with no other resolved site is refused whole (`module.ts` "no monomorphic call site"). No path produces a wrong instance. Side effect worth recording for the fix task: while `defaultOfType` is dead, a binding that a mutant read would leave unconstrained falls to this null and refuses, which is why 12 mono `certain` wraps survive fault injection; once defaults work, those wraps become load-bearing and the sweep needs a defaults fixture (the fix task must remove the UNREACHED entry and add fault-injection coverage).
- Acceptance re-run (real exit codes), on the branch before the rebase and again after it where noted:
  - `node scripts/check-front-hygiene.mjs` -> 0; `pnpm typecheck:packages` -> 0; `node scripts/check-plan.mjs` -> 0 (400 tasks valid, 2 stale-tracker warnings by design on a branch)
  - `pnpm vitest run` adapter-effect, mono, origin, effects-trust, front-hygiene -> 0 (194 passed); `lower-panic.test.ts` -> 0 (84 passed); `pnpm vitest run packages/front` -> 0 (57 files, 4086 passed)
  - `gen-tsir-goldens.mjs --check` -> 0 (48), `gen-corpus-lean.mjs --check` -> 0 (129), both again after the rebase
  - census: clean worktree @ e4dd735f vs branch, `cmp .reports/tsl/census/qadi.json` -> IDENTICAL (both differ from the committed file in the same way; restored; `../qadi` read only)
- Mutations (all against the swept test files): scan census, `certain(() => X)` -> `(X)` on a seeded random 20 of the 41 (6 mono, 14 effect): **20 run, 20 killed, 0 survivors** (`PANIC_FIXTURES=none` scan case). Own 9 (mono + new/adapter tests): M1 mono maps keyed by handle again: survives (equivalent, above); M2 `serviceTable` cache global instead of per adapter: killed (5 failed); M3a mono `seen` id forced to 0: killed (2); M3b `factsOf` id forced to 0: killed (33); M4a `mapRequirements` takes last port instead of first: survives (equivalent: all ports of an identity share a key, else refused earlier); M4b const-form tag identity read from the shape type: **survives**; M5 `effectNameAt` follows the written symbol, not the canonical one: killed (the new alias case, 1); M6 mono drops the alias step: killed (2); M7 class fact -> interface fact: killed (17). M4b is a real gap, with an input: `Context.Service<Id, Shape>("k")` (const form with a distinct shape type) gives identity `Id` / shape `Shape`; the mutant gives `Shape` / `Shape`, which changes which `Effect<_, _, Id>` requirement is recognised. No fixture or test in the suite has a two-type-argument const-form port.
- Injection-survivor probes (a throwaway fixture of cross-file renamed ports, `import { map, succeed } from "effect/Effect"` named imports, `Effect.all`; added to the sweep temporarily, unwrap one site, `PANIC_STATIC=0 PANIC_SITE=<line> PANIC_SITE_ALL=1`, removed afterwards): 8 sites tried (`effect.ts` 101, 109, 131, 156, 343, 692, 826, 964); **`effect.ts:101` (`effectNameAt`'s `canonicalSymbol`) is NOT equivalent**: with a directly named Effect import the mutant turns a `libCall` of `pkg:effect/Effect#succeed` into an `extCall` `x:effect/Effect#succeed`, and drops another fragment, so the implementer's per-site argument for 101 is wrong. The shipped code is right (the site is `certain`, pinned by the scan, 20/20 above); the sweep fixtures just never reach a named import of an Effect function. The other 7 held on my input.
- Full gate: `pnpm check` on the rebased tree (below).
- Gaps for the filer (not filed here): (1) `defaultOfType` reads `default`, must read `defaultType` (own task, goldens/census delta, remove the UNREACHED entry, add a defaults fixture to the sweep); (2) sweep and adapter fixtures lack a named import of an Effect function (`import { succeed } from "effect/Effect"`) and a two-type-argument const-form port (M4b), so mutations `effect.ts:101` and M4b survive the injection and the suite; (3) the new mono case cannot tell id keying from handle keying (equivalent while the API hands out one handle per type; keep as a pin).
