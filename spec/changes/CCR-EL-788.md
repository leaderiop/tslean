---
date: 2026-12-31
task: T-P6-325
---

CCR-EL-788 — T-P6-325: five declarations that do no harm are extracted: a parameter of a constructor with a default or a pattern, a default export of a function without a name, a type declared in a body, a module-level `let` that nothing in the program writes, and a file whose name the generated Lean has for itself.

## spec/components/008-tsl-diagnostics.md

CCR-EL-788 — T-P6-325: `TSL-E230` no longer names the parameters of a constructor; `TSL-E231` says which module-level `let` it refuses; `TSL-E510` no longer refuses a keyword of Lean or a module of the layout, whose name gets a `_`.

## spec/components/013-tsl-report.md

CCR-EL-788 — T-P6-325: a reserved Lean module is no reason for `TSL-E510`.

## spec/components/016-construct-coverage.md

CCR-EL-788 — T-P6-325: `InterfaceDeclaration` and `TypeAliasDeclaration` in a body, an anonymous default function for its importers, a module-level `let`.
