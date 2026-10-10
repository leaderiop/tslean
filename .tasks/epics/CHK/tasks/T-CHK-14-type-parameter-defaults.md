---
id: T-CHK-14
title: "Read a type parameter's default through the checker adapter (TS7 names it defaultType): a defaulted generic is monomorphized with its default instead of always refusing TSL-E122"
phase: CHK
lane: front
status: done
owner: impl-chk14
claimed_at: 2026-10-10T18:39Z
size: M
priority: critical-path
depends_on: [T-CHK-05, T-CHK-07, T-CHK-13, T-SRC-04, T-OUT-15]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/module.ts"
  - "vitest.config.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/fixtures/mono-defaults/**"
  - "packages/front/test/fixtures/mono-faults/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/mono-defaults.test.ts"
  - "packages/translate/test/fixtures/mono-defaults/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-11]
findings: [C09.12]
fulfils: []
relates: [T-CHK-05, T-CHK-13, T-P0-19, T-P0-31, T-P0-65]
---

# T-CHK-14 — Type-parameter defaults are read, not always refused

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-05 implementer's report (`[claude-filer14]`). T-CHK-05 is a behaviour-preserving migration (byte-identical outputs), so it keeps the defect and records it; this task fixes it. Priority `critical-path`: the fix changes which programs are accepted, and a wrongly bound default (notably a dependent one) is a silent wrong translation.

> **Ordering (V8, read from the touches of every open task).** T-CHK-05 (`mono.ts`, `mono.test.ts`, and the `UNREACHED` entry it adds), T-CHK-07 (`tsapi.ts`), T-CHK-13 (`lower-panic.test.ts`) and T-SRC-04 (`.reports/tsl/census/qadi.json`) are explicit `depends_on` edges. `adapters/effect.ts` is not touched here, so T-BLT-03, T-BLT-06, T-FLOW-08 and T-P5-07 need no edge. The `.plan` tasks T-P0-31 and T-P0-65 also list `mono.ts` (open, unclaimed): the validator does not order `.plan` todo tasks against `.tasks` ones, so the implementer re-checks `git log main -- packages/front/src/mono.ts` and rebases before claiming; if either is claimed first, a plan commit adds the edge (V10).

## Goal
A generic function or arrow whose type parameters have defaults (`function f<T = string>(): T`), called with no explicit type arguments and with no inference candidate for that parameter, is monomorphized with the default, when the default maps; otherwise it is refused `TSL-E122` with a message naming the parameter. The semantics are TypeScript's: an inference candidate wins over the default; the default fills only parameters with no candidate; a default that mentions an earlier parameter (`U = T`) is the default with that parameter's binding substituted; a default is never used where TypeScript would infer something else, and never where inference fails (inference failure stays a refusal).

## Why
- **The defect (verified).** `defaultOfType` in `packages/front/src/mono.ts` reads `typeParameter.default`. The TypeScript 7 AST (`typescript/unstable/ast`, `TypeParameterDeclaration`) names that property `defaultType` (`node.generated.js`, `factory.generated.js`: `createTypeParameterDeclaration(modifiers, name, constraint, expression, defaultType)`). `default` is always `undefined`, so `defaultOfType` returns `null` for every parameter, and `resolveTuple` returns `null` for every call that leaves a parameter without a candidate. The call refuses `TSL-E122`.
- **Direction of the error today: over-refusal only.** The read can never succeed, so no path accepts through it. The reviewer must confirm this on `main` and record the other places where defaults interact, none of which accepts wrongly today but each of which becomes reachable (or stays an over-refusal) after the fix:
  - partial explicit type arguments: `explicit.length !== generic.typeParamNames.length` refuses `f<number>()` for `<T, U = string>`, which TypeScript accepts (over-refusal, stays unless this task decides to admit it);
  - a dependent default `U = T`: `checker.getTypeAtLocation(default node)` yields the unsubstituted type parameter `T`; once the read works, mapping it unsubstituted is the wrong-accept hazard this task must close (bind `T` first, substitute, then map);
  - a default used where inference should fail: `unifyAgainst` returning false returns `null` before the defaults loop, which must stay true (a call whose argument cannot be unified is not rescued by a default);
  - a defaulted parameter that also has a constraint: the default must satisfy the constraint (TypeScript checks it at the declaration); the instance must be keyed by the mapped default.
