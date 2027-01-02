# TsLean P5 — Library adapters: Effect is an adapter behind declaration origin, never part of the core

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-BEH-007 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative behavior specification |
> | Author | Effect Lean Engineering |

_Previous: [006 — P4 differential random testing](./006-p4-drt.md)_

ADR-EL-016 keeps the foundational model ecosystem-neutral: JavaScript and
TypeScript constructs are the core's vocabulary, and a library is supported
by an adapter at an explicit extension point. Effect is the first and largest
adapter; the Promise/async adapter and the JSON adapter use the same
extension points. These behaviors are the precondition for accepting
ADR-EL-016 at the P5 exit (harness CC-P3, template T-5): each names its
invariant, its enforcing gate and, where the behavior is user-visible, its
acceptance scenario. The contract is
[EL-COMP-011](../components/011-effect-adapter.md) (§1 version governance,
§2 the carrier and its failure channels, §4–§7 the admitted surface, §9 the
refusal posture, §10 the TSIR encoding and the Lean emission, §11 Promise and
`async`, §12 JSON) with the recognition matrix
[EL-COMP-001](../components/001-effect-adapter-matrix.md). The adapter is
`packages/front/src/adapters/effect.ts` with its registry area
`packages/front/src/registry/effect.ts` (front end),
`packages/translate/src/effect.ts` (translator),
`lean/TsLean/Lib/Effect.lean` (`TsLean.Lib.Effect`, the Lean model and its
lemmas), `packages/drt/src/effect.ts` (the Node runner of an Effect
computation) and `packages/drt/src/effect-gate.ts` (the DRT gate of an
Effect run).

## BEH-EL-025: The core models no library; the Effect adapter is a closed set of modules reached only at a closed list of core seams

