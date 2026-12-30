---
id: T-P6-273
title: "A type of some 250 members, or a term nested to the limit of the source, is emitted and rejected by Lean"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-30T11:51Z
size: M
priority: normal
depends_on: [T-P6-234, T-P6-227, T-P6-242, T-P6-360, T-P6-698]
human_gate: null
touches:
  - "packages/translate/src/elaboration.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/declaration-too-large.test.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/fixtures/declaration-too-large/**"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-273 — a type or a nested term too large for Lean fails the whole module

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-impl-T-P6-234, from its probes. Loud: the whole module fails in Lean.

## Goal
A type of any number of members, and a term nested as deep as the front end reads, is Node's value in Lean, or a refusal located at its declaration.

## Why
T-P6-234 made the forms that TypeScript writes on one level, and the chains of `+` and `? :`, terms whose depth does not grow. Two families are left (Lean 4.34.0, `maxRecDepth` 512; the module fails at each of the second column):

| Form | Passes | Fails | Lean's reason |
|---|---|---|---|
| a record of n fields, declared only | 250 | 300 | recursion depth, in its `structure` |
| a tuple of n members, built or read | 250 | 300 | recursion depth: the product nests |
| a union of n tagged variants | 200 | 250 | the tag of a constructor is too big for the compiler |
| `!!…!b`, n times | 140 | 180 | recursion depth |
| `c ? (c ? (…) : y) : y`, n levels of source | 180 | 220 | recursion depth |

`funs.ts#elaborationDepth` counts the elements of a `do` block, not the depth of a term in one of its lines, and nothing measures a type.

## Read first
- `packages/translate/src/funs.ts`: `tooDeep`, `elaborationDepth`
- `packages/translate/src/type-decls.ts`; `packages/translate/src/unions.ts`
- `packages/translate/test/concatenation-of-many-parts.test.ts`: the control that emits unchecked

