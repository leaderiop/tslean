---
id: T-P6-821
title: "Syntax that Node does not read: a function beside a deferred import is accepted, and Node loads nothing of the file"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T11:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "docs/getting-started.md"
  - "docs/unsupported-features.md"
  - "packages/front/src/declared-twice.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/node-syntax.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/node-syntax.test.ts"
  - "packages/front/test/another-program.test.ts"
  - "packages/front/test/silenced-errors.test.ts"
  - "packages/front/test/syntax-against-node.test.ts"
  - "packages/front/test/support/changed-built-in-project.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "spec/changes/CCR-EL-834.md"
  - "spec/changes/CCR-EL-838.md"
  - "spec/changes/CCR-EL-839.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "vitest.config.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/support/computed-keys.ts"
  - "packages/front/test/getter-is-no-field.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-834
---

# T-P6-821 — Syntax that Node does not read

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, found while T-P6-505 compared two versions of TypeScript; repaired first on the coordinator's order.

## Goal
No result is about a file of which Node loads nothing because of its syntax.

## Why
```ts
import defer * as m from "./m.ts"
export const f = (n: number): number => n + 1
```
TypeScript reports nothing, and `f` is extracted. Node 26.13: `SyntaxError: Unexpected token '*'`.

## Instructions
1. Look for the whole class: one small program for each form of the syntax, compiled by TypeScript, run by Node, read by us.
2. One rule, a table in which a further form is one row. What counts is what the compiler makes of the source, as for an enum.
3. What Node 22 does not read is refused too: ts-lean supports it.
4. What is harmless stays: a declaration file, what `declare` says, a form that the compiler rewrites for the target.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/node-syntax.test.ts packages/front/test/silenced-errors.test.ts` → exit 0; each row compiles its program and runs it in Node
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A module that throws while it loads (EL-COMP-007, T-P6-640; the count is in the handoff of T-P6-505).
- The JavaScript of a package, which nobody here reads.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T12:14Z · obj-O5 · handoff of the first part, and what it leaves open
- Did: TSL-E015, 653c168d3 on tsl/O5-import-phase. `record-tsir --check`: 626 recordings, none changes. The four lower-panic files are green (693 tests).
- **Open, found by the reviewer and accepted wrongly until the second part lands under this task:** (1) an import with the name `eval` or `arguments` (`import { m as eval } from "./m.ts"`, also default and `* as`); (2) an assignment through what disappears in the JavaScript, such as `(eval as any) = 1` or `[(arguments)] = …`, where TypeScript says nothing. Node loads nothing of such a file. The second part closes both as a class: each place that binds a name, and each place that writes to a target.
- Changed since the first report: the way out of `import.source(…)` reads "Use an import without a phase."

### 2027-01-01T12:35Z · obj-O5 · the second part: each place that binds a name, and each place that writes
- Did: a81089536 on tsl/O5-names-of-strict-code, on top of the first part (CCR-EL-838). One rule reads what is left of a target when the types are gone. Also a comma behind the rest of a pattern, a `delete` of a variable or of a private field under an assertion, and a class under an assertion at the start of a statement. `syntax-against-node.test.ts` compares some 20,000 generated programs with Node in both directions.
- Refused on purpose although Node reads it: `(class Q {} as any)[0]` at the start of a statement, which the compiler turns into another program.
- **Still accepted wrongly, T-P6-826:** a file that asks another, or itself, for a name that has no value in the JavaScript (`declare const w: number; export { w }`).
- Review, mutants and the check of the recordings are under way.

### 2027-01-01T13:12Z · obj-O5 · wrong values: what the compiler makes of an assertion in parentheses
- **Accepted with a wrong value until this lands:** `-(-x as number)` (the compiler writes `--x`, 4 for 5), `+(+x as number)`, and `return (/* two lines */ x as number)`, which returns `undefined`; `yield` and `throw` likewise, and a class at the start of a statement. TypeScript 7.0.2 and 7.1.2 both do it and report nothing. Node alone, which takes the types out itself, is right.
- Did: 79a1169f6 on tsl/O5-another-program (CCR-EL-839), before the second part, which goes on top. Compared by value: 39,336 programs without comments and 8,400 with them; the test in the repository has some 11,000.
- No hit in six packages of qadi (524 files) and the five outside projects (146 files).
