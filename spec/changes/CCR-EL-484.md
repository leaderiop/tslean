---
date: 2026-12-28
task: T-P6-458
---

CCR-EL-484 — T-P6-458 (TSL-C3; ADR-EL-024; EL-COMP-018 revision 1.19): a type that reaches itself has one Lean type in the program, in `<Root>.Shapes`, whatever it is called and wherever it is declared. Two modules that declared equal ones had two, a value of one was refused at the other (`TSL-E512`), and the order of the imports decided which of three names a use had. The text of a module depends on no module that it does not import. **For hand-written proofs:** the fields of such a record are now in the order of their names. Build a generated record by its field names, never by position. Test: `packages/translate/test/equal-recursive-types.test.ts`

## spec/components/009-discriminated-unions.md

CCR-EL-484 — T-P6-458: a new section, "A type that reaches itself": such a type has one Lean type in the program, in `<Root>.Shapes`, whatever it is called and wherever it is declared, and its fields are in the order of their names. Two equal ones of two modules are no longer two Lean types

## spec/components/013-tsl-report.md

CCR-EL-484 — T-P6-458: §3, *About*: a theorem or a definition that names a declaration of `<Root>.Shapes` is about the types of the program that are names of it. Before, such a type got no theorem at all
