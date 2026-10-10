---
id: T-CHK-14
title: "Read a type parameter's default through the checker adapter (TS7 names it defaultType): a defaulted generic is monomorphized with its default instead of always refusing TSL-E122"
phase: CHK
lane: front
status: in-progress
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
- [ ] On `main` the defaults rows fail with `TSL-E122` before the change (recorded); after, `pnpm vitest run packages/front/test/mono-defaults.test.ts packages/front/test/mono.test.ts` passes.
- [ ] `rg -n "\.default\b|default\?:" packages/front/src/mono.ts` has no match for the type-parameter read; the read lives in `tsapi.ts`, `certain`-wrapped.
- [ ] Node-vs-Lean: `pnpm vitest run packages/translate/test/mono-defaults.test.ts` passes; every `#guard` holds against fresh Node values; the control row is rejected by Lean.
- [ ] The wrong-accept audit is in the handoff: the four hazards listed in Why, each with a row and its outcome.
- [ ] `lower-panic.test.ts`: the `UNREACHED` entry for the default read is gone (or re-justified), and `pnpm vitest run packages/front/test/lower-panic.test.ts` passes.
- [ ] The defaults fixture is in the default panic sweep, and the 12 previously surviving mono `certain` wraps each fail the sweep by name when removed (mutation run recorded; any equivalent one proven in the test file).
- [ ] Regenerated in order and explained: goldens, Lean corpus, digest. `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` is empty or every changed line is justified; `pnpm vitest run packages/cli/test/verify.test.ts` passes; the census delta (calls newly accepted) is listed. The reviewer re-runs the generators after rebasing (D-11 R4).
- [ ] Mutation proof of Instruction 6 recorded, all mutated lines restored.
- [ ] `pnpm ts-lean drt --profile pr` -> exit 0.
- [ ] Spec 008 `TSL-E122` row re-read and found still true (or a CCR-backed amendment).
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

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
