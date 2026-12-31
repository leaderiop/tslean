---
id: T-P6-770
title: "A field name with a lone surrogate ends the translation of the whole project"
phase: P6
lane: translate
status: claimed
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
- [ ] A row for each place of scope 4
- [ ] A row for each program of the table: the declaration has its own result, and `ok` is translated
- [ ] The row is red on the old code
- [ ] The Lean files of these programs are accepted by the real Lean compiler
- [ ] No recorded program changes (`compare-outputs`)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T06:47Z · obj-O9 · claimed
- Branch `tsl/T-P6-770`, on 16f1e4004 (T-P6-761). The coordinator allows the overlap with T-P6-766 in `oracle.ts`.
