---
id: T-P6-772
title: "An error of ts-lean in the types or codecs of one declaration ends the translation of the whole project"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2026-12-31T07:43Z
size: M
priority: normal
depends_on: [T-P6-770]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/defects.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/monotone.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/test/an-error-in-each-stage.test.ts"
  - "packages/translate/test/support/planted.ts"
  - "packages/cli/test/a-defect-is-loud.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - "docs/cli.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-772.md"
  - "packages/translate/test/mutation-type-decls-audit.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-772
---

# T-P6-772 — An error of ts-lean in the types or codecs of one declaration ends the translation of the whole project

> **Filed under PROTOCOL §16** (O9) by obj-O9, as the part of T-P6-770 that is larger than it.

## Goal
An error of ts-lean while it writes the type, the codec or the canonical shape of one declaration refuses that type with `TSL-E599` and what uses it with `TSL-E507`, and the rest is translated.

## Why
An error in the body of a function or a constant (T-P6-464) or in its entry of the oracle (T-P6-770) refuses that declaration alone. An error in `emitTypes`, `codecBlock`, the shapes, the externals, the layout or the link still ends the run (EL-COMP-008, `TSL-E599`, *Not covered*). No program that shows it is known today: this is read in `translation.ts`, not run.

## What makes it larger than T-P6-770, and what it could hide
- Those passes walk a whole module or program, so the error does not say whose it is. Each needs a place where one declaration is named.
- A type has no way to be refused in `translate()` today: its users would have to be refused through the link, those in other modules too.
- A shape is shared by several types. An error there belongs to each of them. If only the first is refused, the others name a shape that is not written, and Lean shows that as a fault of the program.

## Scope
1. Types and codecs: the declaration is named, refused `TSL-E599`, and its users `TSL-E507`.
2. Shapes and externals: the same where each declaration that shares the item can be named. Otherwise the run ends as today.
3. It stays loud: `defects`, exit code 4, never counted as judged.
4. Conditions of the coordinator (2026-12-31): the error refuses everything that depends on the item, never less. Where the dependents are not exactly known, the run ends as today, with a text that names the declaration or the file. The refused names are counted. A seam that throws at each of the six stages tests it. A stage that would need a large change stays loud, with the reason written down.

## Acceptance criteria
- [x] A row for a planted error in a type and in a codec: that type and its users are refused, another declaration is emitted, the defect is listed
- [x] A row for a shape that two types share
- [x] The Lean files of these programs are accepted by the real Lean compiler
- [x] No recorded program changes (`compare-outputs`)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T07:43Z · obj-O9 · claimed
- Branch `tsl/T-P6-772`, on ca631ba12 (T-P6-770, in review), on the coordinator's order.

### 2026-12-31T08:10Z · obj-O9 · in-progress → review
- Did: an error of ts-lean in one type (its size, its structure), in its codec, in its shape, in the signature of an external call or in the recursive functions refuses that declaration `TSL-E599` and all that depends on it `TSL-E507`; the rest is translated. On a type depends each type that holds it, and each function and constant whose TSIR references mention one of these (`usesLostType`). `defects.ts` has the three wrappers: `blamed` (the innermost declaration gets the defect), `blamedOnce` (work done for a refused declaration too), `endingAt` (a loud end with a place). `defects.ts` is in the layer `text` now, since types and codecs use it.
- What stays loud, and why: the layout, the link, what a whole file is made of (`External.lean`, `Shapes.lean`, a module file), the oracle outside of its entries, and a type whose parts cannot be read, so that nobody knows what holds it. There the text that is missing belongs to a whole module or program, so no smaller set of dependents is known. The run ends with 4 and `ts-lean internal error: <place>: <error>`, where the place is the declaration, the module or the file, or `the … of the program` where no declaration was at hand. The passes before the emission (held types, void values, the index) end the run as before, without a place: a name for each would need a large change for a case nobody has seen.
- What a reader sees: `verify` fails its translation step, exits 4, lists the defect, and counts the refused type and its users under `translationRefused` (a row in `a-defect-is-loud`).
- Acceptance, at 24745024a:
  - 27 test files alone, among them the new one, `mutation-emit-*`, `oracle*`, `a-defect-is-loud` and the two layer tests: exit 0, 733 of 733
  - PROTOCOL §7: `gate.mjs --only static-steps`, `source-readers` (`--front first`), `source-rows`, `guards` (`--front whole`): green; `check-gate-readers.mjs --any --since 0`: exit 0; `record-tsir.mjs --check`: exit 0, 585 recordings. No front change, so its three files were not run
  - `compare-outputs.mjs --base 6bee19ac4 --package translate`: 0 of 783 programs changed
  - the program that is left, after a planted error in the size, the structure, the codec and the shape of a type, is accepted by the real Lean
