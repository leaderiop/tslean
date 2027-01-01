---
id: T-P6-810
title: "A schema that is read from a table, whose entries a function of the program makes, is refused with the table (TSL-E217)"
phase: P6
lane: front
status: done
owner: obj-O1-rev-430
claimed_at: 2027-01-01T06:04Z
size: S
priority: critical-path
depends_on: [T-P6-806]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/adapters/effect-schema.ts"
  - "packages/front/test/schema-load.test.ts"
  - "packages/front/test/fixtures/schema-load/**"
  - "fixtures/provenance/*schema-load*"
  - "scripts/effect-releases-programs.mjs"
  - "spec/components/011-effect-adapter.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-822.md"
  - ".plan/reports/P6-open-task-uses/README.md"
  - "packages/front/test/support/schema-load-programs.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "scripts/effect-releases.mjs"
  - "tests/effect-releases.test.ts"
  - "packages/front/test/fixtures/panic-schema-load/**"
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/front/test/effect-release.test.ts"
  - "fixtures/provenance/packages_front_test_fixtures_panic-named-record_tsconfig.json_input.ts.md"
  - "packages/front/test/fixtures/panic-named-record/**"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-822
---

# T-P6-810 — A schema that is read from a table, whose entries a function of the program makes, is refused with the table (TSL-E217)

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O1-rev-430, on the order of the coordinator: qadi gets its schema constants back that T-P6-802 refuses. No open task in P6 to P15 has the form.

## Goal
`TABLE.Denied.schema` is schema wiring when it is known that making the table ends, also where the table itself is no value that the model has.

## Why
```ts
const wire = <K extends Tag, S extends Schema.Top>(tag: K, schema: S, project: (e: { readonly _tag: K }) => S["Type"]) => {
  const status = STATUS[CLASSES[tag]]
  return { status, schema: schema.pipe(HttpApiSchema.status(status)), project }
}
const TABLE = { Denied: wire("Denied", Schema.TaggedStruct("Denied", {}), () => ({ _tag: "Denied" as const })) }
export const Refused = TABLE.Denied.schema
```
Node loads it. The refusal of the table is right: it holds a schema as a value next to a number and a function, and the model runs no schema. The refusal of `Refused` is not: it needs no value, only that the table is made. That is already so for a table without a function, or whose function only gives one expression: `{ Denied: { status: 403, schema: Schema.String } }.Denied.schema` is `typeOnly` today. So no model of the table is needed, and the table keeps its code.

What the rule does not read yet, each met in qadi:
1. a function with `const` lines before its `return`;
2. `CLASSES[tag]`, a key that is not written out;
3. `schema.pipe(…)` where the type of `schema` is a type parameter;
4. `HttpApiSchema.status`, which stands outside Effect's `Schema` modules;
5. an exported table written `as const satisfies T`: it counts as one that another file may write.

In qadi twelve declarations hang on it, all views on `ENFORCEMENT_ERROR_WIRE` in `packages/http/src/QadiHttpError.ts`, measured over the sources of core, http, react and audit. No project in `fixtures/generality` imports `effect`, so the count there is 0.

The review of the first version (a7fb9eca0ca867727, 2027-01-01) found one cause under 36 programs that were silent: **a value that the rule does not know, or knows to be no schema, gave no doubt**. Node throws for them while they load. Nine are silent on T-P6-802 too, three of these without a type assertion. The coordinator put the repair of that cause into this task, before T-P6-809 and the table.

## Instructions
0. A part that Effect needs (a schema, a list, an object, a check, a function) gives a code where it is not known, or known to be something else, wherever a rule asks for one. One rule, not one per place.
1. Each of the five is read, in the order in which Node runs it. A constant of a body that nothing uses is read too, and has no value above its own line.
2. A key that may be an object keeps its code: `toString` would run.
3. `HttpApiSchema.status` is compared in both releases, rc.117 and 4.1.2, where it stands in two folders.
4. A method of a schema that is called of an object of the program (`{ pipe() { … } } as never`) gets a code: the type assertion hides a throw, found here on the head of T-P6-802.