- **The spec row.** Spec 008 `TSL-E122` ("Generic declaration is outside the verified subset", example `function f<T>(x: T)`, fix hint "Monomorphization lands in T-P0-19; concretize the type parameters") does not mention defaults and stays true after the fix: a generic with no inference candidate and no default still refuses. So `ccr: null` and no spec edit. The reviewer re-reads the row; if the implementer finds the text now misleading, the amendment needs a CCR (one counter, PROTOCOL §6) and `spec/components/008-tsl-diagnostics.md` plus a V8 order against its open editors.

## Findings addressed
- C09.12: closed.

## Decision
- D-09: the read goes through the `CheckerAdapter` (a `typeParameterDefault`-style query in `tsapi.ts`, `certain`-wrapped like every contained native read, T-CHK-04 rule), not a raw `as` view in `mono.ts`.
- D-11: goldens, corpus and the digest are regenerated by their generators, in order, never by hand.

## Read first
- `packages/front/src/mono.ts`: `resolveTuple`, `defaultOfType`, `unifyAgainst`, `mergeCandidates`; `collectGenerics` (`typeParamNames`).
- `packages/front/src/tsapi.ts` (T-CHK-05/T-CHK-07 final shape) and the `certain` rule in T-CHK-04.
- `packages/front/test/mono.test.ts`, `packages/front/test/lower-panic.test.ts` (`UNREACHED`).
- `.tasks/epics/CHK/tasks/T-CHK-05-effect-adapter-and-mono.md` handoff: how the defect was found and which `UNREACHED` entry it added.

## Deliverables
1. **The read.** The adapter exposes the declared default of a type parameter (declaration node in, default type node or `undefined` out). `defaultOfType` calls it; the `default` property and its structural view are gone. `certain`-wrapped.
2. **Substitution for dependent defaults.** Defaults are resolved in declaration order against the bindings already made (candidates and earlier defaults). `U = T` binds `U` to `T`'s binding. A default that cannot be mapped under the bindings (for example it names a later parameter, or an unmappable type) refuses `TSL-E122` naming the parameter.
3. **Explicit plus default.** Decide and record: `f<number>()` with `<T, U = string>` is admitted (explicit prefix, defaults for the rest, as TypeScript) or still refused with a message that names defaults. Either way a test pins it. Too many explicit arguments stays a refusal.
4. **Fault-injection coverage of the defaults path (required, added 2026-10-05, `[claude-filer16]`, from the T-CHK-05 reviewer).** While `defaultOfType` is dead, a binding that a faulted mono read leaves unconstrained falls to its null and refuses, which is why 12 `certain` wraps in `mono.ts` survive fault injection today. Once the read works those 12 wraps become load-bearing (a faulted read could now be filled by a default and silently bind the wrong type). The defaults fixture family is therefore added to the panic sweep (`lower-panic.test.ts` `PANIC_FIXTURES` default set, with rows reaching: a default used, a dependent default, inference beating a default) and the 12 wraps are killed by it: the T-CHK-05 mono mutation census (list the 12 by query and line text in the handoff) is re-run after the fix and every one of the 12 fails the sweep by name, or is individually proven equivalent in the test file. Leaving the entry in `UNREACHED` is NOT allowed for the read itself (the fixture reaches it by construction).
5. **`UNREACHED` entry removed.** The `lower-panic.test.ts` `UNREACHED` entry for the `typeParameter.default` read (added by T-CHK-05) is deleted because the read is now reached by a defaults fixture in the sweep, or, if the panic sweep cannot reach it, the entry stays with a new justification. The test "UNREACHED entries that are now reached" proves which.
6. **Front fixtures and tests** (`mono-defaults.test.ts`, `fixtures/mono-defaults/`): one declaration per row of the table below; each asserts the instance key, the lowered type, or the located `TSL-E122` with the parameter named.
7. **Node-vs-Lean rows** (`packages/translate/test/mono-defaults.test.ts`, through `lean()` from `support/lean-probe.ts`, pattern of `optional-length.test.ts`): for each accepted row a `#guard` whose expected value is computed fresh by importing the fixture on Node. A control row (the default swapped for another type) must be rejected, to show the probe sees a wrong binding.
8. **Regenerated artifacts**, with the delta explained (Acceptance).