- Tree: c21d3a3fe; on 6bee19ac4 (T-P6-770, on main since)
- Baseline-only: no; `pnpm check` is the sentinel's
- Probes: 20 mutants by hand against the new test file, all killed: 16 at once, 4 after three more rows. They ran before the rebase and before two repairs (the layer of `defects.ts`; an id without a module in `blamedCodec`), not again after them
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: `packages/translate/test/an-error-in-each-stage.test.ts`, `packages/cli/test/a-defect-is-loud.test.ts`
- Deviations: 1. The errors are planted, by a seam that throws at each stage: no real program is known to meet one. 2. `leanStringLiteral` on names in `codec.ts` is guarded by `leanLit` before, and `adapters/json.ts` runs inside the emission of a function, so neither needed a change
- Open: none
- Next: T-P6-766 meets this task in `codec.ts` and `oracle.ts`; its only conflict in the source is the one with T-P6-770

### 2026-12-31T08:19Z · obj-O1-rev-262 · review → done
- **Approved:** 764aa5450, with the handoff 4b3b38116.
- **Kind of change:** local. No text that the translator writes changes in the 783 programs of the author's `compare-outputs`; the new code acts only on an error of ts-lean. The gate runs the suites that it asks for on such a change; those that it leaves out are the sentinel's.
- **Read:** the whole diff of the source, the tests, the spec section and `docs/cli.md`. Nothing was run by me.
- **`usesLostType`:** the references are collected by a walk over the whole node, types of every expression included, after the passes that change types (`atHeldTypes`). So a type that the emission reads from the TSIR is among them. The row over the corpus finds the dependents in another way, from the text of the TSIR, and asks for "refused" and for "as before" at every declaration. A type that the emission would make up without a node for it is not covered by this; its name would stand as an `opaque` type, which Lean rejects for a value of it.
- **`blamedOnce`:** its `undefined` is reached only for a declaration that is refused for a defect already. In the external calls the signature is then missing that this function alone needed; another function with the same call meets the error itself. In the recursive functions each other member asks again and meets it too.
- **By the author:** on 24745024a, which differs from this head in `.plan/` and `spec/CHANGES.md` alone: 27 test files (733 tests), the four gate parts, the gate readers, 585 recordings. On this head: tsc and the new test file (21). The 20 mutants ran before two late repairs and not again.
- **All errors are planted.** No real program is known that meets one.

### 2026-12-31T08:48Z · obj-O1-rev-262 · done → done
- **Approved:** 95b2c8750, one commit on the entry above. It adds `an-error-in-each-stage` to the readers of `fixtures/golden/tsir/` in `DATA_READERS`. The test reads that folder, and I had missed that the row did not name it; the hold of landing place 1 was red in `gate-readers` for it, and in nothing else that it reported.
- **By me on 95b2c8750:** `check-gate-readers.mjs --any --since 0` exits 0, with a record for 1,254 of 1,256 test files; `gate-table.test.ts`, 58 tests, green.

### 2026-12-31T09:32Z · obj-O1-rev-262 · done → done: the row of an unknown kind
- **Approved:** 542dbedda, one commit on 40c621888, one test file and no code. 40c621888 is not to land.
- **What was red:** `mutation-type-decls-audit.test.ts` still expected a throw for a declaration of an unknown kind. The task changes that on purpose, and I had missed the row in my review.
- **Read:** the row now asks for the refusal `TSL-E599`, for exactly one defect with its id and its message, and that the declaration beside it is emitted. So it still names the kind, and asks more than before.
- **By the author:** that file 19 of 19 and the type check. The 64 translate files with `toThrow` or "internal error" and three cli files (`model-stops-join`, `verdict`, `scale-bound`): 67 files, 1,663 of 1,663, exit 0. So no other row of this kind is left.
- **As landing place 1 has it, told to me by the author:** with 40c621888 joined with T-P6-767 and 775 this row was the only red of the whole translate suite (437 other files green); with T-P6-774 the whole cli suite was green (112 files, 2,913 tests).
- **Open when I write this:** the whole suites of front, translate, cli and drt on the joined head. The landing merges only when they are green.
