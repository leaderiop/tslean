---
date: 2027-01-01
task: T-P6-860
---

CCR-EL-860 — T-P6-860, every file that Node does not load is refused (TSL-S1; EL-COMP-008): the Node that runs ts-lean is asked whether it reads the JavaScript of each file, as the compiler writes it and in the form in which Node loads it. The compiler gets only those options of the project that are about JavaScript, so this run writes nothing into the folder of the project. Until now an error of TypeScript under `// @ts-ignore` was refused by a list of numbers, and 148 of 693 programs that Node refuses were accepted: an invalid regular expression, a `break` outside of a loop, a modifier in a wrong place. JavaScript of the project is asked about as it stands too, and the entry `a:files.1` names it where it has an `export` and is said to be CommonJS. `TSL-E015` also refuses a declaration at the top of a CommonJS file with a name that Node gives to every one (`const module = …`), which TypeScript takes without a word, and `TSL-E016` a name that leads only back to itself.

## spec/components/008-tsl-diagnostics.md

CCR-EL-860 — T-P6-860: the rows of `TSL-E015`, points 9 to 11, and of `TSL-E016`.
