---
date: 2027-01-01
task: T-P6-847
---

CCR-EL-853 — T-P6-847, a module whose loading always fails at a read that comes too early (TSL-S2; EL-COMP-007 §9): only the constant that reads too early was refused, and the functions beside it were accepted and proved, though nobody can ever call them. Now every declaration of the module, and of each module that surely loads it, is refused `TSL-E242`, as after a `throw` at module level. In an import cycle this holds when the loading fails from every file of it. A `throw` in a function that module level surely calls counts as well.

Also an import cycle through code that is not of the program (§2.1 of EL-COMP-005): a package, or JavaScript of the project, that loads a file of the project gave a constant that Node computes from `undefined`, and it was accepted. The front end now reads packages as it read the JavaScript of the project, and what they load of the program enters the one graph on which `TSL-E249` works. `TSL-E244` refuses the state of files that a package is seen to load. `a:unread-code` says that no such code loads a file of the project, and stands also on what rests on the order of loading, where a package loads a bundle of the project too.

## spec/components/005-tsir-v0.md

CCR-EL-853 — T-P6-847: the sentence on statements at module level names the early read beside the `throw`. §2.1: the words of `a:unread-code`, packages in *JavaScript of the project that loads the project*, and the paragraph *Code that is not of the program loads files too* under *An import cycle*, in place of the known limit.

## spec/components/007-ownership-tier1.md

CCR-EL-853 — T-P6-847: §9, *A loading that always ends with an error*: which code surely runs, what has no value yet, the cycles, and the limit.
