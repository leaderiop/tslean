---
date: 2026-12-27
task: T-P6-407
---

CCR-EL-443 — T-P6-407 (soundness; TSL-S2; EL-COMP-005 revision 1.48, EL-COMP-011 revision 1.25, EL-COMP-013 revision 1.33): a value is taken from what the program writes, never from a literal type, which a cast or a type predicate may claim. It holds for the number an external is given, the depth of `Array#flat`, the name of a member called while a module loads and a tag written as a side of `&&`. Thirteen programs that gave a wrong value or a false statement, three of them with a proof in Lean, are refused or leave the model

## spec/components/011-effect-adapter.md

CCR-EL-443 — T-P6-407 (soundness; TSL-S2): in §12 the depth of `xs.flat(d)` is the one the program writes. With `(n + 1) as 1`, or a parameter `d: 1`, the type counted a level that nothing checks; such a call is refused `TSL-E214`

## spec/components/013-tsl-report.md

CCR-EL-443 — T-P6-407 (soundness; TSL-S2): in §3 a number is part of an external's name only where the program writes it. A literal type that a cast or a predicate claims fixed it before: Lean proved that `Math.sin((200 / 7) as 0.5) < Math.sin(0.5)` never holds, and it holds. The sign of `const z = -0` is known now, so a call that reads it is accepted
