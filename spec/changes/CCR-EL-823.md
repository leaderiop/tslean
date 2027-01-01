---
date: 2027-01-01
task: T-P6-673
---

CCR-EL-823 — T-P6-673 (TSL-S2): where the project has only a declaration of a JavaScript file, and that file, or JavaScript that it loads, loads a file of the project, the module state of that file and of the files that it imports is refused as `TSL-E244`, with the place of the load. A load under a name that is computed refuses the state of every file. Until now such state was accepted under the assumption `a:unread-code` alone, which named the JavaScript and left the reader to look into it. No code is added. What does not show as a load in the words of the file, and every package, keeps the assumption.

## spec/components/005-tsir-v0.md

CCR-EL-823 — T-P6-673: §2.1 says which JavaScript is looked into, what counts as a load and what is refused; the known limit of T-P6-521 is replaced by those that are left.

## spec/components/008-tsl-diagnostics.md

CCR-EL-823 — T-P6-673: the row of `TSL-E244` names the JavaScript that loads the file.
