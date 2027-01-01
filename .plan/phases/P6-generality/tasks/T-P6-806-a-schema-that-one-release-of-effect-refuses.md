---
id: T-P6-806
title: "A schema constant is accepted without a code although one release of Effect refuses its limit or its text, or gives another text than its type says"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2027-01-01T07:33Z
size: M
priority: critical-path
depends_on: [T-P6-802]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/adapters/effect-schema.ts"
  - "packages/front/test/schema-load.test.ts"
  - "packages/front/test/fixtures/schema-load/**"
  - "fixtures/provenance/*schema-load*"
  - "scripts/effect-releases.mjs"
  - "scripts/effect-releases-programs.mjs"
  - "tests/effect-releases.test.ts"
  - "vitest.config.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-818.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-818
---

# T-P6-806 — A schema that one release of Effect refuses

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O9, on the order of the coordinator. Found in the comparison of T-P6-805. It is built on T-P6-802; reviewer a4acaf9379d5cf3d7.

## Goal

A constant is schema wiring (`typeOnly`, no code) only when each function that its initializer calls is known to end, with these arguments, in every release of Effect that we compared, and to give what the type says.

## Why

Compared on 2027-01-01 at da15da2e9, `effect` 4.0.0-rc.117 and 4.1.2, each program in Node and through the front. In each case the constant is `typeOnly` without a code.

| Program | rc.117 | 4.1.2 |
|---|---|---|
| `S.String.check(S.isMaxLength(Infinity))`, the same with `NaN`, and a limit from a constant | loads | the module fails to load: `RangeError: Expected a finite number` |
| the same for `isMinLength`, `isMinSize`, `isMaxSize`, `isMinProperties`, `isMaxProperties` | loads | `RangeError` |
| `S.Literal(Str.snakeToCamel("a_"))` | the module fails to load: `TypeError` | loads |
| `S.Literal(Str.capitalize("\u{10428}x"))`, whose type is `"\u{10400}x"` | accepts only `"\u{10428}x"` | accepts only `"\u{10400}x"` |
| `S.Number.annotate({ examples: Array.range(1, 1_099_511_627_776) })` | `RangeError` | `RangeError` |
| `S.Literal(Str.trim("\u00a0a"))`, whose type is the text with the space | accepts only `"a"` | accepts only `"a"` |

`toUpperCase` and `toLowerCase` give another text than their type for a letter that only Node or only TypeScript has in its table. `uncapitalize` differs between the releases in the same way as `capitalize`. `withArrayLengthConstraints`, which was in this table, is declared in neither release, so no typed program calls it. The wider condition of `Schema.Record` belongs to T-P6-802.

## Plan

1. Every function on the quiet lists and on `ARRANGES` is called with hard arguments on both releases: empty text, lone surrogates, letters outside the basic plane, `NaN`, both infinities, `-0`, negative and fractional numbers, empty lists, double keys. What is found goes into this task.
2. A limit of a check is quiet only when it is known to be finite.
3. `snakeToCamel` is quiet only for a text that is known, and known to load in both releases.
4. For `capitalize` and `uncapitalize` no value is stated that one of the releases contradicts.
5. The comparison stays as a script that takes the folders of two releases, with tests.

## Acceptance criteria

