---
date: 2026-12-28
task: T-P6-544
---

CCR-EL-544 — T-P6-544 (TSL-S2): a call of a function of the ES library is lowered as that function only if the library's own files declare the signature that the checker chose. With `interface ReadonlyMap<K, V> { get(k: K): V }` in the program, `m.get("x")` was a `number`, and Node gives `undefined`. Such a call is refused `TSL-E214`, by the name of the function and of the file or package that adds the overload. An added iterator types the elements of a value by the library's own signatures: with `interface ReadonlyArray<T> { [Symbol.iterator](): ArrayIterator<string> }`, `Array.from(s)` of a list of numbers was a list of strings. A value of such a type is refused `TSL-E214` as an argument of a function of the library, whether or not that function iterates, and as a spread. A folder of the program that is called `typescript/lib` no longer passes for the library. Tests: `packages/front/test/library-signature.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-544 — T-P6-544: the row of `TSL-E214` has the call typed by an added overload, and what to write instead.

## spec/subset/002-supported-subset-v1.md

CCR-EL-544 — T-P6-544: TYPE-IN-3 says that a declaration from outside the library does not say what a function of the library does.
