---
id: T-P6-568
title: "The 54 mutants of T-P6-490 that can only refuse more, add an entry or change a text are run by hand"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-29T17:29Z
size: S
priority: normal
depends_on: ["T-P6-490", T-P6-653]
human_gate: null
touches:
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/changed-built-in.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-568 — The harmless mutants of the changed built-ins

> **Filed 2026-12-28T20:43Z under PROTOCOL §16** (O5) by obj-O5, on the coordinator's order. Reviewer: a868d9042a7000864, who agreed to the division.

## Goal
Each guard of `built-in-writes.ts`, `built-in-source.ts` and `changed-built-in.ts` whose loss costs a user a function or a clear message has a row that shows it.

## What was found
T-P6-490 has 302 mutants by hand. The 248 that can let a false result through are run before it lands. The 54 below can not: each makes the rule refuse more, adds an entry, or changes a message, an order or the time.

## Instructions
1. After the landing, at low weight, beside no gate: `scripts/hand-mutants.mjs`, for each mutant only the rows that reach the line.
2. A survivor gets a row, or its code goes if it does nothing, or a reason stands here. One that turns out to let a false result through is a critical task at once.

## The list
- foreign-wants, built-in-writes.ts: `if (this.#wantsFunction(call, index)) return` becomes (nothing)
- foreign-dropped, built-in-writes.ts: `outermost(call).parent?.kind === SyntaxKind.ExpressionStatement ||` becomes (nothing)
- v-base-class, built-in-source.ts: `if (this.classOf(base) !== undefined) return []` becomes (nothing)
- v-this, built-in-source.ts: `if (this.thisOf(at) !== undefined) return [] break` becomes `break`
- v-new, built-in-source.ts: `if (this.classOf(view(at).expression!) !== undefined) return [] break` becomes `break`
- v-held-own, built-in-source.ts: `if (this.classOf(at) !== undefined || (at.kind` becomes `if ((at.kind`
- v-plain-object, built-in-source.ts: `part.side === "instance" && part.owner === "Object" ? [] :` becomes (nothing)
- escape-first, built-in-writes.ts: `.slice(0, 1).map` becomes `.map`
- global-write-side, built-in-writes.ts: `this.#receiving.length > 0 && place.part.side === "static" &&` becomes `this.#receiving.length > 0 &&`
- whole-gets-real, built-in-writes.ts: `place.part.side === "instance" && place.isReal()) this.#getsAny` becomes `place.part.side === "instance") this.#getsAny`
- whole-gets-escaped, built-in-writes.ts: `place.part.owner !== ESCAPED && place.part.side === "instance"` becomes `place.part.side === "instance"`
- stored-empty, built-in-writes.ts: `(initializer !== undefined || node.parent?.parent?.kind !== SyntaxKind.VariableStatement)` becomes `true`
- readout-open, built-in-writes.ts: `|| (of !== undefined && !this.#source.valueAt(of).isOpen)) return` becomes `) return`
- write-update, built-in-writes.ts: `|| up.kind === SyntaxKind.PrefixUnaryExpression || up.kind === SyntaxKind.PostfixUnaryExpression) return` becomes `) return`
- descriptor-owner, built-in-writes.ts: `&& (place.part.owner === "Object" || place.part.owner === SOME)) this.#gives` becomes `) this.#gives`
- described-empty, built-in-writes.ts: `if (isShown && found === undefined) this` becomes `if (false) this`
- module-local, built-in-writes.ts: `at.kind === SyntaxKind.Block || at.kind === SyntaxKind.Parameter ? undefined : at.parent` becomes `at.kind === SyntaxKind.Parameter ? undefined : at.parent`
- mi-message, module-init.ts: `` received !== undefined ? `: it puts `` becomes `` false ? `: it puts ``
- msg-from, changed-built-in.ts: `change.from === undefined ? ""` becomes `true ? ""`
- n-write-code, built-in-writes.ts: `if (!isCode || part.owner === ESCAPED` becomes `if (part.owner === ESCAPED`
- n-write-escaped, built-in-writes.ts: `if (!isCode || part.owner === ESCAPED || !isReal()` becomes `if (!isCode || !isReal()`
- n-write-real, built-in-writes.ts: `part.owner === ESCAPED || !isReal() || this.#putsBack` becomes `part.owner === ESCAPED || this.#putsBack`
- n-write-back, built-in-writes.ts: `|| !isReal() || this.#putsBack(part, name, value)) return` becomes `|| !isReal()) return`
- n-script, built-in-writes.ts: `if (isScript(file)) this.#declaredAgain(file)` becomes `this.#declaredAgain(file)`
- n-script-init2, built-in-writes.ts: `&& (initializer !== undefined || node.parent?.parent?.kind !== SyntaxKind.VariableStatement))` becomes `)`
- n-member-script, built-in-writes.ts: `isScript(fileOf(name)) && (fn.kind` becomes `(fn.kind`
- n-open-member, built-in-writes.ts: `owner === GLOBAL_OWNER && (member === undefined || member === named)` becomes `owner === GLOBAL_OWNER`
- n-global-first, built-in-writes.ts: `(member === undefined || isGlobalName(member)) && this.#isOpen(place)) this.#record(GLOBAL` becomes `(member === undefined || isGlobalName(member))) this.#record(GLOBAL`
- n-global-side, built-in-writes.ts: `if (place.part.side === "static" && (member === undefined || isGlobalName(member))` becomes `if ((member === undefined || isGlobalName(member))`
- n-global-name, built-in-writes.ts: `if (place.part.side === "static" && (member === undefined || isGlobalName(member)) && this` becomes `if (place.part.side === "static" && this`
- n-proto-side, built-in-writes.ts: `if (this.#receiving.length > 0 && place.part.side === "static" && (member === undefined || INSTANCE` becomes `if (this.#receiving.length > 0 && (member === undefined || INSTANCE`
- n-open-skip, built-in-writes.ts: `if (!this.#isOpen(place)) return` becomes (nothing)
- n-bytype-named, built-in-writes.ts: `if (isOpen && named === undefined) write(any)` becomes `if (isOpen) write(any)`
- n-readout-open, built-in-writes.ts: `|| (of !== undefined && !this.#source.valueAt(of).isOpen)) return` becomes `) return`
- n-takes-member, built-in-writes.ts: `.some(([owner]) => isMemberOf(owner, place.part.side, member)))) this.#getsAny(at)` becomes `.length > 0)) this.#getsAny(at)`
- n-mi-builds, module-init.ts: `const received = builds.length === 0 ?` becomes `const received = true ?`
- c-value-seen, built-in-source.ts: `value === at || seen.has(at)` becomes `value === at`
- g-packages, built-in-writes.ts: `if (this.#usesPackages()) {` becomes `if (true) {`
- g-new-only, built-in-writes.ts: `.filter(([key]) => !changes.has(key))` becomes (nothing)
- g-receiving-real, built-in-writes.ts: `receiving: receiving.length > 0 ? [] : this.#receiving }` becomes `receiving: this.#receiving }`
- g-rec-side, built-in-writes.ts: `if (place.part.side === "static" && (name === undefined || isGlobalName(name))) this` becomes `if (name === undefined || isGlobalName(name)) this`
- g-rec-name, built-in-writes.ts: `if (place.part.side === "static" && (name === undefined || isGlobalName(name))) this` becomes `if (place.part.side === "static") this`
- p-declared, built-in-writes.ts: `(!isDeclaredName(node) || node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment) && (this.#packageOf(node)` becomes `(this.#packageOf(node)`
- p-other, built-in-writes.ts: `(isOfAnotherFile(this.#source.importOf(node)) &&` becomes `(this.#source.importOf(node) !== undefined &&`
- p-here, built-in-writes.ts: `(isOfAnotherFile(this.#source.importOf(node)) && !this.#isDeclaredHere(node))` becomes `isOfAnotherFile(this.#source.importOf(node))`
- p-require-here, built-in-writes.ts: `(textOf(node) === "require" && !this.#isDeclaredHere(node))` becomes `textOf(node) === "require"`
- p-load-own, built-in-writes.ts: `&& !/^[./#]/.test(this.#source.valueOf(view(node.parent).arguments![0]) ?? "")` becomes (nothing)
- p-export-type, built-in-writes.ts: `return !isTypeOnly && from` becomes `return from`
- p-export-from, built-in-writes.ts: `from !== undefined && !/^[./#]/.test(from)` becomes `from !== undefined`
- p-export-local, built-in-writes.ts: `const from = textOf(moduleSpecifier)` becomes `const from = textOf(moduleSpecifier) ?? "x"`
- d-null, built-in-source.ts: `NO_OBJECT.some((fact) => adapter.typeFacts(part).has(fact)) || this.#hasMember(part, name)` becomes `this.#hasMember(part, name)`
- u-state, changed-built-in.ts: `.filter((decl) => holdsState.has(decl.id))` becomes (nothing)
- u-order, changed-built-in.ts: `{ ...ifGiven, changes: inFileOrder(ifGiven.changes) }` becomes `ifGiven`
- x-module, extract.ts: `ofBuiltIns.filter((assumption) => assumption.span.file === module.path)` becomes `ofBuiltIns`

## Acceptance criteria
- [ ] Each of the 54 is killed or has its reason here
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
