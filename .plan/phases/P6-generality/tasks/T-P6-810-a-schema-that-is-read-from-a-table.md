---
id: T-P6-810
title: "A schema that is read from a table, whose entries a function of the program makes, is refused with the table (TSL-E217)"
phase: P6
lane: front
status: claimed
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
- [ ] Of the 136 programs of the review none that throws in Node on rc.117 or 4.1.2 is without a code, and those that load are not refused more often than on T-P6-802. They stand in one table, `packages/front/test/support/schema-load-programs.ts`, run with one extraction and one process
- [ ] Each harmless program that stays refused is named in EL-COMP-011 §6 with its reason
- [ ] The program above is `typeOnly` for `Refused`, and the table keeps its code; red before the change
- [ ] For each of the five a neighbour that throws in Node while it loads has a code
- [ ] The twelve declarations of qadi are `typeOnly`, and no other outcome of the four packages changes
- [ ] `npx vitest run packages/front/test/schema-load.test.ts` → exit 0
- [ ] Hand-applied mutants of each changed rule are killed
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