## Acceptance criteria
- [x] Of the 136 programs of the review none that throws in Node on rc.117 or 4.1.2 is without a code, and those that load are not refused more often than on T-P6-802. They stand in one table, `packages/front/test/support/schema-load-programs.ts`, run with one extraction and one process
- [x] Each harmless program that stays refused is named in EL-COMP-011 §6 with its reason
- [x] The program above is `typeOnly` for `Refused`, and the table keeps its code; red before the change
- [x] For each of the five a neighbour that throws in Node while it loads has a code
- [x] The twelve declarations of qadi are `typeOnly`, and no other outcome of the four packages changes
- [x] `npx vitest run packages/front/test/schema-load.test.ts` → exit 0
- [x] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T06:51Z · obj-O1-rev-430 · scope + the cause that the review found
- The repair stands first in the branch, then T-P6-809, then the table. Both tasks land together, with or right after T-P6-806 (coordinator).
- `touches` + the table of programs, the script and the test that compare two releases, and the list of the sweep of panics.

### 2027-01-01T07:45Z · obj-O1-rev-430 · touches + the fixture of the sweep
- The sweep of panics has to reach the new reads of the checker.

### 2027-01-01T09:00Z · obj-O1-rev-430 · touches + the files that are compared with the release
- `HttpApiSchema` has a row now, so the files behind it are compared too (T-P6-804 is in the base of the branch).

### 2027-01-01T09:04Z · obj-O1-rev-430 · claimed → review
- Did: a part that Effect needs has to be known, one rule for all places, else TSL-E401; the type is believed only where the value itself stands. Then the five forms of the table are read. `effect-schema.ts`, `effect-types.ts`; `effect-release.ts` for the files behind `HttpApiSchema`. The 136 programs of the review stand in `packages/front/test/support/schema-load-programs.ts`, run with one extraction and one process. Spec: EL-COMP-011 §1 and §6 (CCR-EL-822).
- Acceptance, on 1250b63ca unless another head is named:
  - `npx vitest run packages/front/test/schema-load.test.ts` exit 0, 13 of 13
  - type check of the packages without an error; `node scripts/check-front-hygiene.mjs` ok
  - `node scripts/gate.mjs --task T-P6-810 --only source-readers` green (red at 2262dccd0: a list spread into a call, now a loop)
  - at 2262dccd0, which differs in that one line: `--only static-steps` green; `check-registries`, `check-links`, `check-ccr` OK; `node scripts/record-tsir.mjs --check` exit 0, 623 recordings; `effect-release.test.ts` with `schema-load.test.ts` 26 of 26; `packages/cli/test/effect-release-report.test.ts` 5 of 5
  - the broad front files with the sweep of panics: last complete run at 322542bb0, 1192 passed, 3 failed, all in the fixture and the list of the sweep for this task. After the repair (fa3a31032) the sweep of the two schema targets, its two lists and `schema-load` passed, 32 of 32. The run on the new base had not ended when this was written; the gate of landing place 1 runs the same files.
- The 136 programs, at fa3a31032 on rc.117 and 4.1.2: none that throws is without a code.
- On qadi, at fa3a31032: the twelve declarations and the five of T-P6-809 are `typeOnly`, no other outcome of core, http, react and audit changes.
- Wrong arguments: 16,610 generated constants at 322542bb0 (same rule), 3 without a code: `isStartsWith`, `isEndsWith`, `isIncludes`, which rc.117 makes and 4.1.2 does not export.
- Names of one release only, by hand on the real 4.1.2 for the six that it lacks: TSL-E001 where written plainly or imported by name, TSL-E213 where the error is silenced or the type asserted. The row in `schema-load.test.ts` uses the installed package with the six declarations renamed, since 4.1.2 is not in the repository; it has `Port` of 4.1.2 too.
- Tree: 0467094a898ebcc11c211d0017c35ed64bc5efda; head 1250b63ca (`tsl/T-P6-810`, three commits with T-P6-809 in the middle), base b2c94f04f (main + T-P6-806, 511, 804, 811, 812)
- Baseline-only: no
- Probes: mutants by hand, most judged by comparing the outcomes of the fixtures and not by vitest; each was seen by a row, or its condition was removed. No list for `hand-mutants.mjs` was kept. The reviewer ran 12 of his own by vitest: 10 killed; one of the other two has a row since (`textOfALiteral`, red by vitest with the mutant), the other (`<=` for the length of a list) refuses in both cases.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: b7bc82017, 71fd7caa0, 1250b63ca
- Deviations: 1. `omit_bad_rest`, `fn_async_s` and `wide_struct` load on 4.1.2 and are refused newly, since rc.117 throws for them (the coordinator agreed: the stricter release counts). 2. The whole front suite was not run by hand, only the files for Effect, schemas and panics.
- Open: five programs that both releases make stay refused, as before: `opt_par`, `pick_keys_obj`, `rest_first`, `tab_sat_get`, `wide_key` (reasons in EL-COMP-011 §6).
- Review: a7fb9eca0ca867727 said yes at 1250b63ca.
- Next: T-P6-805 goes on top of this branch and computes the folders and the digest of 4.1.2, where `HttpApiSchema` lies in another folder. `pnpm check` is deferred to the sentinel.