- [x] Each row of the table has a code, and its neighbour that loads in both releases has none
- [x] The handoff names each function that was called with hard arguments, and what was found
- [x] `npx vitest run packages/front/test/schema-load.test.ts` → exit 0
- [x] `npx vitest run tests/effect-releases.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T07:33Z · obj-O9 · todo → review
- Did: a schema constant is wiring only where the lengths, texts and ranges that it gives are known, both releases of Effect take them and the text is the one that its type says (`effect-schema.ts`: `finite`, `bothFinite`, `ARRANGED` with `ofText`; what `map` and `evolve` hand on, spread arguments and computed keys are followed). Else it is refused TSL-E401. `scripts/effect-releases.mjs` compares two releases over the same programs. Spec: EL-COMP-011 §6 (CCR-EL-818).
- Acceptance: `npx vitest run packages/front/test/schema-load.test.ts` exit 0, `npx vitest run tests/effect-releases.test.ts` exit 0.
- Tree: 19729d4c8c16578c01bd4bede73e0ab5456a498c; base 1f6eb6c1a (T-P6-802)
- Baseline-only: no
- Called with hard arguments (empty texts, half pairs, letters of two code units, `NaN`, the infinities, `-0`, negative and fractional numbers, empty lists, double keys) on 4.0.0-rc.117 and 4.1.2, 1,944 calls:
  - `Schema` (133): Array, Chunk, Class, Defect, Enum, Error, ErrorInstance, HashMap, HashSet, Literal, Literals, NonEmptyArray, NullOr, NullishOr, Opaque, Option, OptionFromNullOr, OptionFromNullishOr, OptionFromOptional, OptionFromOptionalKey, OptionFromUndefinedOr, ReadonlyMap, ReadonlySet, Record, Redacted, Result, Struct, StructWithRest, TaggedClass, TaggedError, TaggedStruct, TaggedUnion, TemplateLiteral, Tuple, TupleWithRest, UndefinedOr, Union, UniqueArray, abort, and, annotate, annotateKey, brand, check, declare, declareConstructor, decode, decodeTo, encode, encodeKeys, encodeTo, fieldsAssign, flip, fromBrand, fromJsonString, instanceOf, isBase64, isBase64Url, isBetween, isBetweenBigInt, isBetweenLength, isBetweenProperties, isBetweenSize, isCapitalized, isEndingWith, isEndsWith, isFinite, isGUID, isGreaterThan, isGreaterThanBigInt, isGreaterThanOrEqualTo, isGreaterThanOrEqualToBigInt, isIncludes, isIncluding, isInt, isInt32, isLengthBetween, isLessThan, isLessThanBigInt, isLessThanOrEqualTo, isLessThanOrEqualToBigInt, isLowercased, isMaxLength, isMaxProperties, isMaxSize, isMinLength, isMinProperties, isMinSize, isMultipleOf, isNonEmpty, isPattern, isPropertiesLengthBetween, isSizeBetween, isStartingWith, isStartsWith, isStringBigInt, isStringFinite, isStringSymbol, isTrimmed, isULID, isUUID, isUint32, isUncapitalized, isUnique, isUniqueKey, isUppercased, makeFilter, makeFilterGroup, mapElements, mapFields, mapMembers, mutable, mutableKey, optional, optionalKey, pick, pipe, readonlyKey, refine, required, requiredKey, suspend, tag, tagDefaultOmit, toEncoded, toTaggedUnion, toType, transform, withConstructorDefault, withDecodingDefault, withDecodingDefaultKey, withDecodingDefaultType, withDecodingDefaultTypeKey
  - `Array` (9): append, appendAll, make, map, of, prepend, prependAll, range, reverse
  - `Function` (4): constant, flow, identity, pipe
  - `Option` (5): isNone, isSome, map, none, some
  - `Record` (3): keys, map, values
  - `String` (8): camelToSnake, capitalize, concat, snakeToCamel, toLowerCase, toUpperCase, trim, uncapitalize
  - `Struct` (11): assign, evolve, evolveEntries, evolveKeys, keys, map, mapOmit, mapPick, omit, pick, renameKeys
  - `Tuple` (10): appendElement, appendElements, evolve, make, map, mapOmit, mapPick, omit, pick, renameIndices
  - `SchemaGetter` (26): BigInt, Boolean, Date, Number, String, camelToSnake, capitalize, checkEffect, fail, forbidden, omit, passthrough, passthroughSubtype, passthroughSupertype, required, snakeToCamel, succeed, toLowerCase, toUpperCase, transform, transformEffect, transformOptional, transformOptionalEffect, trim, uncapitalize, withDefault
  - `SchemaTransformation` (12): capitalize, passthrough, passthroughSubtype, passthroughSupertype, snakeToCamel, toLowerCase, toUpperCase, transform, transformEffect, transformOptional, trim, uncapitalize
  - `Effect` (6): catch of a cause, catchTag of a cause, flatMap of a cause, map of a cause, option of a cause, result of a cause
- Found, and what the front does:
  - `isMinLength`, `isMaxLength`, `isMinSize`, `isMaxSize`, `isMinProperties`, `isMaxProperties`: 4.1.2 throws for a limit that is not finite. The limit has to be known and finite. `isLengthBetween`, `isSizeBetween`, `isPropertiesLengthBetween` are in rc.117 only; both limits have to be known and finite.
  - `snakeToCamel`: rc.117 throws where no letter follows an underscore. The text has to be known, with one.
  - `capitalize`, `uncapitalize`: the releases differ for a first letter of two code units; both and the type copy the rest of the text. The first letter has to be known and not above U+017F.
  - `toUpperCase`, `toLowerCase`: Node and TypeScript have different tables for new letters. The text has to be known, with no letter above U+017F.
  - `trim`: takes away more than its type does (a no-break space, U+FEFF, a form feed). The text has to be known, with none of these at its ends.
  - `Array.range`: both throw for a list that is too long. Both ends have to be known, less than a million apart.
  - `Record`: rc.117 takes no key twice and no enum as a key, 4.1.2 no optional value under an index signature. The stricter condition of each is in T-P6-802.
  - `catch`, `catchTag`, `result`, `option` of an Effect from outside that ends with a failure and a defect: rc.117 handles the failure, 4.1.2 keeps the defect. Named by the assumption of T-P6-804. No other row and no other function differs.
- Comparison: 1,000 random effects (also against the model of them) and 1,000 random schemas, seed 1, and 3,000 of each with seed 7 on an older head: no difference outside the list in the script.
- On qadi (run by the reviewer): 4,449 rows of core, http, react and audit have the same status and codes at 3aaecbf8d as at e3b9b9e57 (T-P6-802 alone). Messages were not compared.
- Probes: 17 mutants by hand, each red in `schema-load.test.ts`, which is green without them. They ran at 46d6095b4, the same two commits by `range-diff`.
- Panic sweep: not run on this head. The commits add no question to TypeScript (no new call of the adapter in the diff), so the sweep has no new place to ask at.
- Regenerated artifacts: none. `record-tsir --check` at 0ce194905: one stale recording, from T-P6-802 alone.
- Not run: the whole front, translate and cli suites, `pnpm check`; they come from the gate.
- Flakes: none
- Evidence: 530ef597a, dd8899c50
- Deviations: `withArrayLengthConstraints`, in the first table of the task, is in neither release's declarations, so there is no row for it.
- Open: refused though harmless: letters without case or of another script, and a limit that is finite and not read (EL-COMP-011 §6). A value whose type says that it is a schema is believed (T-P6-810).
- Review: a4acaf9379d5cf3d7 said yes for 0885da06f, no finding left. The two commits are equal to those by `range-diff`.
- Claim: the claim is in this commit, since T-P6-802 is done on its branch and not yet on main.
- Next: `done` by the reviewer, then the gate of landing place 1.

### 2027-01-01T08:33Z · obj-O1 (reviewer) · review → done (1b7e2c916)
- **Read:** the whole difference to T-P6-802 (1f6eb6c1a), the script that compares two releases, its programs and the handoff. My findings are repaired, the last one that `capitalize` and `uncapitalize` refused more than they have to. None is left.
- **Own checks:** about 60 programs of mine on effect 4.0.0-rc.117 and 4.1.2 and through the front: none is accepted without a code where a release refuses it or gives another text than its type. The table of letters up to U+017F agrees with Node in 4,608 rows, and my wrong control row fails. qadi, 4,449 rows: the same status and codes at 3aaecbf8d as with T-P6-802 alone. `schema-load` and `effect-releases` are green at 3aaecbf8d, 16 tests. I ran none of the 17 mutants; they are the author's.
- **Refused though harmless,** named in EL-COMP-011 §6: a letter without case or of another script, and a finite limit that is not known. A value whose type wrongly says that it is a schema is believed (T-P6-810).
- **Suites: run by landing place 2, not by me,** on 6fd5ce070, 08:54 to 09:32 local time, joined with T-P6-511 and T-P6-804. The two commits of this task are equal there and on the merge head e755df514 by `git range-diff`. Green: front 401 files, 23,507 tests (396 files run, 5 taken over); translate 460 files, 5,861 (456 and 4); cli 128 files, 3,125 (119 and 9); drt 51 files, 1,114 and 1 skipped. In them `schema-load` has 10 tests and `effect-releases` 7.
- **The panic sweep,** which the author had not run, is green there: `lower-panic-fixtures` 339 tests, `lower-panic` 154, `lower-panic-classes` 118, `lower-panic-queries` 42.
- **One check was red there,** `gate-readers`: a missing list entry for a new test of T-P6-804, not of this task. It is repaired on e755df514; the short hold on that head had not ended when this was written, and place 2 does not merge before it is green.
- **My yes covers** the commits of this task and not the joined tree.
- **Not run:** `pnpm check` (the sentinel, §9.2) and mutation tests.
