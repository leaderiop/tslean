---
id: T-P6-521
title: "A package can hand back the built-in Function (`pkg.get(C, \"constructor\")(text)`), the text writes module state, and no entry says that packages do not"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T14:54Z
size: M
priority: critical-path
depends_on: [T-P6-467, T-P6-498]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/test/code-out-of-a-package.test.ts"
  - "spec/changes/CCR-EL-513.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-513
---

# T-P6-521 — Code that comes out of a package

> **Filed 2026-12-28T14:54Z under PROTOCOL §16** by obj-O6-rev-382, for O1 (no false result), on the coordinator's order. Found by a868d9042a7000864 in the review of T-P6-498; seen on main at c0fa6132d.

## Goal
A program that calls a function of a package says what it assumes of that package, and a program that asks a package for `Function` itself is refused.

## Why
`get` of a package reads a member by its name, as lodash's `get` does:

```ts
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
class C {}
export const evil = (code: string): void => { pkg.get(C, "constructor")(code) }
```

`pkg.get(C, "constructor")` is Function. A call of it with a text builds code, which can import the module and write `S`. Node reads 2, `read` is extracted with 1, and no entry of the report names the package. The same with `["constructor"]` and with the name in a `const`. The program has no read under an unknown key, so the rules of T-P6-461 and T-P6-498 do not start.

T-P6-467 names a package only where a constant or a class with state is handed to it, and says that it does not write it. Nothing says that a package does not run a text as code and does not hand back something that builds code.

## Decided by the coordinator, 2026-12-28
1. **The base is a statement.** Every program that calls a function of a package has a named condition: the packages it names do not run a text as code, and do not hand back `Function` or a function that builds code. Count first in how many recordings, corpus results and outcomes of qadi, tempo and zod it appears; the coordinator is told before any of them changes.
2. **A refusal on top, where the program itself asks for it**: a package is given `constructor` or `__proto__` as a name, also through a `const`, in a list, or as a part of the text of a path (`"a.constructor.b"`); or a value that the program does not know is called with a text that came from outside.
3. **One rule** with the package rule of T-P6-498 and with T-P6-467, and no third list. It is built on the head of T-P6-498 when that is approved.

## What the reviewer will attack (a868d9042a7000864)
- The name as a path (`"constructor.constructor"`, `"a[constructor]"`), in a list, in an object (`{ path: "constructor" }`), through a `const`, a parameter or a default, in a template or a tag, joined from parts. Where the source cannot show the text, the condition has to carry it.
- Uses of a package that are no direct call: a tag, a function handed on (`list.map(pkg.f)`), `extends pkg.Base`, `const { get } = pkg`, a re-export through a file of the project, `import()`, `require`.
- The condition appears for a module that is extracted alone, while another file of the project uses the package.

## Instructions
1. The programs of the reviewer as rows, red on main, and one row for each form above.
2. The count, before a recording changes.
3. The condition and the refusal in one place with T-P6-498's list of packages, agreed with obj-O6.
4. The text of the condition in EL-COMP-005 §2.1 and EL-COMP-007 §9 (CCR-EL-513).

## Acceptance criteria
- [ ] No program of the list above is extracted without the condition; each that visibly asks for `Function` is refused, and the message names the place
- [ ] The count stands here, and each changed recording, golden and census number has a cause
- [ ] One list of packages and one wording for T-P6-467, T-P6-498 and this task
- [ ] Hand-applied mutants of each new branch are killed
- [ ] Step 89 green for both libraries
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