### 2027-01-01T09:14Z · obj-O1-rev-430 · the head of both tasks is 3c735fa4c
- Did: one commit on 1250b63ca for two source checks that landing place 1 found red: `isResult` in `effect-schema.ts` asks for a list or a Map and no longer with `in`, and `schema-load.test.ts` takes the options of `programConfig` alone.
- Acceptance: `npx vitest run packages/tsir/test/walk-guard.test.ts packages/front/test/program-config.test.ts packages/front/test/schema-load.test.ts` 53 of 53; the gate steps `guards`, `source-rows` and `source-readers` green.
- The broad front files with the whole sweep of panics, `record-tsir --check` before them, ended on 2262dccd0: exit 0, 33 files, 1336 of 1336. Two source lines changed since, the loop of 1250b63ca and `isResult`.
- Review: a7fb9eca0ca867727 said yes at 3c735fa4c.

### 2027-01-01T09:53Z · obj-O6 · review → done (code head 3c735fa4c)
- **Read:** the whole change of both tasks with the spec text, each repair, the rebase to b2c94f04f, and the last lines at 1250b63ca and 3c735fa4c.
- **One finding, at 209235540, repaired from 322542bb0 on:** a part that is missing from an object or a list that is known was believed by its type. `const o = {} as { readonly p: bigint }` with `S.isLessThanBigInt(o.p)` was `typeOnly`, though it throws on rc.117 and on 4.1.2; the same with another object, `Struct.pick`, an exported constant and a text.
- **Own programs on 322542bb0, compared with Node on rc.117 and 4.1.2:** 293 in five sets (136, 39, 72, 24, 22). Two throw without a code, and neither is an error of Effect: `l_with_range` (a RangeError of JavaScript; the constant beside it has TSL-E213) and `a_enums` (the type stripping of Node). The set of 24 and five more programs on c9caee793: none without a code.
- **Own mutants on 322542bb0, by vitest:** 12, of which 10 were killed. `<=` for the length of a list refuses in both cases. The other, a member that Effect declares is always followed, has the row `textOfALiteral` now; that the row is red with the mutant is the author's report.
- **Own test runs:** 18 front files for Effect and schemas on 322542bb0, 688 of 688; `schema-load` 12 of 12, the panic rows of the schemas 20 of 20 and the types on fa3a31032; `schema-load` with `effect-release` 26 of 26 and the types on 2262dccd0; `schema-load` 13 of 13 on 3c735fa4c.
- **Gate of landing place 1 on 222685c96 (main 3e4e825bb with T-P6-809, 810, 342 and the sweep slice 9a234aa11), as the place reported it:** 28 checks, no red. Front 401 files run and 4 reused, translate 458 and 4, cli 117 and 11, drt 51 run; `recorded-tsir` green. `schema-load`, `effect-release` and the four files of the panic sweep are among the files that ran.
- **Not run by me:** the whole suites, the comparison on qadi, the 16,610 wrong arguments and the whole panic sweep; those numbers are the author's or the gate's. The gate leaves some files to the check of main. Nobody ran `pnpm check` or mutation tests by Stryker.
- **Open:** the five programs that both releases make and that stay refused, and the three that load on 4.1.2 only and are refused (both lists above). The pin of 4.1.2 is T-P6-805.
