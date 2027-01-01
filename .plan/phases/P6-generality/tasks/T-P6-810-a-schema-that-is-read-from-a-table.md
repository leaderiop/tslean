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
depends_on: [T-P6-809]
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

## Instructions
1. Each of the five is read, in the order in which Node runs it. A constant of a body that nothing uses is read too, and has no value above its own line.
2. A key that may be an object keeps its code: `toString` would run.
3. `HttpApiSchema.status` is compared in both releases, rc.117 and 4.1.2, where it stands in two folders.
4. A method of a schema that is called of an object of the program (`{ pipe() { … } } as never`) gets a code: the type assertion hides a throw, found here on the head of T-P6-802.

## Acceptance criteria
- [ ] The program above is `typeOnly` for `Refused`, and the table keeps its code; red before the change
- [ ] For each of the five a neighbour that throws in Node while it loads has a code
- [ ] The twelve declarations of qadi are `typeOnly`, and no other outcome of the four packages changes
- [ ] `npx vitest run packages/front/test/schema-load.test.ts` → exit 0
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