## Instructions
1. Record each row red, and the neighbours: a type alias of a function of many parameters, `JSON.stringify` of a tuple, `===` of records, a member read at the end of a tuple.
2. Prefer an emission Lean takes. Where there is none, refuse the declaration, with one estimate of the depth of a term for every declaration, a pure constant included, and its dependents by the usual code.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/declaration-too-large.test.ts` → exit 0, red before the fix, with a row below and above each limit
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A list literal of many elements (T-P6-256).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/emit.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-30T13:42Z · obj-O6 · plan amendment (PROTOCOL §6.3), with the coordinator's decision on the emission
- The one file that needs it allows Lean more depth (`set_option maxRecDepth`), by the size of what it holds and with an upper bound; two limits of Lean's compiler, 244 variants and 256 fields, are located refusals. `touches` names the modules where this is written: `elaboration.ts`, `translation.ts`, `large-types.ts`, `oracle.ts`.
- `depends_on` += T-P6-698: the branch stands on it.

### 2026-12-30T14:11Z · obj-O6 · claimed → review
- Did: a generated file whose text nests 64 levels or more allows Lean more depth, `set_option maxRecDepth <512 + 16 for each level>`, in the empty line after its imports, so no line moves and every other file is as it was. The nesting is counted from the text (brackets, members of a product, a function type or a pair, fields of a structure) and is bounded at 1100. What Lean's compiler takes at no depth is refused `TSL-E500` at its declaration, with its users by the usual message: a union of more than 244 variants, a record of more than 256 fields, a tuple of more than 1000 members (no limit of Lean: it takes 16 s there, and the time grows with the square). In the oracle, a pattern of more than 32 arguments is written with `::`, since Lean takes no longer one in brackets; a function of more than 200 is translated and has no entry.
- Acceptance: `declaration-too-large.test.ts` exit 0, 8 tests: a record of 256 fields, a union of 244 variants, a tuple of 300 in five uses, a function type of 40 parameters, 240 negations, 120 nested conditionals, each with its types and its oracle in real Lean, against Node; a file with 240 negations and no option is rejected with "maximum recursion depth", and taken with it; and one more than each limit, refused, with the rest of the file elaborated. `gen-corpus-lean.mjs --check`: 161 files byte-identical. 16 test files on the oracle, large types, long chains, codecs, shapes and classes: 138 passed. Gate groups `static-steps`, `source-readers`, `guards`, `source-rows` green.
- Tree: 80b1a9ee7474f1cd2d1921f990f6a49814b12d7c; on 01baba0fd (T-P6-291 with T-P6-698, done)
- Baseline-only: no
- Probes: 10 mutants, all killed. By hand, in real Lean: a tuple of 1000 (16 s) and one of 300 in a field, as JSON and as a constant; a record of 252 and 256 fields (12 and 16 s); a function of 33 and 200 parameters (23 s); a union of 244 (47 s under load); 1000 literals; a list of 2000; 240 negations in a constant.
- Regenerated artifacts: one new recording
- Flakes: none
- Evidence: the longest nesting in the corpus is 13, far below 64.
- Deviations: `c ? (…) : y` with a call that may fail at the end is refused from about 60 levels by the budget of the `do` block, and 240 nested calls too, as before: a located refusal, not this task's failure.
- Open: a proof that a user writes about such a type needs the option in his own file.
- Next: T-P6-659, behind T-P6-456, T-P6-680 and T-P6-694.

### 2026-12-30T14:39Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change, approved. The depth is counted from the text of the file, only ever raised, and stands in a line that was empty; the three limits are refused at the declaration.
- **Own programs, whole generated files (types, module, oracle) in real Lean, results against Node for 0, 2 and 7:** 115 on 89dfe93a5. Lean took every generated file. Those that the translator or the front end refuses are located refusals. Two results could not be compared: a chain of `toUpperCase`, which is opaque, and sums past the safe integers, which `JsNum` does not hold.
- **At the limits:** 255 and 256 fields pass, 257 are refused, also for a class and for the variant of a union; 243 and 244 variants pass, 245 are refused; a tuple of 1000 passes, one of 1001 is refused in a local, a field and a variant.
- **Just below 64 levels, where a file gets no more depth:** tuples of numbers and of texts, negations, conditionals nested on either side, `&&` and `||`, sums, function types and unions of 30, 45, 55 and 60 to 63, records of 60 to 126 fields. No file is without a depth that it needs.
- **Other forms:** tuple in tuple (60 of 100), a tuple of 500 records, a union in a record in a list, 80 nested records, 240 `&&`, `||`, `??` and `else if`, 300 cases, lists of 3,000 numbers, 1,500 texts and 800 records, 200 parameters.
- **Time of the whole program in Lean, on a busy machine:** 7 s for 256 fields, 15 s when all are optional, 35 s for 244 variants, 13 s for a tuple of 1000 (18 s with `JSON.stringify`), 12 s for 200 parameters, 48 s for two unions of 244 and a record of 256 in one file.
- **Refused as before, by the budget of the `do` block:** 240 nested calls, 240 mixed `+`, 55 conditionals nested on the left, 600 statements, a `switch` with a sum in each of 244 cases, a tuple of 300 conditional texts. Not this task.
- **Run by me on 89dfe93a5:** 22 test files around the four modules, 366 of 366; `gen-corpus-lean.mjs --check`, 0; `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **By the author, not repeated by me:** the ten hand mutants. No mutant by me.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Valid for:** 89dfe93a5, and a move of it whose range-diff shows only "=" outside of generated files.

### 2026-12-30T16:16Z · obj-O1-rev-262 · done, the repair reviewed
- **Did:** read 98534e8a5, the repair after `done`, approved. No source changes: a helper of the tests, two test files, one fixture with its recording, a line of `fixtures/README.md`.
- **Cause:** `name-capture.test.ts` read the words of `set_option maxRecDepth N` as names that a module can capture. They are none: the line stands before every namespace, and Lean looks an option up in its own table.
- **Is the exemption too wide?** No. It takes out the one line that `withDepth` (`elaboration.ts`) writes directly below the imports, with a number and nothing after it. Another option, ` in`, a second line and one below `namespace` are still reported, each by a row.
- **Run by me on 98534e8a5:** `core-name-guard`, `cross-module-ref` (it uses the helper too), `recorded-tsir`, `record-tsir`, `recorded-tsir-shares`, `recorded-tsir-faults`: 93 of 93. `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **By the author, not repeated:** `name-capture` 32 of 32, `declaration-too-large` 10 of 10, with Lean against Node and the control without the line.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Valid for:** 98534e8a5, and a move of it whose range-diff shows only "=".
