---
id: T-P6-533
title: "A program changes a class that Node provides without an import (`TextDecoder.prototype.decode`, `href` of `URL.prototype`), Node then loads other code, and the reader is extracted"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-28T20:42Z
size: M
priority: critical-path
depends_on: [T-P6-490]
human_gate: null
touches:
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/fixtures/panic-changed-built-in/given/input.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/node-globals.ts"
  - "packages/front/test/changed-node-globals.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - ".plan/mutation-scope.json"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/changes/CCR-EL-548.md"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
---

# T-P6-533 — Classes and objects that Node provides without an import

> **Filed 2026-12-28T17:08Z under PROTOCOL §16** by obj-O1-rev-430, for O1 (no false result), on the coordinator's order. Found in the review of T-P6-522. obj-O5 builds it after T-P6-490.

## Goal
A program that writes on a class or an object of Node's global object is refused where it holds state, as a program with code that nobody read is.

## Why
Node's loader uses the public classes of the global object. After such a write a plain `import()` gives other code than the file that was read.

`a.ts`:
```ts
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
```
Each of these runs in another module before `a.ts` is imported for the first time. Node 26.13.0 then reads 2, and `read` is extracted with 1:

1. ```ts
   const old = TextDecoder.prototype.decode
   ;(TextDecoder.prototype as any).decode = function (this: any, ...a: any[]) { return (old as any).apply(this, a).replace("v: 1", "v: 2") }
   ```
2. ```ts
   const d = Object.getOwnPropertyDescriptor(URL.prototype, "href")!
   Object.defineProperty(URL.prototype, "href", { ...d, get(this: any) { return d.get!.call(this).replace("/a.ts", "/z.js") } })
   ```
   Here `z.js` is a file beside the program that nobody read, with `v: 2`.
3. The same with `pathname` in place of `href`.

Seen at 38b44d002 (T-P6-522) and at 36d3b4e54 (T-P6-490): neither task covers it. `Buffer.prototype.toString` written and `globalThis.TextDecoder` replaced did not change what was loaded on 26.13.0; the second is refused at 36d3b4e54. Node 22.22.0 was not tried.

## Decided by the coordinator, 2026-12-28
1. A write on a class or an object that Node provides without an import (`TextDecoder`, `URL`, `Buffer`, `fetch`, the timers, `structuredClone` and so on) counts as code that nobody read.
2. The list is the global object of Node 22.22.0 and 26.13.0 without the built-ins of the language. A test lists the globals of the running Node and fails on one that nobody decided, as T-P6-522 does for exports.
3. Until this lands, EL-COMP-005 §2.1 names it as a known limit. That sentence comes with T-P6-522.

## Instructions
1. The three programs as rows, red on main, each run in Node.
2. The list and its test. A name that is in the global object of one version only is on the list too.
3. The way to the object is the one of T-P6-490: other names, patterns, `Object.assign`, `defineProperty`, `Reflect.set`, a key that nobody knows, `prototype` and `constructor` of a value, an object handed on. No second way beside it.
4. What a change does is the one of T-P6-522: it reaches the state of every module.
5. The classes that a module of Node exports are the same objects (`URL` of `node:url`, `Buffer` of `node:buffer`, `TextDecoder` of `node:util`): a write through the import counts too.
6. The rule in EL-COMP-005 §2.1 and EL-COMP-007 §10, with the next free CCR number at the claim; the known limit goes.

## Measure first
Tests often replace `globalThis.fetch` or a timer. Count in the 702 programs, qadi, tempo and zod which functions the rule takes away, and tell the coordinator before a recording changes or the rule is softened.

## What the reviewer will attack (a868d9042a7000864)
- The write through another name, a subclass, `Object.getPrototypeOf(new URL("a:b"))`, `new URL("a:b").constructor.prototype`, and through the import of the same class.
- A class whose type comes from the `DOM` library, from `@types/node`, or from a `declare` of the project.
- A global that only one version of Node has, and one that a flag adds.
- A class of the program with the same name (`class URL {}` in a module) stays harmless, and so does a use without a write.

## Acceptance criteria
- [ ] The three programs and each way of instruction 3 are refused, and the message names the place
- [ ] A test fails when the running Node has a global that nobody decided
- [ ] Reading and calling these classes, and an own class with such a name, stay extracted
- [ ] Each changed recording, golden and census number has a cause
- [ ] The known limit of T-P6-522 is gone from EL-COMP-005 §2.1
- [ ] Hand-applied mutants of each new branch are killed
- [ ] Step 89 green for both libraries
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T20:42Z · obj-O5 · todo → claimed
- Branch `tsl/O5-node-globals`, on T-P6-490. The change of the spec is CCR-EL-548. Reviewer: a868d9042a7000864.
