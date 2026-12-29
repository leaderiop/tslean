---
date: 2026-12-29
task: T-P6-574
---

CCR-EL-574 — T-P6-574 (TSL-S2; EL-COMP-007 §10): the writes whose target the source does not show are one assumption of the program, `a:realm.1.unshown`, with its places, and each declaration that rests on it says what it uses. A store under a key that nobody knows to an object that nobody knows is part of it and refuses nothing. A member read under such a key is none of those writes where its value ends. Part of it, too, is a write through the prototype or the constructor of an object that a class of the program is shown to have made. Tests: `packages/front/test/changed-built-in.test.ts`, `packages/front/test/shown-target.test.ts`, `packages/cli/test/function-input-register.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-574 — T-P6-574 (TSL-S2): §2.1 *A type decides nothing here*: what `typeof` showed of a name that nothing writes later is shown by the source.

## spec/components/007-ownership-tier1.md

CCR-EL-574 — T-P6-574 (TSL-S2): §10 gives the program one entry in place of one for each declaration, says where the value of a member under an unknown key ends, that `o[k] = v` on a value that nobody knows refuses nothing, nor a write through the prototype or the constructor of an object that a class of the program made, and that a name of the global object which gets its own value back is no code on it.

## spec/components/013-tsl-report.md

CCR-EL-574 — T-P6-574 (what a PROVEN rests on): §4 *An assumption of the whole program*: one entry of the register with the field `uses`, listed by every declaration and theorem that rests on it, and one printed line with the first five places.