> **Invariant:** [INV-EL-021](../invariants.md#inv-el-021-the-core-models-no-library-the-effect-adapter-is-reached-only-at-a-closed-list-of-core-seams)
> **See:** [ADR-EL-016](../decisions/016-effect-library-adapter.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The TSIR schema SHALL have no node kind specific to a library.
  A library construct SHALL be carried by a kind every library shares and
  keyed by a library model id: a library call is a `libCall` whose `model`
  names the row (`pkg:effect/Effect#map`), a generator block a `genBlock`
  whose `lib` names its owner (`pkg:effect/Effect#gen`), a library type a
  `lib` type whose `model` names it (`pkg:effect/Effect#Effect`).
REQUIREMENT: The Effect adapter SHALL live in its own modules: the front-end
  lowering `packages/front/src/adapters/effect.ts` with
  `packages/front/src/adapters/effect-types.ts` (what it says of a type or a
  declaration, with no lowering), `packages/front/src/adapters/effect-release.ts`
  (which copy of the package is installed, T-P6-804),
  `packages/front/src/adapters/effect-brand.ts` (a `Brand.nominal` that is a
  function, T-P6-827),
  `packages/front/src/adapters/effect-match.ts` (the arms of a `Match` that is a
  `switch`, T-P6-825) with `packages/front/src/adapters/effect-match-place.ts`
  (where the source writes one) and
  `packages/front/src/adapters/effect-syntax.ts`
  (what it reads of a syntax node), the registry area
  `packages/front/src/registry/effect.ts` (`EFFECT_ROWS`: the one table of
  the admitted rows), the translator `packages/translate/src/effect.ts` and
  `packages/translate/src/effect-types.ts` (what it says of a type or of a
  row, with no emission: `effectConversion`, `channelsIn`, `effectRowOf`), the
  Lean model `lean/TsLean/Lib/Effect.lean` (namespace `TsLean.Lib.Effect`)
  the DRT runner `packages/drt/src/effect.ts` and the DRT gate
  `packages/drt/src/effect-gate.ts` (the port replies sampled, the run
  captured channel by channel and classified against the oracle's answer).
REQUIREMENT: Any other source of the packages SHALL reach Effect only at a
  closed list of core seams, each of which calls the adapter or reads an
  Effect model id or the id of an assumption, and none of which recognises a
  source name, a file path or the name of the package. The list is complete:
  the guard `tests/t-p5-08-adapter-boundary.test.ts` reads every source, and
  fails on one that reaches Effect and is not in it. A source
  reaches Effect when its code imports or re-exports an adapter module,
  spells an Effect model id (`pkg:effect/`), also by a part that only such an
  id has (`/Context#Service`), or `TsLean.Lib.Effect`, spells an Effect
  adapter code (`TSL-E400`..`TSL-E405`), imports a binding named after
  Effect, spells the string literal "Effect", or spells the name of the
  package (`name === "effect"`, `~effect/…`, `a:effect.…`) elsewhere than in an import. The
  seams are:
  front end: `packages/front/src/lower/expr/call.ts` (a call whose origin is an Effect row is lowered or refused by the adapter,
  `lowerEffectCall`),
  `packages/front/src/lower/expr/field.ts` (so is a member reference, and a member of a data class outside its declared fields is refused by the adapter,
  `refuseEffectMember`, `refuseDataClassMember`),
  `packages/front/src/lower/expr/index-read.ts` (that member read by a key,
  `refuseDataClassMember`),
  `packages/front/src/lower/expr/union-key.ts` (the arm of a key no value has is typed by the adapter's empty type,
  `NEVER`),
  `packages/front/src/lower/expr/var.ts` (the name of a service tag is lowered by the adapter,
  `lowerTagReference`),
  `packages/front/src/lower/expr/wider-record.ts` (the success channel of a computation is asked of the adapter,
  `effectChannels`),
  `packages/front/src/lower/expr/yield-star.ts` (`yield*` is typed and checked by the adapter,
  `lowerYieldStar`),
  `packages/front/src/lower/gen.ts` (a generator block opens and closes
  through the adapter, which gives its channel types, `effectChannels`),
  `packages/front/src/lower/stmt.ts` (`throw` and `try` inside a generator
  block the adapter opened are refused `TSL-E404`; the block depth is the
  context's `genDepth`; a returned `Match.value` is lowered by the adapter,
  `lowerReturnedMatch`, T-P6-825), `packages/front/src/lower/module.ts` (a Layer-typed
  constant, a data class and a service tag are lowered by the adapter's
  tables, `LAYER_TYPE`, `dataClassOf`, `serviceTable`, and a constant that
  holds a `Match.type` by `matcherFunction` or a `Brand.nominal` by
  `nominalBrand`),
  `packages/front/src/lower/module-init.ts` (whether a function of Effect
  that a constant is handed to is one whose code was read is asked of the
  adapter, `readFunctionAt`, T-P6-467, and so is whether a constant is a
  function made by `Match.type`, `isMatcherFunction`, T-P6-825, or by
  `Brand.nominal`, `isNominalBrand`, T-P6-827),
  `packages/front/src/types/classes.ts`, `packages/front/src/types/collect.ts`
  and `packages/front/src/types/structural.ts` (a data class or a service tag
  is mapped, collected and registered by the adapter, not as a program
  class), `packages/front/src/types/brand.ts` (a brand says nothing of a text;
  which member marks a brand of Effect is asked of the adapter,
  `isBrandMark`, T-P6-807),
  `packages/front/src/types/map-type.ts` (a type whose origin is an
  Effect type is mapped by the adapter first, `mapEffectType`),
  `packages/front/src/ownership/external.ts` (R-External: an Effect operand
  is writable through its success and error channels, the row's contract,
  CCR-EL-327), `packages/front/src/ownership/realm.ts` (the assumption on an
  `Effect` that the program did not make, `LIBRARY_EFFECTS`, T-P6-846),
  `packages/front/src/no-prototype.ts` (the way of an object
  without a prototype follows a function a row only calls, `effectOnlyCalls`,
  and the success and error channels of a computation, T-P6-432),
  `packages/front/src/predicate-uses.ts` (which types of Effect the model
  knows is asked of the adapter, `isModelledType`; a type predicate in any
  other type of the package is assumed, T-P6-803),
  `packages/front/src/index.ts` (the package barrel re-exports
  the adapter's `schemaInputDomains`, so the CLI records each schema input
  domain, T-P5-12), `packages/front/src/extract.ts` (every surviving
  declaration that holds an Effect computation carries the adapter's
  sequential-only assumption, `effectAssumptions`, T-P5-17, and every module
  the one on the installed copy, `installedEffectAssumption`, T-P6-804) and
  `packages/front/src/diagnostics.ts` (the catalogue registers the adapter's
  codes, as for every lane); translator:
  `packages/translate/src/expr/lib-call.ts` (a `pkg:effect/` library call is
  emitted by the adapter, `emitEffectCall`),
  `packages/translate/src/expr/emit.ts` (so is `yield*`, `emitYieldStar`),
  `packages/translate/src/expr/call.ts` and
  `packages/translate/src/expr/ext-call.ts` (a call in an Effect scope is
  lifted into the defect channel, `effectCallLift`, or refused `TSL-E500`),
  `packages/translate/src/stmt.ts` (`throw` and `try` in an Effect scope are
  refused `TSL-E500`, `isEffectScope`), `packages/translate/src/convert.ts`
  (a conversion between Effect types is asked of the adapter,
  `effectConversion`), `packages/translate/src/held-types.ts` (the pass that
  gives each value the type it is held at asks the adapter for the channels
  of a computation and for the value a row hands to its callback,
  `channelsIn`, `effectRowOf`, `handedByRow`, T-P6-225),
  `packages/translate/src/types.ts` (the adapter's
  types map to `TsLean.Lib.Effect`, `effectLeanType`, and have no
  `tsl-value/0` codec, `EFFECT_NO_CODEC`), `packages/translate/src/codec.ts`,
  `packages/translate/src/oracle.ts` (an Effect-typed field, parameter or
  result has no codec, `mentionsEffect`), `packages/translate/src/operations.ts`
  (a call of a service's operation, `pkg:effect/Context#Service.op`, calls its
  receiver, so the report names the operation as the source does, T-P6-429); TSIR:
  `packages/tsir/src/flows.ts` (a generator block's `return` flows to the
  success channel of its Effect result, `genBlockContext`); DRT:
  `packages/drt/src/tsrunner.ts` (the real-TS runner embeds the adapter's
  worker source, `EFFECT_WORKER_SOURCE`), `packages/drt/src/run.ts` (an
  Effect function's cases are sampled, captured and classified by the
  adapter's gate, `effectCaseArbitrary`, `captureEffect`, `classifyEffect`);
  CLI: `packages/cli/src/key-order.ts` (the order of the keys of an assumed
  object: what the read of a service gives, `pkg:effect/Context#Service`, can
  come from the theorem that provides the service, T-P6-793),
  `packages/cli/src/assumption-families.ts` (the list of the families of
  assumptions has the adapter's `a:effect.sequential.<name>`);
  report: `packages/cli/src/commands/verify.ts` (it says of each installed copy
  whether it was compared with the rows, `installedEffectStatement`, T-P6-804).
  Adding a seam SHALL be a change of
  this behavior; recognising Effect by a source name is never one.
REQUIREMENT: No module of the foundational Lean library SHALL import
  `TsLean.Lib.Effect` (the umbrella `lean/TsLean.lean` alone imports it, to
  build it); `TsLean.Lib.Effect` SHALL import only core modules and Lean's
  own, so the core never depends on the adapter and the adapter never on
  another adapter.
REQUIREMENT: Another library SHALL be added by the same extension points,
  without changing the core contract: a registry area
  (`packages/front/src/registry/<area>.ts`, discovered by directory scan),
  a front-end adapter (`packages/front/src/adapters/<library>.ts`), a
  translator adapter or facade row, and a Lean module under `TsLean.Lib`.
  The Promise/async adapter (EL-COMP-011 §11: front end only,
  `packages/front/src/adapters/async.ts`) and the JSON adapter (§12: the ES
  built-in catalogue's `JSON` rows, `packages/front/src/adapters/json.ts`,
  `packages/translate/src/adapters/json.ts`, `TsLean.Json` in
  `lean/TsLean/Lib/Json.lean`) are the precedents.
```

The seams are where a core pass meets an Effect construct or value: each one
calls the adapter (whose rows were matched by declaration origin) or reads an
Effect model id, and none recognises a source name. They are code-level call
sites, not part of the core contract: no TSIR kind, `JsResult` shape or
report field is specific to Effect, and a second adapter of the same shape
adds its own seams to its own behavior. The schema of
TSIR is written with Effect Schema (ADR-EL-004); that is the implementation
of the contract, not a dependency of the model on Effect's semantics.

## BEH-EL-026: An Effect construct is recognised by its declaration origin and export name, never by its text

> **Invariant:** [INV-EL-009](../invariants.md#inv-el-009-recognition-flows-only-through-origin), [INV-EL-022](../invariants.md#inv-el-022-an-effect-construct-is-lowered-by-an-adapter-row-matched-by-origin-or-refused-located)
> **See:** [ADR-EL-016](../decisions/016-effect-library-adapter.md), [ADR-EL-005](../decisions/005-recognize-by-declaration-origin.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The adapter SHALL match a reference to an Effect row by its
  declaration origin (a symbol declared in the `effect` package,
  `effect/dist/<Module>.d.ts` or `effect/<Module>.d.ts`) plus its EXPORT name (`Effect.catch` is
  declared `catch_` and exported as `catch`), resolved by the checker
  adapter, never by import text, a local name or a property name. An
  aliased import (`import { Effect as Fx } from "effect"`), a named import
  (`import { succeed } from "effect/Effect"`) and a re-export SHALL resolve
  to the same row.
REQUIREMENT: A declaration of the program SHALL never be recognised as an
  Effect row, whatever its name and its module's name: a program function
  `succeed` of a program module `Effect.ts` is an ordinary program `call`.
REQUIREMENT: Recognition SHALL be scoped to the governed version range of
  EL-COMP-001 (Effect major 4, including the `4.0.0-rc.*` line; corpus pin
  `4.0.0-rc.117`); a declaration of an `effect` package outside it SHALL be
  refused, located, never lowered by the major-4 rows.
SCENARIO: REQ-EL-011 BDD-S40 (a renamed Effect import reaches the gen block
  owner through its origin and extracts), BDD-S66 (an aliased
  `Effect.succeed` lowers to `libCall pkg:effect/Effect#succeed`, a program
  `succeed` of a module named `Effect` stays a `call` of the program
  function).
```

The third requirement is kept by the registry and the adapter
(T-P5-15, EL-COMP-011 §1): every Effect registry entry carries the governed
range as its `packageRange` (`4.x`, in `packages/front/src/registry/effect.ts`),
and the adapter reads it from those entries (`packageRangeOf`). A declaration
belongs to the `effect` package by its package root (every file under the
`package.json` that names `effect`, or under a `node_modules/effect`
directory, whatever the layout: `dist/`, `dist/dts/`, the root), and the
adapter recognises it only when the version that `package.json` records is
inside the range (`admitsPackageVersion`). A reference to a declaration of an
`effect` package at another version, or with no recorded version or no
`package.json`, is refused `TSL-E408` at the reference, naming the version
found and the range, before the registry is consulted; no row, type or port
matches it, so nothing of it lowers as an adapter row, the block owner
`Effect.gen` included, and nothing of it becomes an opaque external. The gate
is `packages/front/test/t-p5-15-effect-version-policy.test.ts` (a `3.x`, a
`5.x`, a `5.x` prerelease, a non-semantic version, no version, no
`package.json` and another package's name refused, located; a `3.x` in the
`dist/dts/` layout, a `5.x` with its declarations at the package root, a
`3.x` under an npm alias refused the same way; `4.0.0-rc.117`, `4.0.0` and
`4.1.0` of the same declarations, and `4.0.0-rc.117` at the package root or
under an npm alias, recognised and lowered to the rows). The legacy
gate E050 of EL-COMP-001 stays the legacy pipeline's.

## BEH-EL-027: An admitted Effect operation lowers to the same TSIR, `JsResult`, contracts and reporting as any library; an exception while it runs is a defect, never a typed failure

> **Invariant:** [INV-EL-023](../invariants.md#inv-el-023-an-exception-raised-while-an-effect-runs-is-a-defect-never-a-typed-failure)
> **See:** [ADR-EL-016](../decisions/016-effect-library-adapter.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Every admitted form (EL-COMP-011 §4–§7) SHALL lower to the §10
  encoding: the rows to `libCall`s in data-first argument order,
  `Effect.gen` to a `libCall` around a `genBlock` lambda, `yield*` to
  `yieldStar` typed by the success channel, the port read and the port
  operation to the two `Context#Service` forms, the Effect, `Result` and
  `Option` types to `lib` types.
REQUIREMENT: The translator SHALL emit an Effect computation as a pure term
  of `TsLean.Lib.Effect.EffM R E A`, a function from the services record to
  a `JsResult (EffFault E) A`, built from the `TsLean.Lib.Effect`
  definitions of the rows; no other Lean type carries an Effect.
REQUIREMENT: A run SHALL end in success, divergence or exactly one of the
  three failure channels of EL-COMP-011 §2, kept distinct: the typed failure
  `EffFault.fail e`, the defect `EffFault.die d`, and the core's
  out-of-model failure `JsFault.model`. A JavaScript exception raised while an
  Effect runs (in a gen body, a `sync` thunk, a row callback, a handler)
  SHALL be a defect (`TsLean.Lib.Effect.liftJs`), or its form SHALL be
  refused (`TSL-E404` at the front end for a `throw` or `try` in a gen body;
  `TSL-E500` at the translator for a call that could raise into the typed
  channel); it SHALL never be routed to `EffFault.fail`. No row turns a
  defect into a typed failure or back.
REQUIREMENT: Each row SHALL carry an R-External contract (`EffectRow.contract`:
  it captures every argument place and modifies none, CCR-EL-327), judged by
  the same ownership rules as any library call.
REQUIREMENT: An Effect declaration SHALL be reported through the same
  outcomes as any declaration (extracted, or refused with its located codes;
  the census, the TSIR goldens and the verify report count it like any
  other), and every report of a module using the adapter SHALL state the
  sequential-only assumption of EL-COMP-011 §7 verbatim.
SCENARIO: REQ-EL-011 BDD-S67 (an admitted `Effect.gen` block extracts as
  `libCall pkg:effect/Effect#gen`; a `throw` inside a gen body is refused
  with a located TSL-E404 on its own declaration).
```

The sequential-only statement is a recorded assumption
([T-P5-17](../../.plan/phases/P5-adapters/tasks/T-P5-17-effect-sequential-assumption.md),
EL-COMP-011 §7): every declaration that survives extraction and builds or
returns an Effect computation (its type, a parameter or a node of its body
holds the carrier type `pkg:effect/Effect#Effect`) carries one located
`realm` assumption `a:effect.sequential.<name>` at its span, whose note is
the statement verbatim, as the async adapter records `a:realm.4.<name>`; the
verify report's assumption register lists it on each such declaration, and a
declaration that holds no Effect carries none
(`packages/front/test/t-p5-17-effect-sequential-assumption.test.ts`).

The DRT gate runs an Effect function the oracle answers
([T-P5-14](../../.plan/phases/P5-adapters/tasks/T-P5-14-effect-oracle-answer.md),
[T-P5-11](../../.plan/phases/P5-adapters/tasks/T-P5-11-effect-drt-gate-wiring.md),
`packages/drt/src/effect-gate.ts`): each case samples the arguments and one
reply per port operation of `R` from the operation's declared channels; Node
runs the function through `TsRunner.runEffect` with those replies as its
stubs and records its port calls; the oracle answers the same run (EL-COMP-009
§7.6) under a services script in which every operation is argument-checked,
its rows exactly the calls Node made; and the two runs are compared on their
success, typed failure and defect channels (a pair on two different channels
is a divergence, EL-COMP-011 §2). A static accessor of an exported class (such as
`Directory.findUser`) runs as a function does, a method that gives an Effect does
not. It still does not run a function with an Effect `Option`/`Result` inside
another value on a channel or on a port operation's channel
(`EFFECT_DATA_NO_CODEC`, EL-COMP-009 §7.6), which `ts-lean drt` lists as not
run with its reason (BEH-EL-021).

## BEH-EL-028: Everything else Effect-originated is refused, located, on its own declaration; nothing becomes an opaque external

> **Invariant:** [INV-EL-022](../invariants.md#inv-el-022-an-effect-construct-is-lowered-by-an-adapter-row-matched-by-origin-or-refused-located)
> **See:** [ADR-EL-016](../decisions/016-effect-library-adapter.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: An Effect export, type or form outside the admitted surface
  SHALL be refused with a located, registered diagnostic of the adapter
  block (EL-COMP-008, `TSL-E401`–`TSL-E405`, EL-COMP-011 §9): an export that
  is no row, a data-last or `pipe` form, a wrong arity (`TSL-E401`); Layer
  wiring (`TSL-E402`); a service port outside its shape (`TSL-E403`); a
  `throw` or `try` in a gen body (`TSL-E404`); composed channels that do not
  embed (`TSL-E405`). The Schema rows keep the type mapper's own refusals.
REQUIREMENT: A refusal SHALL refuse the declaration that holds the form and
  no other: a declaration beside it that uses only admitted forms is
  extracted.
REQUIREMENT: Nothing Effect-originated SHALL become an opaque external
  (an `x:effect/…` external) or an approximation; `TSL-E400`, which withheld
  an admitted computation while its Lean emission did not exist, is retired
  (EL-COMP-011 revision 1.8) and stays reserved.
SCENARIO: REQ-EL-011 BDD-S67 (`Effect.die` refused with a located TSL-E401
  and a `throw` inside a gen body with a located TSL-E404, the admitted gen
  block beside them extracted, no Effect external in the written module).
```
