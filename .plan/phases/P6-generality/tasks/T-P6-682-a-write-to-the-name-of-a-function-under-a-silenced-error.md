---
id: T-P6-682
title: "A write to the name of a function or an import under a silenced error gives a false PROVEN"
phase: P6
lane: front
status: in-progress
owner: obj-O9
claimed_at: 2026-12-30T01:37Z
size: S
priority: critical-path
depends_on: [T-P6-679]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/written-name.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P6-682 — A write to a name that cannot be written

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9; the answer to instruction 3 of T-P6-679.

## Goal
Code that reads a name is refused when the program writes to that name and TypeScript rejects the write: the name of a function, a class, a `const` or an import.

## Why
**Two false PROVEN**, run on a67099445 (T-P6-679 on 0f9ebd05b):

```ts
function g(): number { return 1 }
// @ts-ignore
g = () => 2
export const top = (): number => g()
```

`verify` exits 0 and proves that `top` answers 1. Node answers 2. The same holds when a function writes the name (`change()`, which is refused itself with TSL-E215) and `byCall` reads it. The statement of the module is refused (TSL-E242), and nothing says so at `top`. A write by a pattern (`[p] = [() => 2]`) and by the head of a loop (`for (q of …)`) are accepted too: Node gives 2, the TSIR calls the function that is written there; no theorem was run on these two.
A class is refused in these programs for another reason; a write to it is not known to be covered.

## What else a silenced error hides
About 100 programs, each with one error of TypeScript under `@ts-ignore`, were extracted and run in Node. Most are refused with a code. Besides the case above:

- **The Lean build fails, and with it the whole project; nothing false is proven.** A write to a local `const` (`a = 2`, TS2588; Node: TypeError), and `"3" === n` of a text and a number (TS2367; Node: `false`). Each needs a refusal with a code or a meaning.
- **Accepted, though Node does not load the file.** Two `default` in a `switch` (TS1113), a `const` without a value (TS1155), `const arguments` or `const eval` (TS1215), a setter with two parameters (TS1049), a rest parameter that is not the last (TS1014), a `return` in the module (TS1108), an import or an export of a name that is not there (TS2305, TS2307, TS1192, TS2304). The entry of the comment says since T-P6-311 that Node is assumed to run the file, so a theorem there has a false assumption, and is not false without one.
- **Accepted, and the emitted Lean stops there:** a function that ends without its value (TS2366). Node gives `undefined`.
- **Stopped later than the front end, with a code of the translator:** too few arguments, an argument, a result or an initial value of another type, a variable read before it has a value.

The list is one of programs tried, not of all errors that TypeScript has.

## Instructions
1. Every write to a name whose declaration is no variable that can be written (`let`, `var`, a parameter) refuses the readers of the name: by an assignment, a pattern, the head of a loop, `++`, wherever it stands. The writes are found in the source, not in the diagnostic. Look first for what T-P6-490 has for a changed built-in.
2. The two forms that fail the Lean build get a code, or a meaning that is compared with Node.
3. Decide on the programs that Node does not load: a refusal as in T-P6-679, or the entry of the comment as today. Give the reason.

## Acceptance criteria
- [ ] The programs above, each red before, with what Node does
- [ ] Every form of write, on every kind of name, against Node
- [ ] The price on the programs of `compare-outputs`
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T01:37Z · obj-O9 · todo → in-progress
- Branch `tsl/T-P6-682` on `tsl/T-P6-679` (a67099445). Reviewer: a16a6959638695214.
- The coordinator's rule, which replaces instruction 1: a name is constant for its readers only if no write to it is anywhere in the program, whatever it was declared as. A write is any target of an assignment, also in code that is refused, unread or not extracted, and under a silenced error. A reader of a written name gets what a reader of a `let` gets. The constant may stay where the write is proven to throw always, before a reader can see another value.
- Instructions 2 and 3 become a task of their own if they do not fall out of the rule.
