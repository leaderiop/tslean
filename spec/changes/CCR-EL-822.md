---
date: 2027-01-01
task: T-P6-810
---

CCR-EL-822 — T-P6-810 (TSL-C3): a schema constant that is read from a table (`TABLE.Denied.schema`) is schema wiring (`typeOnly`) where it is known that the table is made, though the table keeps its own code. It was refused TSL-E217. For this the rule reads a function with `const` lines before its `return`, a key that is not written out, a schema whose type is a type parameter, `HttpApiSchema.status`, and an exported table written `as const satisfies T`. New is a refusal TSL-E401 where a part that Effect needs (a schema, a list, an object, a check, a function) is not known, or is known to be something else: until now such a part gave no doubt, and the constant was silent though Node threw while it loaded. No key, node or kind of the TSIR is added, and no version.

## spec/components/011-effect-adapter.md

CCR-EL-822 — T-P6-810: §6, a part that is asked for has to be known, a schema that is read from a table, `HttpApiSchema.status`, and the names that only one release of Effect exports (refused by the type check; no new rule). The files of `effect` that are compared with the published release include those behind `HttpApiSchema` (207 for 4.0.0-rc.117).
