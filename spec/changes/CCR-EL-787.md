---
date: 2026-12-31
task: T-P6-328
---

CCR-EL-787 — T-P6-328: `Number.parseInt`, `Number.parseFloat`, `Number.isSafeInteger` and `Map.prototype.has` were opaque externals although the library had their definitions. Their calls now have call forms, so that a proof can use them.

## spec/components/006-jsnum-semantics.md

CCR-EL-787 — T-P6-328: `Number.parseInt` and `Number.parseFloat` take the call forms of the global functions, which they are. The call form `Number.isSafeInteger` over a plain number.

## spec/components/015-jscollections-semantics.md

CCR-EL-787 — T-P6-328: the call form `Map.has` over a key type that has a kind, whatever the values are.

## spec/components/013-tsl-report.md

CCR-EL-787 — T-P6-328: the example of a precondition that says what an external answers names `toLocaleString`, since `Number.isSafeInteger` is no external any more.
