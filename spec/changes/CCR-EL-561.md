---
date: 2026-12-28
task: T-P6-561
---

CCR-EL-561 — T-P6-561 (TSL-S2): an element read that the checker types by a member which the program or a package adds to a type of the library is refused `TSL-E214`, by the key and by the name of the file or package. With `interface ReadonlyArray<T> { 5: T }`, `xs[5]` was a `number`: for a list that is too short the program ended where Node gives `undefined`; with `interface String { 0: "a" }`, `s[0]` was typed `"a"` for any string. An array pattern that takes such an element is refused too, and so is an element read of a number or a boolean, which only an added declaration types. What a type of the program claims beside one of the library (`ReadonlySet<string> & { readonly 0: string }`) is no added member and is judged as before. Reads by another key, or by an index the program does not fix, are as before. Tests: `packages/front/test/library-added-element.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-561 — T-P6-561: the row of `TSL-E214` has the read of an added element.

## spec/subset/002-supported-subset-v1.md

CCR-EL-561 — T-P6-561: TYPE-IN-3 says that no value of the library has an added member with a number for a name.
