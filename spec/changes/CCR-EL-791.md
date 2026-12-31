---
date: 2026-12-31
task: T-P6-786
---

CCR-EL-791 — T-P6-786: `Object.keys`, `Object.values` and `Object.hasOwn` of a string-keyed plain object were refused, although `Object.entries` of the same object had a call form.

## spec/components/007-ownership-tier1.md

CCR-EL-791 — T-P6-786: §6: `Object.keys` and `Object.values` of a string-keyed plain object are no R-Exact findings. `Object.hasOwn` of one is none where the object was made in the program and is only read there. §10: a read of a dictionary by an element of its own `Object.keys` asks nothing of the prototype.

## spec/components/015-jscollections-semantics.md

CCR-EL-791 — T-P6-786: §5: the call forms `Object.keys:record`, `Object.values:record` and `Object.hasOwn:record`.

## spec/components/016-construct-coverage.md

CCR-EL-791 — T-P6-786: the row `CallExpression` names the three forms.
