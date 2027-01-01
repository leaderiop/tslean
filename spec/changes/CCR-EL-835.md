---
date: 2027-01-01
task: T-P6-820
---

CCR-EL-835 — T-P6-820 (TSL-C3): a long text is accepted only where Lean takes it, so CCR-EL-817 no longer holds where it says that a text in pieces of 64 bytes elaborates at any length. Lean ends at some 7050 elements of one list, and a text was one list: of its units where it holds a lone surrogate (7046 passed, 7125 did not), of pieces of 64 bytes otherwise (260000 bytes passed, 520000 did not). Lists of many long texts failed too: 9900 different texts of 128 bytes for the time of Lean, 300 of 4096 for its recursion. The translator accepted all of these and Lean rejected the file.

What ends Lean is its code generator, which recurses over the values that ONE definition builds, whatever they belong to: some 3700 elements of a list of short texts (Lean 4.34.0), however they are divided. Five texts of 750 elements in a call pass and of 774 do not, and so it is in a record, a list, a comparison or a joined text; the same terms pass where Lean makes no code. In these elements a whole number in a list costs 2.4, a fraction about 3, a short text in a list 1.5, a short text in a concatenation 1.4. T-P6-741 had found the same limit for records.

So there is one count now, `literal-size.ts#BUILT_WHOLE`, of 1800, half of what Lean takes: a weight of 1 in a literal counts 3 (the 600 of T-P6-256 and T-P6-741), a long text the elements it is printed in, which are 8 bytes each where a run reads it and 64 otherwise, a part of a concatenation 1. Where a definition builds more, each of its long texts is a function of its own (`TsLean.piece`, whose theorem says that it is the same value), and a concatenation is written in functions of at most 256 parts. A piece of a list that is cut is a definition of its own and counted alone. Any smaller declaration keeps its text.

A tag or another constant of a type (`{ … } as const`) is written by a codec, a tag function and an encoder, each with all of its type in one definition: ten texts of 4000 bytes ended Lean there. So a tag of more than 64 bytes is a `TsLean.piece` wherever it is written (`unions.ts#tagTerm`). A codec, which no run of a constant reads, has it in pieces of 64 bytes, as has any other place from 8000 bytes on.

A text of more than 1000 such elements is now written in functions of 1024 each, as a long list literal is (`TsLean.List.ofPieces`); a shorter one keeps its form. And a long text counts among the literals of its declaration, whose limits stay 10000 and, for a computed constant, 4400. Any text weighs 1, as before, and a half more for each 64 bytes past its first 64: the largest that stands alone has some 1280000 bytes (112 of the 200 million heartbeats that Lean gives a declaration), and a list holds 6664 texts of 128 bytes. A text with a lone surrogate weighs 5 for 3 units: 6000 units are the largest, 2640 in a computed constant, so that Lean takes no longer for it than for the dearest run of a constant.

Refused now though Lean took it: a text with a lone surrogate of 6001 to 7046 units; and lists past the new weight whose texts are mostly the same, as Lean shares those. Each half in a constant of its own is accepted. A list of texts longer than 64 bytes that now weighs more than 600 is written in pieces, as any other list of that weight.

`JsSet.addM` decides whether the key is there before it hands the set on (`addM_eq`: the same function). It handed on the undecided set, so that a set of one number repeated took the square of its length: 2000 times 19.5 thousand million instructions, where the budget of a constant allows about 18, and now 7.4. The prices of the budget stay. The other steps of the library that write an undecided `if` (`JsMap.setM`, `deleteM` of both, `filterM`) were measured and grow evenly. A `Set` of one TEXT repeated stays refused between 200 and 500 elements and a `Map` between 400 and 700, for the depth of the run.

## spec/components/008-tsl-diagnostics.md

CCR-EL-835 — T-P6-820: the weight of a long text in the row of `TSL-E502`.
