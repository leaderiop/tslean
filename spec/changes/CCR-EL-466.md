---
date: 2026-12-27
task: T-P6-395
---

CCR-EL-466 — T-P6-395 (soundness; TSL-S2; EL-COMP-007 revision 1.60 §6): `JSON.stringify` of a value that may be an instance of a class with a `toJSON` is refused at whatever type the value is held, and a declared exact boundary assumes that there is none.

## spec/components/007-ownership-tier1.md

CCR-EL-466 — T-P6-395 (soundness; TSL-S2) adds *An instance with a `toJSON`* to §6: `JSON.stringify` of a value that may be an instance of a class with such a method or get accessor is refused `TSL-E305`, whatever type the value is held at. `JSON.stringify(p)` of `const p: { readonly n: number } = new Named(1)` was equal in Lean to the text of `{ n: 1 }`; Node writes what `toJSON` answers. *Declared exact boundary*: the assumption says that no value in the argument has a `toJSON`, own or inherited.
