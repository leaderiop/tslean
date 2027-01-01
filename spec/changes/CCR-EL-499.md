---
date: 2027-01-01
task: T-P6-474
---

CCR-EL-499 — T-P6-474: no program whose word the report repeats opens a compiled file of a proof library. Such a file is an image of Lean's memory, made by the code of the library, and can steer the program that opens it. Until now the kernel audit and the introspection opened these files themselves: behind the wall, so that they could not change anything of the user, but the report says what they find. Now a program that nobody believes opens them behind the wall and writes the declarations as plain data; when it has ended, another one, which never opens such a file, checks the form of the data strictly and writes compiled files of its own, and only these are audited, by Lean's kernel as before. An error of either of the two is a failure of the audit step. What a report says of a library is unchanged, but for the detail of the build step, which names how many declarations came over and how much was left out. The line and the module of a declaration, and the number of entries of an extension, stay the word of the first program; no theorem rests on them. The audit still opens the compiled files of `TsLean` itself. They were held against the trace beside them, which whoever replaces such a file can replace too; now each is held against a committed hash first, and is built again to compare it where it has other bytes.

## spec/components/013-tsl-report.md

§1.2: where the compiled files of a proof library are opened. §3: how the declarations come to the programs that audit, what the data does not have, its limits, what may be wrong in it, what is still trusted, and how the compiled files of `TsLean` are known.
