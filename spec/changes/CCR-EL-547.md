---
date: 2026-12-28
task: T-P6-560
---

CCR-EL-547 — T-P6-560 (TSL-S2): a cast, an `any`, a type predicate or an overload handed a kept constant to code that writes it, and the front end believed the type. No type decides that any more: a constant is judged by its declaration, any other value by the way the source makes it. Where only a type says that a value is no function, the declaration has an assumption that says so, and a type that a function fits says nothing (`{ length: number }`). A text that is one only by its type always has the assumption. The type of a call says something only where the program names a function of the library without a cast, and the signature is the library's own. A file that TypeScript itself does not ship is a claim, of a package too. One function answers for every rule whether a type at a use is believed; the object of a member that is the library's by a type alone (`xs.map`) had no assumption before. A theorem about what reads a constant that holds an object rests on the callers of every declaration through which a wrong value comes into the program. The check of the module state runs until nothing more is refused. Tests: `packages/front/test/types-that-lie.test.ts`, `packages/cli/test/proven-limits.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-547 — T-P6-560: §2.1 says what stands in the place of a type, when the receiver of a member of a text is one, and which case is an assumption.

## spec/components/013-tsl-report.md

CCR-EL-547 — T-P6-560: §4 has the way of an object under a type that says it is a text, and the entry that covers it. The entry has `state`, the constants a wrong value could change and the declarations it could come through, and a theorem has `reads`, those of them that its statement reaches. §7: the combined report copies the constants of `c:callers`, and a theorem that reaches one of them has to list the entry.