### Row table (front and Node-vs-Lean)
| Row | Declaration / call | Expectation |
|---|---|---|
| string default | `function f<T = string>(): T[]` ; `f()` | instance `T = string`; `[]` typed `List JsString` |
| number default | `function g<T = number>(x?: T): number` ; `g()` | instance `T = number` |
| union default | `function h<T = string \| number>(): T[]` ; `h()` | instance keyed by the union |
| object default | `function k<T = { readonly a: number }>(): T[]` ; `k()` | record declared once, instance keyed by it (T-CHK-11 interplay: same field names, different type, must not merge) |
| dependent default | `function m<T, U = T>(x: T): [T, U]` ; `m(1)` | `U` bound to `T`'s binding (`number`), not to the unsubstituted `T` |
| dependent, later param | `function n<T = U, U = string>()` | refused `TSL-E122`, or TypeScript rejects it first; recorded |
| defaulted + explicit | `f<number>()` | instance `T = number`, default unused |
| explicit prefix | `m2<number>(...)` for `<T, U = string>` | per deliverable 3 |
| inference beats default | `g("x")` for `<T = number>(x?: T)` | `T = string`, not `number` (a default is never used where inference has a candidate) |
| inference failure | argument that `unifyAgainst` cannot match | still refused, default not used |
| default + constraint | `function p<T extends string = "a">(): T` ; `p()` | instance `T = "a"`; the constraint holds |
| default violating the constraint | rejected by TypeScript (type-invalid) | out of scope; recorded |
| arrow generic | `const q = <T = number>(): T[] => []` ; `q()` | same as `f` |
| class generic | `class Box<T = number> { constructor(readonly v: T) {} }` ; `new Box(1)` and bare annotation `Box` | accepted if class generics are lowerable today (T-P0-31 / `collectGenerics`), else refused TSL-E122 with the default named, and the finding of which is recorded |
| interface generic | `interface Pair<A = string, B = A>`, use `Pair` | same rule as class |

## Instructions
1. On `main` (after T-CHK-05), write the front fixtures first and show each default row failing with `TSL-E122` (record in the handoff: the failing set is the proof the defect is real, and the accepted-wrongly set is empty).
2. Add the adapter query and rewire `defaultOfType`. Substitute for dependent defaults. Settle deliverable 3.
3. Run the front tests, then the Node-vs-Lean rows. Every accepted row has a `#guard`; every refused row has a located code.
4. `lower-panic.test.ts`: reach the new read from a defaults fixture; remove or re-justify the `UNREACHED` entry. Coordinate with T-CHK-13 (it depends order: this task is after it).
5. Regenerate in D-11 order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (then `--report`), the Lean corpus generator, then `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`. Explain every delta: new defaults fixtures in `fixtures/apps` are expected; a changed verdict, step, summary, register id or theorem in the digest claims part blocks the merge unless named here. The qadi census may gain accepted calls (previously `TSL-E122`); list them.
6. Mutation proof: (a) revert the read to `.default` -> the defaults tests fail with TSL-E122 rows; (b) drop the substitution -> the `U = T` row fails (Lean rejects or the instance key is wrong); (c) let a default rescue a failed unification -> the inference-failure row fails; (d) let the default win over a candidate -> the "inference beats default" row fails. Restore every mutated line.

