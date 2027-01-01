---
id: T-P6-828
title: "A value typed `unknown` that is only stored or passed on is refused in a field of a data class or a generic instance and in a constant"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2027-01-01T15:59Z
size: L
priority: normal
depends_on: [T-P6-825, T-P6-827, T-P6-831, T-P6-840]
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/test/effect-cause.test.ts"
  - "packages/front/test/unknown-carried.test.ts"
  - "packages/front/test/fixtures/unknown-carried/**"
  - "packages/translate/test/unknown-carried.test.ts"
  - "packages/translate/test/fixtures/unknown-carried/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "scripts/effect-releases-programs.mjs"
  - "vitest.config.ts"
  - "docs/unsupported-features.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/changes/CCR-EL-841.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-841
---

# T-P6-828 — An `unknown` that is only carried

> **Filed 2027-01-01** by obj-O7, on the order of the coordinator. A new feature, no finding.

## Goal
T-P0-46 lets a field of a plain record of the program carry an `unknown`. The same holds for a field of a data class, a field of a generic instance, and a constant whose type holds one. Handing the value to an operation that looks at it (`String(v)`, `JSON.stringify(v)`, `Number.isFinite(v)`) stays refused.

## The rule (accepted by the coordinator on 2027-01-01, with the three conditions below)
An `unknown` may stand in a field of a data class, in a field of a generic instance, and in the type of a constant. There it may be stored, read, passed and returned, as in a plain record (T-P0-46). Nothing else is new.

1. **What Lean knows.** The one carrier `TsLean.Unknown` (H-14), no second opaque type. A `Date`, a function or an instance is only `other` with its `typeof`, so two different Dates are one value in Lean. The spec says that equality in a theorem is no identity in JavaScript.
2. **Equality.** `===` of two such values or objects stays `TSL-E303`, and `Equal.equals` stays refused. Effect compares deeply: two Dates of the same time are equal to it.
3. **Encoded, thrown, written.** The oracle writes plain data by its typed form. Any other value has no form: the run is refused and never counted as equal. `throw` and `JSON.stringify` of such an object stay refused, and so does an encoding by a schema (`Schema.Defect` makes `{name, message}` of an `Error`).
4. **A mutable object behind it.** A write in the same function after storing stays refused (`TSL-E313`, `TSL-E314`), with rows. A write from outside or by a callback is the assumption `a:unwritten`.
5. **Getter and proxy.** Moving the value runs none: on 4.0.0-rc.117, 4.1.2 and 4.2.3 a getter behind it ran 0 times and a proxy saw no trap, construction included.
6. **Constants.** At the `unknown` place itself only a primitive, `null` or `undefined`; an object or a function there is refused, since it could be module state that nobody sees. `const NO_CHILDREN: readonly Trace[] = []` holds no such value and is accepted.
7. **`cause` of an error class.** On all three releases it is not enumerable when it is truthy, and is when it is falsy. So `{...e}`, a rest, `Object.keys(e)` and `JSON.stringify(e)` differ from the record: refused today for a typed `cause`, and each gets a row for `unknown`. Reading `e.cause` is right. A data class that is no error has an ordinary `cause`.
8. **drt.** It draws nested plain data, NaN and -0 included, but no Date, function or instance: those get rows by hand in Node, where the same object must come back.

Handing the value to `String(v)`, `JSON.stringify(v)`, `Number.isFinite(v)` and the like stays refused.

## Conditions of the coordinator, which the reviewer checks too
1. **One carrier is sound only when no accepted operation can tell apart two values that Lean holds for one** (two Dates, two functions, two instances). That is a rule in the spec. List every operation that is accepted today on `TsLean.Unknown` or on something that holds it: `typeof`, comparisons with `null`, `undefined` and literals, narrowing, `in`, `instanceof`, `Array.isArray`, `switch`, truthiness, spread, and what else there is. Each gets a row with two different values of the same kind in Node. One that can tell them apart is refused, or is a fault of today and goes to the coordinator at once.
2. **The repair of drt comes first**, with a row that is red before: `packages/drt/src/effect.ts#asRecords` copies an error instance by `Object.keys` and loses a truthy `cause`; it must read the declared fields. Say whether any program accepted today was compared as equal although only `cause` differed. Run the rows with an error and a typed `cause` again after the repair, and report the result even when nothing changes.
3. **`a:unwritten` appears in the report of every program that carries such a value and whose theorem speaks about its contents.** A row for it.

## First step, widened by the coordinator on 2027-01-01
To the repair of drt (condition 2) belongs what the recorder of T-P6-831 loses: Node's copy of a call drops the fields of an error, symbol keys, hidden properties and the class of an object. So `classifyEnforcementError` has no own call that is compared, and 1,129 of the 10,750 calls of qadi's tests are not exactly the input.

## Estimate, to be compared in the handoff
51 declarations of 995 in qadi's core, 31 of them types (T-P15-03). None in the outside projects.

## Instructions
1. T-P6-827 comes first, then T-P6-831.
2. The handoff gives the new number of qadi and says what was wrong in the estimate.

## Handoff
- **First step, the repair of drt (obj-O7; committed on the branch).**
  - **What was lost:** the `message` of an error of effect whenever it is given, and its `cause` when it is truthy. Both are hidden properties, and `asRecords` and the recorder read only the visible ones. Now one reader serves both (`DATA_RECORDS_SOURCE`).
  - **Was a program compared as equal although only these fields differed?** None was found. Every `new` of a data class is refused (`TSL-E205`), and the values that drt draws are plain records. The rows with a typed `cause` and a typed `message` give the same bytes before and after.
  - **qadi's recording:** 10,895 different calls, 1,275 of them not exactly the input; T-P6-831 had 10,750 and 1,129. The 146 new ones were checked, all and not only ten: the key that T-P6-831 would have given each was already taken by another call of the same function. They are 123 of `encodeRefusalAnnotations`, 12 of `errorCode` and 11 of `classifyEnforcementError`, each with an error of effect whose own fields differ (for example `AccessDenied` and `UndischargedObligation`, or two `SinkRecordNotEncodable` with another `refusal`); Node's copy had dropped those fields. 10,750 and 146 make 10,896 and not 10,895, since one call at the edge of Node's depth was there in one run and not in the other. Both totals are from before the fixed limit of 1,000 levels (T-P6-831, 8916666b8: 10,785 in place of 10,750), which comes here with the rebase.
- **The numbers of the first step in the run of the core:** 144 of 147 equal, 0 differ, 3 not run; 33,413 cases; 9,986 own cases, 9,770 equal; 1,258 compared on a copy that is not exactly the input. `classifyEnforcementError` now has 12 own calls that are compared, each equal to a drawn case. `packages/drt/test` and the files of the step: 1,177 tests green; two rows of `t-p5-08-adapter-boundary.test.ts` were red, which 8da4ac65a of T-P6-831 repairs; not run again yet.
- **Condition 1, first pass:** two values that Lean holds as one `other` were asked with 13 accepted uses in Node. Only `Object.keys`, `Object.values` and `includes` tell some of them apart, and the model stops there. For a list and an object there is a fault of today: T-P6-839.
- The task waits for T-P6-840, which changes the same carrier (coordinator, 2027-01-01).
