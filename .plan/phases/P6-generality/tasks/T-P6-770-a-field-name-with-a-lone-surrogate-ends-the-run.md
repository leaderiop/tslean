---
id: T-P6-770
title: "A field name with a lone surrogate ends the translation of the whole project"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2026-12-31T06:47Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/print.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/defects.ts"
  - "packages/translate/test/a-name-that-is-no-text.test.ts"
  - "packages/translate/test/fixtures/a-name-that-is-no-text/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-770.md"
  - "vitest.config.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-770
---

# T-P6-770 — A field name with a lone surrogate ends the translation of the whole project

> **Filed under PROTOCOL §16** (O9) by obj-O9, from *Found on the way* of O9. The program named there (`literal-union-keyed-record-access`) no longer shows it; the ones below do.

## Goal
A text that names a source name gives that name in a readable form, and one declaration never ends the run for the others.

## Why
Run on 16f1e4004, each program beside `export const ok = (n: number): number => n + 1`. TypeScript accepts each one without a comment.

| Program | What happens |
|---|---|
| `(o: { readonly "\ud800": bigint }): bigint => o["\ud800"]` | internal error, no result for any declaration |
| `(n: number): number => { throw { "\ud800": (x: number) => x + n } }` | the same |
| `(o: { readonly "\ud800": number \| null } \| undefined) => o?.["\ud800"]` | the same; with the name `key` this one alone is refused (TSL-E500) |
| the same field in both members of a union with the tag `k`, read before the tag is tested | the same |
| the same name on a field of the type `number`, `string` or `unknown` | translated |

The error is `ts-lean internal error: a Lean String literal cannot hold the lone surrogate in "no oracle for …"`. `oracle.ts` writes the reason why a declaration has no oracle as a Lean `String` literal. The reason quotes the field name as it is, from a refusal (`field.ts`) or from a codec (`codec.ts`), and `leanStringLiteral` throws. It is thrown while the oracle is written, outside of the part that refuses one declaration alone (T-P6-464).

## Scope
1. A message shows a lone surrogate as an escape (`\ud800`), in the oracle's reason, in the refusal and in the comments of the Lean files.
2. `leanStringLiteral` goes on throwing: a value of the program must never be changed in silence.
3. Names in an Effect port (`oracle.ts`, the names of ports, operations and data fields) are asked too: not tried yet.

4. The class (coordinator, 2026-12-31): each place that writes text of the program into a Lean string or comment as a reason goes through one function that holds any text.
5. Why an error of our own in the reason of one declaration ends the run (coordinator, 2026-12-31): it refuses that declaration (TSL-E599), is said by the run, and never counts as judged. If that is larger or could hide something, it gets a task of its own.

## Acceptance criteria
- [x] A row for each place of scope 4
- [x] A row for each program of the table: the declaration has its own result, and `ok` is translated
- [x] The row is red on the old code
- [x] The Lean files of these programs are accepted by the real Lean compiler
- [x] No recorded program changes (`compare-outputs`)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T06:47Z · obj-O9 · claimed
- Branch `tsl/T-P6-770`, on 16f1e4004 (T-P6-761). The coordinator allows the overlap with T-P6-766 in `oracle.ts`.

### 2026-12-31T07:42Z · obj-O9 · claimed → review
- **Head:** 770bafd3d on `tsl/T-P6-770`, on 16f1e4004 (T-P6-761), so it lands after T-P6-740, 751 and 761. One commit; this entry is a commit of the task file alone. CCR-EL-770.
- **The class:** `shownText` in `print.ts` shows a lone surrogate as `\u{D800}`. Every refusal (`TranslatorRefusal`), every reason of the oracle (`Refused`), every defect, every comment and every Lean literal of ours (`shownLiteral`) goes through it. A value of the program does not: `leanStringLiteral` still throws.
- **Names that Lean compares** (`wireName`): a declaration whose id has a lone surrogate (a static method, a getter), and an Effect function with one in a port key, an operation or a data field, has no oracle, with that reason. The dispatch table leaves such an id out, since no request can name it.
- **An error in one declaration's oracle entry** refuses that declaration `TSL-E599` and its users `TSL-E507`; the rest is translated. It is listed in `defects` (exit code 4, as in T-P6-464) and its entry is refused, so it is not counted as judged. If the error comes again although the declaration is refused, the run ends with a message; before that check it would have repeated without end.
- **Not here, T-P6-772:** an error in the types, codecs, shapes, externals, layout or link still ends the run. No program is known that shows it.
- **Rows** (`a-name-that-is-no-text.test.ts`, 9 tests): one fixture with each program of the table, a tag name, a tag value, a table of functions, a static method, a getter, and a name that is spelled like the escape; three hand-made Effect programs; two rows with a planted error. The real Lean compiler accepts all files of the fixture, its oracle included.
- **Red before:** 16f1e4004 ends in the internal error on the fixture, with no result for any declaration.
- **Mutants by hand:** 15. 14 are killed, one of them only after a new row (the inputs of a class member). The 15th, at the required data field, survived because the line above asks the same name first, so that second check is gone.
- **Price** (`compare-outputs`, base 16f1e4004): 0 of 781 programs changed, 1 new.
- **Green on 770bafd3d:** tsc; static-steps, source-readers, source-rows and guards; `check-gate-readers.mjs --any --since 0`; `record-tsir --check` (583); 8 oracle and defect test files, 102 rows. On the text before the last change of the new test file alone: `mutation-emit-print`, `lone-surrogate-literals`, `effect-oracle-port-data`, `mutation-emit-oracle`, `oracle-process`, `oracle-parity-end-to-end`, `refusal-names-the-source-local`, `vitest-projects`.
- **Not run by me:** the whole suites, and `lower-panic*`, `deep-types-cost`, `construct-coverage`, since no front source changed.

### 2026-12-31T07:46Z · obj-O1-rev-262 · review → done
- **Approved:** 770bafd3d. ca631ba12 changes this file alone.
- **Kind of change:** local. No text that the translator writes changes in the 781 programs of the author's `compare-outputs`; the new code runs only for a name with a lone surrogate or an error of ts-lean. Whole suites: in the gate. It lands after T-P6-740, T-P6-751 and T-P6-761.
- **Read:** the whole diff of the source, the new test and the spec section. Every caller of `leanStringLiteral` in `oracle.ts` writes a name that `wireName` has asked before, or a key that the table has tested. `codec.ts` and `adapters/json.ts` call it too: an error there while a function is emitted refuses that function, and one in the types or codecs is T-P6-772.
- **Containment:** the second translation refuses the declaration before its entry is written, `metAnError` leaves its inputs unasked, and an error that comes again ends the run with its name. So no run repeats without end, and no such declaration counts as judged.
- **Run by me:** 17 small programs with such a name in places that the fixture mostly does not have (`JSON.stringify`, an optional field, a `Record` key, `in`, a text, a literal type, an enum, a constant, destructuring, class members, a nested union, an external, a thrown object, a write, a generic instance). None ends the run, and `ok` is translated beside each. Seven of these forms and two new ones in one program: no defect, no raw surrogate in a file, and the real Lean compiler accepts every file, the oracle included (exit 0).
- **From the author, not repeated:** the 8 test files with 102 rows and the gate groups on 770bafd3d, the red run on 16f1e4004, and the 15 mutants.