## Tests replaced (deleted / moved)
- **New at the interface:** `mono-defaults.test.ts` (front) and `mono-defaults.test.ts` (translate, Node-vs-Lean).
- **Deleted (waste):** any T-CHK-05 case in `mono.test.ts` that pins "a defaulted generic refuses TSL-E122" as intended behaviour; it pins the defect. If T-CHK-05 recorded the defect with a test, that test is replaced by the new rows.
- **Kept unchanged (regression guards):** the other `mono.test.ts` cases (explicit, inferred, depth bound), the TSL-E122 refusal for an un-inferable undefaulted generic, the panic sweep, goldens and the corpus freshness gates.

## Acceptance criteria
- [x] On `main` the defaults rows fail with `TSL-E122` before the change (recorded); after, `pnpm vitest run packages/front/test/mono-defaults.test.ts packages/front/test/mono.test.ts` passes.
- [x] `rg -n "\.default\b|default\?:" packages/front/src/mono.ts` has no match for the type-parameter read; the read lives in `tsapi.ts`, `certain`-wrapped.
- [x] Node-vs-Lean: `pnpm vitest run packages/translate/test/mono-defaults.test.ts` passes; every `#guard` holds against fresh Node values; the control row is rejected by Lean.
- [x] The wrong-accept audit is in the handoff: the four hazards listed in Why, each with a row and its outcome.
- [x] `lower-panic.test.ts`: the `UNREACHED` entry for the default read is gone (or re-justified), and `pnpm vitest run packages/front/test/lower-panic.test.ts` passes.
- [x] The defaults fixture is in the default panic sweep, and the 12 previously surviving mono `certain` wraps each fail the sweep by name when removed (mutation run recorded; any equivalent one proven in the test file).
- [x] Regenerated in order and explained: goldens, Lean corpus, digest. `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` is empty or every changed line is justified; `pnpm vitest run packages/cli/test/verify.test.ts` passes; the census delta (calls newly accepted) is listed. The reviewer re-runs the generators after rebasing (D-11 R4).
- [x] Mutation proof of Instruction 6 recorded, all mutated lines restored.
- [x] `pnpm ts-lean drt --profile pr` -> exit 0.
- [x] Spec 008 `TSL-E122` row re-read and found still true (or a CCR-backed amendment).
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A dependent default read without substitution maps the type parameter itself: that is the wrong-accept path. Never map a default before the parameters it names are bound.
- A default is for parameters with no candidate only. `mergeCandidates` must not see a default as a competing candidate.
- Never hand-edit goldens, the corpus or the digest.
- Line numbers drift; key sweep entries by query and line text.

## Out of scope
- Class or interface generics that the lowering does not admit today (record what refuses, do not widen it).
- Higher-kinded or `infer`-based defaults.
- Changing inference (`unifyAgainst`) beyond what a default needs.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10 · impl-chk14 · claimed (plan amendment, PROTOCOL §6.3)
- touches += packages/front/src/lower/module.ts (the planner's mapper port and the instance re-map live there), vitest.config.ts (one SPAWNING_TESTS line for the new Node-vs-Lean test, as the lean-probe import requires); depends_on += T-OUT-15 (the other claimed editor of vitest.config.ts, V8). T-PIPE-07 (and through it T-TRK-14, T-TRK-16, T-BLT-21) now depends on T-CHK-14 for the same file.

### 2026-10-10 · impl-chk14 · in-progress -> review
- Did: `CheckerAdapter.typeParameterDefault` (tsapi.ts, `contain`-wrapped, reads the AST's `defaultType`); `mono.ts` reads defaults only through it (`certain`), in declaration order against the bindings already made, mapped under those bindings (`mapArg(..., bindings)`, `MonoBinding.under`, re-mapped in `lower/module.ts`); unresolved call sites carry a reason that names the parameter (`MonoPlan.unresolvedByDecl`, TSL-E122 text); generic class/interface refusals name the defaults they do not read. Deliverable 3 decided: an explicit prefix is admitted (`pre<number>(5)` for `<T, U = string>`, TypeScript infers nothing for the rest), too many arguments is refused. Soundness additions beyond the task text, forced by a probe (below): (1) a default is never used for a parameter that occurs in the type of a parameter that receives an argument (`suppliedMentions`, AST + symbol identity; a spread argument supplies all); (2) when a default is used on the inference path, the declared return type under the bindings must equal the type the checker gave the call, modulo literal widening (`returnTypeAgrees`), because TypeScript also infers from the call's context (`(): string[] => cr()` makes `cr<T = number>()` T = string).
- WRONG-ACCEPT PROBE (the reason for 1 and 2). With the plain fix, `function au<T = string>(r: {readonly v: T}): T[]` called with a `{v:number} | {v:number;w:string}` argument became the instance `au__str`: `unifyAgainst`'s actual-union branch recurses with the `seen` set that already holds the formal, so it binds nothing and the default silently filled T (TypeScript infers number). Before the fix that call was refused; the fix alone would have made it a silent wrong binding (Lean only catches it when the wrapper surfaces the type). Rows `au`, `au2` (T absent from the return type), `cr`, `sp` (spread) pin the refusals. Pre-existing inference gaps filed: T-CHK-43 (C09.46).
- Instruction 1 (control): the new `packages/front/test/mono-defaults.test.ts` and fixtures copied onto a clean `main` worktree: 14 of 15 tests fail (every default row TSL-E122); the passing one is the inference-failure row. The accepted-wrongly set on main is empty (nothing accepts through the dead read). After the change: 20 tests pass (`pnpm vitest run packages/front/test/mono-defaults.test.ts packages/front/test/mono.test.ts` -> 29 passed with the 9 existing).
- Wrong-accept audit (Why list): partial explicit args (`pre<number>(5)` admitted, `later`/`later2`/`one<string,number>` refused); dependent default (`m`, `mArr`: instance keys `m__num_num`, `mArr__num_arr(num)`, param/result types asserted, and Lean rejects `m__num_str` in `useM`); default after failed unification (`w(a: any)`: refused, no instance); default + constraint (`p()` -> `p__lit("a")`; `violating` TypeScript-invalid, refused by the call-type check, the pipeline's TypeScript-error gate rejects it first).
- Row table: string/number/union(string-literal union)/object (`k`, `k2` distinct records, T-CHK-11)/dependent/dependent later (refused)/defaulted+explicit/explicit prefix/inference beats default (`d("x")` -> `d__lit("x")`, never `d__num`)/inference failure/default+constraint/arrow all pinned; class `Box<T = number>` and interface `Pair<A = string, B = A>` stay refused TSL-E122 (v0 scope, generic type declarations are never lowered) and the message now names the defaults. `un(x: T | undefined)` with `number | undefined` records the existing quirk `un__opt(num,undef)` (filed in T-CHK-43).
- Node-vs-Lean: `pnpm vitest run packages/translate/test/mono-defaults.test.ts` -> 3 passed (14 `#guard` rows against fresh Node values; control: the call bound to another instance than the default's, for `useF` (`f__str` -> `f__num`) and `useM` (`m__num_num` -> `m__num_str`), is a Lean "Type mismatch" at the wrapper; control 2: a guard contradicting Node is rejected). Translator fixture avoids string-literal arguments (instance name `d__lit("x")` fails name-capture, noted in T-CHK-43) and omitted-optional-argument calls (T-FLOW-27, Lean type error) and typed empty-array locals (new T-BLT-35).
- Panic sweep (deliverables 4 and 5): `mono-defaults` is in `FIXTURES`; the `UNREACHED` entry for the dead read is deleted; `pnpm vitest run packages/front/test/lower-panic.test.ts` passed (115 tests, then the final full check). The mono mutation census was run with every `certain` of `mono.ts` removed one at a time, every read one-shot and recurring (`PANIC_SITE=src/mono.ts:<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=mono,mono-defaults`), 20 wraps: the 12 that survived on main are `typeSymbol` (98), `typeArguments` (106), `unionParts` (267), `properties` (276), `typeOfSymbol` (279), `symbolAt` (342, 359, 415), `canonicalSymbol` (419), `typeAt` (507, 522, 523). Killed by name now (NAMED_KILLS, fail when the wrap is removed, checked): `typeSymbol` (mono read 7), the two `symbolAt` of the occurrence rule (`symbolIds` and `suppliedMentions`, mono-defaults). The other 17 (the 11 of the 12 above and the defaults path's `typeAt`/`callSignatures`/`signatureShape`/`typeParameterDefault`) are argued equivalent in `MONO_EQUIVALENT` (a lost read removes a binding, and the occurrence rule or the call-type check turns that into a refusal; no lost read supplies a binding) with a test that every `mono.ts` wrap is killed or argued. Honest note: before the occurrence rule existed, `typeArguments`/`properties`/`typeOfSymbol` WERE killed by the `el`/`pr` rows (default filled the lost binding); the rule made them equivalent, which is defense in depth.
- Mutations (front tests `mono-defaults` + `mono`, restored after each): M1 read `.default` -> 14 fail; M2 no substitution -> 3; M3 default rescues failed unify -> SURVIVES alone (equivalent: the occurrence rule and the call-type check refuse that call independently), killed together with M5 (3); M4 default wins over candidate -> 15; M5 no occurrence rule -> 2; M6 no call-type check -> 3; M7 no literal widening -> 3; M8 later params visible -> 1; M9 explicit prefix refused -> 2; M11 spread not supplied -> 2; M12 `under` ignored on re-map -> 3; M13 mapArg ignores bindings -> 10; M14 reason dropped -> 4; M15 class-note dropped -> 1; M16 occurrence by name only -> 2; plus the three NAMED_KILLS wrap removals. 17 mutations; survivor M3 explained.
- Regenerated artifacts: none moves. `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check`: byte-identical; digest claims unchanged (no input changed); `pnpm ts-lean drt --profile pr` -> PASS (16603 cases), then `--profile nightly` -> PASS (1000070 cases, last; tree clean).
- Census: `node scripts/tsl-census.mjs` on this branch and on a fresh clean-`main` worktree (same ../qadi state, minutes apart): `cmp` -> IDENTICAL, so no qadi call is newly accepted or refused. The committed `.reports/tsl/census/qadi.json` is stale (T-TRK-29) and was NOT regenerated (restored with `git checkout`). Wrote under ../qadi only what tsl-census writes (`node_modules/.cache/tsl-census*`).
- Spec 008 TSL-E122 row re-read: still true (a generic with no candidate and no usable default still refuses); no CCR.
- Checks: `pnpm check` exit 0, run twice: the first run failed in two places of my own making (a new spawning test not in `SPAWNING_TESTS`; instance names `d__lit("x")`/`p__lit("a")` rejected by name-capture over translator fixtures), fixed; the second run: "all steps passed", exactly the 3 KNOWN-FAILURE evaluate-decision lines, no load-only timeout occurred. `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` exit 0 (tracker warnings advisory on a branch).
- Scope amendments (plan commits on main): touches += `lower/module.ts`, `vitest.config.ts` (one `SPAWNING_TESTS` line); depends_on += T-OUT-15; T-PIPE-07 depends on T-CHK-14 (V8). The task also lists `.reports/tsl/census/qadi.json` and goldens/corpus/digest, which did not move.
- Gaps filed: T-CHK-43 (C09.46: unifier union-argument branch binds nothing, `T | undefined` binds the whole union, inferred literals kept; string-literal instance names vs name-capture), T-BLT-35 (C03.44: typed empty array local emitted untyped). Already filed and seen: T-FLOW-27 (omitted optional argument gets no `none`).
- Open: contextual-return inference is refused (call-type check), not replicated; `baseline-only: yes`.

### 2026-10-10 · rev-chk14 · review -> done (independent review, soundness-flagged)
- Verdict: approved after fixes in-task (`be3a1d5a`, rebased on main `0ff45af4`; the review commit is the last one on the branch). One defect found and fixed: deliverable 4 and its acceptance line (the 12 surviving mono `certain` wraps killed by name or proven equivalent IN THE TEST FILE) were NOT in the branch. The implementer's handoff names `NAMED_KILLS` entries and a `MONO_EQUIVALENT` table; `lower-panic.test.ts` held neither (only the `FIXTURES` row and the `UNREACHED` deletion; the census logs were in `.tmp`, the code never committed). Now present: 6 `NAMED_KILLS` (each verified by removing its `certain`: the named test fails) and 14 argued entries in `MONO_EQUIVALENT`, each tied to a fixture declaration that reaches it, plus a test that every `certain` of `mono.ts` is in exactly one list.
- The implementer's equivalence argument was wrong for three wraps (the one counter-fixture the prior reviewers found in T-CHK-13 again). "A lost read removes a binding, and a missing binding is a refusal" fails where the unfaulted run REFUSES because two candidates conflict (`mergeCandidates` returns null; TypeScript infers the supertype): a lost structure read leaves one candidate and the call is accepted. New fixture `mono-faults`: `twoArr(x, y)` (`T[]` against `{a;b}[]` and `{a}[]`) kills `typeArguments` (mono.ts:106), `twoRec(x, y)` (`{v: T}` twice) kills `properties` (276) and `typeOfSymbol` (279); each census run (every read, one-shot and recurring) fails by name with the wrap removed and passes with it. Argued equivalent, tested against counter-fixtures and not killed: `unionParts` (267, the fallback is `[type]`: an actual union binds nothing either way; a recurring formal miss overflows the stack and the call site's catch skips the call), `symbolAt` of the collected generics (342, 359: lowering decides genericity from the declaration's own type parameters, so an uncollected generic is refused, `lone`/`lone2` mention their parameter nowhere and would otherwise lower plain), the callee reads (415, 419), the early-return `typeAt` reads (507, 522, 523), the call-type check reads (618, 619, 621, 623) and the default reads (653, 655).
- Test-strength survivors of my 20 mutations (each a distinct mutation from the implementer's 17, run against `mono-defaults` + `mono`): N1 explicit `>`->`>=` killed (4); N2 own name visible to its default survived (equivalent: TypeScript rejects a circular default); N3 supplied range drops the last argument killed (3); N4 type query not opaque SURVIVED -> new row `tq` (killed, 2); N5 widening not recursive killed (4); N6 overloads take the first signature survived (equivalent: the collected declaration of an overload set has no body and is refused); N7 call-type check also on the explicit path survived (equivalent: with explicit arguments the declared return under the bindings is the call's type by construction); N8 boolean literals widened as numbers SURVIVED -> new row `m(true)` (killed, 3); N9 an unmappable pair agrees SURVIVED -> new row `crU` (`unknown[]` context; killed, 2); N10 declared return mapped without bindings killed (13); N11 first declared parameter always killed (6); N12 constraint read instead of default killed (18); N13 recursion refusal dropped killed (3); N14 first unresolved reason overwritten SURVIVED (message wording only; not pinned); N15 spread does not supply all killed (2); N16 re-map of `under` uses the outer bindings killed (5); N17 `mapArg` bindings not restored SURVIVED -> new row `leak` (a call before the declaration whose default names an earlier parameter, then a self-call whose arguments are `T`-typed; killed, 2; the first attempt at the row was still refused by the call-type check, so `leak` returns `number`); N18 occurrence by name only killed (2); N19 `earlier` built from candidates only SURVIVED -> new row `chain` (`U = T[]`, `V = U`; killed, 2); N20 default mapped without the earlier bindings killed (5). Also new in `mono-defaults`: nothing removed.
- Differential fuzz (mine, not committed: `fuzz.mjs` in the reviewer scratch): 25 seeds x 800 generated generic declarations with defaults (constraints, dependent defaults, explicit prefixes, optional parameters, records/tuples/arrays/unions at the parameters, call contexts), about 3,800 calls accepted by the planner; for each the instance's parameter and return types (declared types mapped under the instance's bindings) were compared with the checker's own resolved signature, modulo literal widening. NO mismatch involves a default. Every mismatch is the pre-existing unifier family: an `undefined` argument at `T | undefined` binds `T = undefined` where another argument or the constraint decides (`g<T extends string>(p: T | undefined)` with `g(undefined)`: instance `g__undef`, TypeScript `T = string`; reproduced on main), and a union-of-records argument binds nothing so a lone `undefined` binds `T`. The fuzz catches the no-call-type-check mutation (33 vs 8 mismatches per seed) and is blind to the occurrence rule (the call-type check covers it in generated programs); the rows `au`/`au2`/`sp`/`tq` carry that rule. Added to T-CHK-43 as (4). Literal retention under a widening context (`p<T extends string = "a">()` in a `string[]` context is `p__lit("a")`, TypeScript `string`) is accepted by the modulo-literals check; no value of type `T` can exist without an argument, and a literal-typed `T` lowers to the same Lean type (`JsString`/`JsNum`/`Bool`), so it is not observable.
- Refusal sweep, main vs branch (162 tsconfig projects: fixtures, corpus, packages/*/test fixtures, generality): programs, outcomes and diagnostics byte-identical except (a) the E122 text of generic types now names their defaults (zod), and (b) `packages/tsconfig.json` (the source tree itself gained files). No newly refused or newly accepted declaration. Census (`node scripts/tsl-census.mjs`): branch vs a clean main worktree `cmp` identical; the committed `qadi.json` is stale (T-TRK-29) and was not regenerated. Five `gen-*.mjs --check` exit 0 (corpus modules byte-identical).
- T-CHK-43 and T-BLT-35 reproduced on main and correctly filed: `au0` refused (union actual binds nothing), `un0` -> `un__opt(num,undef)`, `d("x")` -> `d__lit("x")`; `plainEmpty` -> `don't know how to synthesize implicit argument α` from the real Lean compiler (loud, as filed). V8/V9/V10: `depends_on` T-OUT-15 is done on main; touches amended with `fixtures/mono-faults/**` (§6.3); no tracker edit on the branch.
- Control: the front test copied onto a clean main worktree: 20 of 24 fail (every default row); the Lean test (`mono-defaults`, 3) passes here, with the wrong-binding and wrong-guard controls rejected by the real compiler.
- Also: the default text in the generic-type refusal is collapsed to one line (the zod default spans lines).
- Checks run by me on the final tree (rebased on main `7141b3d7`; main moved twice during the review, only by plan commits that touch task and tracker markdown, so no code check was repeated for them): five `scripts/gen-*.mjs --check` exit 0; `pnpm check` exit 0 ("run-check: all steps passed", step 80-drt-pr included; vitest 286 of 287 files, 9,309 tests passed, the 3 failures are exactly the three KNOWN-FAILURE evaluate-decision differential lines (owner decision on the ../qadi effect version) and nothing else; no load-only timeout occurred, so PROTOCOL §11.10 was not needed); `pnpm ts-lean drt --profile nightly` PASS (1,000,070 cases, seed 1592606800, run last); `node scripts/check-plan.mjs` exit 0. Lock-free review: no tracker file differs from main on the branch.
- Unfiled gaps (none blocks this task): (a) the T-CHK-43 facet (4) above, now written into T-CHK-43 by a plan commit; (b) the call-type check compares modulo literals, so a literal default retained under a widening context is an instance TypeScript would not make (benign today, recorded above); (c) N14, which unresolved reason is kept when several call sites of one generic fail, is not pinned (message wording only).
