> Coverage study of 2026-12-26, measured at 71744b2c2. Its research notes stay on the owner's machine (`research_notes/TypeScript full coverage for TSLean/`). Tasks: [D-31](../../.tasks/decisions/D-31-coverage-programme.md).

# Cover all TypeScript: issues, design, roadmap

**No tool can prove things about every TypeScript program, but ts-lean can accept almost all ordinary TypeScript if it adds seven pieces of semantics and keeps about a dozen permanent refusals.** Today 124 of 525 declarations (23.6 %, measured) in the three scored libraries go end to end. With every planned feature the ceiling is 387 of 525 (73.7 %, upper bound). The open P6 tasks alone reach at most 131 of 525 (25.0 %, upper bound). Before any new feature, one problem comes first: **`ts-lean verify` reported 25 false statements as PROVEN on 26 December 2026**, and 19 closed programs had a Lean value that is not Node's value. The 60 % goal also conflicts with two present rules: without `any` the ceiling is 240 of 525 (45.7 %), and without shared mutable objects it is 266 of 525 (50.7 %), while the goal needs 315. The recommended order is: stop the false proofs, give each TypeScript type one Lean type, accept everyday syntax and calls, then state, then numbers and library, then classes with a heap, then `any`, then real `async`.

**Marks on numbers.** *Measured* means that a tool was run. *Upper bound* means that a simulation assumed every known reason solved, so the real result is lower. *Estimate* means that it rests on a reading or a heuristic. *Inference* is a conclusion that nobody tested. All measurements used the pinned tool at commit 71744b2c2, Node 26.13.0 and Lean 4.34.0, on 26 December 2026. Task states were read at commit 39caed241 the same day.

**Words used in this report.**

| Word | Meaning here |
|---|---|
| TSIR | The intermediate form between TypeScript and Lean. `extract` writes it, `translate` turns it into Lean |
| Declaration | One function, constant, class, interface or type alias. It is the unit of the score |
| End to end | Extracted, translated, and accepted by Lean. It does not mean "tested" or "proved correct" |
| Fault | The Lean model stops and says "I do not know". Safe: nothing is claimed for that run |
| Wrong value | A program without inputs gives one value in Node and another in Lean |
| False statement | Lean proves a sentence about a function, and Node contradicts it |
| Opaque external | A library call that Lean knows only by name. Lean assumes one thing: equal arguments give equal results |
| Assumption | A sentence in the report that must be true for the theorem to say something about the real program |
| Heap | A model of memory with addresses, so that two names can point to one object |
| Hole | An unsupported expression inside an accepted function. The rest is still translated |
| Yield point | A place where other code can run. In plain JavaScript this is an `await` |
| Refinement | A proof that all behaviours of the code are behaviours of a simpler model |
| Frame | A sentence that says what a function does *not* change |
| Differential test (DRT) | The same function runs in Node and in Lean on the same inputs, and the results are compared |

---

# 1. The one-page answer

**Can we cover everything?** Not everything. Almost all *ordinary* TypeScript can be **accepted with a precise meaning**. A small set of features can never be verified, because the code does not exist before the program runs, or because the result belongs to another machine. A third group can be accepted only with a written contract: `fetch`, the file system, npm packages, the DOM.

**What is needed.** Seven pieces of semantics are missing, and no number of small tasks replaces them.

| # | Missing piece | What it opens | Size |
|---:|---|---|---|
| 1 | A call of a *value*: `o.f(x)`, `obj.method()`, `(() => …)()` | methods, callbacks in records, namespace imports | medium |
| 2 | Better tracking of local objects and named mutable state | most refused `push`, `sort`, `x.n = 1`, module caches | medium |
| 3 | Real IEEE 754 numbers | every fraction, `Math.floor(a / b)`, prices, averages | medium to large |
| 4 | Classes with constructors, `super`, dispatch, `instanceof` | most object-oriented code | large |
| 5 | A heap for types whose objects are really shared | mutable classes, graphs, object identity | large |
| 6 | `any` and `unknown` as one checked universal value | zod-like code, `JSON.parse`, `catch (e)` | medium |
| 7 | Yield points for `async` | `Promise.all`, `race`, caches across `await` | large |

**What will never be covered.** `eval`, `new Function`, `with`, `Proxy`, changed prototypes, `WeakRef` and `FinalizationRegistry` timing, JavaScript without checked types, and any proof about what a remote server really answers. No verification tool in the study proves these either (section 6.4). They should be refused **per declaration**, so that one use does not stop the rest of the project.

**What to do first.** Phase 0 closes the false proofs: T-P6-293, 294, 297, 298, 300, 301, 302, 303, 243 and 212. Phase 1 makes one Lean type per TypeScript type (T-P6-295), because one Lean error now sets a whole library to 0. Phase 2 accepts everyday syntax, method calls and local mutation, with no heap.

**What to decide now.** Four owner decisions block the plan: allow `any` as a *checked* value (this changes ADR-EL-006 clause (d)); adopt real doubles (this replaces ADR-EL-008); start a heap implementation (P8 has only research tasks); and change the definition of the 60 % goal together with its place in the plan (section 7).

**The statement that started this report, checked.** "Classes, `any` and in-place mutation are the biggest gaps" is mostly right, with two corrections. First, most frequent *mutation* refusals are precision gaps and need no heap (inference from the mutation samples, not a census). Second, three other causes are as large in the scored libraries: calls of values and methods (159 declarations reached), unions without a tag and related type shapes (148), and module state (139).

---

# 2. All issues first

**Conclusion.** The inventories cover 572 expression forms, 192 rows of statements and modules, 977 type samples, 1,128 library members and the 27 classic unsound programs with 387 variants. They found **13 families of false results**, about 25 families of accepted programs that Lean rejects, about 20 false refusals that are plain bugs, and 1,085 table rows that are refused, weak or unchecked, which reduce to about 50 causes. This section lists the first three groups in full and the last by cause. Appendices A to G hold every single row.

## 2.1 False proofs and wrong values

**No tool run gave a wrong value for the 27 classic unsound TypeScript programs in their first form** (22 refused, 4 fault, 1 gives Lean that does not compile; measured). The false results come from *nearby* forms, and from comparing two calls that Lean cannot see inside.

### Wrong values: a closed program, Lean's answer is not Node's

| ID | Program (short) | Node | Lean | Why | Task |
|---|---|---|---|---|---|
| S1 | `const t: [number[]] = [[1, 2]]; t.pop(); return t.length` | `0` | `1` | A write to a tuple is emitted as a write to the inner list; the length is a constant of the type | T-P6-300, todo |
| S1 | the same, `return t[0].length` | `TypeError` | `1` | same | T-P6-300 |
| S1 | the same, `return t[0] === undefined` | `true` | `false` | same | T-P6-300 |
| S1 | with `t.shift()`, `return t[0].length` | `TypeError` | `1` | same | T-P6-300 |
| S1 | the first program with `await tick()` before `pop` | `0` | `1` | same | T-P6-300 |
| S1 | `[readonly { a: number }[]]`, `t.pop(); t.length` | `0` | `1` | same | T-P6-300 |
| S1 | `(xs) => { const t: [readonly number[]] = [xs]; t.pop(); return t[0].length }` on `[4, 5, 6]` | `TypeError` | `2` | same | T-P6-300 |
| S2 | `const a: A = { _tag: t as "A", v: 1 }; return a._tag` with `t = "Q"`; also through a local, at the union, and in a spread (4 functions) | `"Q"` | `"A"` | The record of a variant has no field for its tag, so the text is dropped without a test | T-P6-243, todo |
| S2 | the same through a type predicate `t is "A"` (2 functions) | `"Q"` | `"A"` | same | T-P6-243 |
| S2 | the same through `asserts t is "A"`, also with `satisfies A` (2 functions) | `"Q"` | `"A"` | same | T-P6-243, added 26 Dec |
| S2 | `interface GS { g(x: string): string }`, then `const f: GS["g"] = (t: "A") => tagOf({ _tag: t, v: 1 }); f("Q")` (4 functions). **No cast at all** | `"Q"` | `"A"` | TypeScript compares method parameters loosely | T-P6-243, added 26 Dec |
| S2 | `{ ok: b as true, v: 1 }.ok` with `b = false`, in a module that uses the union | `false` | `true` | same. Alone in a module (`r8.ts`), Lean gave Node's value | T-P6-243 |
| S3 | `type U = { a: number } \| { b: string }`; `const w = { a: 0, b: undefined }; const u: U = w; return "b" in u` | `true` | `false` | An own key that holds `undefined` becomes "no key" | T-P6-297, claimed |
| S3 | `if ("b" in x) return x.b.length; return x.a` on the same `w` (also through a parameter, 60 of 60 cases) | `TypeError` | `0` | same | T-P6-297 |
| S3 | the same term is emitted for `b: null`, inside an array, for a `string \| undefined` field, behind a cast, and with the optional flags off | differs (read, not run) | key lost | same | T-P6-297 |
| S4 | `type V = { a: number; c?: string \| undefined } \| { b: string }`, given as `{ a } \| { b } \| { c }`; `"c" in t` for `{ a: 0, c: undefined }` | `true` | `false` | The model does not mark which optional field may hold `undefined`. Only a caller outside the checked code can build it | T-P6-298, todo |
| S5 | An Effect `Schema` constant that has the name of an interface: a union member gets the tag and fields of the constant | right type | `n: string` in place of `number` | Two things with one name are merged | T-P6-212, todo. From the task text, not run again |

Four S2 functions gave the right value until other functions were added to the module. So **a test of one function alone can pass while the same function is wrong in its real file.**

### False statements: Lean proves it, Node contradicts it

| ID | Program | Node | What Lean proves | Status | Task |
|---|---|---|---|---|---|
| S6 | `0.25.toFixed(2) === 0.75.toFixed(2)` (each number in a `const`) | `false` | never `false` | PROVEN by `verify` | T-P6-293, claimed |
| S6 | `0.25.toString() === 0.75.toString()` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | `[0.25].join() === [0.75].join()` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | `JSON.stringify({ a: 0.25 }, null, 2) === JSON.stringify({ a: 0.75 }, null, 2)` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | `(0).toLocaleString() === (-0).toLocaleString()` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | `JSON.stringify(p) === JSON.stringify(q)` with `p = { a: 1, b: 2 }`, `q = { b: 2, a: 1 }` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | the same with `JSON.stringify(p, null, 2)` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | `Object.keys(p).join() === Object.keys(q).join()` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | `inc1.toString() === inc2.toString()`, one with parameter `x`, one with `y` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | `const b = Object.freeze({ a: 1 }); const d = { ...b }; Object.isFrozen(b) === Object.isFrozen(d)` | `false` | never `false` | PROVEN | T-P6-293 |
| S6 | Same shape in the emitted Lean, not proved: `Math.log2(0.25)` against `Math.log2(0.125)`; `Math.clz32(0.5)` against `(1.5)`; `lastIndexOf` in `[0.25, 0.75]`; `Math.atan2(0, -4)` against `(-0, -4)`; `Object.getOwnPropertyNames` and `Object.values` with two key orders | differs | equal arguments | read | T-P6-293 |
| S7 | `Object.hasOwn({ a: undefined }, "a") === Object.hasOwn({}, "a")` for `{ a?: number \| undefined }` | `false` | never `false` | PROVEN. The `Object.keys(…).length` form is emitted with equal arguments, not proved | T-P6-293, added 26 Dec |
| S8 | `const o = Object.seal([1]); o.push(2); return o.length` | `TypeError` | completes with length 2 | proved in Lean | T-P6-294, claimed |
| S8 | the same with `Object.preventExtensions([1])` | `TypeError` | completes | same emitted shape | T-P6-294 |
| S8 | `Object.freeze([1]) as number[]`, then `push` | `TypeError` | completes | proved in Lean; a cast is recorded | T-P6-294 |
| S8 | `seal` then `pop`; `freeze` then `sort`; a user function that returns `Object.seal([1])`; `push` in a loop | `TypeError` | completes | read, not proved | T-P6-294 |
| S9 | `Array.from<number>({ length: 1 }).every((x) => typeof x === "number")` | `false` | never `false` | PROVEN. 11 functions have this shape | T-P6-301, claimed |
| S9 | `const xs: number[] = Array.from({ length: 2 })`, count the members that are not numbers | `2` | always `0` | PROVEN | T-P6-301 |
| S10 | `g2(o, f) { const a = o.v; f(1); return o.v === a }` with `f = n => { o.v = n + 8 }`; also an array, a `Map`, and a narrowing kept over the call | `false` | never `false`, for every `f` | PROVEN. The recorded assumption is *true* of this `f`, so it does not protect | T-P6-302, todo |
| S11 | `async (o) => { const a = o.v; await tick(); return o.v - a }`; the caller writes `o.v = 5` before it awaits | `4` | always `0` | PROVEN | T-P6-302 |
| S11 | the same with a `readonly` object, an array, a `Map` or `Set`, a nested object, a narrowing `if (o.v !== undefined)`, a second read after the `await`, or a module `const` object that a function returns | differs | unchanged | 8 functions run, 6 only read; the module `const` form is PROVEN | T-P6-302 |
| S12 | `export const cfg = { v: 0 }; readCfg()` after another module outside the project writes `cfg.v = 9`; the same for an array | `9` | `0` | PROVEN. **No assumption is recorded** | T-P6-302 |
| S13 | `(f: () => void) => f() === undefined` with `() => 5`; also `typeof f()`, after `await`, in a field, and in `xs.map(f)` | `false` | always `true` | PROVEN | T-P6-303, todo |
| S13 | `xs.map(g)` with `g: (a: number) => number`, given `(a, b?) => a + (b ?? 0)`, on `[5, 5]` | `[5, 6]` | the two members are equal | proved in Lean only | T-P6-303 |

The brief for this report said "being filed" for the last results. They were filed the same day as T-P6-300 to T-P6-303, so this report uses the numbers.

**What is counted.** `verify` accepted 10 false theorems from the library study and 15 from the unsound-program study, each time with "verdict pass" and only standard axioms (measured). One more false theorem was checked with Lean alone. In the second study, 127 functions without inputs were evaluated: 30 equal, 55 fault, 21 opaque, 1 minus zero, 1 not printable, **19 wrong**.

### Different from Node under a recorded or missing assumption

| Program | Node | Lean | Assumption | What should change |
|---|---|---|---|---|
| `o?.a[0]!.b` on `{ a: [] }` | `TypeError` | `undefined` | `a:nonNull.4` | Outside a chain the same `!` is a fault. Inside a chain it should be one too (inference). No task |
| `o?.a.find((x) => x > 5)!.toString()` on `{ a: [1] }` | `TypeError` | `undefined` | `a:nonNull.1` | same |
| `f() - f()` around an `await`, with a counter `f` | `1` | `0` (by reading) | `a:function-input` | The text covers it. Show it in the report summary |
| Recursion without end inside `try … catch { return -5 }` | `-5` (stack overflow is caught) | does not end (inference) | `a:realm.5` | Show this assumption when a `catch` surrounds recursion |
| A function in a module whose loading throws | cannot be called | answers | none | Mark the functions of such a module |

### Suspected, not confirmed

T-P6-266 may be a wrong value: a member added by a second `interface` declaration is taken as copied. `Object.isFrozen` was only suspected in the class inventory; the library inventory then proved it (S6), so it is confirmed.

### The five patterns behind the false results

At least 27 finished tasks fixed a silent wrong value in the last month (from their texts). With the 13 families above, five patterns repeat.

| Pattern | Families | One rule that closes it |
|---|---|---|
| The model answers from the *type*, not from the value | S1, S2, S9, S13 | A claim is a test or an assumption. It is never an answer |
| The Lean value has lost something that the result depends on | S3, S4, S6, S7, S8 | An external may use a value only if its Lean form loses nothing that matters |
| A function is judged alone, but another writer exists | S10, S11, S12 | A read after foreign code is a new read, unless the function owns the object |
| An assumption text is wrong or missing | S10, S11, S12, S13 | Each text must be *false* for the counterexample. Test the texts |
| Two things share one Lean type, or one thing has two | S5, T-P6-295 | One Lean type for each TypeScript type in the whole project |

## 2.2 Accepted by ts-lean, then rejected by Lean

**These are safe but costly: one such function makes the whole `verify` fail, and the library scores 0.** The most serious one is T-P6-295. Two of the rows below have no task of their own.

| Program | Lean error or effect | Task |
|---|---|---|
| A record with a field such as `(string \| number)[]`, used in another module | `List Shared.Sum_StringOrNumber` against `List Sum_StringOrNumber`. std-semver, rewritten into supported forms, extracted 77 values and then scored **0 of 90** with 17 Lean errors (measured) | T-P6-295 |
| `const b = Object.assign({ ...a }, { n: 2 }); b.n`; also `Object.assign({ v: 1 }, { v: 2 }).v` | the result type stays open | T-P6-296 |
| `let s: Shape = { kind: "c", r: 1 }; s.r = 4` on a tagged union | `Union_Sh is not a structure` | T-P6-296 |
| `const t: [number] = [1]; t.push(2)`; `t.pop()` on a pair | type mismatch | T-P6-300 |
| `const xs: { a: number }[] = Array.from({ length: 1 })` | type argument unknown | near T-P6-301 and 241; no own task |
| `Reflect.getPrototypeOf(o) === null` | type argument unknown | T-P6-241 names `Object.values` and `entries` only |
| A record with a field named `rec`, `mk` or `casesOn` | build fails | T-P6-254, **done** after the pinned commit |
| A local named `rec` | read as recursion | T-P6-276 |
| `text[0]` where the text has a literal type; `"abc"[3] ?? "U"` | read as an array | T-P6-228 |
| `xs["length"]`, `s["length"]`, `set["size"]` | does not elaborate | T-P6-235, claimed |
| `Object.values(o)`, `Object.entries(o)` as external | type argument unknown | T-P6-241 |
| A function whose result is annotated with one variant of a union | another record than the variant | T-P6-208, claimed |
| A record that a predicate claims is a text | record at the place of a text | T-P6-251 |
| A module function whose result a predicate claims | unchecked result | T-P6-262 |
| A list literal of about 1,000 to 3,000 elements | recursion depth | T-P6-256 |
| A type of about 250 members, or very deep nesting | module fails | T-P6-273 |
| An Effect callback that declares another parameter type | does not elaborate | T-P6-258 |
| `held()` where `held` is a module constant that holds a function | `()` is missing | T-P6-259 |
| The tag of an Effect `Option` or `Result` compared with a literal | field does not exist | T-P6-267 |
| A union member that no alias names | two records for one type | T-P6-279 |
| A field given twice by nested object literals | twice in one update | T-P6-283 |
| A function converted to a type with more parameters | binder without a type | T-P6-291 |
| `{ a: 1, ...(x ? { b: x } : { b: false }) }` | the translator crashes | T-P6-287 |

## 2.3 Refusals that are bugs

**These programs are safe and simple, and the tool already has what it needs. The reason given to the user is often wrong.** "None" means that a keyword search of the open tasks found none.

| Program | Code | Real cause | Task |
|---|---|---|---|
| A user class with a method named `add`, or a field named `next` | E244 | Mutating methods are recognised by *name* (`module-init.ts:101, 439`) | none |
| `typeof window === "undefined"` in one file | E244 / E217 in *all* files | Any use of `window` counts as "can write everything" (`module-init.ts:903`) | none |
| One refused write such as `acc[x] = 1` on an `any` value | E244 in another file | The write cannot be located, so all module state is doubted | none |
| `throw new Error(m)` and `out.push(x)` in one function | E240 | A modelled `push` still counts as "may throw anything" (`throws.ts:113, 128`) | none |
| `push`, `toFixed`, `repeat`, `Map#set` inside `try`, also with only `finally` | E239 | same | none |
| `return 1n` | E100 "typed `any`" | `literalValue` forgets bigint (`naming.ts:543`) | none |
| `const m: Map<K, V> = new Map()` | E100 "typed `any`" | The `any` comes from the library file | none |
| Last `switch` case without `break`; `case 2: default: …` | E235 "falls through" | The last clause is tested like the others | none |
| Constructor default parameter `n = 7` | E230 | The type is not read from the default | none |
| `import f from` an anonymous default function | E213 | The declaration is named `<anonymous>` | none |
| `type` or `interface` inside a function | E230 | No rule for a statement with no run-time effect | none |
| `(s.match(/a/g) ?? []).length` | E241 | The TypeScript checker panics on `typeAt` | none |
| A module `let` that nothing writes | E231 | "Written" is not checked | none |
| A file named `shapes.ts` | E510 | Reserved Lean module name | none |
| `// @ts-ignore` | E260 / E261 | Read as a specification comment; no effect on the score | none |
| `Object.keys(r)`, `values`, `hasOwn` with `r: Record<string, V>` | E305 | `Object.entries(r)` of the same value is accepted | none |
| `interface D { [k: string]: T }` | E104 "numeric index signature" | The same shape as a `type` works | none |
| `size<T>(xs: T[])` that calls itself | E122 "polymorphic recursion" | It is ordinary recursion | none |
| `Number.parseInt`, `Number.parseFloat`, `Map.has` | accepted, but opaque | The row was not joined to the existing model | none |
| `return Object.freeze(out)` after building `out` | E313 | `freeze` counts as a write | T-P6-299 |
| 14 conditional spreads in one literal | minutes | Each one emits the rest twice: 8 take 1 s, 12 take 21 s | T-P6-274 |

## 2.4 Missing features by cause

**Conclusion: a few causes explain most rows, and most of the reasons for them no longer hold.** "Reached" is the number of refused declarations in the corpus that wait for this cause, directly or through others (upper-bound model, 286 refused in all). A dash means that the corpus does not contain it, not that it is rare. The kind "deliberate" means that a decision or a specification orders the refusal.

| Area | What is refused | Cause | Deliberate? | Does the reason still hold? | Reached |
|---|---|---|---|---|---:|
| **Calls** | `x.f()`, `this.m()`, `super.m()`, `t[k](x)`, `f(1)(2)`, `B.f()` after `import * as B` | TSIR calls only a named function or a local | No: not built | – | 159 (with nested functions and `filter(Boolean)`) |
| | Function declared inside a function (E232) | "hoists unpredictably" | Yes | **No.** At the top of a strict function body hoisting is well defined | in the row above |
| | Recursive local arrow | The name is bound after its value | No | – | – |
| | `filter(Boolean)`, `map(String)` | A global function has no value form | No | – | 27 (std-semver) |
| | `call`, `apply`, `bind`, `arguments` | `this` is not a value | Yes | `arguments`: yes. `bind` of a known method: no | – |
| **Classes** | Any derived class with `new`; `super(...)`; parameter properties; optional fields; reading a set field in the constructor | An object under construction has no model | No | – | 108 |
| | `instanceof`, override, abstract methods, getters through a class type | An object carries no class tag | Getters yes, rest no | Only until a tag exists | 107 |
| | Generic classes and methods | No instance is made; the message names a finished task | No | – | 107 |
| | Mutable fields | No state in the value model | Yes | Yes, until the heap | 129 (all shared objects) |
| | `#private` | "a record has no private slot" | Yes | **Weak.** TypeScript `private` is accepted | – |
| | `static` fields | "module state" | Yes | Not for `static readonly` | – |
| | Error class with a field; `this.name = …` | The error value holds a name and a message only | No | – | – |
| | Decorators | Run at load, may replace the class | Yes | Yes, except for a known list of decorators (inference) | – |
| **Mutation** | A builder that is later passed, wrapped, captured or mapped | The analysis does not look at the *order* of uses | No | – | 27 |
| | `o[i] = v`, `const a = {…}; a.n = 1`, `a.b.c = 1`, `o.sort()` as a statement | No rebinding for these places; `const` is refused for no safety reason | T-P0-48 for `const` | **No** for `const` | in the row above |
| | A function that writes its parameter | The translator can do it, but the front end refuses first | ADR-EL-012 plans it | **No** for a unique argument | in the row above |
| | A closure that writes a captured variable | Two names for one variable | Yes | Yes if it escapes; **no** for `xs.forEach(x => { t += x })` | 21 |
| | Module `let` and caches | No module state | Yes | Yes when written | 139 |
| | Shared objects, cycles, elements of an array written in a loop | No addresses | Yes | Yes, until the heap | 129 |
| **Identity** | `===` on objects, `includes(o)`, objects as `Map` keys | No addresses | Yes | For a plain `===`: an *unknown answer* is enough (section 4.2) | 25 |
| **`any`** | Every written or inferred `any` | ADR-EL-006 (d): "carries no claim" | Yes | For an unused `any`: **no**. For a tested one: **no**, if the value is checked at use | 155 |
| | `unknown` read after a test, `catch (e)` with `e` used | Cannot be inspected | Yes | Partly. The analysis already knows the thrown type in many cases | 142 (with tested `any`) |
| **Unions** | Two object types with no tag, `T \| T[]`, unions of classes, numeric or nested tags, `a?: T \| null` | No Lean shape | No | – | 148 (with tuples and intersections) |
| | `never`: `assertNever`, `kind?: never` | None recorded ("unresolvable in v0") | No | **No reason exists.** Lean has an empty type | 21 (with closures) |
| | Tuples with optional or rest members; tuple used as an array | A tuple is a product | Yes | **No** when all members have one type | in the union row |
| **Records** | `Object.keys(p)`, `{ ...d, ...o }`, `JSON.stringify(p)`, object rest, `in` | The real object may have more keys than its type | Yes | Yes for the *exact* answer; a weaker true answer is possible (section 4.5) | 35 |
| | `o[k]` with a union key, computed keys | The type cannot fix the field | No | – | in the row above |
| **Enums** | `Color.Red` as a value; numeric enums | The enum exists only as a type | No (T-P6-194 left it out) | – | – |
| **Generics** | A generic that nobody calls, that takes a callback, or that calls another generic; more than 16 instances | Only copies for concrete types are made | Half: the cap is a constant | **No.** Lean supports type variables | 107 |
| **Exceptions** | Two thrown types in one function | "no throw sum" | Yes | **No.** TSIR now has unions | 3 |
| | `e instanceof Error`, `e.message`, `Error` as a type | The type `Error` stops at `cause?: unknown` | Partly | Only for `stack` and engine texts | – |
| | Built-ins "may throw anything" | A table is ignored | No | **No.** The standard fixes it | – |
| | `return` in `finally` | Lowering limit | Yes | A limit of the emission (inference) | – |
| **Syntax** | `for (const [k, v] of …)` | The front end stops before it looks | No | – | 78 (all cheap syntax) |
| | `case Color.Red`, `case undefined`, real fall-through | Labels must be literals | No | – | with the above |
| | `x++` or `x = e` used as a value; `[a, b] = [b, a]`; `f(...xs)` | Not lowered | No | – | with the above |
| | `x == null` | "coercion" | Yes | **No.** `== null` coerces nothing | – |
| | `var`, `delete`, comma, `void`, labels on blocks, tagged templates | Not lowered | Partly | Low value | – |
| | Namespaces with values, symbols, getters in literals | Not built | No | – | 124 |
| **Numbers** | Every fraction is one value `frac`; `-0` is `0`; above 2^53 faults | ADR-EL-008: doubles were too costly | Yes | **No longer.** Lean 4.33 and later define `Float` | counts as success |
| | `& \| ^ ~ << >>`, all bigint arithmetic | Lean definitions exist; the front end never uses them | No | – | 22 (bigint) |
| **Strings** | `slice`, `indexOf`, `toUpperCase`, `padStart`, `join`, … are accepted but opaque | The Lean definitions exist and are not linked | No | – | 11 that count as success |
| **Regular expressions** | `new RegExp(p)`, named groups, look-behind, `\p`, flag `y` | Engine and value form missing | No | – | 65 |
| **Iterators** | `m.keys()`, `xs.entries()`, `Iterable<T>`, generators | An iterator is read as a record with a symbol key | Generators yes | A choice of scope | – |
| **Async** | `Promise.all(xs.map(f))`, `.then`, `race`, `new Promise`, timers, async methods, `return f()` | The model is sequential | Yes | Yes for real interleaving; **no** for about eight sequential forms | 102 and 106 |
| **Modules** | Function calls between modules that import each other; top-level statements; `import()`; JSON | Lean imports cannot be cyclic; module code does not run | Partly | Cyclic: can be merged. Literal `import("./x")`: ordinary work | – |
| **Host** | `console.log`, `fetch`, `process.env`, DOM, timers: 0 of 65 samples accepted | Every unlisted function is refused (T-P6-89) | Yes | Yes for varying results; **no** for `console.log` and pure functions such as `path.join` | – |
| **npm** | 17 of 21 samples refused; a user cannot write a contract | No file for it | Yes | A missing feature, not a principle | – |
| **Dates, `Intl`** | `toISOString`, `new Date(y, m, d)`, all of `Intl` | No row; locale data belongs to the host | `Intl` yes | `toISOString` is fully determined: **no** | 28 |
| **Effect** | `pipe`, `tap`, `forEach`, `Layer`, `Option.*`, … | 11 operations are modelled | Scope | Needed for real Effect code | qadi: 120 declarations |
| | Types nested deeper than 32 or recursive between modules | A depth limit | No | – | qadi: 105 declarations |
| **JSX, decorators, `using`** | All refused | Not studied | – | – | – |

**Library coverage by count.** Of 1,095 members of the ECMAScript library with a verdict, 126 (11.5 %) have a Lean model, 117 (10.7 %) are opaque, and 852 (77.8 %) are refused or broken (measured). The 12 typed arrays give 534 of the refusals. Without them the figures are 126, 117 and 318 of 561. All 51 `Intl` samples and all 7 `Temporal` samples are refused; the other 241 `Temporal` members are refused by inference. 0 of 65 host samples are accepted. Appendix G lists each member.

## 2.5 Problems of measurement, process and documents

**Conclusion: the present score can rise without better verification and fall with it, and the tests that should catch false results do not look where they appear.**

| # | Problem | Evidence | Consequence |
|---:|---|---|---|
| 1 | 115 working types can never count | A generic interface or an alias has no Lean declaration of its own. 115 of 525 = 21.9 % (measured) | The ceiling is 73.7 % and not 100 %. No task |
| 2 | The score can **fall** when classes start to work | A refused class is one row; an accepted one adds a row for each member, and again for each subclass. The denominator goes from 525 to 787 or 1,867 (measured) | Progress would look like loss |
| 3 | "End to end" counts functions about which nothing can be proved | 5 std-semver and 6 tempo functions rest on opaque built-ins. Fractions count as success too | The score hides the largest library gap |
| 4 | One Lean error sets a library to 0 | Rule H-15; std-semver rewritten: 0 of 90 (measured) | A score per module would show real progress |
| 5 | The corpus is not TypeScript in general | Three pure libraries; zod is 288 of 525 rows (55 %). No React, Node server, NestJS or command-line tool | 60 % would say little about ordinary projects |
| 6 | The 60 % goal and the refusal of `any` contradict each other | Without any `any` stage the ceiling is 240 of 525 (upper bound) | An owner decision is needed (section 7) |
| 7 | The exit task states the wrong need for zod | T-P6-EXIT says 78 of 288 (27 %). With the real ceilings of the other two libraries (216 declarations) zod needs 99 of 288 (34.4 %) | The exit plan is too optimistic |
| 8 | The differential test is old and has blind spots | Last nightly report: 29 November. 142 functions, 27,604 cases, 24,719 agree, 2,885 (10.5 %) outside the model, 0 differ. Not covered: key order, aliases, fractions, `-0`, absent against `undefined`, class members, callbacks | S3, S6, S8, S10 to S13 are all in blind spots |
| 9 | The three scored libraries were not compared with Node | No such run was found (inference) | Their 124 declarations are "accepted by Lean", not "tested" |
| 10 | Inventories compared closed calls, so they missed false statements | Four inventories reported "no wrong value"; the adversarial study then found 19 | An adversarial study must be a regular step |
| 11 | No plan for the heap | P8 has two memos, a prototype by hand and an exit memo. No implementation task | The ceiling stays at 266 of 525 |
| 12 | Two needed steps are in no research plan | Union shapes (X1) and namespaces, symbols, getters (X2). Without X1 the ceiling is 254 | Both are added to the roadmap below |
| 13 | "Assumption" texts are not tested | S10 to S13: the text is true, or false of the tool, or missing | Each text needs a counterexample test |
| 14 | The report shows an external and a model in the same way | 821 of 940 catalogue rows have no form | Users learn only during the proof that nothing is known |
| 15 | Speed is far from the target | Extraction 1,545 to 1,810 ms against 250 ms; about 2.2 to 2.5 s for 1,000 lines on qadi | 100,000 lines would need about 4 minutes (inference) |
| 16 | Size limits are met by generated code | Record fields: 250 pass, 300 fail. Union variants: 200 / 250. Tuple members: 250 / 300. List literal: 2,000 | Prisma, GraphQL and OpenAPI clients will fail |
| 17 | No Lean build of a large project was measured | The largest is tempo with 5,992 lines of Lean | The main unknown for scale |
| 18 | Documents are out of date | 50 wrong or old statements, merged in appendix H | The specification table (EL-COMP-016) cannot be used to know what works |
| 19 | Messages name the wrong cause | E313 blames the `push`, not the later use. E100 says "typed `any`" for `1n`. E309 asks for a contract that nobody can write | Users cannot fix their code |
| 20 | Most TypeScript projects have the two strict index flags off | With them off, `xs[0]`, `d["a"]` and `n += xs[i]` are refused (E246) | Ordinary indexed loops do not pass |

**The real cost of the last known peel.** std-semver was rewritten by hand to remove one refusal after another. It went from 27 values to 66, 76 and 77 extracted, and then Lean accepted none. So the first refusal code is a poor guide to the work that remains, and every upper bound below must be read with this in mind.

## 2.6 Where the inventories disagree

| Topic | Earlier | Later | Used here |
|---|---|---|---|
| Ceiling without `any` | File 6: 261 of 525 (49.7 %) | File 8: 251 (47.8 %), because inferred `any` is now counted. File 8 also gives 240 (45.7 %): there the *false* `any` of `new Map()` and `let x;` stays refused too | **251** if only real `any` stays refused. **240** if no `any` stage is built at all. File 8's headline table uses 240 |
| Wrong values | Files 1, 2, 5 and 6: "none new" in the values they compared | File 3: two false results. File 4: one. File 7: 19 wrong values | The later ones. The earlier files compared single calls |
| Key order | File 1: `Object.keys` of a literal is "opaque", so harmless | Files 3 and 5: false statements are proved | S6 |
| `Object.values` and others with key order | File 3: suspected | File 5: equal arguments are emitted, not proved | "Read, not proved" |
| `Object.isFrozen` | File 3: suspected | File 5: proved | S6 |
| `await` with a mutable parameter | File 2: "a recorded assumption covers it" | File 7: the text of that assumption is false of the program | S11, a false statement |
| Strings | File 1 lists `replace` with a pattern as working | Files 5 and 6: `replace` with a *string* pattern and `slice` are opaque | Both are right: the form decides |
| qadi, Effect code | File 6: 74 of 991 end to end (7.5 %), from an old census | File 8: 99 of 935 extracted, 544 refused, by the pinned tool. Lean was not run on them | 99 extracted. No current end-to-end number |
| Order of work | File 6: module state, writes, identity | File 8: the same start, with 24 finer steps | File 8 |
| Two items named W1 | File 5: externals (W1a to W1j) | File 7: tuples | This report uses S1 to S13 |

---

# 3. What other tools do, by problem

**Conclusion. Every problem in this report has a known solution in a shipped tool or a published paper, except two: shapes without a tag (JavaScript unions of records) and extra keys on typed objects.** For those two no verification tool was found that solves them. No tool found covers `any`, full mutation, classes and async for TypeScript together. The facts in this section come from documentation, source code and papers; none of the external tools was run.

## 3.1 The problems and the usual answers

| Problem | Answer A | Answer B | Answer C | Best fit for ts-lean |
|---|---|---|---|---|
| Shared mutable objects | **Explicit heap** with frame clauses: [Dafny](https://dafny.org/latest/DafnyRef/DafnyRef), KeY, [Strata Laurel](https://github.com/strata-org/Strata/blob/main/StrataLaurel/Implementation/HeapParameterization.lean) | **Permissions**: [Viper](https://viper.ethz.ch/tutorial/permissions.html), [Nagini](https://github.com/marcoeilers/nagini/wiki), [Iris-Lean](https://github.com/leanprover-community/iris-lean) | **No heap, aliases controlled**: [Aeneas](https://arxiv.org/pdf/2206.07185), [Creusot](https://guide.creusot.rs/representation_of_types/mutable_borrows.html), [Stainless](https://epfl-lara.github.io/stainless/imperative.html) | C first, then A only for types that need it. [AutoCorres](https://www.trustworthy.systems/publications/nicta_full_text/7629.pdf) and [Cogent](https://doi.org/10.1017/S095679682100023X) show how a proof connects both |
| Method call on an unknown object | **Closed world**: a case for each known class | **Open world**: contract on the base method, checked for each override | Both: [Laurel](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelUserGuide.lean) | Closed world as the meaning, contracts as an option |
| Generics | **Copies** for each type (today; the [Move Prover](https://arxiv.org/pdf/2110.08362) adds a fresh type) | **Type variable plus dictionary**: [Aeneas](https://github.com/AeneasVerif/aeneas/blob/main/tests/lean/Traits.lean), [hax](https://github.com/cryspen/hax/blob/main/docs/manual/lean/input-language.md) | **Erase to the bound**: [LemmaScript](https://github.com/midspiral/LemmaScript/blob/main/SPEC.md) | B, with A for code that inspects `T` |
| Exceptions | Cannot be caught: Aeneas, hax, [Stainless](https://github.com/epfl-lara/stainless/blob/main/core/src/sphinx/imperative.rst) | Typed exceptional result: Nagini, [OpenJML](https://www.openjml.org/tutorial/SpecifyingExceptions) | Inferred thrown type, boxed when mixed: [Laurel](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelDesignerGuide.lean) | C, with a union in place of a common ancestor |
| Loops that may not end | A measure is required: Dafny, Verus | Partial by default: [Creusot](https://github.com/creusot-rs/creusot/blob/master/guide/src/termination.md), Nagini | `partial_fixpoint`, "never ends" is a result: Aeneas, hax, ts-lean | Keep C |
| Dynamic values (`any`) | Refuse: [Nagini](https://github.com/viperproject/nagini/blob/55d721316/src/nagini_translation/lib/typeinfo.py), TScert | Treat as an integer: [LemmaScript](https://github.com/midspiral/LemmaScript/blob/767a7c841/tools/src/extract-types.ts) (not a true model) | One universal type, tested at use: [Strata Python](https://github.com/strata-org/Strata-Python/blob/aa90e1581/StrataPython/PythonRuntimeLaurelPart.lean), [PastaLean](https://arxiv.org/pdf/2610.34205) | C, after more precise typing |
| Floating point | Reals: [Frama-C](https://www.frama-c.com/download/frama-c-wp-manual.pdf) itself calls this "completely unsound" | Unknown functions: [Verus](https://github.com/verus-lang/verus/blob/main/examples/float.rs) | Exact bits: [Lean core since 4.33](https://github.com/leanprover/lean4/pull/14091), [Kani](https://github.com/model-checking/kani/blob/main/docs/src/rust-feature-support.md) | C |
| External code | Trusted contract, listed: [Dafny audit](https://dafny.org/latest/DafnyRef/DafnyRef), [Verus](https://verus-lang.github.io/verus/guide/tcb.html) | Contract checked against the body: [Kani](https://github.com/model-checking/kani/blob/main/docs/src/reference/experimental/contracts.md) | A model plus tests in both languages: [Aeneas](https://github.com/AeneasVerif/aeneas/blob/main/documentation/std-models.md), [Cedar](https://arxiv.org/html/2407.01688v1) | C, with a witness that Lean checks |
| An unsupported part | Fail only when it is reached: [Kani](https://model-checking.github.io/kani/rust-feature-support.html) | Mark it as missing and continue: [Charon](https://arxiv.org/pdf/2410.18042v3) | Arbitrary value: [Laurel holes](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelUserGuide.lean), effect-free only | A first, then C for effect-free expressions |
| Async | Read `await` as a normal call: [Verus](https://github.com/verus-lang/verus/pull/1993) | Ghost tokens or separation logic | Refinement of a state machine: [IronFleet](https://www.microsoft.com/en-us/research/publication/ironfleet-proving-practical-distributed-systems-correct/) | The first with a strict guard, then yield points |
| Trust in the translator | Tests against the real language: Cedar found 21 bugs by tests and 4 by proof | A proof for each output: [Viper to Boogie](https://arxiv.org/pdf/2404.03614) | One theorem for the translator: [Ariadne](https://github.com/nathsou/ariadne/blob/5bd2d560d/README.md) (small subset) | Tests now, one check per declaration later |

**What the warnings of others say.** Verus had several "proves false" bugs from trait objects late in 2026 ([3502](https://github.com/verus-lang/verus/issues/3502), [3164](https://github.com/verus-lang/verus/issues/3164), [3557](https://github.com/verus-lang/verus/issues/3557)). Dafny's new doubles had four soundness errors, all at the edges: conversion, literals, defaults and infinity ([6514](https://github.com/dafny-lang/dafny/pull/6514)). PastaLean admits that a list of a base class calls the *base* method ([paper](https://arxiv.org/pdf/2610.34205)). Creusot fixed wrong library contracts as late as version 0.16.0 ([changelog](https://github.com/creusot-rs/creusot/blob/master/CHANGELOG.md)). ts-lean will meet each of these risks in phases 4 and 5.

## 3.2 How coverage is reported elsewhere

**ts-lean's 23.6 % is not unusual, and no mature tool publishes one single number for "supported".** The comparison is loose: other languages, other filters.

| Tool | Result | What it means |
|---|---|---|
| [Prusti, 2019](https://pm.inf.ethz.ch/publications/AstrauskasMuellerPoliSummers19b.pdf) | 11,791 of 56,257 functions (21 %) | supported by a syntactic filter, memory safety proved |
| [hax](https://hax.cryspen.com/frontend/evaluation/) | 935 of 959 crates (97.5 %) | a syntax tree is produced. Nothing about correctness |
| [Kani on the Rust library](https://arxiv.org/pdf/2606.17374) | 11,970 of 33,955 functions verified | no undefined behaviour, within bounds |
| the same | 989 of 33,955 (2.9 %) | verified against a written contract |
| ts-lean today | 124 of 525 (23.6 %) | Lean accepts a model. Nothing more |

[SPARK](https://docs.adacore.com/spark2014-docs/html/ug/en/usage_scenarios.html) uses five levels, and each level is a separate claim. That is the model for section 4.10.

## 3.3 Direct competitors, and what each does better

**Late 2026 has several live TypeScript verifiers. Each of the main ones does something better than ts-lean today.** All claims are their authors' own.

| Tool | What it proves | What it does better than ts-lean | What ts-lean does better | Licence |
|---|---|---|---|---|
| [TScert](https://github.com/cristianoc/TScert/blob/ef8c0f0e6/README.md) | Type safety: the program does not get stuck. A theorem in Lean | Widest TypeScript coverage: classes, closures, enums, `try`, async. Checked 48,094 lines of its own front end. Best public [list of refusals](https://github.com/cristianoc/TScert/blob/ef8c0f0e6/docs/SOURCE-FRAGMENT.md), with a test for each. Casts become proof obligations | Says what a function *computes*, not only that it is type-safe | "NON-AI MIT". An owner decision is needed before any reuse |
| [Thales](https://github.com/lakatos-ts/thales/tree/a0870a29a) (with Tarski) | `@ensures` properties, one verdict each | Has a **JavaScript semantics in Lean**: 14,420 of 25,940 listed Test262 tests pass. Checks each generated definition against it. Unknown code becomes an opaque rest and does not stop the function | Larger tested library catalogue, refusal reasons per declaration (inference) | MIT |
| [LemmaScript](https://github.com/midspiral/LemmaScript) | Contracts through Dafny or Lean | Most real case studies. Contracts in comments, `havoc` for unmodelled code, export to Quint | Truer semantics: LemmaScript erases casts, treats `any` as an integer, compares objects by structure | MIT |
| [Ariadne](https://github.com/nathsou/ariadne/blob/5bd2d560d/README.md) | Equality between the TypeScript in a JavaScript model and the Lean definition | **One theorem for its translator.** Its relation allows extra keys in any order | Much larger subset: Ariadne has no recursion, `throw` or async | No licence found: ideas only, no code |
| [TLA-ts](https://github.com/aidenybai/tla-ts) | Bounded checking of TypeScript state machines | Finds bugs without a proof; accepts most syntax; easy to start | All inputs: `number` is -3 to 3 there ([bounds](https://tla-ts.com/docs/types-and-bounds.md)) | MIT |
| [Strata](https://github.com/strata-org/Strata) (AWS) | Platform in Lean 4 with SMT | Heap, exceptions, dispatch and floats in one intermediate language | Exists for TypeScript. No JavaScript front end is published | Apache-2.0 |
| [Theorem](https://github.com/theoremts/theorem), [ProofScript](https://github.com/Millillion/proofscript) | Contracts with Z3; proofs in TypeScript syntax | Simple entry | Formal base | MIT |

**Reading.** ts-lean's own position is "a theorem about what ordinary TypeScript computes, checked by the Lean kernel". TScert is wider and Ariadne is stronger in trust. The first item to copy is not a feature: it is TScert's table of refusals with a test per row, and Thales's check of each declaration against a second semantics.

---

# 3A. TLA+: what it can and cannot give this product

**Conclusion. TLA+ cannot make ts-lean cover more TypeScript. It checks a *model* that somebody wrote, not the code. It is useful as an export format for protocols, after ts-lean has its own semantics for `await`.**

| Question | Answer |
|---|---|
| Does TLA+ verify TypeScript? | No. It "offers no way to detect drift between software implementation and mathematical specification" ([TLA-Verus](https://arxiv.org/pdf/2610.14923)) |
| Can the model be generated? | Partly. Generated models reached about 100 % on syntax and about 46 % on agreement with the real system ([study](https://arxiv.org/pdf/2607.13092)) |
| Does TLA-ts change this? | It translates TypeScript itself, but it checks finite cases. In file mode an async function runs through every `await` in one step, so it "can't find a race across such an `await`" ([documentation](https://tla-ts.com/docs/separate-models.md)) |
| What is TLA+ good at? | Protocols between several services, retries, leases, "does it finish in the end". AWS, Microsoft and MongoDB use it for this ([TLA+ Foundation](https://foundation.tlapl.us/industry/index.html)) |
| Would its result be a Lean theorem? | Not from the TLC checker. [Quint 0.35](https://github.com/quint-co/quint/blob/main/CHANGELOG.md) can use [Veil](https://github.com/verse-lab/veil), which runs in Lean 4 and accepts proofs on the standard axioms |
| Are the checkers free of errors? | No. A fuzzing study found 110 issues; 4 wrong verdicts in TLC and 17 in Apalache ([paper](https://arxiv.org/pdf/2612.06013)) |

**What fills the gap between model and code** is always one of three things. *Trace checking* compares logs of the code with the model: Microsoft's CCF did it in about one engineer-week for the second model ([NSDI 2025](https://www.usenix.org/system/files/nsdi25-howard.pdf)), and MongoDB's server team stopped after ten weeks ([report](https://mongodb.com/blog/post/engineering/conformance-checking-at-mongodb-testing-our-code-matches-our-tla-specs)). *Replay* runs the code along paths of the model: MongoDB's mobile SDK got 4,913 tests this way. Both are tests, not proofs. *Refinement* is a proof, and it needs a semantics of the code first.

**JavaScript makes the code side easier than in other languages.** Only one job runs at a time, and it runs to the end ([ECMA-262](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html)). So a proof between two `await`s stays valid, and only facts about shared state must hold at each `await` ([mover logic](https://arxiv.org/html/2407.08070v2)). A small Lean model of this rule was written and checked on Lean 4.34.0 for this study: an invariant that each segment keeps holds for every order of tasks, and the lost update is a theorem. Effect programs are different: a fiber can yield after 2,048 operations by default ([source](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/Scheduler.ts)).

| Option | What it gives | Size | When |
|---|---|---|---|
| A. Refuse or state every mutable read across `await` | Honest theorems (closes S11) | small | Phase 0 |
| B. Accept safe async forms | Coverage without a scheduler | medium | Phase 7, first half |
| F. Replay with a controlled scheduler ([fast-check](https://fast-check.dev/docs/advanced/race-conditions)) | Tests of the async model | medium | Phase 7, before C |
| C. Yield points in Lean | `race`, caches, shared state | large | Phase 7, second half |
| D. Export to Quint or Veil | Protocols, "finishes in the end" | medium after C | Phase 8 |
| E. Refinement proof from code to protocol | The full claim | large | Phase 8, on demand |

**Reports must then use four separate labels**: proved for all runs; proved under a contract for the environment; checked in a bounded model; tested by replay. Out of reach for every tool: facts about a remote service, and "it finishes" without an assumption that the event loop and the network are fair.

---

# 4. Recommended design, problem by problem

**Conclusion. Keep today's pure value model as the default, and add state, heap and dynamic values only where a type needs them. Six decisions bind all later work, so they must be taken before phase 2 is finished.**

## 4.1 The decisions that bind later work

| # | Decision | Recommended | Why it cannot be changed cheaply later |
|---:|---|---|---|
| D1 | Does state survive a `throw`? | **Yes**: `ExceptT E (StateM S)`, not `StateT S (Except E)` | JavaScript keeps writes made before a `throw`. The other order loses them, and every generated proof depends on the order |
| D2 | Who is a value and who lives in the heap? | Decided **per type**, for the whole program. Types that are assignable to each other share the choice. The report names the line that caused it | A type cannot be a value in one module and an address in another |
| D3 | What does a method receive? | **The whole object**, also in inherited code and in `super.m()` | Lean's `extends` passes the base part. Then `this.name()` in a base method calls the *base* `name`. This gives a wrong value: checked in Lean, `1` where JavaScript answers `2` |
| D4 | What is a `number`? | Lean's **`Float`**, the exact 64-bit value, with proved shortcuts for integers | Each later library definition depends on it |
| D5 | What is `any`? | **One universal value**, tested at each typed use. A failed test is a fault, never an answer | The other choices build false results into the model |
| D6 | How is an unsupported part reported? | As a **separate level** ("partial"), never inside the score | Mixing them would raise the score without verification |
| D7 | What does a comparison of unknown objects give? | A **fresh unknown bit for each comparison**, never a function of the two operands | As a function it repeats S6: equal copies would give a provable `true` |
| D8 | One Lean type per TypeScript type? | **Yes**, defined once for the project | Phase 1. All later type work multiplies the copies |

## 4.2 Mutation, state and identity

**Recommended: first more precise tracking, then named state, then a heap for each class that needs it.**

*Step A, precise tracking.* Look at the order of uses: a use after the last write is harmless. Accept a builder that is moved into a result (`return { items: o }`), passed to a function that only reads, or used in a later `map`. Accept `const a = {…}; a.n = 1`, nested fields, `o[i] = v` and `o.sort()`. Turn a parameter that a function writes into an extra result; the translator can do this already. An exported function of this kind records "the arguments are different objects". Turn `xs.forEach(x => { t += x })` into a fold. No new semantics is needed.

*Step B, named state.* Module variables, caches and escaping counters become named cells in a state monad. Object `===` returns the unknown bit of decision D7. This opens module state, which 139 refused declarations wait for.

*Step C, a typed heap.* One map from address to object for each class; the address is the identity. A generated *border theorem* connects each heap function with its pure version, so that pure code never sees the heap. A 65-line experiment of this connection passed on Lean 4.34.0; it covered a flat object and not a nested one.

*Step D, separation logic*, only when a user must prove things about linked structures. Lean's [`vcgen`](https://lean-lang.org/doc/reference/latest/The--vcgen--tactic/) has a demonstration for it, not a library.

| Rejected | Why |
|---|---|
| A heap for all code (Dafny's way) | Every pure function would pay with frame conditions, and today's proofs would be lost |
| Asking the user for ownership annotations | TypeScript has no ownership types; users will not write them in existing code |
| A hidden "no aliasing" note | It would repeat S10 to S12: the reader does not see what is assumed |
| Reading `readonly` as "never changes" | Another name can still write the object. S11 has such a program |

## 4.3 Calls, classes and dispatch

**Recommended: a class hierarchy becomes one Lean sum with one case for each concrete class, and a small dispatcher function for each method.** First add "call of a value" to TSIR. When the exact class is known, or nothing overrides the method, call directly; this covers most code without dispatch. A constructor becomes plain data flow: a partial record that is filled, with `super(...)` returning the base fields. `instanceof` tests the case. Contracts on base methods come later as an option.

Two properties of TypeScript need care. An object literal can have a class type without being an instance, so the sum is complete only for classes with a private member; other class types need an "other" case or a refusal. And an exported function that takes a class makes a claim about the classes *in the project*. The report must say so ("closed program").

**Accept classes member by member.** Today one unsupported async method refuses the whole class, and 36 zod classes extend one base class with async methods. This one rule could change the roadmap more than any feature (inference; it was not simulated).

| Rejected | Why |
|---|---|
| Lean `extends` for inheritance | Wrong value for overridden methods (decision D3) |
| A record of closures for each object | Fails when a method takes the same interface (Lean's positivity rule), and has no `instanceof` |
| An "exists a type" object | Rises to a higher Lean universe and does not fit the result monad |

## 4.4 Generics

**Recommended: one Lean definition with a type variable when the body only moves values, plus an explicit dictionary when it reads fields or compares.** `map`, `pipe` and `groupBy` need no dictionary. `T extends { id: string }` needs a getter for `id`. `===` needs JavaScript equality, because `NaN` differs from Lean equality. Bodies that depend on `keyof` or conditional types keep today's copies. This removes the refusal of exported generics that nobody calls, and a theorem then holds for *every* `T`. Rejected: erasing `T` to its bound, because the caller loses the extra fields in the result.

## 4.5 `any`, `unknown` and records with extra keys

**Recommended: three stages, in this order.** Stage A: an `any` that is only stored or passed is an opaque value. Stage B: use the more precise type where the checker or a flow analysis has one (`new Map()` with a type on the left, needless casts). Stage C: a universal type with one case for each kind of JavaScript value, and a test at each typed use.

What the theorem then says is honest: *if the model returns a value, Node returns the same value; if the model faults, nothing is claimed.* Functions, mutable objects and identity inside `any` wait for the heap.

**The trap is the other direction.** When a typed record becomes `any`, the model must not say that the declared keys are all the keys. The same problem is behind the refusal of `Object.keys(p)`. The recommended record has a **hidden rest**: the declared fields, in order, plus an unknown list of other keys. `Object.keys(p)` then contains the declared keys *and possibly others*. This is a weaker but true answer. No tool was found that ships it (inference), so it needs a prototype first.

| Rejected | Why |
|---|---|
| Trust the claimed type (`x as T` is true) | This is pattern 1 of the false results. It is exactly S2 |
| Treat `any` as an integer | Two different objects would obey integer laws |
| Ask users to replace `any` by `unknown` | Tried at four places in zod: 85 type errors (D-18) |
| Keep refusing | Then 60 % is impossible, and `JSON.parse` and `catch (e: any)` stay out |

## 4.6 Unions, enums, tuples, `never`

**Recommended: one function decides each conversion and returns the evidence for it, so that the check and the emitted code cannot disagree** ([Laurel's design](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelDesignerGuide.lean)). Untagged unions become sums that are split by a run-time test: `typeof`, `Array.isArray`, own key, or class tag. Two records that overlap need the hidden rest of section 4.5, or a refusal. A tag keeps its own field, so that a false tag is tested and not dropped (this closes S2 for good). `never` becomes Lean's empty type; `assertNever` keeps its run-time branch when an `any` or a cast can reach it. An enum member becomes a constant, and a numeric enum is a number with a membership test. A tuple whose members have one type may be read as a list, but never written as one (S1).

## 4.7 Exceptions

**Recommended: each function has a union of the types that it can throw, computed by the tool, with one "unknown" case for external code.** The caught variable has that union type, and `instanceof` narrows it. Correct the table of built-ins first: this is small and removes E240 and E239 from ordinary "validate and throw" code. Rejected: one universal thrown type for all functions, because then every theorem mentions a large type.

## 4.8 Numbers, strings and library

**Recommended: the exact double as the meaning, integers as a proved shortcut.** Lean 4.34.0, the version in use, proves `0.1 + 0.2 ≠ 0.3` and `0.25 ≠ 0.75` with `decide` and standard axioms only (checked by hand by the orchestrator). Lean's equality on `Float` is the same as JavaScript's `Object.is`, and `==` is the same as `===`. So S6's number cases disappear at the root.

The costs are known. Core has almost no lemmas about floats. `floor`, `ceil`, `round`, `%` and `toString` are opaque in core and must be defined on the model. One addition takes about 6 ms in the kernel in a loop of 1,000 (measured on a loaded machine), about 25 times slower than exact rational arithmetic. For products, `0 * -5` is `-0`, so the integer shortcut for `*` needs a condition. **Test on a branch first**: rebuild the present corpus with the new type. If integer proofs get clearly worse, keep the checked integer as a second type.

| Library class | Examples | Technique |
|---|---|---|
| Fully determined | `slice`, `padStart`, `join`, `toFixed`, `toISOString`, `path.join` | Lean definition, compared with Node |
| Last digit free | `Math.sin`, `**` | A relation, or a named and tested assumption |
| Depends on the machine | `Intl`, time zone, `process.env` | An input object with laws |
| Different at each call | `Math.random`, `Date.now`, `fetch` | Any value of the type, new at each call |
| Needs identity | typed arrays, `WeakMap`, iterators | After the heap |

Bitwise operators become 32-bit vectors and bigint becomes Lean's `Int`; both are ordinary work. For regular expressions, keep the engine, use [Warblre](https://github.com/LindenRegex/Warblre) and Test262 as judges, and port [Linden](https://arxiv.org/abs/2507.13091) only if users need theorems about patterns. Rejected as a meaning: rationals, because `0.1 + 0.2` would be `0.3`; keep them as a proof tool for error bounds.

## 4.9 External code and contracts

**Recommended: three steps.** Now: refuse an external when the Lean form of an argument has lost something that the result depends on (T-P6-293). Next: give unknown code a default meaning, "any value of the declared type, or a throw, new at each call", with the assumptions listed. Then: let users write contracts in a project file.

Each contract must come with a **witness**: a function that satisfies it. In Lean a contradictory contract then cannot even be declared (checked on 4.34.0). The best witness is a small TypeScript version of the function, because it is also the test oracle. A witness stops contradictions, not mistakes, so the contract must also be tested against the real package. `console.log` becomes a no-op with the note "output is not modelled".

Rejected: trusting `.d.ts` files. A study found mismatches in 49 of 54 libraries ([TSTest](https://users-cs.au.dk/~amoeller/papers/tstest/paper.pdf)).

## 4.10 Holes and levels

**Recommended: publish a level for each declaration, not one number.** Holes would make 80 to 106 of the 199 refused values partial, with a median of one hole (estimate). Build the *fault on reach* first: an unsupported expression fails the model only when the run gets there. Real holes come second, and only for expressions without side effects; 27 of 114 refused values (24 %) have only such reasons (estimate).

| Level | Claim | Today |
|---|---|---|
| L0 Seen | Parsed, with a reason for each refusal | 525 of 525 |
| L1 Partial | Translated with faults or holes | none; 80 to 106 more values possible (estimate) |
| L2 Modelled | No hole, and no answer that rests on an opaque built-in | the 124 minus about 11 (inference) |
| L3 Tested | Compared with Node on its inputs, inputs outside the model counted | not measured for the three libraries |
| L4 Safe | Proved: never faults for the stated inputs | not measured |
| L5 Proved | At least one theorem that a person asked for | 3 or more properties are planned per library |

## 4.11 Trust in the translator

**Recommended: three guards.** First, make the 27 unsound programs and each S program regression tests, with the rule "refused, fault, or Node's value". Holes 9, 13, 20 and 21 become live as soon as enums, `instanceof` and class unions are built, so these programs belong in the tests of *those* tasks. Second, widen the differential test to aliases, key order, callbacks that write, `undefined` keys and fractions, and run it on the three libraries. Third, use Tarski as a second judge beside Node, and later try to prove for each declaration that the generated Lean and the evaluator agree, as Thales does. Tarski uses Lean 4.37.1 and this project 4.34.0, so it needs a separate process or an upgrade.

---

# 5. Roadmap

**Conclusion. Nine phases, soundness first. Phases 1 to 4 need no heap and only the two harmless stages of `any`, and they can lead to at most 247 of 525 (47.0 %). The goal of 315 is passed only in phase 7, because zod's base class contains async methods.** If classes are accepted member by member, this can come earlier; nobody has simulated that.

**How the bounds were made.** The study's own script (file 8) was run again for this report, from a copy, with the phases below. It first reproduced the baseline of 124 and the study's published order. All values are upper bounds: hidden reasons and Lean errors are not in them, and std-semver has already shown a case where the bound was 77 and the result 0. Sizes are judgements, not measurements. This report gives no durations, because nobody has estimated the effort.

| Phase | Content | After it, today's definition (of 525) | std-semver / tempo / zod (of 89 / 148 / 288) | After it, recommended definition (of 558) | Size |
|---:|---|---:|---:|---:|---|
| today | | 124 (23.6 %) measured | 30 / 72 / 22 | 97 (17.4 %) measured | |
| 0 | Stop the false proofs | 124, may **fall** | may fall | 97, may fall | medium |
| 1 | One Lean type per type; false refusals; honest levels | 124 | 30 / 72 / 22 | 97 (17.4 %) | medium |
| 2 | Everyday code: syntax, calls, local mutation, exceptions | 145 (27.6 %) | 32 / 90 / 23 | 118 (21.1 %) | large |
| 3 | Named state and object `===` | 180 (34.3 %) | 52 / 90 / 38 | 153 (27.4 %) | medium |
| 4 | Numbers, library, type shapes, generics, contracts | 247 (47.0 %) | 81 / 114 / 52 | 216 (38.7 %) | large |
| 5 | Classes and the heap | 256 (48.8 %) | 81 / 120 / 55 | 225 (40.3 %) | large |
| 6 | `any` and `unknown` as a checked value | 289 (55.0 %) | 84 / 132 / 73 | 264 (47.3 %) | medium |
| 7 | Async | 387 (73.7 %) | 84 / 132 / 171 | 558 (100 %, by construction) | large |
| 8 | Hosts, protocols, generators, JSX, decorators | not measurable here | – | – | large |

**The order follows file 8 with two changes.** File 8 puts module state first, because it alone gives +15. Here it comes after calls and local mutation, because its frequency order places it later, and because only calls, local mutation and cheap syntax were stable at the front of all weightings. If a quick rise of the score matters, phase 3 can move before phase 2: module state alone gives 139 (26.5 %). Second, the numbers stand in phase 4 although they add 0 to the score: 24 rows marked "high" in the inventories depend on them, more than on any other step without corpus gain.

**Phase 5 looks weak and is not.** It adds only 9 declarations when it is built, but phases 6 and 7 cannot pay without it: without the heap the ceiling is 266, without the class steps 287, without state across `await` 289.

## 5.1 The phases in detail

**Phase 0. Stop the false proofs.** Depends on nothing. No feature that widens the accepted code should be merged before it is closed.

| Work | Tasks | Size | Acceptance test |
|---|---|---|---|
| Externals over values that lost something | T-P6-293, 294 | medium | The 11 theorems of S6 and S7 and the 5 forms of S8 are refused, fault, or cannot be proved. A list says for each type what its Lean form loses |
| Own keys that hold `undefined` | T-P6-297, 298 | small | S3 and S4 give Node's value, with the optional flags on and off |
| Tags are tested, not dropped | T-P6-243 | medium | All 12 functions of S2 give `"Q"` or fault, alone and in a module with other functions |
| Tuples are no lists | T-P6-300 | small | The 7 functions of S1 are refused |
| Claimed library results | T-P6-301 | small | S9 is refused or states a located assumption. `Array.from({ length: n }, f)` is not made worse |
| Reads across foreign code | T-P6-302 | medium | S10, S11 and S12 are refused, or their assumption text is false for each counterexample |
| Callbacks with another signature | T-P6-303 | medium | S13 is closed; `xs.map(f)` with a one-parameter `f` of the program stays accepted |
| Effect `Schema` names | T-P6-212 | small | The union member has the interface's own type |
| Optional chain with a false `!` | no task yet | small | The two programs fault |
| The 27 unsound programs with 387 variants become a permanent test | no task yet | small | Each one is refused, faults, or gives Node's value. A second set of false theorems must *fail* to be proved |

**Phase 1. Ground.** Depends on phase 0 for the type rules.

| Work | Tasks | Size | Acceptance test |
|---|---|---|---|
| One Lean type per TypeScript type | T-P6-295, 279, 208, 283 | medium | The three functions of T-P6-295 build in Lean. The rewritten std-semver no longer fails for this reason |
| Programs that Lean rejects | T-P6-296, 228, 235, 241, 251, 256, 258, 259, 262, 267, 273, 276, 287, 291 | medium | Every row of section 2.2 is accepted or refused with a reason |
| One bad module does not set a library to 0 | no task yet | small | A library with one rejected module reports the others |
| False refusals | section 2.3; no tasks yet except T-P6-274, 299 | medium | Each row of 2.3 is accepted and equals Node |
| Levels L0 to L5 and fault on reach | no task yet | medium | The report shows a level for each declaration and names each opaque built-in |
| Correct EL-COMP-016 and the messages | no task yet | small | Appendix H is empty. A script checks the table against real samples |

**Phase 2. Everyday code.** Depends on phase 1. Decision D1 is taken here.

| Work | Size | Acceptance test |
|---|---|---|
| Cheap syntax: destructuring in `for…of`, `case Color.Red`, `case undefined`, fall-through, `x == null`, `x++` as a value, swap, spread arguments, enum members, `let r` set in `try` or `switch`, nested and recursive local functions | medium | The matching rows of appendices B, C and E equal Node |
| Call of a value; method call on a known class; built-ins as values | medium | C03 to C07, C13 and `import * as B` work, with evaluation order tested |
| Precise tracking of local objects; writes to parameters; closures that do not escape | medium | B04 to B16, A02 to A09, O02 to O05, P01, P02 and P05 of appendix D. The differential test creates aliases on purpose and finds no difference |
| Union of thrown types; usable caught value; error classes with fields | medium | "validate, collect, throw" and `catch (e) { if (e instanceof Error) … }` equal Node |
| `never` as the empty type | small | `assertNever` and `kind?: never` work; a false value still throws |
| `console.log` as a no-op with a note | small | A function with a log line is accepted, and the report says that output is not modelled |

**Phase 3. Named state and identity.** Depends on D1, D7 and phase 2.

| Work | Size | Acceptance test |
|---|---|---|
| State monad for module variables, caches and escaping counters | medium | zod's `overrideErrorMap` and one counter closure equal Node for a sequence of calls. A write before a `throw` survives |
| `===` on objects with an unknown answer | small | `f(o, o)` and two equal copies: no theorem says `true` for the copies |

**Phase 4. Values: numbers, library, types.** Depends on phase 1. The parts do not depend on each other, so they can run at the same time.

| Work | Size | Acceptance test |
|---|---|---|
| Doubles, on a branch first | large | The present proofs still close. `Math.floor(7 / 2)`, `0.1 + 0.2` and `toFixed` equal Node on edge values: NaN, `-0`, 2^53, subnormals |
| Bitwise operators and bigint | small | The 15 bitwise and 13 bigint forms of appendix B equal Node |
| Strings, arrays, `Map.has`, dates to text | medium | The determined members have a definition; no opaque result remains in the corpus |
| `new RegExp`, named groups, look-behind | medium | The std-semver patterns equal Node; the Test262 regex cases run |
| Union shapes, tuples, intersections, enums (X1) | large | The rows with R-UNION, R-TUPLE and R-ENUM in appendix E |
| Records with a hidden rest; computed keys; `in` | medium | `Object.keys(p)` proves "contains the declared keys" and does **not** prove "equals" them |
| `any` stages A and B | small | `new Map()` and unused `any` fields are accepted |
| Generic definitions with dictionaries | medium | An exported `groupBy` that nobody calls has a theorem for every `T` |
| `Intl` and time zone as an input with laws | medium | tempo's local-time functions depend on a named input |
| User contracts with a witness; default for unknown code | medium | A contradictory contract is rejected by Lean. A contract file is listed in the report and tested against the real package |

**Phase 5. Classes and shared objects.** Depends on phase 3 (state), D2 and D3.

| Work | Size | Acceptance test |
|---|---|---|
| Heap memo and prototype (T-P8-01, 02), then an implementation | large | The border theorem holds for one *nested* class and one `Map` of objects. The pure code of the corpus does not change |
| Constructors, `super`, parameter properties, optional fields | medium | C18, C32 to C37, C41 and C42 equal Node, also when a constructor throws |
| Class tag, dispatch, `instanceof`, abstract, getters | large | An override that is called from inherited code gives the derived answer. The unsound programs 14, 18, 20 and 21 fault or equal Node |
| Generic classes; member by member acceptance | medium | A class with one unsupported async method keeps its other methods |
| Namespaces, symbols, getters in literals (X2) | medium | zod's namespaces are accepted |

**Phase 6. Checked `any`.** Depends on the hidden rest (phase 4) and the heap (phase 5) for functions and mutable objects inside `any`. Includes T-P8-03.

| Work | Size | Acceptance test |
|---|---|---|
| Universal value, test at each typed use, `unknown` and `catch (e: any)` | medium | A wrong claim always faults. A typed record that is turned into `any` never proves an exact key list. `getParsedType` of zod equals Node |

**Phase 7. Async.** Depends on phases 3 and 5.

| Work | Size | Acceptance test |
|---|---|---|
| Safe forms: `return f()`, `Promise.all` over separate state, async lambdas, `Promise.resolve`, async methods of immutable classes | medium | Equal to Node under a controlled scheduler that tries many orders |
| Yield points with a task pool | large | S11 has a *true* theorem. The lost update can be proved. `race` and a shared cache equal Node in every tried order |

**Phase 8. The outside world, on demand.** Contracts for `fetch`, files, `process` and the DOM; generators and iterator objects; more of the Effect API; JSX as function calls; a fixed list of decorators; export to Quint or Veil; separation logic. Each item needs a user who asks for it. JSX, decorators and `using` were not studied, so their design is open.

## 5.2 Dependencies

| Phase | Needs | Can run beside |
|---:|---|---|
| 0 | – | 1 (false refusals only) |
| 1 | 0 | – |
| 2 | 1, D1 | 4 (numbers branch, strings, bigint) |
| 3 | 2, D7 | 4 |
| 4 | 1, D4 | 2, 3 |
| 5 | 3, D2, D3 | 4 |
| 6 | hidden rest of 4, heap of 5, D5 | the first half of 7 |
| 7 | 3, 5 | 6 |
| 8 | contracts of 4; protocols need 7 | – |

## 5.3 Where the open P6 tasks fit

**Conclusion: 11 of the open P6 tasks protect the truth of the product, about 20 protect the build, and most of the others can wait.** Together the open tasks add at most 3 declarations to the score (127 of 525), or 7 if no hidden reason counts (131). Only T-P6-213, 280, 263 and 269 touch a cause that the corpus contains, each in a narrow case.

| Phase | Open tasks | Judgement |
|---:|---|---|
| 0 | 212, 243, 293, 294, 297, 298, 300, 301, 302, 303; also 277 (298 waits for it, blocked) | Do now |
| 0, check | 266 | Find out whether the value is wrong |
| 1 | 208, 228, 235, 241, 251, 256, 258, 259, 262, 267, 273, 276, 279, 283, 287, 291, 295, 296 | Do next: each one can set a library to 0 |
| 1 | 252 (names in messages), 274 (doubling), 281 and 292 (test workers), 299 | Do next, small |
| 2 | 261, 263, 269, 270 (claimed) | Part of everyday code |
| 4 | 229, 231, 233, 248, 257, 265, 271, 272, 275, 280, 289, 290 | Do them inside the general rule of phase 4, not one by one |
| 6 | 213, 218 (blocked), 219, 221, 238, 239, 250, 260, 264, 268, 278, 284, 285, 286 | **Can wait.** All are special cases of `unknown`. One universal value should replace them |
| later | 227, 230, 236 (constants that Lean must compute), 249 (Effect ports), 288 (Schema by name) | **Can wait.** They change speed or rare forms |
| gate | T-P6-EXIT | Needs the new definition of section 7 |

**About 14 tasks patch `unknown` one form at a time.** The report recommends stopping them until decision D5 is taken. That is an inference about effort: the universal value covers the same reads by one rule.

---

# 6. Full feature table

**Levels:** *refused*; *partial* = some forms work; *opaque* = accepted without knowledge; *works* = accepted by Lean, and equal to Node where it was compared. **Target:** *modelled* = a real answer, compared with Node; *contract* = true under a listed assumption; *permanent refusal* = never. The phase is that of section 5.

## 6.1 Expressions, statements and control

| Feature | Today | Target | Phase or reason |
|---|---|---|---|
| Integer arithmetic below 2^53, comparison, `&&`, `\|\|`, `??`, `?:` | works | modelled | – |
| Fractions, `/`, `%` with fractions, `-0`, infinity, above 2^53 | fault | modelled | 4 |
| `Math.floor(a / b)`, `Math.trunc(a / b)` | fault when not exact | modelled | 2 for integers, 4 in full |
| `**` | works for safe integers | modelled | 4 |
| Bitwise operators | refused | modelled | 4 |
| bigint values, text, `===` | partial | modelled | 1 (literals), 4 |
| bigint arithmetic | refused | modelled | 4 |
| `===` on primitive values | works | modelled | – |
| `===` on objects | refused | modelled as an unknown answer, exact in the heap | 3, 5 |
| `== null`, `!= null` | refused | modelled | 2 |
| `==` that converts, `<` on mixed types | refused | permanent refusal | Hidden conversion; the type checker already refuses most forms |
| `x++` and `x = e` as a statement | works | modelled | – |
| `x++`, `x = e` as a value; destructuring assignment | refused | modelled | 2 |
| `typeof` | works | modelled | – |
| `instanceof` | `Date` only | modelled | 2 (errors), 5 |
| `in` | tagged shapes only | modelled | 4 |
| `delete` | refused | modelled | 4 (dictionaries), 5 |
| `void`, comma operator | refused | modelled | 2 |
| Optional chaining | works for fields and values | modelled | calls in 2 |
| Non-null `!` | works, faults if false | modelled | inside a chain: 0 |
| Template strings | works | modelled | – |
| Tagged templates | refused | modelled | 2 |
| Object spread in first place | works | modelled | – |
| Other spreads, rest of an object | refused unless exact | modelled, "possibly more keys" | 4 |
| Array spread | works; not for strings, maps, iterators | modelled | 4 |
| Spread arguments `f(...xs)` | refused, except into a rest parameter | modelled | 2 |
| Computed keys | refused | modelled | 4 |
| Getters, setters, methods in object literals | refused | modelled | 2 (methods), 5 |
| Regular expression literals | works for the supported syntax | modelled | 4 for the rest |
| `if`, `while`, `do`, `for`, labels on loops | works | modelled | – |
| `for…of` over arrays, sets, maps, strings | works with one name | modelled | destructuring: 2 |
| `for…in` | refused | modelled, order stated only where the standard fixes it | 4 |
| `for await` | refused | modelled | 8 |
| `switch` on literals | works | modelled | – |
| `switch` with enum, constant or `undefined` labels; fall-through | refused | modelled | 2 |
| `switch (true)` | refused | modelled | 2 |
| `var` | refused | modelled | 2, low value |
| Local functions, recursive local arrows | refused | modelled | 2 |
| Local `type`, `interface` | refused | modelled | 1 |
| Local `class`, `enum` | refused | modelled | 5 |
| `throw`, `try`, `finally` | works for one thrown type | modelled | 2 |
| Use of the caught value | refused | modelled | 2; external errors 6 |
| Jump out of `finally` | refused | modelled | 2 |
| Catching a stack overflow | under an assumption | contract | The size of the stack is not in the language |
| `using`, `await using` | refused | modelled | 8 |
| `debugger` | refused | modelled as a no-op | 2 |
| `with` | refused | permanent refusal | Not legal in strict code; names depend on run-time objects |
| `eval`, `new Function` | refused | permanent refusal | The code does not exist before the run |

## 6.2 Functions, classes, generics, modules

| Feature | Today | Target | Phase or reason |
|---|---|---|---|
| Functions, defaults, optional and rest parameters, recursion | works | modelled | – |
| Closures that read | works | modelled | – |
| Closures that write, not escaping | refused | modelled | 2 |
| Closures that write, escaping | refused | modelled | 3, 5 |
| Function parameters | works under an assumption | contract | true text: 0 |
| Call of a record field, of a result, of a table entry | refused | modelled | 2 |
| Overloads | works with one result type | modelled | 4 |
| `bind`, `call`, `apply` | refused | modelled for known functions | 2, 5 |
| `arguments`, `f.caller` | refused | permanent refusal | Old forms; rest parameters replace them |
| Properties on functions, `f.length`, `f.name` | refused | permanent refusal for writes; names modelled on demand | Low value |
| Text of a function (`f.toString()`) | opaque, false statement | permanent refusal | The source text is not in the model |
| Generators | refused, except in `Effect.gen` | modelled | 8 |
| Generic functions that are called | works, at most 16 types | modelled for every `T` | 4 |
| Generics that nobody calls, with callbacks, that call generics | refused | modelled | 4 |
| Class with read-only fields: declare, construct, read | works | modelled | – |
| Instance methods | extracted, but cannot be called | modelled | 2 |
| Static methods | works | modelled | – |
| Static fields | refused | modelled | 5 (read-only: 2) |
| Parameter properties, optional fields, `super(...)`, new of a derived class | refused | modelled | 5 |
| Mutable fields | refused | modelled | 5 |
| `private`, `protected` | works | modelled | – |
| `#private` | refused | modelled | 5 |
| Getters | on a fresh instance only | modelled | 5 |
| Setters, `accessor` | refused | modelled | 5 |
| Override, abstract, `super.m()` | refused | modelled for a closed program | 5 |
| Generic classes, generic base | refused | modelled | 5 |
| `extends Error`, plain | works | modelled | fields: 2 |
| `extends Map`, `extends Array` | refused | modelled on demand | 8 |
| Class expressions, mixins | refused | modelled when static | 5; computed base classes stay refused |
| Decorators | refused | contract for a known list | 8 |
| `this` as a parameter | refused | modelled | 5 |
| Named, default and type imports, re-exports | works | modelled | – |
| `import * as B`, then `B.f()` | refused | modelled | 2 |
| Module constants | works | modelled | – |
| Module `let`, caches | refused | modelled | 3 |
| Exported mutable constants | accepted, false statement | contract or state | 0, then 3 |
| Top-level statements, registries | refused | modelled | 3 |
| Function calls between modules in a cycle | refused | modelled (merged) | 4 |
| Top-level `await` | refused | modelled | 7 |
| `import("./x")` with a literal path | refused | modelled | 7 |
| `import(computed)` | refused | permanent refusal | The module is not known before the run |
| `import.meta` | refused | contract | 8 |
| JSON imports | refused | modelled as a constant | 4 |
| Namespaces with values | refused | modelled | 5 |
| `declare`, ambient code | refused | contract | 4 |
| CommonJS `export =` | translated, not built | modelled | 8 |

## 6.3 Types

| Feature | Today | Target | Phase or reason |
|---|---|---|---|
| Primitive types, literals, interfaces, aliases, readonly | works | modelled | – |
| Conditional, mapped, template, `keyof`, utility types on concrete types | works: the checker resolves them | modelled | inside generic bodies: 4 |
| Structural width (more fields than declared) | works; key lists refused | modelled | 4 |
| Unions tagged by one string or boolean | works | modelled | tag must be tested: 0 |
| Tags: numeric, shared, several, nested, optional | refused | modelled | 4 |
| Shared field read before the tag is tested | refused at translate | modelled | 2 |
| Untagged unions of objects, `T \| T[]`, class unions | refused, except one shape | modelled when a run-time test exists | 4, 5 |
| Untagged unions with no run-time difference | refused | permanent refusal of the *test*; passing them on is fine | JavaScript itself cannot tell them apart |
| Intersections, number brands | partial | modelled | 4 |
| `T \| null \| undefined` | works; not at an optional field | modelled | 4 |
| `never` | refused | modelled | 2 |
| Tuples, fixed | works | modelled | writes refused: 0 |
| Tuples with optional or rest members | refused | modelled | 4 |
| String enums, `const enum` | type only | modelled | 2 |
| Numeric, mixed, flag enums | refused | modelled | 4 |
| Index signatures with string keys, `Record` | works as a `type`, refused as an `interface` | modelled | 1 |
| Numeric, symbol and template index signatures | refused | modelled | 4 |
| Callable objects, constructor types | refused | modelled | 4 |
| Recursive types | works; not through functions or `Map` | modelled | 5 |
| Nesting deeper than 32 | refused | modelled | 4 |
| `any`, unused or passed on | refused | modelled as opaque | 4 |
| `any`, used | refused | modelled with a test | 6 |
| `unknown` | tests and passing on | modelled | 6 |
| Type predicates, `asserts`, `as` | tested, fault if false; false tags are wrong | modelled | 0 |
| `symbol`, `unique symbol` | refused, except as string brand | modelled | 5 |
| Types from `.d.ts` files | works | contract | – |
| JavaScript with JSDoc and `checkJs` | works | modelled | – |
| JavaScript without checked types | refused | permanent refusal | Every claim rests on checked types. luxon has 713 type errors when it is checked |
| Code under `@ts-ignore` | assumption | contract | – |

## 6.4 Library, async and hosts

| Area | Today | Target | Phase or reason |
|---|---|---|---|
| `Array`: 22 of 49 members | modelled | modelled | – |
| `Array`: `join`, `flatMap`, `findIndex`, `forEach`, `reverse`, `Array.from`, … (18) | opaque | modelled | 4 |
| `new Array(n)`, holes | refused | holes: permanent refusal; filled arrays modelled | 4. A hole has no value of the declared type |
| `String`: 14 of 58 | modelled | modelled | – |
| `String`: 41 others | opaque | modelled; locale forms contract | 4 |
| `Number`: `toFixed`, `toString(radix)`, `toPrecision` | opaque, false statement | modelled | 0 (refused), then 4 |
| `Math`: 11 of 45 | modelled | modelled | – |
| `Math.sqrt` | opaque | modelled exactly | 4 |
| `Math.sin`, `log`, `**` with fractions | opaque | contract | 4. The standard leaves the last digits free |
| `Math.random`, clock | refused; `Date.now` as one input | contract, new value at each call | 4 |
| `Map`, `Set` on local values | works; `Map.has` opaque | modelled | 1 (`has`), 5 for shared maps |
| Objects as `Map` keys | refused | modelled | 5 |
| New `Set` methods, `groupBy` | refused or opaque | modelled | 4 |
| `Object.entries(record)`, `fromEntries` | works | modelled | – |
| `Object.keys`, `values`, `hasOwn` | refused or false statement | modelled | 0, 1, 4 |
| `Object.assign` | opaque or refused | modelled | 4 |
| `Object.freeze`, `seal`, `isFrozen` | opaque, false statement | modelled | 0 (refused), 5 |
| `Object.create`, `defineProperty` | refused | permanent refusal for changed attributes | Every later read could run code |
| `setPrototypeOf`, changed built-ins | refused or assumed | permanent refusal | The model of every object would change |
| `Proxy`, most of `Reflect` | refused | permanent refusal | Every access can run hidden code. [Strata](https://github.com/strata-org/Strata/blob/7523c9100/docs/verso/LaurelDesignerGuide.lean) and [TScert](https://github.com/cristianoc/TScert/blob/ef8c0f0e6/docs/SOURCE-FRAGMENT.md) refuse it too |
| `JSON.parse` with `as` | works, tested | modelled | without `as`: 6 |
| `JSON.stringify` | works for literals; else opaque or refused | modelled, with key order | 0, 4 |
| `RegExp` literals: `test`, `exec`, `match`, `replace` | works | modelled | – |
| `new RegExp`, named groups, look-behind, `\p`, flag `y` | refused | modelled | 4 |
| `RegExp.$1` and other old statics | refused or not run | permanent refusal | Hidden global state |
| `Date`: 38 of 51 | works | modelled | – |
| `Date` to text, `new Date(y, m, d)` | refused | `toISOString` modelled; local forms contract | 4 |
| `Temporal` | refused | modelled for plain dates and durations; zones contract | 8 |
| `Intl`, `localeCompare` | refused or opaque | contract | 4. The data belongs to the machine |
| Error objects | thrown only | modelled; `stack` contract | 2 |
| `Symbol` library | refused | modelled for the common well-known symbols | 5 |
| Iterator objects and helpers | refused | modelled | 8 |
| Typed arrays, `DataView`, `ArrayBuffer` | refused | modelled | 5, on demand 8 |
| `WeakMap`, `WeakSet` | refused | modelled | 5 |
| `WeakRef`, `FinalizationRegistry` | refused | permanent refusal | The time of garbage collection is not in the language |
| `SharedArrayBuffer`, `Atomics`, workers | refused | permanent refusal for now | Real parallel memory. No tool found covers it for JavaScript |
| `async`, `await` of the program's functions | works, with a wrong assumption text | modelled | 0, 7 |
| `Promise.all` | separate calls that do not await | modelled | 7 |
| `.then`, `race`, `any`, `new Promise` | refused | modelled | 7 |
| Timers | refused | "fires at some time" | 7 |
| `console.*` | refused | accepted, output not modelled | 2 |
| `path.join`, `encodeURIComponent`, `btoa`, `URL` parsing, `structuredClone` | refused | modelled | 4 |
| `fetch`, files, `process`, streams | refused | contract | 8 |
| What a remote server really answers | – | permanent refusal | No proof about it can come from the source |
| DOM, events | refused | contract | 8 |
| JSX | refused | modelled as function calls, contract for the framework | 8, not studied |
| npm packages with only types | refused | contract with a witness | 4 |
| Effect: 11 operations, services | works | modelled | – |
| Effect: `pipe`, `Layer`, `Option`, `Schedule`, … | refused | modelled or contract | 8 |

**The permanent refusals in one list.** `eval` and `new Function`; `with`; `Proxy`; changed prototypes and property attributes; computed `import()`; `arguments` and writes to function properties; the text of a function; array holes; converting `==`; old `RegExp` statics; `WeakRef` and `FinalizationRegistry`; JavaScript without checked types; shared memory between threads (for now); facts about remote systems. Each should be refused *per declaration*, with the reason.

---

# 7. The 60 % goal

**Conclusion. The goal of 60 % cannot be met under the present rules. The recommended change is one decision with three parts: count only code that runs; count it only when it is tested against Node; and move the 60 % gate from the end of P6 to the end of phase 7, with separate floors for the two smaller libraries before that.** This definition makes today's number *lower*, not higher.

## 7.1 The conflict

60 % of 525 is 315 declarations. ADR-EL-006 clause (d) refuses `any`; with that rule the ceiling is 251, or 240 without any `any` stage. ADR-EL-012 gives no heap; without it the ceiling is 266. The model is sequential; without shared state across `await` the ceiling is 289. Each rule alone makes 315 impossible. H-15 says that the threshold stays hard and that a stricter definition never moves it. So an owner must change a rule, the goal, or its date. (All ceilings are upper bounds.)

## 7.2 The candidate definitions

| Definition | Today (measured) | Ceiling, all features | Ceiling without `any` | Ceiling without heap | What it says | Weakness |
|---|---:|---:|---:|---:|---|---|
| **Present (H-15)**: 525 declarations | 124/525 = 23.6 % | 73.7 % | 45.7 % | 50.7 % | "Lean has an object with this name" | 115 rows can never count. Falls when classes work |
| Present, without the 115 types | 124/410 = 30.2 % | 94.4 % | 58.5 % | 64.9 % | same | Easier than today with no new feature |
| Source declarations, without member rows | 239/525 = 45.5 % | 100 % | 68.4 % | 75.4 % | "accepted" | Nearly doubles today's score for nothing |
| Source declarations plus own class members | 239/787 = 30.4 % | 100 % | 45.7 % | 50.5 % | "How much of what I wrote is accepted?" | A type counts although nothing runs |
| **Behaviour only**: values and own class members | 97/558 = **17.4 %** | 100 % | 37.7 % | 41.7 % | "How much of the code that runs is modelled?" | Shows no progress for work on types |

A ceiling of 100 % is true by construction: every known reason is assumed solved. Ceilings are upper bounds from the study's script.

By library, *behaviour only* gives std-semver 33.3 %, tempo 52.8 % and zod under 2 % today.

## 7.3 The recommendation: definition and target together

| Part | Recommended | Reason |
|---|---|---|
| Rows | Values and own class members. Inherited copies and re-exports are no rows. Types are reported beside the score | A theorem is about behaviour. The denominator does not move when classes start to work |
| When a row counts | Level L3: accepted by Lean, no opaque built-in in the answer, and compared with Node without a difference | Today a function that returns an opaque value counts. "Accepted" is not what a user means by "covered" |
| Shown beside it | L1, L2, L4 and L5, and the old score, for a while | Old and new values stay comparable |
| Blocking condition | **No open false statement.** With one open, the score is published as "not valid" | A percentage of accepted code means nothing while accepted code can be proved wrong |
| Target | **335 of 558 (60 %)**, at the end of phase 7 | The upper bound is 264 (47.3 %) after phase 6, so no earlier date is honest |
| Floors on the way | At the end of phase 4: at least 60 % in std-semver *and* in tempo, each on its own | Upper bounds there are 78 of 81 (96 %) and 105 of 123 (85 %). zod cannot hide them, and they cannot hide zod |
| Second corpus | Before the number is called "TypeScript coverage": the 100-repository count designed in file 8, plus one NestJS service, one React logic layer and one command-line tool | The present corpus has no application code |

**Why this is not chosen to look better.** Today's value falls from 23.6 % to 17.4 %. Removing the functions with opaque answers lowers it to about 86 of 558 (15.4 %, inference), and the Node comparison may lower it again, because it was never run on these libraries. The distance to 60 % grows from 191 to at least 238 rows. What the change gives is a number that cannot rise without verified behaviour.

**What to do with the P6 exit gate.** Replace "at least 60 %" at the end of P6 by: phase 0 closed; phase 1 closed; every declaration has a level; the L3 score is published with no threshold. This is a waiver of a hard row, so only the owner can decide it (H-15). If the owner wants to keep a number at P6, no honest one is above 25 % under the present definition.

---

# 8. Risks, open questions and limits

## 8.1 Risks

| Risk | Why it is real | What reduces it |
|---|---|---|
| New features open old holes | Unsound programs 9, 13, 20 and 21 are safe only because the feature is missing | The 27 programs are tests of those tasks |
| A mistake in the alias analysis | Phase 2 accepts many more writes; the random tests never create aliases | Generate aliases before the phase starts |
| Doubles make integer proofs slow | 6 ms for one addition in the kernel; no lemmas in core | A branch with the whole corpus; a stop rule |
| The heap spreads | Types that are assignable to each other share the choice, so one mutable use can pull many types in | Report the line that caused it; count the types on the corpus first |
| Upper bounds are far too high | std-semver: bound 77 values, result 0 | Measure after each phase; score by module |
| Large mutual blocks in Lean are slow | Dispatch multiplies recursion. The speed fix of December 2026 is in 4.38.0-rc2, not in 4.34 | Test one zod hierarchy early; plan an upgrade |
| A false contract | Creusot and Dafny had them for years | Witness plus tests against the real package |
| Lean itself has errors | A [kernel soundness bug](https://leodemoura.github.io/blog/2026-8-1-postmortem-for-kernel-soundness-bug-14576/) was fixed in 2026. [Compiled `partial_fixpoint` code](https://github.com/leanprover/lean4/issues/16887) can return a value where the function never ends | Do not use `native_decide`; keep the kernel replay |
| Competitors move faster | Six TypeScript verifiers appeared between March and October 2026 | Keep the difference: kernel-checked statements about values |

## 8.2 Open questions for the owner

| Question | Recommendation |
|---|---|
| May `any` be accepted as a checked value? | Yes, in three stages. Never as a trusted claim |
| Are real doubles adopted? | Yes, after the branch test |
| Is a heap implementation planned? | Yes, after phase 3, and only for types that need it |
| Which definition and place for 60 %? | Section 7.3 |
| May proofs use `bv_decide`? It adds an axiom that trusts compiled code | Not by default; as a named trust class |
| Is Mathlib allowed? [FloatLib](https://github.com/lean-dojo/FloatLib) needs it | Not now. [lean-hardware-float](https://github.com/kim-em/lean-hardware-float) does without |
| Is a Lean upgrade planned? | Yes, before phase 5 |
| May TScert's tests be reused? | Only after a licence decision. Rewrite the ideas |

## 8.3 What was not tested

No feature of the roadmap was built, so **no gain in this report is a measurement**. The following is also unknown: real projects with React, NestJS, Node servers or a command line; JSX, decorators and `using`; projects of many modules and their Lean build time; most `Temporal` members and `Intl` options (33 other library members were not run); library members beyond the few that were tried for false result types; class acceptance member by member; the hidden reasons in tempo (read by hand) and in zod (found by a scan); Effect and npm samples in Lean; two-module cycles; projects with the index flags off beyond extraction and translation. "How common" is the judgement of the inventory authors and seldom a count. "No task" is the result of a keyword search.

## 8.4 What was only read

All statements about other tools come from their documentation, source or papers. TScert, Thales, Ariadne, LemmaScript, TLA-ts, Quint, Veil and FloatLib were **not run**. Success rates, such as Tarski's 14,420 tests, are the authors' numbers. The following was run for the study on Lean 4.34.0 as small programs only: the double examples, the universal value, the hierarchy with a dispatcher, the field dictionary, the border theorem, the witness contract, the yield rule. They show that a shape is possible, not that it scales.

Checked by hand by the orchestrator: the `toFixed`, key order, sealed array and `"b" in u` results, one program for each of T-P6-300 to T-P6-303 (Node output against the emitted Lean term), and the two double inequalities. For this report, the phase bounds were computed again with a copy of the study's script. Everything else is one agent's measurement or a source's claim.

---

# Conclusion

The distance to "all of TypeScript" is not a long list of small gaps. About 50 causes explain 1,085 table rows, and seven missing pieces of semantics hold most of the corpus. That is why closing P6 tasks one by one moves the score by at most 7 declarations, while a rule such as "a call may have any callee" or "a class is accepted member by member" changes what whole files can do.

The more important result is about trust. The tool refuses the classic unsound programs well, and its false results appear where it *answers from a type* or *forgets a second writer*. Both are single rules. If these two rules, the 27 programs and the test of every assumption text become part of the product before phase 2, then each later feature can be added without repeating them. If not, classes, enums and the heap will open the same holes again, in larger programs.

---

# Appendices

Rows are copied by script from the inventories, so none is dropped. File paths are relative to the pinned checkout. The full code of each sample, the messages and the list of the 286 refused corpus declarations are in the notes (`research_notes/TypeScript full coverage for TSLean/issues/`). Kinds: NB or N = not built yet, DD or D = design decision, SL or S = soundness limit, B = bug. "none found" = no open task found by keyword on 26 December 2026.

| Appendix | Content | Rows |
|---|---|---:|
| A | The 27 classic unsound programs | 27 |
| B | Expression forms that do not fully work | 308 |
| C | Statements, exceptions, functions, async, modules | 147 |
| D | Classes, mutation, identity, linked data | 126 |
| E | Types | 411 |
| F | Library, hosts, npm | 93 |
| G | Every ECMAScript library member by status | 1,128 members |
| H | Wrong or old statements in documents and messages | 50 |
| I | Deliberate refusals, and whether the reason holds | 62 |
| J | Gain of each step | 32 |
| K | Sources | 491 links |
| L | Forms measured beside the real libraries | 40 |

## Appendix A. The 27 unsound programs

All pass the TypeScript checker with every strict flag on. W1 to W8 in this table are: W1 = S1, W2 = S2, W3 = S9, W4 = S7, W5 = S10, W6 = S13, W7 = S11, W8 = S12.

| # | Hole | Original program | Nearby forms | Worst result |
|---|---|---|---|---|
| 1 | `any` | refused E100 | all refused E100, E101, E217 | safe |
| 2 | type assertion | refused E512 | object literal E214; union member E305; list cast E512; `x as number` on `string \| number`: fault; `t as "A" \| "B"` then `switch`: fault | **wrong value when the literal is a tag (W2)** |
| 3 | non-null `!` | fault | all fault, also when the value is unused (`{ a: 1, b: x! }.a`: Node 1, fault) | safe |
| 4 | false type guard | fault | guard in another module, `filter`, `find`, `every`, `else` branch, on `undefined`, behind `await`: all fault | **wrong value when the literal is a tag (W2)** |
| 5 | false `asserts` | fault | all fault | **wrong value when the literal is a tag (W2)** |
| 6 | array covariance | refused E313 | all writes refused; copy (`[...xs]`) and read-only view = Node | safe |
| 7 | property covariance | refused E314 | all refused, also two parameters that alias | safe |
| 8 | `readonly` alias | refused E314 | write through the alias refused; **a callback or outside code that writes it is not seen** | **false statement (W5, W7, W8)** |
| 9 | method bivariance | refused E214, E213 | `(x: D) => …` for `(x: A) => …`: E512; **`(t: "A") => …` for `(t: string) => …` is accepted** | **wrong value, no cast (W2)** |
| 10 | width and spread | refused E305 | `Object.keys`, `JSON.stringify`, spread E305; `in` E201; rest E230; `for in` E233 | safe |
| 11 | width into optional | refused E305 | parameter, module, array, spread, function result, generic, `await`: all E305 | safe |
| 12 | narrowing kept over a call | refused E232 (nested function) | module state E244, E231; captured `let` E302; parameter E314; `xs.pop()` on a local then `xs[0]`: fault; **callback parameter and `await` accepted** | **false statement (W5, W7)** |
| 13 | number to enum | refused E114, E103 | all refused | safe, not tested further: numeric enums do not exist in the tool |
| 14 | base constructor calls override | refused E121, E205 | `this.m()` in a constructor, field order: E121 | safe |
| 15 | use before initialisation | refused E502 (module), E213 (local) | closure over a later `const` E213, also when it is initialised in time | safe |
| 16 | prototype keys | fault | dynamic key, other module, `?? 0`, array, `await`: fault | safe |
| 17 | `JSON.parse` | refused E100 without `as` | with `as N`: fault, outside `catch` too (Node `"ok"`) | safe |
| 18 | spread of an instance | refused E213, E310 | `{ ...new C(4) }.x` = Node | safe |
| 19 | generic write | refused E314 | returning a wider value E108; `"z" as T` keeps the text = Node | safe |
| 20 | structural class | refused E213 (`instanceof` is not modelled) | literal with its own `m` for a method E214; method call on a class-typed value E213 | safe |
| 21 | `instanceof` false branch | refused E103 | all refused | safe |
| 22 | array holes | refused E205 (`new Array(2)`) | `xs[3] = 4`, `length = 3` E314; `[1, , 3]` E214; `Array<number>(2)` E213; **`Array.from({ length: 2 })` accepted** | **false statement, no cast (W3)** |
| 23 | dropped optional parameter | refused E512 | driver refused; **the function that receives the callback is accepted** | **false statement (W6)** |
| 24 | optional field covariance | refused E314 | `delete` E214 | safe |
| 25 | `keyof` as key list | refused E305, E103 | `Object.values`, `entries` E100 | safe |
| 26 | tuple length | **ill-typed Lean (build fails)** | parameter, helper E313; `[T[]]` accepted | **wrong value, no cast (W1)** |
| 27 | `Object.assign` typing | refused E108 | spread of a wider value E305; same types, `Object.assign({v:1},{v:2})`: **ill-typed Lean** | safe |

## Appendix B. Expression forms that do not fully work

Of 572 expression forms and 3 JSX forms, 261 work and 6 are built without a comparison. "MODEL FAILURE" is a fault. The first table gives the cause of each root; the second gives each form with the roadmap phase.

| Root | Cause | Where | Forms |
|---|---|---|---|
| R1 | `frac` carries no value | lean/TsLean/Num.lean:20; ADR-EL-008; EL-COMP-006 §1 | 21: A03 A04 A05 A10 A21 A26 A29 A30 A31 A33 D02 D26 P05 P06 P60 P63 P71 P72 P73 P77 Q10 |
| R11 | a value-position update is hoisted from three places only | front/lower/expr.ts:138, :3249, :3391; front/lower/stmt.ts:687, :952-:992 | 19: G02 G06 G10 G11 G12 G13 G14 G16 G17 G18 G22 G23 G24 G28 G30 G31 G32 L26 N02 |
| R12 | interior assignment: only `let o = {..}` with field writes | front/lower/receiver-mutation.ts:203 (admittedInteriorAssignments); ADR-EL-012 | 16: G05 G19 G20 G21 G25 G29 G33 G34 G35 P12 P13 P15 P18 Q27 S16 S17 |
| R10 | a callee must be a name | front/lower/expr.ts:2725 and :2727 | 16: H20 H21 H23 H24 H25 H31 H42 H44 I25 K06 K21 K22 S18 S19 S22 S23 |
| R5 | no bitwise operator in TSIR or the front | front/lower/expr.ts:3251 and :3396; tsir/schema.ts:129 | 15: B01 B02 B03 B04 B05 B06 B07 B08 B09 B10 B11 B13 C13 C14 C15 |
| R15 | R-Exact: a spread, rest or key listing of a non-exact value | front/ownership/exact.ts:603 (realmSixGap); EL-COMP-007 §6 | 14: F16 I05 I11 I12 I13 I14 I16 I22 I29 P29 P78 P85 Q29 Q42 |
| R18 | destructuring forms | front/lower/stmt.ts:418, :421, :424, :474, :477, :1271, :1447 | 14: I26 L05 L10 L14 L15 L16 L17 L18 L19 L20 L23 L27 P80 S24 |
| R6 | no bigint operator in TSIR or the front | front/lower/expr.ts:3185, :3192, :3199, :3217, :3426; front/lower/stmt.ts:690, :952 | 13: C02 C03 C04 C05 C06 C07 C08 C10 C12 C16 C17 C20 C21 |
| R38 | opaque external: accepted, no value in Lean | TsLeanCorpus.External; ADR-EL-013 | 13: D14 D27 I21 P25 P26 P27 P28 P30 P75 Q38 Q44 S10 S21 |
| R28 | regular-expression construct outside the engine | TSL-E247; EL-COMP-012 §6.1 | 11: M08 M09 M10 M11 M13 M15 P42 P47 P48 P49 P50 |
| R13 | a receiver-mutating built-in outside a builder | TSL-E313, front/lower/receiver-mutation.ts; ADR-EL-012 | 10: H22 H26 M27 M32 N01 N08 N09 N11 N12 Q20 |
| R17 | ToString of a union or an object | front/lower/expr.ts:2950, :2951, :2962 | 8: D08 D09 D10 D15 D16 D17 Q47 Q56 |
| R7 | a bigint literal type has no value | front/types/naming.ts:543 drops a `bigint`; map-type.ts:147 then says `any` | 7: C01 C23 C25 P01 P02 P03 P04 |
| R37 | record read or literal the type cannot fix | front/lower/expr.ts:4261, :1636 | 7: H16 L22 Q30 Q31 S20 S29 S30 |
| R9 | enum: member read, or non-string enum | front/lower/expr.ts:335 (no enum branch in lowerPropertyAccess); TSL-E114 | 6: A35 B12 Q32 Q41 S01 S02 |
| R24 | union the mapper cannot discriminate | TSL-E103 | 6: A36 E23 E35 I15 K20 L24 |
| R31 | operator refused by name | front/lower/expr.ts:3157 (comma), :197 (`void`), :205 (`delete`) | 6: H01 H02 H03 H04 H05 K13 |
| R20 | object literal member or key form | front/lower/expr.ts:3549 (method, get, set), :4493 (key) | 6: I04 I06 I07 I08 I09 I19 |
| R27 | spread item that is no array | translate/convert.ts (TSL-E512); front TSL-E102/E115 for iterators | 6: I18 J03 J04 J05 J06 J08 |
| R40 | a cast or `!` that is false fails the model | assumptions a:cast.N, a:nonNull.N | 6: P23 P24 P68 Q40 Q50 Q51 |
| R2 | `floorDiv` is never produced | tsir/schema.ts:129 has the op, no producer in front; EL-COMP-006 §3.1 | 5: A28 P08 P09 P10 P11 |
| R8 | loose equality with a nil or mixed types | front/lower/expr.ts:3147; T-P6-68 point 1 | 5: C11 E10 E11 E12 E14 |
| R36 | `unknown` used by a cast or as text | TSL-E101, front/lower/unknown-uses.ts | 5: D25 H09 N03 P67 S28 |
| R23 | classes: parameter property, mutable field, heritage, method call | TSL-E121, front/types/classes.ts; front/lower/expr.ts:2727 | 5: H36 P19 P20 P84 S04 |
| R4 | integers above 2^53: checked arithmetic and text | ADR-EL-008; Num.lean `add`/`mul`/`pow` | 4: A06 A08 A11 P74 |
| R16 | identity of objects | TSL-E303, front/lower/expr.ts:3228; ADR-EL-012 | 4: E05 E06 E07 E41 |
| R21 | `instanceof` other than Date | front/lower/expr.ts:3127, falls to the identifier refusal at :335 | 4: E32 E33 E36 S05 |
| R19 | `&&` or `\|\|` with operands of two types | translate/expr.ts:2968, :982 | 4: F04 F09 P89 Q35 |
| R34 | no case for the expression kind | front/lower/expr.ts:205 | 4: H17 H18 H19 H40 |
| R26 | a tuple is a product, not a list | translate/expr.ts:1260, :1346, convert.ts; spec row TupleType | 4: J07 J19 Q53 Q54 |
| R3 | zero has no sign | ADR-EL-008; Num.lean `div` | 3: A09 A19 N07 |
| R35 | a global read as a value | front/lower/expr.ts:335 | 3: A24 P64 P65 |
| R46 | `this`, `arguments`, ambient value | front/lower/expr.ts:291, :2046; TSL-E243 | 3: E25 P34 P35 |
| R22 | `in` outside three cases | front/lower/expr.ts:3154 | 3: E29 E31 E37 |
| R14 | a closure writes a captured local | TSL-E302; ADR-EL-012 | 3: F15 G27 N10 |
| R30 | constructor outside the registry | front/lower/expr.ts:2651 | 3: H32 H35 H38 |
| R29 | `RegExp` and match-array members | front/lower/expr.ts:1002, :1012 | 3: H33 M28 M30 |
| R43 | inherited name read on a Record fails the model | EL-COMP-015 (Record as Map) | 3: P86 Q01 Q02 |
| R42 | `Object.is` | front/lower/expr.ts:2478; ADR-EL-008 | 2: A38 E38 |
| R33 | tagged template | front/lower/expr.ts:178 | 2: D22 D23 |
| R25 | `never` has no type | front/types/map-type.ts:115 | 2: F14 J13 |
| R32 | spread argument of a library or fixed-arity call | front/lower/expr.ts:205 (SyntaxKind 231), :2790 | 2: H28 H29 |
| R41 | generator, promise, class or module form of another topic | TSL-E251, E407, E214 | 2: H39 H43 |
| R45 | non-integer key kinds: symbol, numeric index | TSL-E104, front/lower/expr.ts:4493 | 2: I28 Q45 |
| R39 | `!` inside an optional chain is absorbed | EL-COMP-016 note CCR-EL-243, spec line 134 | 2: P22 Q39 |
| R47 | generic function used without a call | TSL-E122; front/lower/expr.ts:205 | 1: H41 |
| R44 | checker panic on `typeAt` | front/lower/expr.ts `typeAt`, TSL-E241 | 1: L25 |

| ID | Form | Result | Code | Root | Phase | Task | How common |
|---|---|---|---|---|---|---|---|
| A03 | fraction arithmetic x + 0.5 | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| A04 | percent: a * 0.1 | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| A05 | a / b then * | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| A06 | a + b, unsafe result | works in part, MODEL FAILURE |  | R4 | 4 | none found | high |
| A08 | a * b | works in part, MODEL FAILURE |  | R4 | 4 | none found | high |
| A09 | a / b | works in part, MODEL FAILURE |  | R3 | 4 | none found | high |
| A10 | a % b | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| A11 | a ** b | works in part, MODEL FAILURE |  | R4 | 4 | none found | medium |
| A19 | sign of minus zero observed: 1 / -a | works in part, MODEL FAILURE |  | R3 | 4 | none found | low |
| A21 | above 2^53 parameter compare | works in part, MODEL FAILURE |  | R1 | 4 | none found | low |
| A24 | Number.MAX_VALUE | refused at extract | TSL-E213 | R35 | 4 | none found | low |
| A26 | number to text ${0.5} | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| A27 | overflow literal 1e999 | refused at extract | TSL-E218 |  | - | none found | low |
| A28 | Math.floor(a / b) | works in part, MODEL FAILURE |  | R2 | 2 | none found | high |
| A29 | Math.floor of a fraction | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| A30 | Math.round(a * 100) / 100 | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| A31 | number compare === fractions | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| A33 | a % 1 | works in part, MODEL FAILURE |  | R1 | 4 | none found | medium |
| A35 | arithmetic on numeric enum | refused at extract | TSL-E213 | R9 | 2 | none found | medium |
| A36 | arithmetic on number & brand | refused at extract | TSL-E108 | R24 | 4 | none found | medium |
| A38 | Object.is(-0, 0) | refused at extract | TSL-E207 | R42 | 4 | none found | low |
| B01 | a & b | refused at extract | TSL-E214 | R5 | 4 | none found | high |
| B02 | a or b | refused at extract | TSL-E214 | R5 | 4 | none found | high |
| B03 | a ^ b | refused at extract | TSL-E214 | R5 | 4 | none found | medium |
| B04 | ~a | refused at extract | TSL-E214 | R5 | 4 | none found | medium |
| B05 | a << b | refused at extract | TSL-E214 | R5 | 4 | none found | medium |
| B06 | a >> b | refused at extract | TSL-E214 | R5 | 4 | none found | medium |
| B07 | a >>> b | refused at extract | TSL-E214 | R5 | 4 | none found | medium |
| B08 | a or 0 (32-bit wrap) | refused at extract | TSL-E214 | R5 | 4 | none found | high |
| B09 | compound &= or= ^= <<= >>= >>>= | refused at extract | TSL-E214 | R5 | 4 | none found | medium |
| B10 | flags test (f & FLAG) !== 0 | refused at extract | TSL-E214 | R5 | 4 | none found | high |
| B11 | <<= | refused at extract | TSL-E214 | R5 | 4 | none found | low |
| B12 | bitwise on boolean-cast number enum flags | refused at extract | TSL-E213 | R9 | 2 | none found | medium |
| B13 | constant folded 1 << 4 | refused at extract | TSL-E214 | R5 | 4 | none found | medium |
| C01 | bigint literal, separators, hex | refused at extract | TSL-E100 | R7 | 1 | none found | medium |
| C02 | bigint + | refused at extract | TSL-E212 | R6 | 4 | none found | medium |
| C03 | bigint - | refused at extract | TSL-E212 | R6 | 4 | none found | medium |
| C04 | bigint * | refused at extract | TSL-E212 | R6 | 4 | none found | medium |
| C05 | bigint / | refused at extract | TSL-E212 | R6 | 4 | none found | medium |
| C06 | bigint % | refused at extract | TSL-E212 | R6 | 4 | none found | low |
| C07 | bigint ** | refused at extract | TSL-E212 | R6 | 4 | none found | low |
| C08 | bigint < | refused at extract | TSL-E212 | R6 | 4 | none found | medium |
| C10 | bigint < number (mixed relational) | refused at extract | TSL-E212 | R6 | 4 | none found | low |
| C11 | bigint or number union == (mixed loose) | refused at extract | TSL-E200 | R8 | 2 | none found | low |
| C12 | bigint unary minus | refused at extract | TSL-E214 | R6 | 4 | none found | medium |
| C13 | bigint & | refused at extract | TSL-E214 | R5 | 4 | none found | low |
| C14 | bigint << | refused at extract | TSL-E214 | R5 | 4 | none found | low |
| C15 | bigint ~ | refused at extract | TSL-E214 | R5 | 4 | none found | low |
| C16 | BigInt(n) | refused at extract | TSL-E213 | R6 | 4 | none found | medium |
| C17 | Number(big) | refused at extract | TSL-E214 | R6 | 4 | none found | medium |
| C20 | bigint ++ | refused at extract | TSL-E215 | R6 | 4 | none found | low |
| C21 | bigint += | refused at extract | TSL-E215 | R6 | 4 | none found | low |
| C23 | bigint negative literal | refused at extract | TSL-E100 | R7 | 1 | none found | medium |
| C25 | bigint hex literal | refused at extract | TSL-E100 | R7 | 1 | none found | low |
| D02 | string + number | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| D08 | string + array | refused at extract | TSL-E219 | R17 | 4 | none found | low |
| D09 | string + record | refused at extract | TSL-E219 | R17 | 4 | none found | low |
| D10 | string + (string or number) | refused at extract | TSL-E219 | R17 | 4 | none found | medium |
| D14 | template with nested template | accepted, OPAQUE in Lean |  | R38 | 4 | none found | medium |
| D15 | template with array operand | refused at extract | TSL-E219 | R17 | 4 | none found | medium |
| D16 | template with Date | refused at extract | TSL-E219 | R17 | 4 | none found | low |
| D17 | template with union string/number | refused at extract | TSL-E219 | R17 | 4 | none found | high |
| D22 | tagged template, own tag | refused at extract | TSL-E206 | R33 | 2 | none found | medium |
| D23 | String.raw | refused at extract | TSL-E206 | R33 | 2 | none found | medium |
| D25 | string + unknown | refused at extract | TSL-E101 | R36 | 6 | none found | low |
| D26 | String(x) of fraction | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| D27 | toFixed | accepted, OPAQUE in Lean |  | R38 | 4 | none found | high |
| E05 | strict eq records (identity) | refused at extract | TSL-E303 | R16 | 3 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| E06 | strict eq arrays | refused at extract | TSL-E303 | R16 | 3 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| E07 | strict eq functions | refused at extract | TSL-E303 | R16 | 3 | T-P8-01, T-P8-02 (heap research, todo) | low |
| E10 | x == null (nullish test) | refused at extract | TSL-E200 | R8 | 2 | none found | high |
| E11 | x != null over T or undefined | refused at extract | TSL-E200 | R8 | 2 | none found | high |
| E12 | x == undefined | refused at extract | TSL-E200 | R8 | 2 | none found | medium |
| E14 | loose string == number (via any union) | refused at extract | TSL-E200 | R8 | 2 | none found | low |
| E23 | typeof x === "function" | refused at extract | TSL-E103 | R24 | 4 | none found | medium |
| E25 | typeof undeclared global | refused at extract | TSL-E217 | R46 | permanent for `arguments`; else 4 | none found | medium |
| E29 | k in Record<string,V> | refused at extract | TSL-E201 | R22 | 4 | none found | medium |
| E31 | i in array | refused at extract | TSL-E201 | R22 | 4 | none found | low |
| E32 | instanceof own class | refused at extract | TSL-E213 | R21 | 5 | none found | high |
| E33 | instanceof Error | refused at extract | TSL-E213 | R21 | 5 | none found | high |
| E35 | instanceof Map / Array | refused at extract | TSL-E103 | R24 | 4 | none found | medium |
| E36 | in catch: e instanceof Error ? e.message | refused at extract | TSL-E213 | R21 | 5 | none found | high |
| E37 | optional "x" in a with optional field | refused at extract | TSL-E201 | R22 | 4 | none found | medium |
| E38 | Object.is | refused at extract | TSL-E207 | R42 | 4 | none found | low |
| E41 | x === y identity of the same record var | refused at extract | TSL-E303 | R16 | 3 | T-P8-01, T-P8-02 (heap research, todo) | low |
| F04 | s && n value (mixed "" or number) | refused at translate | TSL-E500 | R19 | 4 | none found | medium |
| F09 | rec && rec.x | refused at translate | TSL-E500 | R19 | 4 | none found | high |
| F14 | ?? throw via function never | refused at extract | TSL-E116 | R25 | 2 | none found | medium |
| F15 | short circuit skips effect | refused at extract | TSL-E302 | R14 | 2; escaping 5 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| F16 | cond && spread object | refused at extract | TSL-E216 | R15 | 4 | none found | high |
| G02 | **= | refused at extract | TSL-E215 | R11 | 2 | none found | low |
| G05 | ??= on record field | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| G06 | ??= on Record<string> element | refused at extract | TSL-E215 | R11 | 2 | none found | high |
| G10 | xs[i++] = v | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G11 | xs[i++] read | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G12 | f(x++) | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G13 | x++ + x++ | refused at extract | TSL-E215 | R11 | 2 | none found | low |
| G14 | while (i-- > 0) | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G16 | if ((m = f()) !== null) | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G17 | while ((m = next()) !== undefined) | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G18 | return (x = 5) | refused at extract | TSL-E215 | R11 | 2 | none found | low |
| G19 | o.x += 1 | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| G20 | o.a.b = v nested | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| G21 | arr[i] = v and += | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| G22 | arr[i]! += v | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G23 | swap by destructuring [a,b]=[b,a] | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G24 | ({a, b} = o) | refused at extract | TSL-E215 | R11 | 2 | none found | low |
| G25 | write past the end xs[5] = 1 (hole) | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | low |
| G27 | assign to a captured let from closure | refused at extract | TSL-E302 | R14 | 2; escaping 5 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| G28 | arrow whose body is an assignment | refused at extract | TSL-E215 | R11 | 2 | none found | low |
| G29 | dynamic obj[k] = v in Record | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| G30 | o[k]++ | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G31 | ? : with assignment branches | refused at extract | TSL-E215 | R11 | 2 | none found | low |
| G32 | a && (x = 1) statement | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| G33 | xs.length = 0 | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| G34 | alias write then read through the other name | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| G35 | &&= / \|\|= on field | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | low |
| H01 | void 0 | refused at extract | TSL-E203 | R31 | 2 | none found | medium |
| H02 | void f() statement | refused at extract | TSL-E203 | R31 | 2 | none found | medium |
| H03 | delete o.k | refused at extract | TSL-E214 | R31 | 2 | none found | medium |
| H04 | delete rec[k] | refused at extract | TSL-E214 | R31 | 2 | none found | medium |
| H05 | comma (a, b) | refused at extract | TSL-E204 | R31 | 2 | none found | low |
| H09 | as unknown as T | refused at extract | TSL-E101 | R36 | 6 | none found | medium |
| H16 | as Record / {} as T | refused at extract | TSL-E214 | R37 | 4 | none found | high |
| H17 | new.target | refused at extract | TSL-E214 | R34 | 2 | none found | low |
| H18 | import.meta | refused at extract | TSL-E214 | R34 | 2 | none found | medium |
| H19 | dynamic import() | refused at extract | TSL-E213 | R34 | 2 | none found | medium |
| H20 | IIFE | refused at extract | TSL-E213 | R10 | 2 | none found | medium |
| H21 | IIFE function expression | refused at extract | TSL-E213 | R10 | 2 | none found | medium |
| H22 | conditional expression statement call | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| H23 | call through a returned function f(a)(b) | refused at extract | TSL-E213 | R10 | 2 | none found | medium |
| H24 | o.method() where field holds a function | refused at extract | TSL-E214 | R10 | 2 | none found | high |
| H25 | o["f"](x) | refused at extract | TSL-E214 | R10 | 2 | none found | low |
| H26 | f.call / f.apply / f.bind | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | low |
| H28 | Math.max(...xs) | refused at extract | TSL-E214 | R32 | 2 | none found | high |
| H29 | spread tuple into fixed params | refused at extract | TSL-E214 | R32 | 2 | none found | medium |
| H31 | throw expression in arrow via block | refused at extract | TSL-E213 | R10 | 2 | none found | medium |
| H32 | new Array(n) | refused at extract | TSL-E205 | R30 | 4 | none found | medium |
| H33 | new Error("m").message | refused at extract | TSL-E214 | R29 | 4 | none found | medium |
| H35 | new RegExp(s) | refused at extract | TSL-E205 | R30 | 4 | none found | medium |
| H36 | new of own class | refused at extract | TSL-E213 | R23 | 5 | none found | high |
| H38 | new Uint8Array(4) | refused at extract | TSL-E205 | R30 | 4 | none found | medium |
| H39 | new Promise | refused at extract | TSL-E407 | R41 | 7, 8 | none found | high |
| H40 | class expression | refused at extract | TSL-E214 | R34 | 2 | none found | low |
| H41 | generic call with explicit type args / instantiation expression | refused at extract | TSL-E214 | R47 | 4 | none found | low |
| H42 | function expression named, recursive | refused at extract | TSL-E213 | R10 | 2 | none found | low |
| H43 | generator expression | refused at extract | TSL-E251 | R41 | 7, 8 | none found | low |
| H44 | globalThis.x | refused at extract | TSL-E213 | R10 | 2 | none found | low |
| I04 | computed dynamic key { [k]: v } in Record | refused at extract | TSL-E214 | R20 | 2; accessors 5 | none found | high |
| I05 | { ...o, [k]: v } | refused at extract | TSL-E214 | R15 | 4 | T-P6-285 | high |
| I06 | shorthand method | refused at extract | TSL-E214 | R20 | 2; accessors 5 | none found | high |
| I07 | method using this | refused at extract | TSL-E214 | R20 | 2; accessors 5 | none found | medium |
| I08 | getter | refused at extract | TSL-E214 | R20 | 2; accessors 5 | none found | medium |
| I09 | setter | refused at extract | TSL-E214 | R20 | 2; accessors 5 | none found | low |
| I11 | {x: 1, ...a} | refused at extract | TSL-E305 | R15 | 4 | none found | high |
| I12 | defaults then optional overrides {x: 1, ...opts} | refused at extract | TSL-E305 | R15 | 4 | none found | high |
| I13 | {...a, ...b} | refused at extract | TSL-E305 | R15 | 4 | none found | high |
| I14 | {...a, ...b} overlapping optional | refused at extract | TSL-E305 | R15 | 4 | none found | high |
| I15 | spread of undefined-able {...(o ?? {})} | refused at extract | TSL-E103 | R24 | 4 | none | medium |
| I16 | spread undefined {...o} with o: T or undefined | refused at extract | TSL-E305 | R15 | 4 | none found | medium |
| I18 | spread array in object | refused at extract | TSL-E104 | R27 | 4 | none found | low |
| I19 | __proto__: v | refused at extract | TSL-E214 | R20 | 2; accessors 5 | none found | low |
| I21 | duplicate key via spread, last wins, order | accepted, OPAQUE in Lean |  | R38 | 4 | none found | medium |
| I22 | integer-like keys enumerate first | refused at extract | TSL-E305 | R15 | 4 | none found | medium |
| I25 | arrow function as a field value | refused at extract | TSL-E214 | R10 | 2 | none found | high |
| I26 | rest: const {a, ...r} = o | refused at extract | TSL-E230 | R18 | 2 | none found | high |
| I28 | symbol key | refused at extract | TSL-E214 | R45 | 4 | none found | low |
| I29 | undefined value for optional key omitted vs present | refused at extract | TSL-E305 | R15 | 4 | none found | medium |
| J03 | spread Map | refused at translate | TSL-E512 | R27 | 4 | none found | medium |
| J04 | spread map.keys()/values()/entries() | refused at extract | TSL-E102 | R27 | 4 | none found | high |
| J05 | spread string | refused at translate | TSL-E512 | R27 | 4 | T-P6-231 | medium |
| J06 | spread generator | refused at extract | TSL-E115 | R27 | 4 | none found | low |
| J07 | spread tuple | refused at translate | TSL-E512 | R26 | 4 | none found | medium |
| J08 | holes [1,,2] | refused at extract | TSL-E214 | R27 | 4 | none found | low |
| J13 | conditional spread ...(c ? [x] : []) | refused at extract | TSL-E116 | R25 | 2 | T-P6-263 (spread literals; same cause) | high |
| J19 | xs["length"] / xs["0"] | refused at translate | TSL-E500 | R26 | 4 | none found | low |
| K06 | o.f?.(x) field callback | refused at extract | TSL-E214 | R10 | 2 | none found | high |
| K13 | delete o?.a | refused at extract | TSL-E214 | R31 | 2 | none found | low |
| K20 | a?.b on a tagged union | refused at translate | TSL-E500 | R24 | 4 | none found | medium |
| K21 | o.f?.() with method shorthand on interface | refused at extract | TSL-E213 | R10 | 2 | none found | medium |
| K22 | o?.f() required method on optional object | refused at extract | TSL-E214 | R10 | 2 | none found | medium |
| L05 | array rest [h, ...t] | refused at extract | TSL-E230 | R18 | 2 | none found | high |
| L10 | parameter {a = 1} = {} | refused at extract | TSL-E230 | R18 | 2 | none found | high |
| L14 | for (const [k, v] of m) | refused at extract | TSL-E230 | R18 | 2 | none found | high |
| L15 | for (const {a} of xs) | refused at extract | TSL-E230 | R18 | 2 | none found | high |
| L16 | for (const [k, v] of Object.entries(o)) | refused at extract | TSL-E230 | R18 | 2 | none found | high |
| L17 | string destructuring [c] = s | refused at extract | TSL-E230 | R18 | 2 | none found | low |
| L18 | Set / iterable destructuring | refused at extract | TSL-E230 | R18 | 2 | none found | low |
| L19 | computed key {[k]: v} = o | refused at extract | TSL-E230 | R18 | 2 | none found | low |
| L20 | parameter rest object ({a, ...r}) | refused at extract | TSL-E230 | R18 | 2 | none found | medium |
| L22 | nested default {a: {b = 2} = {}} | refused at extract | TSL-E214 | R37 | 4 | none found | medium |
| L23 | catch ({message}) | refused at extract | TSL-E230 | R18 | 2 | none found | low |
| L24 | default evaluated only if undefined, not null | refused at extract | TSL-E123 | R24 | 4 | none found | medium |
| L25 | regex match destructuring | refused at extract | TSL-E241 | R44 | 1 | none found | medium |
| L26 | swap elements [xs[i], xs[j]] = | refused at extract | TSL-E215 | R11 | 2 | none found | medium |
| L27 | destructure length {length} = xs | refused at extract | TSL-E230 | R18 | 2 | none found | low |
| M08 | flag y | refused at extract | TSL-E247 | R28 | 4 | none found | low |
| M09 | flag d | refused at extract | TSL-E247 | R28 | 4 | none found | low |
| M10 | flag v | refused at extract | TSL-E247 | R28 | 4 | none found | low |
| M11 | named group | refused at extract | TSL-E247 | R28 | 4 | none found | medium |
| M13 | lookbehind | refused at extract | TSL-E247 | R28 | 4 | none found | medium |
| M15 | \p{L} | refused at extract | TSL-E247 | R28 | 4 | none found | medium |
| M27 | g regex constant with lastIndex state | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| M28 | re.source / flags | refused at extract | TSL-E214 | R29 | 4 | none found | low |
| M30 | m.index | refused at extract | TSL-E214 | R29 | 4 | none found | medium |
| M32 | regex parameter RegExp | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| N01 | order of argument effects f(g(), h()) | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| N02 | left operand read before right writes: x + (x = 5) | refused at extract | TSL-E215 | R11 | 2 | none found | low |
| N03 | left operand thrown first | refused at extract | TSL-E101 | R36 | 6 | none found | medium |
| N07 | exponent of failing model vs throw order (x/0 then throw) | works in part, MODEL FAILURE |  | R3 | 4 | none found | low |
| N08 | default arg evaluated at call each time | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| N09 | array method call order of receivers and args | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | low |
| N10 | compound: x += f() where f changes x | refused at extract | TSL-E302 | R14 | 2; escaping 5 | T-P8-01, T-P8-02 (heap research, todo) | low |
| N11 | exponent operator chain in template order | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | low |
| N12 | push result, pop result used | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| P01 | bigint literal 1n returned | refused at extract | TSL-E100 | R7 | 1 | none found | medium |
| P02 | bigint literal compared a === 0n | refused at extract | TSL-E303 | R7 | 1 | none found | medium |
| P03 | bigint literal in const with annotation | refused at extract | TSL-E100 | R7 | 1 | none found | medium |
| P04 | bigint literal as argument / module const | refused at extract | TSL-E217 | R7 | 1 | none found | medium |
| P05 | x > 0.5 with integer x | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| P06 | a / b > c (ratio threshold) | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| P08 | Math.floor((lo + hi) / 2) | works in part, MODEL FAILURE |  | R2 | 2 | none found | high |
| P09 | Math.ceil(a / b) | works in part, MODEL FAILURE |  | R2 | 2 | none found | high |
| P10 | Math.round(a / b) | works in part, MODEL FAILURE |  | R2 | 2 | none found | high |
| P11 | Math.trunc(a / b) | works in part, MODEL FAILURE |  | R2 | 2 | none found | medium |
| P12 | o.x = v on local literal, returned | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| P13 | xs[i] = v on local array, returned | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| P15 | loop building Record with o[k] = v, returned | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| P18 | interior write on a parameter o.x = v | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| P19 | class with explicit readonly field, new and method | refused at extract | TSL-E213 | R23 | 5 | none found | high |
| P20 | this.x += 1 in a class | refused at extract | TSL-E205 | R23 | 5 | none found | high |
| P22 | wrong case of the table note: o?.a.find(f)!.toFixed() | accepted, OTHER VALUE under a false assumption |  | R39 | 0 | none found | low |
| P23 | x! used as a value while undefined | works in part, MODEL FAILURE |  | R40 | none: the fault is right | none found | medium |
| P24 | cast lies: x as string, really number | works in part, MODEL FAILURE |  | R40 | none: the fault is right | none found | medium |
| P25 | JSON.stringify key order: literal order vs type order | accepted, OPAQUE in Lean |  | R38 | 4 | none found | high |
| P26 | JSON.stringify integer-like keys | accepted, OPAQUE in Lean |  | R38 | 4 | none found | low |
| P27 | JSON.stringify after spread, key order | accepted, OPAQUE in Lean |  | R38 | 4 | none found | medium |
| P28 | Object.keys key order: literal vs type | accepted, OPAQUE in Lean |  | R38 | 4 | none found | medium |
| P29 | Object.entries order integer-like in Record literal | refused at extract | TSL-E305 | R15 | 4 | none found | medium |
| P30 | conditional spread key order | accepted, OPAQUE in Lean |  | R38 | 4 | none found | medium |
| P34 | arguments, eval, Function | refused at extract | TSL-E210 | R46 | permanent for `arguments`; else 4 | none found | low |
| P35 | this in plain function | refused at extract | TSL-E211 | R46 | permanent for `arguments`; else 4 | none found | low |
| P42 | regex: split with captures | works in part, MODEL FAILURE |  | R28 | 4 | none found | low |
| P47 | regex: ignoreCase with long s and Kelvin under iu | refused at extract | TSL-E247 | R28 | 4 | none found | low |
| P48 | regex: \w under iu, \s set | refused at extract | TSL-E247 | R28 | 4 | none found | low |
| P49 | regex: Annex B literal brace | refused at extract | TSL-E247 | R28 | 4 | none found | low |
| P50 | regex: class escapes [\b\d-x] | refused at extract | TSL-E247 | R28 | 4 | none found | low |
| P60 | fraction literal type | works in part, MODEL FAILURE |  | R1 | 4 | none found | low |
| P63 | numeric sort a - b | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| P64 | T or false filter(Boolean) | refused at extract | TSL-E213 | R35 | 4 | none found | high |
| P65 | array.map(Number), map(String) | refused at extract | TSL-E213 | R35 | 4 | none found | medium |
| P67 | not equal with cast: (a as number) === b | refused at extract | TSL-E101 | R36 | 6 | none found | low |
| P68 | non-null on Map.get: m.get(k)! | works in part, MODEL FAILURE |  | R40 | none: the fault is right | none found | high |
| P71 | Math.max(0, -0), Math.sign, Math.min() | works in part, MODEL FAILURE |  | R1 | 4 | none found | low |
| P72 | Set/Map keyed by fraction | works in part, MODEL FAILURE |  | R1 | 4 | none found | low |
| P73 | [xs].includes(0.5) | works in part, MODEL FAILURE |  | R1 | 4 | none found | medium |
| P74 | template of unsafe integer | works in part, MODEL FAILURE |  | R4 | 4 | none found | low |
| P75 | hash: h * 31 + code | accepted, OPAQUE in Lean |  | R38 | 4 | none found | high |
| P77 | module const with fraction | works in part, MODEL FAILURE |  | R1 | 4 | none found | high |
| P78 | object equality by JSON.stringify | refused at extract | TSL-E305 | R15 | 4 | none found | medium |
| P80 | rest args tuple / labelled | refused at extract | TSL-E230 | R18 | 2 | none found | low |
| P84 | super.f(), class extends | refused at extract | TSL-E213 | R23 | 5 | none found | medium |
| P85 | in narrowing via string enum member keys Object.hasOwn(o, k) | refused at extract | TSL-E305 | R15 | 4 | none found | medium |
| P86 | Record read of inherited name o["toString"] | works in part, MODEL FAILURE |  | R43 | none: the fault is right | none found | low |
| P89 | cond && o.x where o optional: number or undefined | refused at translate | TSL-E500 | R19 | 4 | none found | high |
| Q01 | Record read at an inherited name | works in part, MODEL FAILURE |  | R43 | none: the fault is right | none found | medium |
| Q02 | Record read at inherited name with ?? | works in part, MODEL FAILURE |  | R43 | none: the fault is right | none found | medium |
| Q10 | template conversion order with throw | works in part, MODEL FAILURE |  | R1 | 4 | none found | low |
| Q20 | replace callback with groups and offset | refused at extract | TSL-E313 | R13 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| Q27 | let array xs[i] = v | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| Q29 | cast of a wider literal, then use | refused at extract | TSL-E305 | R15 | 4 | none found | low |
| Q30 | widen then narrow by cast loses the field | refused at translate | TSL-E512 | R37 | 4 | none found | medium |
| Q31 | "x" in value whose type hides x | refused at translate | TSL-E512 | R37 | 4 | none found | medium |
| Q32 | equality enum with literal | refused at extract | TSL-E213 | R9 | 2 | none found | medium |
| Q35 | xs.length && xs[0] | refused at translate | TSL-E500 | R19 | 4 | none found | medium |
| Q38 | sort comparator returns boolean-like number, NaN | accepted, OPAQUE in Lean |  | R38 | 4 | none found | low |
| Q39 | non-null inside optional chain: (documented) o?.a[0]!.b | accepted, OTHER VALUE under a false assumption |  | R39 | 0 | none found | medium |
| Q40 | o?.m.get(k)!.b | works in part, MODEL FAILURE |  | R40 | none: the fault is right | none found | medium |
| Q41 | string enum in template and compare | refused at extract | TSL-E213 | R9 | 2 | none found | medium |
| Q42 | explicit undefined for optional field, then spread | refused at extract | TSL-E216 | R15 | 4 | none found | medium |
| Q44 | JSON key order, own encoder: Object.keys of local literal | accepted, OPAQUE in Lean |  | R38 | 4 | none found | medium |
| Q45 | array read at a string index "0" of Record<number> | refused at extract | TSL-E104 | R45 | 4 | none found | low |
| Q47 | string \|\| number chain mixing | refused at extract | TSL-E219 | R17 | 4 | none found | medium |
| Q50 | (x) => x.y! in map | works in part, MODEL FAILURE |  | R40 | none: the fault is right | none found | medium |
| Q51 | catch rethrown value order: throw in finally arg | works in part, MODEL FAILURE |  | R40 | none: the fault is right | none found | low |
| Q53 | as const tuple spread and length | refused at translate | TSL-E500 | R26 | 4 | none | medium |
| Q54 | typeof LIST[number] cast, some() | refused at translate | TSL-E500 | R26 | 4 | none found | medium |
| Q56 | Record from literal with spread merges string keys | refused at extract | TSL-E214 | R17 | 4 | none found | medium |
| S01 | exported string enum member read | refused at extract | TSL-E213 | R9 | 2 | none found | high |
| S02 | const string enum member read | refused at extract | TSL-E213 | R9 | 2 | none found | medium |
| S04 | const k = new C(a); k.dbl() | refused at extract | TSL-E213 | R23 | 5 | none found | high |
| S05 | instanceof exported admitted class | refused at extract | TSL-E213 | R21 | 5 | none found | high |
| S10 | typed as wide array: LIST: readonly string[] includes | accepted, OPAQUE in Lean |  | R38 | 4 | none | medium |
| S16 | xs[0]++ on let array / o.a.b on let object | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | medium |
| S17 | let object passed to a function after write | refused at extract | TSL-E314 | R12 | 2 | T-P8-01, T-P8-02 (heap research, todo) | high |
| S18 | object method call by helper: Map of functions / dispatch table H[k](x) | refused at extract | TSL-E213 | R10 | 2 | none found | medium |
| S19 | HS.inc(1) on a const module object of functions | refused at extract | TSL-E214 | R10 | 2 | none found | high |
| S20 | Object.assign({}, a, b) | refused at extract | TSL-E214 | R37 | 4 | none found | medium |
| S21 | structuredClone / JSON.parse(JSON.stringify()) | accepted, OPAQUE in Lean |  | R38 | 4 | none found | low |
| S22 | optional-call on Map param methods: m.get(k)?.(x) | refused at extract | TSL-E213 | R10 | 2 | none found | low |
| S23 | xs[i](x) call through an element | refused at extract | TSL-E213 | R10 | 2 | none found | medium |
| S24 | for (const [i, x] of xs.entries()) | refused at extract | TSL-E230 | R18 | 2 | none found | high |
| S28 | Array.from(s), Array.from({length}, f) | refused at extract | TSL-E101 | R36 | 6 | none for `Array.from` | high |
| S29 | keyof cast o[k as keyof T] | refused at extract | TSL-E214 | R37 | 4 | none found | high |
| S30 | o[k] with k: keyof T | refused at extract | TSL-E214 | R37 | 4 | none found | high |
| X01 | JSX element, self-closing | refused at extract | TSL-E214 | R34 | 2 | none found | high in UI code, none in the corpus |
| X02 | JSX element with text | refused at extract | TSL-E214 | R34 | 2 | none found | as X01 |
| X03 | JSX fragment | refused at extract | TSL-E214 | R34 | 2 | none found | as X01 |

## Appendix C. Statements, exceptions, functions, async and modules

46 further rows equal Node and are not listed.

**`switch`**

| ID | Form | Result | Code | Message | Where or why | Kind | How common |
|---|---|---|---|---|---|---|---|
| S20 | `case null` | Lean (no codec for `null`) |  |  |  |  | low |
| S03 S06 | real fall-through from a non-empty case or `default` | extract | E235 | this case falls through | `stmt.ts:1098`, `:1082` | NB | medium (j) |
| S26 R39 | last case without `break` and no `default` (falls out of the switch: harmless) | extract | E235 | this case falls through | `stmt.ts:1098` tests every clause, the last included | **BUG** (over-refusal) | medium (j) |
| S31 R38 | `case 2: default: …` (empty case grouped with `default`) | extract | E235 | falls through into default | `stmt.ts:1075` | **BUG** (over-refusal; the message is wrong too) | medium (j) |
| S08 Q20 | `case Color.Red` (string enum) | extract | E235 (E213 inside) | label must be a literal | `stmt.ts:1089`, `caseLabel` | NB | high |
| S07 W05 | `case TWO`, `case OCol.Red` (`as const` object) | extract | E235 | same | same | NB | high: name labels S 3 / T 0 / Z 16 / L 342 |
| S09 | `switch (true)` | extract | E235 | same | same | NB | low: 0 in all four |
| S10 | `case m + 1` | extract | E235 | same | same | NB | low |
| S19 S29 | `case undefined`, `case NaN` | extract | E235 | same | same | NB | medium / low |
| S22 S30 | `case 0.5`, `case 1n` | extract | E235 | fractional label; not a literal | same | SL (fractions are erased) / NB | low |
| S14 R41 | `default: const _x: never = s` / `return assertNever(s)` | extract | E116 | `never` is unresolvable in v0 | `front/src/types/map-type.ts:113` | NB | high: `: never` 0 / 1 / 24 / 22 |
| S25 | `break` inside a `try` inside a case, with code after it | translate | E506 | position cannot be restructured | `T/stmt.ts:409` | NB | low |
| S27 | `switch (i++)` | extract | E215 | value of `++` used | `expr.ts:3391` | NB | low |

**Loops, labels, jumps**

| ID | Form | Result | Code | Message | Where or why | Kind | How common |
|---|---|---|---|---|---|---|---|
| R24 R25 R26 | possibly infinite loop or recursion | Lean (not run) |  |  | section 7.5 |  | low |
| L06 | `let i: number; for (i = 1; …)` | translate | E508 | `let i` has no initialiser | `T/stmt.ts:874` | NB | low |
| L09 O22 | `for (var i …)`, `for (var x of …)` | extract | E231 | `var` hoists | `stmt.ts:239`, `:1267` | NB | low in new code: 0 in all four |
| L10 L13 R03 | `for (…; i--;)`; `while ((x = xs[i++]) !== undefined)`; `while ((x = q.pop()) …)` | extract | E215 | value of an update used | `expr.ts:3249`, `:3391` | NB | medium (j) |
| L27 R05 | `x = q.shift()` (an assignment, not a declaration) | extract | E313 | mutates the local `q` | `receiver-mutation.ts:378`: only a declaration may take the result | NB | medium |
| R02 | `const x = q.shift()!` | extract | E313 | same | same | NB | medium |
| L18 L19 R15 | `for…in` over a record, an array, an exact literal | extract | E233 | enumerates property names | `stmt.ts:199` | NB (key order and own keys are the hard part) | medium: 0 / 0 / 4 / 2 |
| L22 L23 Q39 | label on a block or an `if` | extract | E236 | marks a non-loop statement | `stmt.ts:1381` | NB | low |
| R49 | comma in a condition | extract | E204 | comma operator | `expr.ts:3157` | NB | low |
| L17 | `function f(): never { while (true) {} }` | extract | E116 | `never` | `map-type.ts:113` | NB | low |
| L28 D22 D23 R37 | `[a, b] = [b, a + b]`, `({ a } = o)`, element swap | extract | E215 | target is not a local or a path | `expr.ts:3249` | NB | medium: 0 at line start in all four |
| R34 R36 | `a[i] = v` on a local array (bubble sort) | extract | E314 | assigned in place | `receiver-mutation.ts:309`; no translator emission either | NB | high (mutation topic) |
| L11 W10 | `for (…) fs.push(() => i)` then `fs.map((f) => f())` | extract | E313 | mutates the local `fs` | the local is also the receiver of a call that takes a callback, which the builder rule does not count as a read (`receiver-mutation.ts:394-398`) | NB | low |

**`for…of`**

| ID | Form | Result | Code | Message | Where or why | Kind | How common |
|---|---|---|---|---|---|---|---|
| Q26 R14 | `Object.entries` / `Object.keys` of an exact object literal | **opaque** |  |  | no facade row for the record form | NB | medium |
| O04 O05 O09 O10 O12 O13 O25 O26 O30 O33 Q40 | `for (const [k, v] of …)`, `for (const { a } of …)` over any iterable | extract | E230 | destructuring for…of bindings | `stmt.ts:1271`: the front end stops before it looks at the iterable | NB | **high: 40 of 47 loops in S; 2 of 5 T; 0 of 39 Z; 138 of 1127 L** |
| O06 O07 R07 R09 R10 R12 G18 | `m.keys()`, `m.values()`, `m.entries()`, `xs.entries()`, `Array.from(m.keys())`, `[...m.keys()]` | extract | E102 | member keyed by the symbol `iterator` | `front/src/types/naming.ts:526`: an iterator is mapped as a record | NB | high |
| R08 G19 O16 | `Array.from(map)`, `Array.from(set)`, `[...xs].reverse()` | **opaque** |  |  | no facade row | NB | medium |
| O11 O29 | `Object.keys(o)` / `Object.values(o)` of a `Readonly<Record<string, number>>` parameter | extract | E305 | runtime key set is not provably the static type | R-Exact, EL-COMP-007 §6. `Object.entries` of the same parameter is accepted (Q27) | inconsistent; cause not traced | medium |
| O14 O15 | over a tuple or `[1, 2, 3] as const` | translate | E500 | no emission over a `tuple` | `translate/src/expr.ts:3760` | NB | medium |
| O17 | `for (x of xs)` with an outer `let x` | extract | E230 | needs one `const` or `let` binding | `stmt.ts:1255` | NB | low |
| O18 | over an `Iterable<number>` parameter | extract | E102 | symbol `iterator` | `naming.ts:526` | NB | medium |
| O21 R16 | array or `Set` that grows while it is iterated | extract | E313 | (E306 by design) | ADR-EL-010: a snapshot is iterated | SL | low |
| O27 R21 R11 | `xs.forEach((x) => { t += x })`, `… out.push(x)`, `m.forEach(…)` | extract | E302, E313 | a closure mutates a captured local | section 7.1 | DD | high: `.forEach(` 0 / 3 / 4 / 105 |
| R22 | `forEach` whose callback writes nothing | **opaque** |  |  |  | NB | low |
| O28 | `for (const x of xs) x.n += 1` | extract | E314 | in place | ownership | SL | medium |
| Q70 G13 | `for await` | extract | E406 | awaits every element | `async.ts:265` | DD | low |

**Declarations and other statements**

| ID | Form | Result | Code | Message | Where or why | Kind | How common |
|---|---|---|---|---|---|---|---|
| D01 D02 | `var`, and hoisting out of a block | extract | E231 | `var` hoists | `stmt.ts:239` | NB | low: 0 in all four |
| D03 D05 | function declaration inside a function or a block | extract | E232 | hoist unpredictably | `stmt.ts:201` | DD | high (j): 0 / 4 / 4 / 12 indented, some inside classes or namespaces |
| D04 Q30 | the same, called before its declaration | extract | E213 | callee does not resolve | no hoisting pass | NB | medium |
| D06 F31 F74 D27 | recursive local arrow, named function expression, local memo, local mutual recursion | extract | E213 | names a local outside its scope | `stmt.ts:241-279`: bound after its initialiser | NB | high (j) |
| D07 D08 | local `interface` or `type` | extract | E230 | this statement form | `stmt.ts:203` (default branch): a declaration with no runtime effect | **BUG** (over-refusal) | medium |
| D09 D10 | local `class`, local `enum` | extract | E230 | same | same | NB | low |
| D13 | `let r; try { r = f() } catch { r = -1 }` | translate | E508 | no initialiser | `T/stmt.ts:874`: the write proof does not cover `try` | NB | high (j) |
| D15 R44 | `let r;` set in every case of a `switch` | translate | E508 | same | same: nor `switch` | NB | medium |
| D14 | `let p: Record;` set by `if`/`else` | translate | E508 | nor a placeholder value | `T/stmt.ts:871`: no placeholder for a record, union, map or set | NB | high (j) |
| D20 D21 | `const [a, ...r]`, `const { a, ...r }` | extract | E230 | rest element | `stmt.ts:418` | NB / SL (R-Exact for objects) | medium: 0 / 0 / 0 / 12 |
| D25 D26 | `c ? a = 1 : a = 2;`, `c && (a = 1);` as statements | extract | E215 | value used | `expr.ts:3249` | NB (the value is not used) | medium |
| D16 | `debugger` | extract | E230 | this statement form | `stmt.ts:203` | NB (a no-op) | low |
| D18 | `using` | extract | E245 | disposal is not run | `stmt.ts:626` | NB | low: 0 in all four |

**Exceptions**

| ID | Form | Result | Code | Message | Where or why | Kind | How common |
|---|---|---|---|---|---|---|---|
| T03 T12 T28 X01 X02 X03 X08 A42 Q12 | any use of the caught value: `throw e`, `typeof e`, `e as T`, `e === null`, `f(e)`, `console.error(e)` | extract | E101 | a caught value is `unknown` | `front/src/lower/unknown-uses.ts:286` | DD (T-P0-18, T-P0-33) | **high: `catch (e)` 0 / 0 / 27 / 113 against `catch {` 3 / 1 / 1 / 58** |
| T02 T10 T20 T25 T27 T30 T37 X30 Z19 Q46 | `e instanceof Error` (or a native error) | extract | E213 | `Error` names an ambient declaration | `expr.ts:483`: `instanceof` exists for `Date` only | NB | **high: 0 / 0 / 1 / 82** |
| E04 X04 | `e instanceof MyErr` | extract | E213 | does not resolve | same | NB | high |
| T08 T09 T19 | `(e as Error).message`, `String(e)`, `` `${e}` `` | extract | E101 | field `cause`; ToString of `unknown` | type mapping of `Error` stops at `cause?: unknown` | NB | high |
| T32 T33 T34 T35 T49 | `Error` as a type or a stored value: a parameter, a result, `const e = new Error(…)`, `AggregateError` | extract | E101 | `unknown` in field `cause` | same | NB | high |
| X16 T36 | `new Error(m).message`, `.stack` | extract | E214 | thrown, not read | `expr.ts:1016` | NB | low |
| T50 | `new RangeError("q").toString()` | **opaque** |  |  | no facade row | NB | low |
| E01 E02 E05 E06 E07 | error class with a field, `this.name = …` or a parameter property | extract | E121, E205, E107 | constructor does more than forward | `front/src/types/classes.ts:467` | NB | high: `extends …Error` 0 / 0 / 1 / 24 |
| T17 T48 | `new Error(m, { cause })` | extract | E205 | reading `cause` may run a getter | registry | NB | medium |
| T47 | `e.message = …` | extract | E314 | in place | ownership | NB | low |
| T51 | `throw Error(m)` without `new` | extract | E213 | ambient | no row for the call form | NB | low |
| T15 X24 Q37 | one function throws two types (a string and an `Error`, two record shapes) | extract | E240 | no throw sum is modelled | `front/src/throws.ts:230`, review D-7 | DD | medium |
| X15 W11 W12 T29 X27 W21 | `catch {}` around `push`, `Map#set`, `toFixed`, `repeat`, `reduce` | extract | E239 | catch over an unknown-thrown union | `front/src/throws.ts:127-131`, `:187`: these rows count as "may throw anything" | NB (the table can be sharpened) | **high (j)** |
| T38 | `try { JSON.parse(s) } catch` | extract | E100 | `any` from a declaration file | ADR-EL-006 (d) | DD | high |
| T06 T23 | `return` or `continue` in `finally` | translate | E504 | inside a `finally` block | `T/stmt.ts:400`, `:422`; ADR-EL-010 | DD | low |
| T44 | `throw null` | translate | E509 | no value form | `T/stmt.ts:1087` | NB | low |
| T40 | assign to the catch variable | translate | E512 | no conversion | `translate/src/convert.ts:811` | NB | low |
| T24 T26 | `catch ({ message }: any)`, `catch (e: any)` | extract | E230, E100 |  | `stmt.ts:1447`; ADR-EL-006 (d) | DD | medium |
| T45 / T46 | an assertion function / its use | Lean / translate E512 | E512 | `string \| number` → `number` | `convert.ts:811`: the narrowing by `asserts` is not carried | NB | medium |
| T31 F45 F46 R40 | functions that return `never`, `throw` as an expression through a helper | extract | E116 | `never` | `map-type.ts:113` | NB | high |
| T41 T42 | catch a stack overflow | Lean |  | see section 1.1 | realm.5 | SL | low |
| W16 W17 Q60–Q65 | calls of `decodeURIComponent` or of a module declared in a project `.d.ts` | extract | E213 | ambient declaration | `expr.ts:483` | DD | medium |

**Functions**

| ID | Form | Result | Code | Message | Where or why | Kind | How common |
|---|---|---|---|---|---|---|---|
| F24 F26 F61 Y01 | returned closures, currying, called through a local | Lean; the use through a local (Y01) = Node |  |  |  |  | medium |
| F32 F35 F36 Y08 | function parameters, optional callback, `cb?.(n)` | Lean (function input, not compared) |  |  | assumption `a:function-input` |  | high |
| Y29 Y22 | `r.join(",")` is opaque; `xs.map(Number)` | Y22: extract | E213 | `Number` ambient | a built-in as a function value | NB | medium |
| F20 F22 Y10 Y11 Y12 F21 | closure that writes a capture (counter, `s.c += 1`, `out.push`, `seen.add` in `filter`), or reads a local assigned later | extract | E302, E313 | mutates a captured local | EL-COMP-007 §3, `front/src/ownership/captures.ts` | SL in the present value model | **high** |
| F55 Y03 Y05 Y07 Y21 N06 Q34 C02 | call of a function in a record: `o.f(n)`, `h.on(n)`, `api.get()`, `o.f?.(n)` | extract | E214 (E213 for a method signature, Y05) | read the field into a local first | `expr.ts:2718-2727`: TSIR calls a declaration or a local only | NB (Y02, Y04 with a local are accepted) | **high** |
| F25 F27 F62 F28 F29 F58 Y20 X29 M50 Q36 Q07 | call of an expression: `add(n)(3)`, IIFE, `t[k](n)`, `o.f!()` | extract | E213 | callee does not resolve | `expr.ts:2727`, same cause | NB | high |
| F56 F57 Q33 G10 G11 | method shorthand in an object literal | extract | E214 | unsupported object literal member (175) | `expr.ts:3549` | NB | high |
| F07 | tuple rest parameter | extract | E230 | tuple-typed rest | EL-COMP-008 | NB | low |
| F08 | `this` parameter | extract | E211 | `this` outside a method | `expr.ts:2046` | NB | low: 0 / 0 / 2 / 0 |
| F09 F10 F12 F11 | `.call`, `.apply`, `.bind` | extract | E313; E115 for `bind` | invokes a function value the IR does not carry | `receiver-mutation.ts` | NB | medium: 0 / 2 / 28 / 51 |
| F13 | `arguments` | extract | E210 |  | `expr.ts:291` | DD | low |
| F15 | overloads with different results | extract | E230 | returns `number` where the implementation returns the union | `front/src/lower/module.ts:750` | DD | medium |
| F40 | `({ a = 3 }: …)` | extract | E230 | default in a destructuring parameter | `stmt.ts:424`; the same default in a `const` pattern is lowered | NB | high |
| F49 F50 | generic with a callback: `mapAll([n], (x) => x * 2)` | extract | E122 | no call site resolved `B` | `front/src/mono.ts` | NB | high |
| F77 Y15 | generic function value; local generic arrow | extract | E111 | `T` is not bound here | mapper | NB | low |
| F53 F54 W50 W51 | `f.length`, `f.name`, `f.meta = 3` | extract | E214, E242, E244 | no properties on a function value | `expr.ts:805` | DD | low |
| F64–F67 Q45 | function that writes its parameter | extract | E314, E313 | in place | ownership | NB (backward functions exist in the translator, but the front end refuses first; inference) | high |
| F68 | value of `xs.push(…)` | extract | E313 |  | `receiver-mutation.ts:378` | NB | low |
| F69 F70 | `f(i++, i)`, `i++ + i++` | extract | E215 | value of `++` | `expr.ts:3391` | NB | medium |
| F78 F79 F80 | `f === g`; `number \| (() => number)`; `Math.max(...xs)` | extract | E303, E103, E214 |  |  | DD, NB, NB | low, medium, high |
| W41 W40 Y13 | `r[x] = 1`, `{ ...r, [x]: 1 }` | extract | E314, E214 | in place; computed key | records topic | NB | high |
| F63 | `new Function(…)` | extract | E205 | and poisons the program, section 7.6 | `module-init.ts:907-911` | SL | low |

**Generators, promises and async**

| ID | Form | Result | Code | Message | Where or why | Kind | How common |
|---|---|---|---|---|---|---|---|
| PlS.st | static async method | Lean (class entry, not compared) |  |  |  |  | low |
| A04 A05 A09 | `return f(x)` without `await`, in an async or plain function | extract | E406 | not awaited where it is created | `async.ts:343` | DD; A04 is safe to accept, A09 is not (the `catch` does not see the rejection) | **high (j)** |
| A12 | `Promise.all` of functions that await | extract | E406 | elements interleave | `async.ts:407` | SL in the sequential model | high |
| A13 A14 Q04 Q05 Q06 Q03 | `Promise.all(xs.map(f))`, a computed argument, nested, a plain value, `[]` | extract | E406, E115 | one array literal of calls | `async.ts:388`, `:397-415` | NB | high: `Promise.all` 0 / 0 / 5 / 20 |
| A15 A16 A24 A25 | `race`, `any`, `resolve`, `reject` | extract | E407 | schedules a continuation | `async.ts:435` | NB (`resolve`/`reject` need no scheduler) | medium: 0 / 0 / 8 / 11 |
| A17 | `allSettled` | extract | E100 | `reason: any` | type mapping, before E407 | NB | low |
| A18 A19 A20 | `.then`, `.catch`, `.finally` | extract | E407 | same | `async.ts:435` | NB | high: `.then(` 0 / 0 / 17 / 7 |
| A21 A22 A44 Z22 | `new Promise`, `setTimeout`, `queueMicrotask` | extract | E407 | not run | `async.ts:430`, `:439` | SL in the sequential model | high: `new Promise` 0 / 0 / 0 / 13 |
| A23 | a function that awaits a `sleep` | extract | E217 | uses A22 | cascade |  | high |
| A26 | `await n` of a plain value | extract | E406 | operand is not a call | `async.ts:295` | NB | low |
| A27 A33 A43 A45 Q17 | a `Promise` as a type: a parameter, `f: (n) => Promise<T>`, an interface with async methods, `T \| Promise<T>` | extract | E103 | union `TResult1 \| PromiseLike<TResult1>` | the mapper opens the library type `Promise` instead of refusing or modelling it | NB; the message is misleading | **high** (every injected client or port) |
| A28 A29 A30 | stored promise, `void f()`, floating call | extract | E406, E203 |  | `async.ts:343` | DD | medium |
| A32 A36 Q07 | async lambda, async IIFE | extract | E406, E213 |  | `async.ts:259` | DD | high |
| Pl.get CA1 | async instance method | extract | E406 | receiver is shared state | `async.ts:214`; refused even when every field is `readonly` | DD; the reason does not hold for an immutable class (inference) | high |
| Z01 | module `let` read by a function that awaits | extract | E308 | another job may change it | `async.ts:274` | SL | medium |
| A46 | `Map` parameter written after an `await` (cache) | extract | E313 |  | ownership | SL | medium |
| A34 A35 A49 | `AbortSignal`, `AbortController`, `fetch` | extract | E230, E205, E118 | DOM types do not map | type mapping | NB | high in applications (j) |
| Q09 | `Promise<PromiseLike<T>>` | extract | E406 |  |  |  | low |
| V04 | `while (true) { await … }` | Lean (not run) |  |  |  |  | low |
| G01 G05 G06 G07 G09 PlG.it | `function*`, `yield*`, infinite, two-way, class generator method | extract | E238, E252, E251 | adapter-owned | `stmt.ts:187`; `Effect.gen` only | DD | low to medium: 0 / 0 / 0 / 2 |
| G02 G04 G08 G14 gen0 G24 | using a `Generator` or `Iterator` type | extract | E115 | tuple without element types | the mapper opens `next(...[]: [] \| [TNext])` | NB; the message is misleading | low |
| G03 G17 G23 | `it.next()` | extract | E313 | mutates its receiver | `receiver-mutation.ts` | NB | low |
| G12 G13 Q70 | async generator, `for await` | extract | E406 | on demand | `async.ts:212`, `:265` | DD | low |
| G10 G11 G16 G21 G22 | `[Symbol.iterator]` in an object or a class | extract | E214, E121 | member 175; not a static key | `expr.ts:3549`, `types/classes.ts:121` | NB | low: 0 / 0 / 0 / 2 |
| G15 | `Array.from({ length: n }, (_, i) => …)` | extract | E101 | `unknown` argument | registry | NB | high (j) |
| G20 | `[...s]` over a string | translate | E512 | `str` → `str[]` | `convert.ts:811` | NB, **T-P6-231** | medium |

**Modules**

| ID | Form | Result | Code | Message | Where or why | Kind | How common |
|---|---|---|---|---|---|---|---|
| tcA tcB (`p2`) | two modules whose types refer to each other | translated, not built |  |  |  |  | high |
| C01 C03 C04 J01 J02 J03 (`p3`) | `import x = require()`, `export =` of a name, checked JavaScript, global scripts | translated, not built |  |  |  |  | medium |
| M03 M10 M11 M22 dd | `import * as B` then `B.f(n)`; `export * as NS` | extract | E213 | callee or `B` does not resolve | `expr.ts:2700-2727`: only an identifier callee is resolved to a module declaration | NB | **high: 0 / 0 / 1 / 8** |
| W01 W02 W03 R17 S08 | a member of a string enum read as a value: `c === Color.Red`, `return Color.Blue` | extract | E213 | `Color` does not resolve | `expr.ts:335`: the qualifier is lowered as an expression; the enum exists only as a type | NB | **high: enums 0 / 0 / 3 / 10** |
| Q22 | `Record<Dir, number>` with `[Dir.Up]: 1` keys | extract | E214 | computed name | same area | NB | medium |
| M72 Num | numeric and `const` enum | extract | E114, E213 | non-string members | mapper | NB | medium |
| M06 M08 C02 | `export default <arrow or object>`, `export = { … }` | extract | E242, then E213 | evaluates at load | `front/src/lower/module.ts:1060` | NB | medium |
| M07 | `export default function (n) {}` (anonymous) | extracted; its **importers** are refused | E213 | callee `df` does not resolve | the declaration is named `<anonymous>` and the default import does not reach it (inference) | **BUG** | low |
| M33–M36 M48 M49 W53 M76 live | module-level `let` / `var`, also one that nothing ever writes (`neverWritten`) | extract | E231 | mutable state | `module.ts:1743` | SL; a never-written `let` is an over-refusal | medium: 0 / 0 / 4 / 16 |
| M37 | module cache `Map` written by a function | extract | E313, E244 |  | ownership, module-init | SL | high |
| M30 M36 | top-level `reg.push(1)`, `if`, loop | extract | E242 (readers E217) | runs when the module loads | `module.ts:1135`, EL-COMP-005 §2.1 | DD | medium |
| M45 | `export const [a, b] = …` | extract | E230 | bind several names | `module.ts:1725` | NB | low |
| N01 N08 N05 N09 N11 N12 | constant computed by a recursive function or a function with a loop or `push` | translate | E502, readers E507 | fallible initialiser | `translate/src/funs.ts:539-555` | NB | medium |
| frozen Q51 | `Object.freeze({ … })` constant | translate | E502, E507 | no model | same; no row for `freeze` | NB | medium |
| M50 | IIFE constant | extract | E213 |  | `expr.ts:2727` | NB | low |
| ca cb c1 d1 | function call between two modules that import each other (recursive or not) | translate | E511 | a Lean import cannot be cyclic | `translate/src/program.ts:611` | NB (merging the modules of a cycle would do) | medium (j) |
| M52 | top-level `await` | extract | E406 | suspends the evaluation | `async.ts:291` | DD | low |
| M62 M63 | `import()`, `import.meta` | extract | E213, E214 |  | `expr.ts:2727`, `:205` | NB | medium |
| M53 M54 | `declare const`, `declare function` | extract | E243, E217 | no value in the program | `module.ts:1176` | DD | medium |
| M56 | namespace with values | extract | E242, E213 | runs its body | `module.ts:1051` | NB | low: `namespace` 0 / 0 / 5 / 3 |
| M58 | function merged with a namespace | extract | E230 | callable object type | mapper | NB | low |
| M60 M61 | JSON import | extract | E213; E242 on the JSON file | "an expression statement at module level" | the JSON file is lowered as a script | NB; misleading message | medium |
| M75 | `console.log(n)` | extract | E214 | may differ between calls | `expr.ts:839` | NB (no effect on the result) | high |
| early useLate | constant that reads a later one (dead zone) | translate | E502 | temporal dead zone | `translate/src/funs.ts:537` | correct refusal | low |
| envLike (`p5`) | `typeof window === "undefined"` in one initialiser | extract | E213 there; **E244 / E217 on object constants of every other module** | can write, not run | `module-init.ts:903-906`: a bare global object counts as "reaches everything", also under `typeof` | **BUG** | medium to high in applications (j) |

## Appendix D. Classes, mutation, identity and linked data

**Classes**

| ID | Feature form | Result | Code | Message (short) | Root cause | Kind | Open task | How common |
|---|---|---|---|---|---|---|---|---|
| C03 | **call an instance method** `p.sum()` | R-extract | E213 | callee does not resolve | `lower/expr.ts:2727`; no method-call case | not built (deferred as "dispatch" by T-P6-06, T-P6-09) | none | high |
| C04 | `this.sum()` inside the class | R-extract | E213 | same | same | not built | none | high (zod 146, luxon 101) |
| C05 | `p?.sum()` | R-extract | E213 | same | same | not built | none | medium |
| C06 | recursive method (`this.next.len()`, tree `size()`) | R-extract | E213 | same | same | not built | none | medium |
| C07 | method through an interface `h.get()` | R-extract | E213 | same | same | not built | none | high |
| C08 | pass an instance where an interface with a method is wanted | R-translate | E512 | `I1 -> HasGet` has no conversion | translator conversion catalogue | not built; the refusal is also needed for soundness (C10) | none | high |
| C10 | `const f = h.get; f()` with `h` an instance using `this` | R-translate | E512 | as C08 | Node throws TypeError; stopped only by the translator, extract accepts it | soundness limit | - | low |
| C11 | method read as a value: `p.sum`, `[1].map(u.get)` | R-extract | E214 | a method is a function over `self`, not a field | class member read rule | soundness limit (unbound `this`) | none | medium |
| C12 | `u.get.bind(u)`, `() => p.sum()` | R-extract | E213 | callee does not resolve | as C03 | not built | none | medium |
| C13 | function-valued field: `u.arrow()`, `h.run(1)`, `api.f1(1)` | R-extract | E214 | a call names a declaration or a local only | `lower/expr.ts:2723`; TSIR has no call of a value | not built | none | high |
| C15 | mutable field `n = 0`, `this.n += 1` | R-extract | E121 | mutable field ... (E311) | `types/classes.ts:144` | design decision, not built (needs state) | none | high |
| C16 | `readonly` field holding an array or Map, `this.xs.push(n)` | R-extract | E313 | mutates the field `xs` of the parameter `self` | `receiver-mutation.ts` | soundness limit in Tier 1 | none | high |
| C17 | cast write `(this as {n}).n = 2` | R-extract | E215 | assignment target | `lower/expr.ts:3249` | not built | none | low |
| C18 | parameter property `constructor(readonly n: number)` | R-extract | E121 | declares a field outside the class body | `types/classes.ts:166` | not built, plain syntax sugar | none | high (g) |
| C20 | `#x` field, `#m()`, `#x in o` | R-extract | E121 | a record has no private slot | `types/classes.ts:112` | design decision; the reason is weak, see §5 | none | medium |
| C23 | `this.twice()` in a static method | R-extract | E213 | callee does not resolve | no `this` for a class value | not built | none | medium |
| C24 | static field, even `static readonly K = 3` | R-extract | E121 | it is module state | `types/classes.ts` `memberKindPhrase` | not built for the readonly case | none | high |
| C25 | static block | R-extract | E121 | reported at the static field first | same | not built | none | low |
| C27 | `get` read through a parameter `p.norm1` | R-extract | E310 | may be a literal or a subclass | `lower/expr.ts:2063` | soundness limit (dispatch) | none | high (zod 51, luxon 101 accessors) |
| C28 | instance with a getter passed where a field of that name is wanted | R-translate | E512 | no conversion | translator | not built | none | low |
| C29 | `set` accessor | R-extract | E121 | a write runs code | `types/classes.ts` | not built | none | medium |
| C30 | `accessor v = 1` | R-extract | E121 | auto-accessor | same | not built | none | low |
| C32 | constructor reads `this.n` when assigning `this.m` | R-extract | E121, callers E217 | instance is not built yet | same | not built (n is already known) | none | high |
| C33 | constructor assigns a field inside `if` / `else` | R-extract | E121 | `this` outside a top-level assignment | same | not built | none | medium |
| C34 | constructor calls a method, or `Object.freeze(this)` | R-extract | E121 | `this` escapes | same | soundness limit | none | medium |
| C35 | optional field `o?: number` | R-extract | E121 | cannot build the optional field | same | not built | none | high |
| C36 | constructor default parameter `n = 7` | R-extract | E230 | no single signature to read its type from | default parameters | bug (methods with a default do extract) | none | high |
| C37 | constructor rest parameter | the constructor extracts, `new` refused | E205 | `new` does not pack | `lower/expr.ts:2126` | not built | none | low |
| C38 | constructor overloads; method overloads | R-extract | E121; E230 | overload set | `types/classes.ts:162` | not built | none | low |
| C39 | class without constructor, field without initialiser | R-extract | E205 | the instance would lack the field | `lower/expr.ts:2123` | soundness limit | none | low |
| C41 | **`new D()` of any derived class**, even with no constructor | R-extract | E205 | `super` not modelled | `lower/expr.ts:2121` | not built | none | high |
| C42 | derived class with a constructor calling `super(n)` | R-extract | E121 | `super(...)` builds the base part | `types/classes.ts:167` | not built | none | high |
| C43 | `super.name()` | not isolated (its class is refused by C42) | - | - | `lower/expr.ts:201` refuses `super` as E211 | not built (inference) | none | medium |
| C44 | override, call through the base type | R-extract | E213 | C03 comes first | - | not built (needs dispatch) | none | high |
| C45 | `abstract` class with an abstract method | class extracts; the method is refused | E230 | function Sh.area has no body | method lowering | not built | none | high |
| C47 | generic class `G<T>` | R-extract | E122 | monomorphization lands in T-P0-19 | `types/classes.ts:102` | not built; message is stale (§6) | none | high (census: 8-10) |
| C48 | generic method in a plain class | R-extract | E111 | `T` is not bound here | method instances not built | not built | none | medium |
| C49 | `extends` a generic base, `extends Map` / `Array` | R-extract | E121 | generic base (type arguments) | `extendsBase` | not built | none | medium (zod: heritage is 36 census declarations) |
| C51 | error class with a field, a constructor, or a `name` | R-extract | E121, callers E205 | the error value holds only name and message | same | not built | none | high |
| C52 | an error-class instance held in a local | R-extract | E107 | a type position does not name it | `types/collect.ts:356` | not built | none | medium |
| C53 | `instanceof` with a program class, or with `Error` | R-extract | E213 | identifier does not resolve | no class value | not built (classes); a tag would be needed | none | high (zod 33) |
| C54 | class expression, class inside a function | R-extract | E214, E230 | unsupported form | - | not built | none | low |
| C55 | mixin `<T extends Ctor>(B: T) => class extends B` | R-extract | E214, E107 | construct signature | `types/structural.ts:730` | not built | none | low |
| C56 | parameter of type `new (n) => ...` | R-extract | E107 | construct signature | same | not built | none | low |
| C57 | decorators | R-extract | E242 | runs at load, may replace the class | `types/classes.ts:94` | design decision, sound | none | medium (Angular, Nest) (g) |
| C58 | `return this`, `(): this`, builder class | not isolated: callers refused by C03, a builder's state by C15 | E213, E121 | - | - | not built | none | high |
| C59 | **class with a method named `add`** (a fluent chain calls it) | the whole class refused | E244 | holds module state that `c20chain` can write | `lower/module-init.ts:101,439`: mutators are matched by member NAME, so a user method `add` counts as `Set#add` (inference from the code; the same class shape without such a name is accepted) | bug (false refusal) | none | high |
| C60 | class with a field named `next` | constructor refused | E244 | same | same list contains `next`, `return`, `throw` (inference) | bug | none | medium |
| C62 | object literal typed as a class that has methods | R-extract | E214 | would drop the own property | `lower/expr.ts:3704` | soundness limit | none | low |
| C63 | index signature, computed method name, `[Symbol.iterator]` | R-extract | E121 | not a static key | `types/classes.ts` | not built | none | low / low / medium |
| C64 | async method | R-extract | E406 | receiver is shared state across await | async adapter | soundness limit | none | high |
| C65 | `${instance}` with a user `toString` | R-extract | E219 | ToPrimitive not run | - | not built | none | medium |
| C67 | `Object.keys(new P())`, `JSON.stringify(new P())` | Lean, no value | - | - | opaque external; see WRONG-1 | weak | none | medium |
| C68 | class with `toJSON` stringified; `"g" in v`; `v.constructor.name` | R-extract | E214, E201, E214 | - | - | not built / soundness limit | none | low |

**The accumulator loop: the plain form is accepted**

| ID | Form (after building `o` with `push`) | Result | Code | Root cause | Kind | How common |
|---|---|---|---|---|---|---|
| B03 | `const o = []` with no type annotation | R-extract | E116 | evolving array type is read as `never` | not built | high (g) |
| B04 | `return { items: o }`, `return [o, n]` | R-extract | E313 | a move into a literal is counted as sharing | not built (sound to admit as a last use) | high |
| B05 | `return o.map(f)`, `.filter`, `.some`, `.find`, `.reduce`, `.sort(f)` | R-extract | E313 | `isReceiverRead` rejects EVERY call that takes a function, since a callback may keep the third argument (`receiver-mutation.ts:403`) | too coarse: a one-parameter arrow cannot see it | high |
| B06 | `return o.length > 0 ? o : undefined`, `return o as readonly T[]`, `const r = o; return r` | R-extract | E313 | only a bare `return o` is a move | not built | high |
| B07 | `f(o)`, `new Set(o)`, `a.concat(o)` | R-extract | E313 | an argument counts as sharing, although `f` only reads | not built (facts about read-only parameters are not consulted here) | high |
| B08 | **used in a callback**: build a `Map`/`Set`, then `xs.map((x) => m.get(x))` or `xs.filter((x) => s.has(x))` | R-extract | E313 | any capture rejects, even after the last write | not built | high |
| B10 | nested: `const row = []; row.push(x); rows.push(row)`; chunking with `cur = []` | R-extract | E313 | `row` is an argument; a reassigned local is never a builder | not built (move) | high |
| B11 | `let cur = []; ... cur = []`; `let o; if (c) o = [1]; else o = [2]; o.push(3)` | R-extract | E313 | any assignment disqualifies | not built | high |
| B12 | push in `forEach`, in a local helper, or in `reduce((a, x) => { a.push(x); return a }, [])` | R-extract | E313 | lambda writes a capture or its parameter | not built | high |
| B13 | `x > 1 && o.push(x)`, `c ? o.push(x) : e.push(x)`, `return o.push(1)` | R-extract | E313 | only a statement is rebound | not built | medium |
| B14 | `o.push(...xs)` | R-extract | E214 | spread argument | not built | high |
| B15 | **a `throw new Error()` in the same function**, or a call of a function that throws | R-extract | E240 | the rebound `push`/`set`/`add` is still an `extCall`, counted as "may throw anything" (`throws.ts:128`) | bug (false refusal; the emitted Lean `push` is total) | high |
| B16 | `push` inside `try { } catch { }`, or `try { } finally { }` with no catch at all | R-extract | E239 | same | bug (false refusal) | high |
| B20 | alias `const p = o` before the push; `const b = c ? a : [2]`; `const b = id(a)`; readonly cast | R-extract | E313 | real aliasing | soundness limit in Tier 1 | low |

**Other array updates**

| ID | Form | Result | Code | Root cause | Kind | How common |
|---|---|---|---|---|---|---|
| A02 | `const v = q.shift()!` (and so BFS and DFS as usually written) | R-extract | E313 | `takingInitialiser` wants the bare call; `!` wraps it (`receiver-mutation.ts:384`) | not built, narrow | high |
| A03 | `return o.pop() ?? 0`; `while ((v = q.shift()) !== undefined)` | R-extract | E313, E215 | the result is used elsewhere | not built | medium |
| A05 | `const r = o.splice(0, 1)` | R-extract | E313 | result kept | not built | medium |
| A06 | **index write** `o[i] = v`, `o[0] = 9`, swap through a temp | R-extract | E314 | every index place is refused; the translator has no emission (`receiver-mutation.ts`, `translate/src/stmt.ts` E500) | not built | high |
| A07 | `o[1] += 2`, `g[0]![1] = 5`, `[o[0], o[1]] = [o[1], o[0]]` | R-extract | E215 | target form | not built | high |
| A08 | `o.length = 0` | R-extract | E314 | - | not built | medium |
| A09 | `o.sort()`, `o.reverse()`, `o.fill(0)` as statements on a local | R-extract | E313 | catalogue has no `rebinds` fact for them | not built | high |
| A11 | `push` on the array being iterated | R-extract | E313 | live iteration | soundness limit (R-LiveIteration) | low |
| A13 | `new Array(n).fill(0)` | R-extract | E205 | no row for `new Array` | not built | high |
| A14 | `Array.from({ length: n }, (_, i) => i)` | R-extract | E101 | unknown | not built | high |
| A15 | typed arrays | R-extract | E205 | no row | not built | medium |

**Local objects**

| ID | Form | Result | Code | Root cause | Kind | How common |
|---|---|---|---|---|---|---|
| O02 | **the same with `const`**: `const a = { n: 0 }; a.n = 1` | R-extract | E314 | the rule asks `s.mutable`, i.e. `let` (`receiver-mutation.ts:229`), though array builders with `const` are admitted | not built; no soundness reason found | high |
| O03 | nested path `a.inner.k = 4` (also with `let`) | R-extract | E314 | depth 1 only | not built | high |
| O04 | after the write: `return { a }`, `JSON.stringify(a)`, `f(a)` | R-extract | E314 | bare use counts as sharing | not built (move or read) | high |
| O05 | `const o: Record<string, number> = {}; o[k] = (o[k] ?? 0) + 1` | R-extract | E314 | index place | not built | high |
| O06 | `delete o.a`, `delete r["x"]` | R-extract | E214 | no form (spec says E202, see §6) | not built | medium |
| O07 | `Object.assign(a, {...})` on a local | R-extract | E313 | first argument not fresh | not built | medium |
| O08 | `Object.assign({ ...a }, { n: 2 })` returned | Lean, no value | - | opaque external; a field read of the result breaks Lean (W11) | weak + bug | medium |
| O09 | `o.xs.push(2)` | R-extract | E313 | field of a local | not built | high |
| O11 | `for (const x of xs) x.n *= 2`; `find` then write; `forEach((x) => { x.n = 2 })` | R-extract | E314, E230 | an element is shared with its array | soundness limit in Tier 1 | high |
| O12 | swap `[a, b] = [b, a]` of two locals | R-extract | E215 | no assignment pattern; nothing to do with the heap | not built | medium |
| O13 | object literal with a method or a getter `{ get() { return this.n } }` | R-extract | E214 | unsupported object literal member (`lower/expr.ts:3549`) | not built | high |

**Maps and Sets**

| ID | Form | Result | Code | Root cause | Kind | How common |
|---|---|---|---|---|---|---|
| M03 | the usual variants: `if (e) e.push(x)`; `if (!m.has(x)) m.set(x, []); m.get(x)!.push(x)`; `let e ... e = []`; `const e = m.get(x) ?? []; e.push(x); m.set(x, e)`; key `x.k` | R-extract | E313 | the rewrite knows one spelling, with a bare local key | not built | high |
| M04 | the same idiom, then `for (const e of m)` in the function | R-extract | E313 | iterating the map rejects the rewrite | not built | medium |
| M06 | `[...m.values()]`, `Array.from(m.values())` | R-extract | E313 | a live view is not a "read", although the spread copies it at once | too coarse | high |
| M08 | `for (const [k, v] of m)` | R-extract | E230 | destructuring in `for...of` (`lower/stmt.ts:1271`); binding the pair and destructuring inside works | not built | high |
| M09 | `m.set("a", 1).set("b", 2);` as a statement | R-extract | E313 | chained receiver | not built | low |
| M10 | `new Map().set(..).set(..)` as an expression | Lean, no value | - | opaque external | weak | low |
| M11 | `return m.delete("a")` | R-extract | E313 | result used | not built | medium |
| M12 | object as Map key; Set of objects | R-extract | E113; E304 | identity | soundness limit, needs addresses | medium |
| M13 | `WeakMap`, `WeakSet` | R-extract | E205 | no row | not built, needs identity | medium |

**Parameters, captured variables, module state**

| ID | Form | Result | Code | Root cause | Kind | How common |
|---|---|---|---|---|---|---|
| P01 | `function f(a: Acc) { a.n = 5 }`, `xs.push(v)`, `m.set(k, v)` on a parameter | R-extract | E314, E313 | ADR-012 plans "backward functions", and the translator has them, but the front refuses every such write first (`spec/components/007` §13 says so) | not built | high |
| P02 | the caller, even with a fresh local | R-extract | E217 | depends on P01 | not built | high |
| P03 | memo table as a parameter | R-extract | E313 | P01 | not built | medium |
| P05 | `let n = 0; xs.forEach((x) => { n += x })` | R-extract | E302 | R-Capture | not built (state) | high |
| P06 | counter closure `() => { n += 1; return n }`, a store with `get` and `inc` | R-extract | E302 | same | soundness limit in Tier 1 | high |
| P07 | closure reads a variable assigned later | R-extract | E302 | same | soundness limit | medium |
| P09 | recursive local arrow `const go = (k) => ... go(k - 1)` | R-extract | E213 | no local recursion | not built; no mutation needed | high |
| P10 | `let counter = 0` at module level | R-extract | E231 | module `let` is mutable state (`lower/module.ts:1743`) | design decision | medium |
| P11 | module `const cache = new Map()`, filled by functions | R-extract | E313, E244 | module state | soundness limit in Tier 1 | high (g) |
| P13 | `const CFG = Object.freeze({ a: 1 })` at module level | R-translate | E502 | the opaque external makes the initialiser fallible | not built | high (g) |

**Identity, prototypes and reflection**

| ID | Form | Result | Code | Root cause | Kind | How common |
|---|---|---|---|---|---|---|
| I01 | `a === b` on objects, arrays, functions, class instances, even `a === a` | R-extract | E303 | R-Identity, ADR-012 | soundness limit (records have no address) | medium (std-semver: 3 direct, plus callers) |
| I03 | `xs.includes(o)`, `xs.indexOf(o)`, `filter((x) => x !== a)` | R-extract | E304, E303 | same | soundness limit | medium |
| I04 | generic `eq<T>` used at `number` / at an object type | Lean = / refused | E303 | judged per instance | works / limit | medium |
| I05 | `Object.is`, `Symbol("a")` | R-extract | E207, E213 | - | not built | low |
| I06 | `Object.freeze(literal)` read back | Lean, no value | - | opaque; the value is known, so a model is possible | not built | medium |
| I07 | `Object.freeze(param)` | R-extract | E313 | treated as a write of its argument | soundness limit | low |
| I08 | `Object.isFrozen(o)` | Lean, no value | - | opaque *function of the record*, but equal records may differ in frozenness: the same class of problem as WRONG-1 (inference, no counterexample built) | suspected bug | low |
| I09 | `Object.create`, `getPrototypeOf` | R-extract | E100 | `any` in the library declaration | not built | low |
| I10 | `defineProperty`, `Proxy`, `Reflect.*` | R-extract | E310 | realm assumption | design decision | low |
| I11 | `Object.hasOwn(param, "n")`, `Object.keys(param)`, `Object.values(param)` | R-extract | E305 | R-Exact: extra properties possible | soundness limit | medium |
| I12 | widen `{n, m}` to `{n}`, then stringify, list or spread the keys | R-extract | E305 | R-Exact | soundness limit; the refusals are right | medium |

**Linked data and graphs**

| ID | Form | Result | Code | Root cause | Kind | How common |
|---|---|---|---|---|---|---|
| L02 | mutable list: append with a tail pointer, in-place reverse | R-extract | E314 | aliasing | soundness limit in Tier 1 | low |
| L03 | cycle `a.next = a`; doubly linked list | R-extract | E314 | a cyclic value has no inductive model | soundness limit; needs a heap | low |
| L04 | graph of objects with `out.push(b)` | R-extract | E313 | field of a local; possible cycle | soundness limit | medium |
| L05 | graph as `Map<string, string[]>`, BFS over it | R-extract | E230, E313 | only M08 and A02 stop it; no heap is needed | not built | medium |
| L06 | DFS with a visited `Set` of objects | R-extract | E313 (E304 behind it) | A02, identity; one exact spelling is admitted by `lower/visited-set.ts` (not run here) | limit, with one exception | medium |
| L07 | `yield*`, `using`, `Promise.resolve`, `Promise<T>[]` | R-extract | E238, E245, E407, E103 | other topics | see the other notes | - |

## Appendix E. Types

566 of 977 outcomes work in Lean and are not listed. The first table groups the rest by cause. 19 rows were translated without a Lean run and are not refusals.

| Cause | Rows | Codes | Phase | Open task | How common |
|---|---|---|---|---|---|
| R-CONS | 28 | E217 | follows its cause |  |  |
| R-ANY | 24 | E100 | 4, then 6 | T-P8-03 (memo only) | high: zod 314 hits, tempo 7, std-semver 0 |
| - | 19 | – | - |  |  |
| R-UNION-TAG | 18 | E103 | 4 | none found; T-P6-272 (repeated alias), T-P6-279 near | high: numeric status, shared tag, two tags |
| R-CALLSIG | 18 | E107, E230 | 4 | none found | medium; overloads high in libraries |
| R-UNION-MIX | 17 | E103, E117 | 4 | T-P6-248 (lists of unknown), T-P6-275 near | high: T or T[], value or function |
| R-DTS | 17 | E205, E213, E214, E230, E243, E309, E406 | 4 (contracts) | T-P6-241 near; model-by-contract | high: every dependency |
| R-IDX-OTHER | 13 | E104 | 4 | none found | medium |
| R-INST | 13 | E103, E121, E213 | 5 | T-P6-257 (keyed read only) | high: e instanceof X (zod 50) |
| R-UNKNOWN | 13 | E101 | 6 | T-P6-213, 219, 221, 238, 239, 268 (in part) | high: unknown 109 hits in three libs |
| R-EXACT | 12 | E305 | 4 | none (assumption `//@ exact` exists) | high: Object.keys(o), JSON.stringify(o), {...d, ...o} |
| R-T-CONV | 12 | E512 | 4 | T-P6-275 (union to unknown) near | medium |
| R-METHOD-CALL | 11 | E213, E214 | 2; interfaces 5 | none found | high: x.f() on an interface |
| R-ENUM-NUM | 11 | E114 | 4 | none found | high in application code; 0 in tempo and std-semver |
| R-NEVER | 10 | E116 | 2 | none found | high: assertNever, kind?: never (never 61 hits) |
| R-INTER | 10 | E108 | 4 | T-P6-280, T-P6-289 (brand in a union) near | medium: number brands |
| R-ENUM-VAL | 10 | E213 | 2 | none found (T-P6-194 puts it out of scope) | high in application code |
| R-KEY | 9 | E214 | 4 | T-P6-229 (literal unions on a constant) only in part | high: o[k], T[K] |
| R-RECFN | 8 | E109 | 5 | none found | high for JSON-like trees, medium otherwise |
| R-SYMBOL | 7 | E102, E103, E213 | 5 | none found | low, but high in branding and iterators |
| R-SEQ | 7 | E122, E230 | 4 | none found | low: variadic helpers |
| R-T-TUPLE | 7 | E500, E512 | 4 | none found | medium |
| R-GEN-CB | 7 | E122, E213 | 4 | none found | high: every map/pipe/group helper of a library |
| R-UNDEFKEY | 7 | – | 0 | none found (T-P6-277 is about the gate) | low |
| R-GETTER | 6 | E310 | 5 | none found | medium |
| R-NIL2 | 5 | E123 | 4 | none found | medium: DTOs and React-style props |
| R-TUPLE-SHAPE | 5 | E115 | 4 | none found | medium: [T, ...T[]] in zod |
| R-GEN-VALUE | 5 | E213, E214 | 4 | none found | medium |
| R-GEN-CLASS | 5 | E122, E213 | 5 | none found (message cites done T-P0-19) | high in libraries |
| R-IDENT | 4 | E303 | 3 | none found; heap T-P8-01/02 | medium |
| R-EMPTYLIT | 4 | E214 | 4 | none found | medium: {} as T, Object.assign({}, x) |
| R-MUT | 4 | E302, E313, E314 | 2; shared 5 | T-P8-01/02 | high |
| R-REC-GEN | 4 | E118 | 4 | none found | low |
| R-GEN-SELF | 4 | E122 | 4 | none found | medium: generic recursion |
| R-T-NILARR | 3 | E500 | 4 | none found | medium |
| R-GEN-LOCAL | 3 | E111 | 4 | none found | medium |
| R-GEN-UNCALLED | 3 | E122 | 4 | none found | high: exported library API |
| R-OTHER | 3 | E110, E211, E213 | - | none found | low |
| R-DEPTH | 3 | E118 | 4 | none found | low |
| R-NS | 3 | E242 | 5 | none found | low (new code), medium (old code) |
| R-CATCH | 3 | E101, E240 | 2 | none found | high: catch (e) |
| R-BIGINT | 2 | E212, E303 | 4 | none found | low: zod 83 hits, others 0 |
| R-T-OTHER | 2 | E500 | 1 | none found | low |
| R-UNION-LITNUM | 2 | E103 | 4 | none found | low |
| R-STR-UNION | 2 | E219 | 4 | none found | medium |
| R-IN | 2 | E201 | 4 | none found | medium |
| R-SPREADCALL | 2 | E214 | 2 | none found | medium: f(...args) |
| R-IDX-SIG | 2 | E104 | 1 | none found | high: interface dictionaries |
| R-REST | 2 | E230 | 4 | none found | high: const {a, ...rest} |
| R-GEN-GEN | 2 | E122 | 4 | none found | high: library helpers call each other |
| R-SWITCH | 2 | E235 | 2 | none found | high with enums, low for switch(true) |
| R-LOOSE | 2 | E200 | 2 | none found | high: x == null (zod 27, std-semver 11 lines with ==/=== null) |
| R-LOCALTYPE | 2 | E230 | 1 | none found | low |
| R-GEN-MAPPED | 2 | E106, E214 | 4 | none found | medium |
| R-T-SHARED | 2 | E500 | 2 | none found | high: x.id of a tagged union |
| R-NEVER-USE | 1 | E214 | 2 | none found | low |
| R-SPREADAND | 1 | E216 | 2 | T-P6-287, T-P6-274 near | high: {...(c && {a})} |
| R-NILONLY | 1 | E103 | 4 | none found | low |
| R-FOROF | 1 | E230 | 2 | none found | high: std-semver 40 lines |
| R-GEN-CAP | 1 | E122 | 4 | none found | low |
| R-JS | 1 | E121 | permanent | none found | medium |
| R-ASYNC | 1 | E407 | 7 | none found | high |
| R-LEANNAME | 1 | – | done (T-P6-254) | T-P6-254 (claimed) | low |

| ID | Form (cut at 130 characters) | Result or stage of refusal | Code | Cause | Phase |
|---|---|---|---|---|---|
| a_prim#A05_bigintAdd | `function A05_bigintAdd(b: bigint): bigint { return b + 1n; }` | extract | E212 | R-BIGINT | 4 |
| w_narrow#W13_bigCmp | `function W13_bigCmp(x: bigint): boolean { return x === 3n; }` | extract | E303 | R-BIGINT | 4 |
| a_prim#A06_symbolParam | `function A06_symbolParam(s: symbol): boolean { return typeof s === "symbol"; }` | extract | E102 | R-SYMBOL | 5 |
| a_prim#A07_uniq | `const A07_uniq: unique symbol = Symbol("x");` | extract | E213 | R-SYMBOL | 5 |
| a_prim#A08_uniqKey | `function A08_uniqKey(o: { readonly [A07_uniq]: number }): number { return o[A07_uniq]; }` | extract | E102 | R-SYMBOL | 5 |
| a_prim#A28_symbolCreate | `function A28_symbolCreate(): boolean { const s = Symbol("a"); return s === s; }` | extract | E213 | R-SYMBOL | 5 |
| c_union#C52_symbolOr | `function C52_symbolOr(x: string \| symbol): boolean { return typeof x === "string"; }` | extract | E103 | R-SYMBOL | 5 |
| d_inter#D07 (type) | `type D07 = { readonly a: number } & { readonly [brand]: true };` | extract | E102 | R-SYMBOL | 5 |
| d_inter#D07_objBrand | `function D07_objBrand(x: D07): number { return x.a; }` | extract | E102 | R-SYMBOL | 5 |
| a_prim#A14_neverReturn | `function A14_neverReturn(m: string): never { throw new Error(m); }` | extract | E116 | R-NEVER | 2 |
| a_prim#A15_neverUse | `function A15_neverUse(n: number): number { if (n < 0) return A14_neverReturn("neg"); return n; }` | extract | E116 | R-NEVER | 2 |
| a_prim#A16_neverParam | `function A16_neverParam(x: never): number { return x; }` | extract | E116 | R-NEVER | 2 |
| a_prim#A25_neverArray | `function A25_neverArray(): never[] { return []; }` | extract | E116 | R-NEVER | 2 |
| a_prim#A31_neverField | `function A31_neverField(o: { readonly a: number; readonly b?: never }): number { return o.a; }` | extract | E116 | R-NEVER | 2 |
| a_prim#A32_neverExhaust | `function A32_neverExhaust(k: "a" \| "b"): number { if (k === "a") return 1; if (k === "b") return 2; const x: never = k; return …` | extract | E116 | R-NEVER | 2 |
| c_union#C17 (type) | `type C17 = { readonly kind: "a"; readonly n: number } \| { readonly kind?: undefined; readonly s: string };` | extract | E116 | R-NEVER | 2 |
| c_union#C17_undefTag | `function C17_undefTag(x: C17): number { return x.kind === "a" ? x.n : x.s.length; }` | extract | E116 | R-NEVER | 2 |
| w_narrow#assertNever | `function assertNever(x: never): never { throw new Error("bad"); }` | extract | E116 | R-NEVER | 2 |
| w_narrow#W01_assertNever | `function W01_assertNever(x: S): number { switch (x.k) { case "a": return x.n; case "b": return x.s.length; default: return asse …` | extract | E116 | R-NEVER | 2 |
| a_prim#A17_object | `function A17_object(o: object): boolean { return o === o; }` | extract | E303 | R-IDENT | 3 |
| b_any#B27_unknownEq | `function B27_unknownEq(x: unknown, y: unknown): boolean { return x === y; }` | extract | E303 | R-IDENT | 3 |
| h_struct#H19_eqAfterWiden | `function H19_eqAfterWiden(w: Wide): boolean { const n: Narrow = w; return n === w; }` | extract | E303 | R-IDENT | 3 |
| w_narrow#W21_objTag | `function W21_objTag(x: unknown): x is S { return typeof x === "object" && x !== null && "k" in x && (x.k === "a" \|\| x.k === " …` | extract | E303 | R-IDENT | 3 |
| a_prim#A18_objectTypeof | `function A18_objectTypeof(o: object \| string): boolean { return typeof o === "object"; }` | extract | E103 | R-UNION-MIX | 4 |
| a_prim#A27_voidUnion | `function A27_voidUnion(n: number): number \| void { if (n > 0) return n; }` | extract | E103 | R-UNION-MIX | 4 |
| c_union#C20_numOrArr | `function C20_numOrArr(x: number \| readonly number[]): number { return typeof x === "number" ? x : x.length; }` | extract | E103 | R-UNION-MIX | 4 |
| c_union#C21_numOrArrIsArray | `function C21_numOrArrIsArray(x: number \| number[]): number { return Array.isArray(x) ? x.length : x; }` | extract | E103 | R-UNION-MIX | 4 |
| c_union#C24_strOrTagged | `function C24_strOrTagged(x: string \| C10): number { return typeof x === "string" ? 0 : C10_tagged(x); }` | extract | E103 | R-UNION-MIX | 4 |
| c_union#C25_fnOrValue | `function C25_fnOrValue(x: number \| (() => number)): number { return typeof x === "function" ? x() : x; }` | extract | E103 | R-UNION-MIX | 4 |
| c_union#C27_strOrFn | `function C27_strOrFn(x: string \| ((n: number) => string)): string { return typeof x === "string" ? x : x(1); }` | extract | E103 | R-UNION-MIX | 4 |
| c_union#C32_promiseOr | `function C32_promiseOr(x: number \| Promise<number>): boolean { return typeof x === "number"; }` | extract | E103 | R-UNION-MIX | 4 |
| c_union#C34_strOrRegExp | `function C34_strOrRegExp(x: string \| RegExp): boolean { return typeof x === "string"; }` | extract | E103 | R-UNION-MIX | 4 |
| k_rec#K03 (type) | `type K03 = string \| number \| boolean \| null \| readonly K03[] \| { readonly [k: string]: K03 };` | extract | E117 | R-UNION-MIX | 4 |
| k_rec#K03_json | `function K03_json(x: K03): boolean { return x === null; }` | extract | E117 | R-UNION-MIX | 4 |
| k_rec#K08 (type) | `type K08 = number \| readonly K08[];` | extract | E103 | R-UNION-MIX | 4 |
| k_rec#K08_nestedNums | `function K08_nestedNums(x: K08): number { return typeof x === "number" ? x : x.reduce<number>((a, c) => a + K08_nestedNums(c),  …` | extract | E103 | R-UNION-MIX | 4 |
| x_gen#X10 (type) | `type X10 = string \| number \| readonly X10[] \| { readonly [k: string]: X10 };` | extract | E103 | R-UNION-MIX | 4 |
| x_gen#X10_json | `function X10_json(x: X10): boolean { return typeof x === "string"; }` | extract | E103 | R-UNION-MIX | 4 |
| y_val#Y04_mapNull | `function Y04_mapNull(b: boolean): string { const m: ReadonlyMap<string, number \| null> = new Map(b ? [["a", null]] : [["b", 1] …` | extract | E103 | R-UNION-MIX | 4 |
| z_cls#ZC2 | `function ZC2(x: C1 \| C3): boolean { return x instanceof C1; }` | extract | E103 | R-UNION-MIX | 4 |
| a_prim#A19_empty | `function A19_empty(o: {}): boolean { return typeof o === "string"; }` | translate | E500 | R-T-OTHER | 1 |
| c_union#C46_unionWiden | `function C46_unionWiden(x: { readonly kind: "p"; readonly n: number } \| { readonly kind: "q" }): { readonly kind: "p"; readonl …` | translate | E500 | R-T-OTHER | 1 |
| a_prim#A20_emptyLit | `function A20_emptyLit(): {} { return {}; }` | extract | E214 | R-EMPTYLIT | 4 |
| h_struct#H21_assign | `function H21_assign(w: Wide): Narrow { return Object.assign({}, w); }` | extract | E214 | R-EMPTYLIT | 4 |
| n_unsound#N07_castEmpty | `function N07_castEmpty(): { readonly a: number } { return {} as { readonly a: number }; }` | extract | E214 | R-EMPTYLIT | 4 |
| n_unsound#N08_castEmptyRead | `function N08_castEmptyRead(): number { const o = {} as { readonly a: number }; return o.a; }` | extract | E214 | R-EMPTYLIT | 4 |
| a_prim#A21_ObjectCap | `function A21_ObjectCap(o: Object): string { return o.toString(); }` | extract | E100 | R-ANY | 4, then 6 |
| a_prim#A23_FunctionCap | `function A23_FunctionCap(f: Function): boolean { return typeof f === "function"; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B01_anyParam | `function B01_anyParam(x: any): number { return 1; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B02_anyReturn | `function B02_anyReturn(x: number): any { return x; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B03_anyLocal | `function B03_anyLocal(x: number): number { const y: any = x; return y; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B04_anyCast | `function B04_anyCast(x: number): string { return x as any; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B05_anyCastRoundtrip | `function B05_anyCastRoundtrip(x: number): number { return (x as any) as number; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B06_jsonParse | `function B06_jsonParse(s: string): number { const o = JSON.parse(s); return o.a; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B07_jsonParseTyped | `function B07_jsonParseTyped(s: string): { readonly a: number } { const o: { readonly a: number } = JSON.parse(s); return o; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B09_anyArray | `function B09_anyArray(xs: any[]): number { return xs.length; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B10_anyFieldUnused | `function B10_anyFieldUnused(o: { readonly a: number; readonly z: any }): number { return o.a; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B11_recordAny | `function B11_recordAny(o: Record<string, any>): number { return Object.keys(o).length; }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B12_anyFnArgs | `function B12_anyFnArgs(f: (...args: any[]) => number): number { return f(1); }` | extract | E100 | R-ANY | 4, then 6 |
| b_any#B13_implicitVar | `function B13_implicitVar(b: boolean): number { let y; if (b) y = 1; else y = 2; return y; }` | extract | E100 | R-ANY | 4, then 6 |
| h_struct#H20_entriesNarrow | `function H20_entriesNarrow(w: Wide): number { const n: Narrow = w; return Object.entries(n).length; }` | extract | E100 | R-ANY | 4, then 6 |
| o_dts#O02_extAny | `function O02_extAny(): number { return anyOut(); }` | extract | E100 | R-ANY | 4, then 6 |
| p_js.js#jsAny | `function jsAny(x) { return 1; }` | extract | E100 | R-ANY | 4, then 6 |
| u_any#U01_recAnyRead | `function U01_recAnyRead(o: Record<string, any>): boolean { return o["a"] === 1; }` | extract | E100 | R-ANY | 4, then 6 |
| u_any#U02_mapAny | `function U02_mapAny(m: Map<string, any>): number { return m.size; }` | extract | E100 | R-ANY | 4, then 6 |
| u_any#U06 (type) | `interface U06 { readonly good: number; readonly meta?: any }` | extract | E100 | R-ANY | 4, then 6 |
| u_any#U06_user | `function U06_user(x: U06): number { return x.good; }` | extract | E100 | R-ANY | 4, then 6 |
| u_any#U06_user2 | `function U06_user2(xs: readonly U06[]): number { return xs.length; }` | extract | E100 | R-ANY | 4, then 6 |
| u_any#U11_objValuesAny | `function U11_objValuesAny(o: object): number { return Object.values(o).length; }` | extract | E100 | R-ANY | 4, then 6 |
| u_any#U12_anyFnType | `function U12_anyFnType(f: (x: any) => number): number { return 1; }` | extract | E100 | R-ANY | 4, then 6 |
| a_prim#A22_StringCap | `function A22_StringCap(s: String): string { return s.toString(); }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G08 (type) | `interface G08 { readonly [k: string]: number; readonly a: number }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G08_indexProp | `function G08_indexProp(x: G08): number { return x.a; }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G09 (type) | `interface G09 { readonly [k: number]: string }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G09_numIndex | `function G09_numIndex(x: G09): string { return x[0] ?? ""; }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G18 (type) | `interface G18 extends Array<number> { readonly extra: string }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G18_extArray | `function G18_extArray(x: G18): number { return x.length; }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G27 (type) | `interface G27 { readonly [k: 'x-${string}']: number }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G27_tplIndex | `function G27_tplIndex(x: G27): number { return x["x-a"] ?? 0; }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G28 (type) | `interface G28 { readonly [k: symbol]: number }` | extract | E104 | R-IDX-OTHER | 4 |
| g_iface#G28_symIndex | `function G28_symIndex(x: G28): boolean { return x === x; }` | extract | E104 | R-IDX-OTHER | 4 |
| j_mapped#J08_recordNum | `function J08_recordNum(x: Record<number, string>): string { return x[1] ?? ""; }` | extract | E104 | R-IDX-OTHER | 4 |
| j_mapped#J40_mappedTuple | `function J40_mappedTuple(x: { readonly [K in keyof [number, string]]: [number, string][K] }): number { return x.length; }` | extract | E104 | R-IDX-OTHER | 4 |
| a_prim#A30_objectKeys | `function A30_objectKeys(o: object): number { return Object.keys(o).length; }` | extract | E305 | R-EXACT | 4 |
| b_any#B36_objectEntriesAny | `function B36_objectEntriesAny(o: {}): number { return Object.entries(o).length; }` | extract | E305 | R-EXACT | 4 |
| d_inter#D18_interSpread | `function D18_interSpread(a: D02A, b: D02B): D02A & D02B { return { ...a, ...b }; }` | extract | E305 | R-EXACT | 4 |
| h_struct#H03_widthKeys | `function H03_widthKeys(w: Wide): number { const n: Narrow = w; return Object.keys(n).length; }` | extract | E305 | R-EXACT | 4 |
| h_struct#H04_widthJson | `function H04_widthJson(w: Wide): string { const n: Narrow = w; return JSON.stringify(n); }` | extract | E305 | R-EXACT | 4 |
| h_struct#H05_keysParam | `function H05_keysParam(n: Narrow): number { return Object.keys(n).length; }` | extract | E305 | R-EXACT | 4 |
| h_struct#H06_jsonParam | `function H06_jsonParam(n: Narrow): string { return JSON.stringify(n); }` | extract | E305 | R-EXACT | 4 |
| h_struct#H09_widthOpt | `function H09_widthOpt(w: Narrow): { readonly a: number; readonly b?: number } { return w; }` | extract | E305 | R-EXACT | 4 |
| h_struct#H09_viaWide | `function H09_viaWide(w: Wide): number { const n: Narrow = w; const o: { readonly a: number; readonly b?: number } = n; return o …` | extract | E305 | R-EXACT | 4 |
| j_mapped#J35_updatePartial | `function J35_updatePartial(u: U, p: Partial<U>): U { return { ...u, ...p }; }` | extract | E305 | R-EXACT | 4 |
| n_unsound#N27_spreadLie | `function N27_spreadLie(o: { readonly a?: number }): { readonly a: number } { return { a: 1, ...o }; }` | extract | E305 | R-EXACT | 4 |
| w_narrow#W04_hasOwn | `function W04_hasOwn(o: { readonly a?: number }): boolean { return Object.hasOwn(o, "a"); }` | extract | E305 | R-EXACT | 4 |
| a_prim#A33_neverExhaustSwitch | `function A33_neverExhaustSwitch(k: "a" \| "b"): number { switch (k) { case "a": return 1; case "b": return 2; default: { const  …` | extract | E214 | R-NEVER-USE | 2 |
| b_any#B14_catchUnknown | `function B14_catchUnknown(f: () => number): string { try { return String(f()); } catch (e) { return e instanceof Error ? e.mess …` | extract | E213 | R-INST | 5 |
| b_any#B33_unknownInstanceofErr | `function B33_unknownInstanceofErr(x: unknown): boolean { return x instanceof Error; }` | extract | E213 | R-INST | 5 |
| b_any#B34_unknownInstanceofDate | `function B34_unknownInstanceofDate(x: unknown): boolean { return x instanceof Date; }` | extract | E213 | R-INST | 5 |
| c_union#C29_setOrArr | `function C29_setOrArr(x: ReadonlySet<string> \| readonly string[]): boolean { return x instanceof Set; }` | extract | E103 | R-INST | 5 |
| m_narrow#M29E (type) | `class M29E extends Error { constructor(readonly code: number) { super("x"); } }` | extract | E121 | R-INST | 5 |
| m_narrow#M29_instClass | `function M29_instClass(e: unknown): number { return e instanceof M29E ? e.code : 0; }` | extract | E213 | R-INST | 5 |
| m_narrow#M42_instanceofArr | `function M42_instanceofArr(x: unknown): boolean { return x instanceof Array; }` | extract | E213 | R-INST | 5 |
| m_narrow#M43_constructor | `function M43_constructor(x: { readonly a: number }): boolean { return x.constructor === Object; }` | extract | E213 | R-INST | 5 |
| v_decl#V14_instUser | `function V14_instUser(x: V13 \| V12b): number { return x instanceof V13 ? x.n : 0; }` | extract | E103 | R-INST | 5 |
| z_cls#ZC5 | `function ZC5(x: unknown): boolean { return x instanceof C1; }` | extract | E213 | R-INST | 5 |
| z_cls#ZC6 | `function ZC6(x: C1): boolean { return x instanceof C1; }` | extract | E213 | R-INST | 5 |
| z_cls#ZC9 | `function ZC9(b: boolean): number { try { if (b) throw new MyErr("x"); return 1; } catch (e) { return e instanceof MyErr ? 2 : 3 …` | extract | E213 | R-INST | 5 |
| z_cls#ZC10 | `function ZC10(b: boolean): string { try { if (b) throw new Error("x"); return "1"; } catch (e) { return e instanceof Error ? e. …` | extract | E213 | R-INST | 5 |
| b_any#B17_unknownInRead | `function B17_unknownInRead(x: unknown): number { if (typeof x === "object" && x !== null && "a" in x && typeof x.a === "number" …` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B19_unknownCast | `function B19_unknownCast(x: unknown): number { return x as number; }` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B20_unknownCastRec | `function B20_unknownCastRec(x: unknown): number { return (x as { readonly a: number }).a; }` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B24_unknownMap | `function B24_unknownMap(xs: readonly unknown[]): string[] { return xs.map((x) => String(x)); }` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B25_unknownFilterGuard | `function B25_unknownFilterGuard(xs: readonly unknown[]): string[] { return xs.filter((x): x is string => typeof x === "string"); }` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B26_unknownJson | `function B26_unknownJson(x: unknown): string { return JSON.stringify(x); }` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B28_unknownTruthy | `function B28_unknownTruthy(x: unknown): boolean { return x ? true : false; }` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B29_unknownNullish | `function B29_unknownNullish(x: unknown): unknown { return x ?? 1; }` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B31_double | `function B31_double(x: number): string { return (x as unknown) as string; }` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B32_unknownRecord | `function B32_unknownRecord(x: Record<string, unknown>): boolean { return typeof x["a"] === "string"; }` | extract | E101 | R-UNKNOWN | 6 |
| n_unsound#N09_castUnknownRec | `function N09_castUnknownRec(x: unknown): { readonly a: number } { return x as { readonly a: number }; }` | extract | E101 | R-UNKNOWN | 6 |
| p_js.js#jsCast | `function jsCast(s) { return /** @type {string} */ (s); }` | extract | E101 | R-UNKNOWN | 6 |
| u_any#U17_unknownUnion | `function U17_unknownUnion(x: unknown): string { if (typeof x === "string" \|\| typeof x === "number") return String(x); return  …` | extract | E101 | R-UNKNOWN | 6 |
| b_any#B35_arrayAnyNew | `function B35_arrayAnyNew(): number { const a = new Array(3); return a.length; }` | extract | E205 | R-DTS | 4 (contracts) |
| d_inter#brand | `declare const brand: unique symbol;` | extract | E243 | R-DTS | 4 (contracts) |
| o_dts#O01_extNum | `function O01_extNum(x: number): number { return num(x) + 1; }` | extract | E214 | R-DTS | 4 (contracts) |
| o_dts#O03_extConst | `function O03_extConst(): number { return K; }` | extract | E213 | R-DTS | 4 (contracts) |
| o_dts#O04_extRec | `function O04_extRec(o: Opt): number { return mk(o).a; }` | extract | E309 | R-DTS | 4 (contracts) |
| o_dts#O06_extClass | `function O06_extClass(): number { return new Klass(1).get(); }` | extract | E205 | R-DTS | 4 (contracts) |
| o_dts#O07_extGeneric | `function O07_extGeneric(): number { return gen(1); }` | extract | E214 | R-DTS | 4 (contracts) |
| o_dts#O08_extCallback | `function O08_extCallback(): number { return cb((n) => n + 1); }` | extract | E214 | R-DTS | 4 (contracts) |
| o_dts#O09_extAsync | `async function O09_extAsync(): Promise<number> { return await asyncNum(); }` | extract | E406 | R-DTS | 4 (contracts) |
| o_dts#O11_ambFn | `function O11_ambFn(): number { return ambF(1); }` | extract | E213 | R-DTS | 4 (contracts) |
| o_dts#O14_jsClass | `function O14_jsClass(): number { return new JsPoint(1).x; }` | extract | E214 | R-DTS | 4 (contracts) |
| o_dts#O17_global | `function O17_global(): number { return GLOB; }` | extract | E213 | R-DTS | 4 (contracts) |
| o_dts#O19_klassParam | `function O19_klassParam(k: Klass): number { return k.get(); }` | extract | E309 | R-DTS | 4 (contracts) |
| v_decl#V11.f | `abstract class V11 { abstract f(): number }` | extract | E230 | R-DTS | 4 (contracts) |
| v_decl#HOST | `declare const HOST: number;` | extract | E243 | R-DTS | 4 (contracts) |
| v_decl#hostF | `declare function hostF(n: number): number;` | extract | E243 | R-DTS | 4 (contracts) |
| v_decl#V20_abstractCtor | `function V20_abstractCtor(C: typeof V13): number { return new C(1).n; }` | extract | E205 | R-DTS | 4 (contracts) |
| b_any#B37_recToUnknown | `function B37_recToUnknown(o: { readonly a: number }): unknown { return o; }` | translate | E512 | R-T-CONV | 4 |
| h_struct#H18_retVoid | `function H18_retVoid(f: (a: number) => number): (a: number) => void { return f; }` | translate | E512 | R-T-CONV | 4 |
| h_struct#H22_recordToDict | `function H22_recordToDict(w: { readonly a: number; readonly b: number }): Readonly<Record<string, number>> { return w; }` | translate | E512 | R-T-CONV | 4 |
| j_mapped#J53_importTypeof | `function J53_importTypeof(): typeof import("./a_prim.ts").A02_number { return null!; }` | translate | E512 | R-T-CONV | 4 |
| m_narrow#M30_arrayIsArray | `function M30_arrayIsArray(x: string \| readonly string[]): readonly string[] { return Array.isArray(x) ? x : [x as string]; }` | translate | E512 | R-T-CONV | 4 |
| n_unsound#N01_downcast | `function N01_downcast(a: Animal): number { return (a as Dog).bark; }` | translate | E512 | R-T-CONV | 4 |
| n_unsound#N12_bivar | `function N12_bivar(f: (d: Dog) => number): { handle(a: Animal): number } { const m: N12M = { handle: f }; return m as { handle( …` | translate | E512 | R-T-CONV | 4 |
| n_unsound#N17_castArr | `function N17_castArr(xs: readonly (number \| undefined)[]): readonly number[] { return xs as readonly number[]; }` | translate | E512 | R-T-CONV | 4 |
| n_unsound#N26_tsIgnore | `function N26_tsIgnore(x: number): string { /* @ts-expect-error */   return x; }` | translate | E512 | R-T-CONV | 4 |
| w_narrow#W18_tagIn | `function W18_tagIn(xs: readonly S[]): readonly string[] { return xs.flatMap((x) => (x.k === "b" ? [x.s] : [])); }` | translate | E512 | R-T-CONV | 4 |
| y_val#Y01_wrongKey | `function Y01_wrongKey(): number { const w = { a: 0, b: 5 }; return Y01(w); }` | translate | E512 | R-T-CONV | 4 |
| y_val#Y07_unkTypeof | `function Y07_unkTypeof(k: number): string { const x: unknown = k > 2 ? null : k > 1 ? "s" : k > 0 ? 1 : undefined; return typeo …` | translate | E512 | R-T-CONV | 4 |
| c_union#C04_bigLit | `function C04_bigLit(x: 1n \| 2n): boolean { return x === 1n; }` | extract | E103 | R-UNION-LITNUM | 4 |
| c_union#C37_mixLit2 | `function C37_mixLit2(x: "a" \| 1 \| 2): number { return x === "a" ? 0 : x; }` | extract | E103 | R-UNION-LITNUM | 4 |
| c_union#C07_strNumBool | `function C07_strNumBool(x: string \| number \| boolean): string { return String(x); }` | extract | E219 | R-STR-UNION | 4 |
| c_union#C39_commonField | `function C39_commonField(x: C39): string { return String(x.v); }` | extract | E219 | R-STR-UNION | 4 |
| c_union#C11 (type) | `type C11 = { readonly code: 1; readonly a: number } \| { readonly code: 2; readonly b: string };` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C11_numTag | `function C11_numTag(x: C11): number { return x.code === 1 ? x.a : x.b.length; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C13 (type) | `type C13 = { readonly t: "a"; readonly u: "x"; readonly p: number } \| { readonly t: "a"; readonly u: "y"; readonly q: string } …` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C13_twoTags | `function C13_twoTags(x: C13): number { if (x.t === "a" && x.u === "x") return x.p; return 0; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C14 (type) | `type C14 = { readonly type: "a" \| "b"; readonly n: number } \| { readonly type: "c"; readonly s: string };` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C14_sharedTag | `function C14_sharedTag(x: C14): number { return x.type === "c" ? x.s.length : x.n; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C16 (type) | `type C16 = { readonly a: number; readonly z?: string } \| { readonly a: string };` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C16_untaggedOverlap | `function C16_untaggedOverlap(x: C16): boolean { return typeof x.a === "number"; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C18 (type) | `type C18 = { readonly err: null; readonly v: number } \| { readonly err: string; readonly v: null };` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C18_nullTag | `function C18_nullTag(x: C18): number { return x.err === null ? x.v : 0; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C22_recOrArr | `function C22_recOrArr(x: { readonly a: number } \| readonly { readonly a: number }[]): number { return Array.isArray(x) ? 1 : 2; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C26_fnOrRec | `function C26_fnOrRec(x: { readonly a: number } \| (() => number)): number { return typeof x === "function" ? x() : x.a; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C28_mapOrArr | `function C28_mapOrArr(x: ReadonlyMap<string, number> \| readonly number[]): number { return Array.isArray(x) ? 1 : 0; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C31_arrArr | `function C31_arrArr(x: readonly string[] \| readonly number[]): number { return x.length; }` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C50_nestedTag | `function C50_nestedTag(x: { readonly m: { readonly k: "a" }; readonly n: number } \| { readonly m: { readonly k: "b" }; readonl …` | extract | E103 | R-UNION-TAG | 4 |
| c_union#C54_fnUnion | `function C54_fnUnion(f: ((a: number) => number) \| ((a: number) => string)): string { return String(f(1)); }` | extract | E103 | R-UNION-TAG | 4 |
| d_inter#D08_interUnion | `function D08_interUnion(x: D08): number { return x.k === "a" ? x.n : x.id.length; }` | extract | E103 | R-UNION-TAG | 4 |
| w_narrow#W06_tupLen | `function W06_tupLen(p: readonly [number] \| readonly [number, number]): number { return p.length === 2 ? p[1] : p[0]; }` | extract | E103 | R-UNION-TAG | 4 |
| d_inter#D04 (type) | `type D04 = number & { readonly [brand]: "Num" };` | extract | E108 | R-INTER | 4 |
| d_inter#D04_numBrand | `function D04_numBrand(x: D04): number { return x + 1; }` | extract | E108 | R-INTER | 4 |
| d_inter#D05 (type) | `type D05 = string & { readonly __brand: "Id" };` | extract | E108 | R-INTER | 4 |
| d_inter#D05_strBrandProp | `function D05_strBrandProp(x: D05): string { return x; }` | extract | E108 | R-INTER | 4 |
| d_inter#D06 (type) | `type D06 = number & { readonly __brand: "N" };` | extract | E108 | R-INTER | 4 |
| d_inter#D06_numBrandProp | `function D06_numBrandProp(x: D06): number { return x; }` | extract | E108 | R-INTER | 4 |
| d_inter#D08 (type) | `type D08 = { readonly id: string } & ({ readonly k: "a"; readonly n: number } \| { readonly k: "b" });` | extract | E108 | R-INTER | 4 |
| d_inter#D10_overlapNarrow | `function D10_overlapNarrow(x: { readonly a: string \| number } & { readonly a: string }): string { return x.a; }` | extract | E108 | R-INTER | 4 |
| d_inter#D13_bigBrand | `function D13_bigBrand(x: bigint & { readonly __b: 1 }): bigint { return x; }` | extract | E108 | R-INTER | 4 |
| d_inter#D19_nestedMerge | `function D19_nestedMerge(x: { readonly p: { readonly a: number } } & { readonly p: { readonly b: number } }): number { return x …` | extract | E108 | R-INTER | 4 |
| d_inter#D11_fnInter | `function D11_fnInter(x: ((n: number) => number) & { readonly tag: string }): number { return x(1); }` | extract | E230 | R-CALLSIG | 4 |
| d_inter#D14_overlapFns | `function D14_overlapFns(f: ((a: number) => number) & ((a: string) => string)): number { return f(1); }` | extract | E230 | R-CALLSIG | 4 |
| d_inter#D16_arrBrand | `function D16_arrBrand(x: readonly number[] & { readonly __ne: true }): number { return x.length; }` | extract | E230 | R-CALLSIG | 4 |
| f_tuple#F20_unionTuple | `function F20_unionTuple(p: readonly ["a", number] \| readonly ["b", string]): number { return p[0] === "a" ? p[1] : p[1].length; }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G04 (type) | `interface G04 { (n: number): number }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G04_callSig | `function G04_callSig(f: G04): number { return f(1); }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G05 (type) | `interface G05 { (n: number): number; readonly tag: string }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G05_callProp | `function G05_callProp(f: G05): number { return f(1); }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G06 (type) | `interface G06 { new (n: number): G01 }` | extract | E107 | R-CALLSIG | 4 |
| g_iface#G06_construct | `function G06_construct(C: G06): number { return new C(1).a; }` | extract | E107 | R-CALLSIG | 4 |
| g_iface#G15 (type) | `interface G15 { f(a: number): number; f(a: string): string }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G15_overMethod | `function G15_overMethod(x: G15): number { return x.f(1); }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G25 (type) | `interface G25 { (n: number): number; (s: string): string }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G25_overCall | `function G25_overCall(f: G25): number { return f(1); }` | extract | E230 | R-CALLSIG | 4 |
| g_iface#G26 (type) | `type G26 = abstract new () => G01;` | extract | E107 | R-CALLSIG | 4 |
| g_iface#G26_absCtor | `function G26_absCtor(c: G26): boolean { return c === c; }` | extract | E107 | R-CALLSIG | 4 |
| i_gen#I32_overGen | `function I32_overGen(x: number): number;` | extract | E230 | R-CALLSIG | 4 |
| v_decl#V15_overload | `function V15_overload(x: string): string;` | extract | E230 | R-CALLSIG | 4 |
| d_inter#D15_generic | `function D15_generic<T>(x: T & { readonly id: string }): string { return x.id; }` | extract | E122 | R-SEQ | 4 |
| f_tuple#F14_tupleRestParam | `function F14_tupleRestParam(...a: readonly [number, string]): number { return a[0]; }` | extract | E230 | R-SEQ | 4 |
| f_tuple#F14_call | `function F14_call(): number { return F14_tupleRestParam(1, "x"); }` | extract | E230 | R-SEQ | 4 |
| f_tuple#F15_variadic | `function F15_variadic<T extends readonly unknown[]>(x: readonly [number, ...T]): number { return x[0]; }` | extract | E122 | R-SEQ | 4 |
| i_gen#I27_restTuple | `function I27_restTuple<A extends readonly unknown[], R>(f: (...a: A) => R, ...a: A): R { return f(...a); }` | extract | E122 | R-SEQ | 4 |
| i_gen#I27_call | `function I27_call(): number { return I27_restTuple((x: number, y: number) => x + y, 1, 2); }` | extract | E230 | R-SEQ | 4 |
| x_gen#X26_thisParamT | `function X26_thisParamT(f: OmitThisParameter<(this: Date, a: number) => number>): number { return f(1); }` | extract | E230 | R-SEQ | 4 |
| d_inter#D15_call | `function D15_call(): string { return D15_generic({ id: "a", n: 1 }); }` | extract | E217 | R-CONS | follows its cause |
| f_tuple#F15_call | `function F15_call(): number { return F15_variadic([1, "a", true]); }` | extract | E217 | R-CONS | follows its cause |
| h_struct#H05_call | `function H05_call(): number { const w = { a: 1, b: "x" }; return H05_keysParam(w); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I05_call | `function I05_call(): number { return I05_keyof({ a: 1, b: "x" }, "a"); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I05_callDyn | `function I05_callDyn(k: "a" \| "b"): number { return I05_keyof({ a: 1, b: 2 }, k); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I07_call | `function I07_call(): string { return I07_hof((n: number) => String(n), 1); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I16_call | `function I16_call(): number { return I16_genToGen(1); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I17_call | `function I17_call(): number { return I17_polyFn(1, 2); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I19_call | `function I19_call(x: I19<number, string>): I19<string, string> { return I19_map(x, (n) => String(n)); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I20_call | `function I20_call(): number { return Object.keys(I20_group([1, 2], (n) => (n > 1 ? "a" : "b"))).length; }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I28_call | `function I28_call(): number { return I28_pipe(1, (x) => x + 1, (y) => y * 2); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I30_call | `function I30_call(): number { return I30_cap(1)+I30_cap("a" as string)+I30_cap(true as boolean)+I30_cap([1])+I30_cap(["a"])+I30 …` | extract | E217 | R-CONS | follows its cause |
| i_gen#I31_mutual | `function I31_mutual<T>(x: T, n: number): number { return n <= 0 ? 0 : I31_other(x, n - 1); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I31_call | `function I31_call(): number { return I31_mutual("a", 3); }` | extract | E217 | R-CONS | follows its cause |
| i_gen#I34_partialApp | `function I34_partialApp(xs: readonly { readonly id: string }[]): string[] { return I34_pluck(xs, "id"); }` | extract | E217 | R-CONS | follows its cause |
| o_dts#O15_jsCast | `function O15_jsCast(): string { return jsCast("a"); }` | extract | E217 | R-CONS | follows its cause |
| v_decl#V07_nsFn | `function V07_nsFn(): number { return V07(1); }` | extract | E217 | R-CONS | follows its cause |
| v_decl#V15_call | `function V15_call(): number { return V15_overload(1); }` | extract | E217 | R-CONS | follows its cause |
| v_decl#V16_declConst | `function V16_declConst(): number { return HOST; }` | extract | E217 | R-CONS | follows its cause |
| v_decl#V17_declFn | `function V17_declFn(): number { return hostF(1); }` | extract | E217 | R-CONS | follows its cause |
| x_gen#X04_call | `function X04_call(): number { return X04_dictGet({ a: 1 }, "a") ?? 0; }` | extract | E217 | R-CONS | follows its cause |
| x_gen#X05_call | `function X05_call(): number { return X05_update({ a: 1 }, { a: 2 }).a; }` | extract | E217 | R-CONS | follows its cause |
| x_gen#X07_call | `function X07_call(): number { return X07_size({ v: 1, kids: [] } as X07<number>); }` | extract | E217 | R-CONS | follows its cause |
| x_gen#X11_call | `function X11_call(): number { return X11_keyMap(["a"] as const).a; }` | extract | E217 | R-CONS | follows its cause |
| x_gen#X19_call | `function X19_call(): number { return X19_selfRec([1], 2); }` | extract | E217 | R-CONS | follows its cause |
| x_gen#X20_call | `function X20_call(): number { return X20_selfRecExpl<number>([1], 2); }` | extract | E217 | R-CONS | follows its cause |
| y_val#Y02_run | `function Y02_run(): number { return Y02_parseCatch("{"); }` | extract | E217 | R-CONS | follows its cause |
| y_val#Y12_optNull | `function Y12_optNull(): boolean { return Y12_opt<number \| null>(null); }` | extract | E217 | R-CONS | follows its cause |
| e_opt#E03_optNull | `function E03_optNull(o: { readonly a?: number \| null }): boolean { return o.a === null; }` | extract | E123 | R-NIL2 | 4 |
| e_opt#E16_optOfBoth | `function E16_optOfBoth(o: { readonly a?: number \| null \| undefined }): boolean { return o.a === null; }` | extract | E123 | R-NIL2 | 4 |
| x_gen#X21_nullOptField | `function X21_nullOptField(o: { readonly a?: string \| null }): string { return o.a ?? ""; }` | extract | E123 | R-NIL2 | 4 |
| y_val#Y12_opt | `function Y12_opt<T>(x: T \| undefined): boolean { return x === undefined; }` | extract | E123 | R-NIL2 | 4 |
| w#W11 | `function W11(xs: readonly { readonly on?: (() => void) \| null }[]): number { return xs.length; }` | extract | E123 | R-NIL2 | 4 |
| e_opt#E11_inOpt | `function E11_inOpt(o: { readonly a?: number }): boolean { return "a" in o; }` | extract | E201 | R-IN | 4 |
| w_narrow#W15_dictIn | `function W15_dictIn(d: Readonly<Record<string, number>>, k: string): boolean { return k in d; }` | extract | E201 | R-IN | 4 |
| e_opt#E12_optMethod | `function E12_optMethod(o: { readonly f?: () => number }): number { return o.f?.() ?? 0; }` | extract | E214 | R-METHOD-CALL | 2; interfaces 5 |
| g_iface#G10_method | `function G10_method(x: G10): number { return x.area(); }` | extract | E213 | R-METHOD-CALL | 2; interfaces 5 |
| g_iface#G11_fnProp | `function G11_fnProp(x: G11): number { return x.area(); }` | extract | E214 | R-METHOD-CALL | 2; interfaces 5 |
| g_iface#G10_build | `function G10_build(n: number): G10 { return { area() { return n; } }; }` | extract | E214 | R-METHOD-CALL | 2; interfaces 5 |
| g_iface#G13_getterLit | `function G13_getterLit(): number { const o = { get v() { return 1; } }; return o.v; }` | extract | E214 | R-METHOD-CALL | 2; interfaces 5 |
| i_gen#I26_variance | `function I26_variance(x: I26<number>): number { return x.get(); }` | extract | E214 | R-METHOD-CALL | 2; interfaces 5 |
| j_mapped#J21_getters | `function J21_getters(x: J21<{ readonly a: number }>): number { return x.a(); }` | extract | E214 | R-METHOD-CALL | 2; interfaces 5 |
| j_mapped#J39_dispatch | `function J39_dispatch(h: J39, c: C): number { return c.kind === "p" ? h.p(c) : h.q(c); }` | extract | E214 | R-METHOD-CALL | 2; interfaces 5 |
| v_decl#V06_companion | `function V06_companion(): number { return V06.make(1).a; }` | extract | E214 | R-METHOD-CALL | 2; interfaces 5 |
| v_decl#V12_priv | `function V12_priv(x: V12): number { return x.get2(); }` | extract | E213 | R-METHOD-CALL | 2; interfaces 5 |
| z_cls#ZC7 | `function ZC7(): number { const s: Sh = new C5(1); return s.area(); }` | extract | E213 | R-METHOD-CALL | 2; interfaces 5 |
| e_opt#E15_nullArr | `function E15_nullArr(xs: readonly (number \| null)[]): number { const x = xs[0]; return x === undefined ? 1 : x === null ? 2 :  …` | translate | E500 | R-T-NILARR | 4 |
| j_mapped#J42_nullableArr | `function J42_nullableArr(x: J41<readonly number[]>): number { return x[0] ?? 0; }` | translate | E500 | R-T-NILARR | 4 |
| w_narrow#W11_nullArr | `function W11_nullArr(xs: readonly (number \| null)[]): number { return xs[0] ?? 1; }` | translate | E500 | R-T-NILARR | 4 |
| e_opt#E22_spreadAnd | `function E22_spreadAnd(b: boolean): { readonly a?: number; readonly z: number } { return { z: 1, ...(b && { a: 1 }) }; }` | extract | E216 | R-SPREADAND | 2 |
| e_opt#E25_undefOnly | `function E25_undefOnly(x: null \| undefined): boolean { return x === null; }` | extract | E103 | R-NILONLY | 4 |
| f_tuple#F03_opt | `function F03_opt(p: readonly [number, string?]): number { return p[0]; }` | extract | E115 | R-TUPLE-SHAPE | 4 |
| f_tuple#F04_rest | `function F04_rest(p: readonly [number, ...string[]]): number { return p.length; }` | extract | E115 | R-TUPLE-SHAPE | 4 |
| f_tuple#F05_restMid | `function F05_restMid(p: readonly [number, ...string[], boolean]): number { return p.length; }` | extract | E115 | R-TUPLE-SHAPE | 4 |
| f_tuple#F09_empty | `function F09_empty(p: readonly []): number { return p.length; }` | extract | E115 | R-TUPLE-SHAPE | 4 |
| f_tuple#F21_nonEmpty | `function F21_nonEmpty(p: readonly [number, ...number[]]): number { return p[0]; }` | extract | E115 | R-TUPLE-SHAPE | 4 |
| f_tuple#F10_forOf | `function F10_forOf(p: readonly [number, number]): number { let n = 0; for (const x of p) n += x; return n; }` | translate | E500 | R-T-TUPLE | 4 |
| f_tuple#F11_toArr | `function F11_toArr(p: readonly [number, number]): readonly number[] { return p; }` | translate | E512 | R-T-TUPLE | 4 |
| f_tuple#F12_map | `function F12_map(p: readonly [number, number]): number[] { return p.map((x) => x + 1); }` | translate | E500 | R-T-TUPLE | 4 |
| f_tuple#F17_dyn | `function F17_dyn(p: readonly [number, number], i: number): number { return p[i] ?? 0; }` | translate | E500 | R-T-TUPLE | 4 |
| f_tuple#F23_asConstMember | `function F23_asConstMember(x: string): boolean { const t = ["a", "b"] as const; return (t as readonly string[]).includes(x); }` | translate | E512 | R-T-TUPLE | 4 |
| f_tuple#F25_concatTypes | `function F25_concatTypes(a: readonly [number], b: readonly [string]): readonly [number, string] { return [...a, ...b]; }` | translate | E500 | R-T-TUPLE | 4 |
| n_unsound#N25_castTuple | `function N25_castTuple(xs: readonly number[]): readonly [number, number] { return xs as readonly [number, number]; }` | translate | E512 | R-T-TUPLE | 4 |
| f_tuple#F13_spreadCall | `function F13_spreadCall(p: readonly [number, number]): number { return Math.max(...p); }` | extract | E214 | R-SPREADCALL | 2 |
| j_mapped#J14_spreadParams | `function J14_spreadParams(p: Parameters<typeof helper>): number { return helper(...p).r; }` | extract | E214 | R-SPREADCALL | 2 |
| f_tuple#F19_entries | `function F19_entries(o: Readonly<Record<string, number>>): number { let n = 0; for (const [k, v] of Object.entries(o)) n += v + …` | extract | E230 | R-FOROF | 2 |
| g_iface#G07 (type) | `interface G07 { readonly [k: string]: number }` | extract | E104 | R-IDX-SIG | 1 |
| g_iface#G07_index | `function G07_index(x: G07): number { return x["a"] ?? 0; }` | extract | E104 | R-IDX-SIG | 1 |
| g_iface#G12 (type) | `interface G12 { get v(): number }` | extract | E310 | R-GETTER | 5 |
| g_iface#G12_getter | `function G12_getter(x: G12): number { return x.v; }` | extract | E310 | R-GETTER | 5 |
| v_decl#V09 (type) | `interface V09 { readonly toString: () => string }` | extract | E310 | R-GETTER | 5 |
| v_decl#V09_toStr | `function V09_toStr(x: V09): number { return 1; }` | extract | E310 | R-GETTER | 5 |
| v_decl#V10 (type) | `interface V10 { readonly hasOwnProperty?: number }` | extract | E310 | R-GETTER | 5 |
| v_decl#V10_opt | `function V10_opt(x: V10): number { return 1; }` | extract | E310 | R-GETTER | 5 |
| g_iface#G14_mutWrite | `function G14_mutWrite(x: G14): void { x.n = 2; }` | extract | E314 | R-MUT | 2; shared 5 |
| n_unsound#N10_arrCovWrite | `function N10_arrCovWrite(ds: Dog[]): void { const as: Animal[] = ds; as.push({ name: "x" }); }` | extract | E313 | R-MUT | 2; shared 5 |
| n_unsound#N20_mutViaReadonly | `function N20_mutViaReadonly(xs: number[]): number { const r: readonly number[] = xs; xs.push(1); return r.length; }` | extract | E313 | R-MUT | 2; shared 5 |
| y_val#Y09_aliasCb | `function Y09_aliasCb(): number { const o: { v: number \| null } = { v: 1 }; const f = (): void => { o.v = null; }; if (o.v !==  …` | extract | E302 | R-MUT | 2; shared 5 |
| g_iface#G16 (type) | `interface G16 { self(): this; readonly n: number }` | extract | E109 | R-RECFN | 5 |
| g_iface#G16_thisType | `function G16_thisType(x: G16): number { return x.self().n; }` | extract | E109 | R-RECFN | 5 |
| k_rec#K04 (type) | `interface K04 { readonly m: ReadonlyMap<string, K04> }` | extract | E109 | R-RECFN | 5 |
| k_rec#K04_mapRec | `function K04_mapRec(x: K04): number { return x.m.size; }` | extract | E109 | R-RECFN | 5 |
| k_rec#K05 (type) | `interface K05 { readonly d: Readonly<Record<string, K05>> }` | extract | E109 | R-RECFN | 5 |
| k_rec#K05_dictRec | `function K05_dictRec(x: K05): number { return Object.keys(x.d).length; }` | extract | E109 | R-RECFN | 5 |
| k_rec#K06 (type) | `interface K06 { readonly f: () => K06; readonly n: number }` | extract | E109 | R-RECFN | 5 |
| k_rec#K06_fnRec | `function K06_fnRec(x: K06): number { return x.f().n; }` | extract | E109 | R-RECFN | 5 |
| g_iface#G17_genMethod | `function G17_genMethod(x: G17<number>): number { return x.map((n) => n + 1).v; }` | extract | E111 | R-GEN-LOCAL | 4 |
| i_gen#I11_rank2 | `function I11_rank2(f: <T>(x: T) => T): number { return f(1); }` | extract | E111 | R-GEN-LOCAL | 4 |
| x_gen#X06_localGen | `function X06_localGen(): number { const id = <T,>(x: T): T => x; return id(1); }` | extract | E111 | R-GEN-LOCAL | 4 |
| h_struct#H11_restDrop | `function H11_restDrop(w: Wide): { readonly b: string } { const { a, ...r } = w; return r; }` | extract | E230 | R-REST | 4 |
| h_struct#H12_restWidth | `function H12_restWidth(n: Narrow): number { const { a, ...r } = n; return Object.keys(r).length; }` | extract | E230 | R-REST | 4 |
| i_gen#I02_uncalled | `function I02_uncalled<T>(x: T): T { return x; }` | extract | E122 | R-GEN-UNCALLED | 4 |
| i_gen#I03_uncalledArr | `function I03_uncalledArr<T>(xs: readonly T[]): number { return xs.length; }` | extract | E122 | R-GEN-UNCALLED | 4 |
| x_gen#X09_fbound | `function X09_fbound<T extends { readonly lt: (o: T) => boolean }>(a: T, b: T): T { const f = a.lt; return f(b) ? a : b; }` | extract | E122 | R-GEN-UNCALLED | 4 |
| i_gen#I05_keyof | `function I05_keyof<T, K extends keyof T>(o: T, k: K): T[K] { return o[k]; }` | extract | E214 | R-KEY | 4 |
| i_gen#I34_pluck | `function I34_pluck<T, K extends keyof T>(xs: readonly T[], k: K): T[K][] { return xs.map((x) => x[k]); }` | extract | E214 | R-KEY | 4 |
| j_mapped#J28_keyofRead | `function J28_keyofRead(u: { readonly a: number; readonly b: number }, k: "a" \| "b"): number { return u[k]; }` | extract | E214 | R-KEY | 4 |
| j_mapped#J29_keyofHet | `function J29_keyofHet(u: U, k: keyof U): string { return String(u[k]); }` | extract | E214 | R-KEY | 4 |
| j_mapped#J47_recordOfUnionGen | `function J47_recordOfUnionGen(x: Readonly<Record<"p" \| "q", { readonly on: boolean }>>, k: "p" \| "q"): boolean { return x[k]. …` | extract | E214 | R-KEY | 4 |
| l_enum#L11_keyed | `function L11_keyed(m: Readonly<Record<L01, number>>, k: L01): number { return m[k]; }` | extract | E214 | R-KEY | 4 |
| n_unsound#N28_keysCast | `function N28_keysCast(o: { readonly a: number; readonly b: number }): number { let n = 0; for (const k of Object.keys(o) as ("a …` | extract | E214 | R-KEY | 4 |
| n_unsound#N29_numKey | `function N29_numKey(o: Readonly<Record<string, number>>, k: number): number { return o[k] ?? 0; }` | extract | E214 | R-KEY | 4 |
| w_narrow#W17_exhaustReturn | `function W17_exhaustReturn(k: "a" \| "b"): number { return { a: 1, b: 2 }[k]; }` | extract | E214 | R-KEY | 4 |
| i_gen#I07_hof | `function I07_hof<A, B>(f: (a: A) => B, a: A): B { return f(a); }` | extract | E122 | R-GEN-CB | 4 |
| i_gen#I08_curry | `function I08_curry<A, B, C>(f: (a: A, b: B) => C): (a: A) => (b: B) => C { return (a) => (b) => f(a, b); }` | extract | E122 | R-GEN-CB | 4 |
| i_gen#I08_call | `function I08_call(): number { return I08_curry((a: number, b: number) => a + b)(1)(2); }` | extract | E213 | R-GEN-CB | 4 |
| i_gen#I19_map | `function I19_map<T, U, E>(x: I19<T, E>, f: (t: T) => U): I19<U, E> { return x.ok ? { ok: true, v: f(x.v) } : x; }` | extract | E122 | R-GEN-CB | 4 |
| i_gen#I20_group | `function I20_group<T, K extends string>(xs: readonly T[], f: (t: T) => K): Partial<Record<K, T[]>> { const o: Partial<Record<K, …` | extract | E122 | R-GEN-CB | 4 |
| i_gen#I28_pipe | `function I28_pipe<A, B, C>(a: A, f: (a: A) => B, g: (b: B) => C): C { return g(f(a)); }` | extract | E122 | R-GEN-CB | 4 |
| x_gen#X04_dictGet | `function X04_dictGet<V>(o: Readonly<Record<string, V>>, k: string): V \| undefined { return o[k]; }` | extract | E122 | R-GEN-CB | 4 |
| i_gen#I09_pass | `function I09_pass(xs: readonly number[]): number[] { return xs.map(I01_id); }` | extract | E213 | R-GEN-VALUE | 4 |
| i_gen#I10_genVal | `function I10_genVal(): number { const f = I01_id; return f(1); }` | extract | E213 | R-GEN-VALUE | 4 |
| i_gen#I12_instExpr | `function I12_instExpr(): number { const f = I01_id<number>; return f(1); }` | extract | E214 | R-GEN-VALUE | 4 |
| x_gen#X17_fn | `function X17_fn(): number { return X17_id((n: number) => n + 1)(1); }` | extract | E213 | R-GEN-VALUE | 4 |
| x_gen#X18_arrOfGen | `function X18_arrOfGen(): number { const fs: readonly (<T>(x: T) => T)[] = [X17_id]; return fs.length; }` | extract | E213 | R-GEN-VALUE | 4 |
| i_gen#I15_polyRec | `function I15_polyRec(x: I15<number>): number { return x.v; }` | extract | E118 | R-REC-GEN | 4 |
| i2_otherModule#I41_crossRec | `function I41_crossRec(x: I14<string>): string { return x.v; }` | extract | E118 | R-REC-GEN | 4 |
| i2_otherModule#I42_crossRecBuild | `function I42_crossRecBuild(): I14<number> { return { v: 1 }; }` | extract | E118 | R-REC-GEN | 4 |
| z_use#Z24 | `function Z24(t: Tree<number>): number { return size(t); }` | extract | E118 | R-REC-GEN | 4 |
| i_gen#I16_genToGen | `function I16_genToGen<T>(x: T): T { return I01_id(x); }` | extract | E122 | R-GEN-GEN | 4 |
| i_gen#I31_other | `function I31_other<T>(x: T, n: number): number { return n <= 0 ? 1 : I31_mutual(x, n - 1); }` | extract | E122 | R-GEN-GEN | 4 |
| i_gen#I17_polyFn | `function I17_polyFn<T>(x: T, n: number): number { return n <= 0 ? 0 : I17_polyFn([x], n - 1); }` | extract | E122 | R-GEN-SELF | 4 |
| x_gen#X07_size | `function X07_size<T>(t: X07<T>): number { return 1 + t.kids.reduce((a, k) => a + X07_size(k), 0); }` | extract | E122 | R-GEN-SELF | 4 |
| x_gen#X19_selfRec | `function X19_selfRec<T>(xs: readonly T[], n: number): number { return n <= 0 ? xs.length : X19_selfRec(xs, n - 1); }` | extract | E122 | R-GEN-SELF | 4 |
| x_gen#X20_selfRecExpl | `function X20_selfRecExpl<T>(xs: readonly T[], n: number): number { return n <= 0 ? xs.length : X20_selfRecExpl<T>(xs, n - 1); }` | extract | E122 | R-GEN-SELF | 4 |
| i_gen#I18Box (type) | `class I18Box<T> { constructor(readonly v: T) {} get2(): T { return this.v; } }` | extract | E122 | R-GEN-CLASS | 5 |
| i_gen#I18_genClass | `function I18_genClass(): number { return new I18Box(1).get2(); }` | extract | E213 | R-GEN-CLASS | 5 |
| x_gen#X08 (type) | `class X08<T> { private readonly xs: readonly T[]; constructor(xs: readonly T[]) { this.xs = xs; } size(): number { return this. …` | extract | E122 | R-GEN-CLASS | 5 |
| x_gen#X08_call | `function X08_call(): number { return new X08([1]).size(); }` | extract | E213 | R-GEN-CLASS | 5 |
| z_cls#ZC1 | `function ZC1(n: number): number { return new C1(n).dbl(); }` | extract | E213 | R-GEN-CLASS | 5 |
| i_gen#I30_cap | `function I30_cap<T>(x: T): number { return 1; }` | extract | E122 | R-GEN-CAP | 4 |
| j_mapped#J18_uppercaseStr | `function J18_uppercaseStr(x: Uppercase<string>): string { return x; }` | extract | E110 | R-OTHER | - |
| j_mapped#J44_thisParam | `function J44_thisParam(this: { readonly n: number }): number { return this.n; }` | extract | E211 | R-OTHER | - |
| w#W19 | `function W19(k: "a" \| "b"): number { return TBL2[k](1); }` | extract | E213 | R-OTHER | - |
| k_rec#K10 (type) | `type K10 = readonly [number, K10 \| null];` | extract | E118 | R-DEPTH | 4 |
| k_rec#K10_tupleRec | `function K10_tupleRec(x: K10): number { return x[1] === null ? x[0] : x[0] + K10_tupleRec(x[1]); }` | extract | E118 | R-DEPTH | 4 |
| k_rec#K11_genRec | `function K11_genRec(x: K11<number>): number { return x.t === "nil" ? 0 : x.h + K11_genRec(x.tl); }` | extract | E118 | R-DEPTH | 4 |
| l_enum#L01_str | `function L01_str(x: L01): boolean { return x === L01.A; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L01_values | `function L01_values(): number { return Object.values(L01).length; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L03_constEnum | `function L03_constEnum(x: L03): boolean { return x === L03.A; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L04_lit | `function L04_lit(): number { return L04.B; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L06_ambient | `function L06_ambient(x: L06): boolean { return x === L06.A; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L12_tag | `function L12_tag(x: { readonly k: L01.A; readonly n: number } \| { readonly k: L01.B }): number { return x.k === L01.A ? x.n :  …` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L13_numConst | `function L13_numConst(): number { return L02.B; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L16_enumOrUndef | `function L16_enumOrUndef(x: L01 \| undefined): string { return x ?? L01.B; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L17_nsEnum | `function L17_nsEnum(x: L17NS.E): boolean { return x === L17NS.E.A; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L18_tpl | `function L18_tpl(x: L18): boolean { return x === L18.B; }` | extract | E213 | R-ENUM-VAL | 2 |
| l_enum#L02 (type) | `enum L02 { A, B }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L02_num | `function L02_num(x: L02): boolean { return x === L02.A; }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L04 (type) | `const enum L04 { A = 1, B = 2 }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L04_constNum | `function L04_constNum(x: L04): number { return x; }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L05 (type) | `enum L05 { A = 0, B = "b" }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L05_mixed | `function L05_mixed(x: L05): boolean { return x === L05.B; }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L07_reverse | `function L07_reverse(x: L02): string { return L02[x]; }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L08 (type) | `enum L08 { R = 1, W = 2, RW = R \| W }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L08_flags | `function L08_flags(x: L08): boolean { return (x & L08.W) !== 0; }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L09 (type) | `enum L09 { A = "x".length, B = 2 }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L09_computed | `function L09_computed(x: L09): boolean { return x === L09.B; }` | extract | E114 | R-ENUM-NUM | 4 |
| l_enum#L10_switch | `function L10_switch(x: L01): number { switch (x) { case L01.A: return 1; case L01.B: return 2; } }` | extract | E235 | R-SWITCH | 2 |
| m_narrow#M08_switchTrue | `function M08_switchTrue(x: number): string { switch (true) { case x < 0: return "neg"; case x === 0: return "zero"; default: re …` | extract | E235 | R-SWITCH | 2 |
| l_enum#L17NS | `namespace L17NS { export enum E { A = "a" } }` | extract | E242 | R-NS | 5 |
| p_js.js#top-level@3 | `@typedef {{ kind: "a", n: number } \| { kind: "b" }} T` | extract | E242 | R-NS | 5 |
| v_decl#V07 | `function V07(n: number): number { return n; } export namespace V07 { export const k = 1; }` | extract | E242 | R-NS | 5 |
| m_narrow#M05_looseNull | `function M05_looseNull(x: number \| null \| undefined): number { if (x == null) return 0; return x; }` | extract | E200 | R-LOOSE | 2 |
| m_narrow#M06_looseNeUndef | `function M06_looseNeUndef(x: number \| undefined): number { return x != undefined ? x : 0; }` | extract | E200 | R-LOOSE | 2 |
| p_js.js#JsPoint.constructor | `class JsPoint {   /** @param {number} x */   constructor(x) { /** @readonly */ this.x = x; } }` | extract | E121 | R-JS | permanent |
| u_any#U03_promiseAny | `function U03_promiseAny(): Promise<any> { return Promise.resolve(1); }` | extract | E407 | R-ASYNC | 7 |
| v_decl#V03_localType | `function V03_localType(n: number): number { type L = { readonly a: number }; const o: L = { a: n }; return o.a; }` | extract | E230 | R-LOCALTYPE | 1 |
| v_decl#V04_localIface | `function V04_localIface(n: number): number { interface L { readonly a: number } const o: L = { a: n }; return o.a; }` | extract | E230 | R-LOCALTYPE | 1 |
| v_decl#V18_opaqueRec | `function V18_opaqueRec(x: { readonly rec: number; readonly casesOn: number; readonly mk: number }): number { return x.rec + x.c …` | Lean rejects the module (crash) | - | R-LEANNAME | done (T-P6-254) |
| x_gen#X05_update | `function X05_update<T extends object>(o: T, p: Partial<T>): T { return { ...o, ...p }; }` | extract | E106 | R-GEN-MAPPED | 4 |
| x_gen#X11_keyMap | `function X11_keyMap<K extends string>(ks: readonly K[]): Record<K, number> { const o = {} as Record<K, number>; for (const k of …` | extract | E214 | R-GEN-MAPPED | 4 |
| x_gen#X28_readShared | `function X28_readShared(x: { readonly t: "x"; readonly a: number } \| { readonly t: "y"; readonly a: number }): number { return …` | translate | E500 | R-T-SHARED | 2 |
| w#W10 | `function W10({ loc }: M1): number { return loc; }` | translate | E500 | R-T-SHARED | 2 |
| y_val#Y01_undefKey | `function Y01_undefKey(): number { const w = { a: 0, b: undefined }; return Y01(w); }` | WRONG VALUE | - | R-UNDEFKEY | 0 |
| y_val#Y01_viaParam | `function Y01_viaParam(w: { readonly a: number; readonly b: undefined }): number { return Y01(w); }` | WRONG VALUE | - | R-UNDEFKEY | 0 |
| w#W1 | `function W1(): boolean { const w = { a: 0, b: null }; const u: U = w; return "b" in u; }` | wrong term emitted (not run) | - | R-UNDEFKEY | 0 |
| w#W2 | `function W2(): boolean { const w = [{ a: 0, b: undefined }]; const u: readonly U[] = w; const x = u[0]; return x !== undefined  …` | wrong term emitted (not run) | - | R-UNDEFKEY | 0 |
| w#W3 | `function W3(): boolean { const w = { a: 0, b: undefined }; const u: U = w; return "b" in u; }` | WRONG VALUE | - | R-UNDEFKEY | 0 |
| w#W4 | `function W4(k: boolean): boolean { const w: { readonly a: number; readonly b: string \| undefined } = { a: 0, b: k ? "s" : unde …` | wrong term emitted (not run) | - | R-UNDEFKEY | 0 |
| w#W5 | `function W5(): string { const w = { a: 0, b: undefined }; const u: string \| U = w as string \| U; return typeof u === "string" …` | wrong term emitted (not run) | - | R-UNDEFKEY | 0 |
| y_val#Y02_parseCatch | `function Y02_parseCatch(s: string): number { try { return (JSON.parse(s) as { readonly a: number }).a; } catch (e) { return typ …` | extract | E101 | R-CATCH | 2 |
| y_val#Y02_errObj | `function Y02_errObj(): number { try { return JSON.parse("{") as number; } catch (e) { return typeof e === "object" ? 2 : 1; } }` | extract | E101 | R-CATCH | 2 |
| y_val#Y03_parseExcess | `function Y03_parseExcess(): number { const o = JSON.parse('{"a":1,"b":2}') as { readonly a: number }; return Object.keys(o).len …` | extract | E240 | R-CATCH | 2 |
| w#U (type) | `type U = { readonly a: number } \| { readonly b: string };` | translated, Lean not run | - | - | - |
| w#W6 | `function W6(n: number): string { const c = new K(n); return String(c.v); }` | translated, Lean not run | - | - | - |
| w#K (type) | `class K { readonly v: number; constructor(v: number) { this.v = v; } }` | translated, Lean not run | - | - | - |
| w#K.constructor | `class K { readonly v: number; constructor(v: number) { this.v = v; } }` | translated, Lean not run | - | - | - |
| w#W7 | `function W7(n: number): number { const c = new K(n); return c.v; }` | translated, Lean not run | - | - | - |
| w#M1 (type) | `type M1 = { readonly type: "x"; readonly loc: number; readonly a: number } \| { readonly type: "y"; readonly loc: number };` | translated, Lean not run | - | - | - |
| w#W8 | `function W8(x: M1): number { return x.type === "x" ? x.loc : x.loc; }` | translated, Lean not run | - | - | - |
| w#W9 | `function W9(x: M1): string { return x.type; }` | translated, Lean not run | - | - | - |
| w#W12 | `function W12(o: { readonly id: string; readonly parent: { readonly id: string } \| null; readonly at: Date \| null }): boolean  …` | translated, Lean not run | - | - | - |
| w#W13 | `function W13(o: { readonly cb: (x: number) => number }): number { return [1].map(o.cb).length; }` | translated, Lean not run | - | - | - |
| w#W14 | `function W14(x: { readonly k: "a" \| "b" } ): string { return x.k; }` | translated, Lean not run | - | - | - |
| w#W15 | `function W15(p: readonly [string, number] \| null): number { return p === null ? 0 : p[1]; }` | translated, Lean not run | - | - | - |
| w#W16 | `function W16(x: Readonly<Record<"a" \| "b", number>>, k: "a" \| "b"): number { return k === "a" ? x.a : x.b; }` | translated, Lean not run | - | - | - |
| w#TBL | `const TBL = { a: 1, b: 2 } as const;` | translated, Lean not run | - | - | - |
| w#W17 | `function W17(k: "a" \| "b"): number { return TBL[k]; }` | translated, Lean not run | - | - | - |
| w#W18 | `function W18(k: keyof typeof TBL): number { return TBL[k]; }` | translated, Lean not run | - | - | - |
| w#TBL2 | `const TBL2: Readonly<Record<"a" \| "b", (n: number) => number>> = { a: (n) => n, b: (n) => n + 1 };` | translated, Lean not run | - | - | - |
| w#W20 | `function W20(k: "a" \| "b"): number { const f = TBL2[k]; return f(1); }` | translated, Lean not run | - | - | - |
| w#W21 | `function W21(x: number \| bigint): string { return typeof x === "number" ? "n" : "b"; }` | translated, Lean not run | - | - | - |

## Appendix F. Library, hosts and npm packages

**Crashes and invalid Lean**

| ID | Form | Result | Code | Message | Root cause | Kind | Open task | Frequency |
|---|---|---|---|---|---|---|---|---|
| B1 | `Reflect.getPrototypeOf(o) === null` | crash: accepted, then Lean rejects it, and **the build of the whole project fails** | none (build) | `don't know how to synthesize implicit argument α` | the external's result type has a type parameter that no argument fixes; same mechanism as T-P6-241 (`packages/translate/src/externals.ts`) | bug | T-P6-241 covers `Object.values` / `entries`, not this name | low |
| B2 | `(s.match(/a/g) ?? []).length` | refused, checker panic | E241 | `the checker panicked on typeAt` | the TypeScript 7 checker query fails on this node; the tool contains it | bug (upstream or adapter) | none found | medium: usual way to count matches |
| B3 | `"abc"[3] ?? "U"` | refused at translate, internal code | E500 | `refused by the translator` | text with a literal type is read as an array | bug | T-P6-228 | low |
| B4 | `[...s]`, `[...m]` for a string or a Map | refused at translate | E512 | none for a string | the iterable spread has rows for arrays and `Set` only | not built yet | T-P6-231 (text). Map: none | high (text 0 in corpus; `[...map]` common) |

**Rules that block many functions at once**

| ID | Form | Result | Code | Message | Root cause | Kind | Open task | Frequency |
|---|---|---|---|---|---|---|---|---|
| R1 | a function that has `throw new Error(m)` **and** any external call: `s.toUpperCase()`, `padStart`, `Math.sqrt`, `xs.findIndex(...)` | refused | E240 | `throws 2 distinct types (… an unknown value (an opaque external call may throw anything))` | `packages/front/src/throws.ts:113,128`: every `extCall` adds "unknown thrown value", although ECMA-262 fixes what these members throw | not built yet (over-refusal) | none found | **high**: 50 `new Error` / `TypeError` in 20 corpus files |
| R2 | the same with `out.push(x)` or `m.set(k, v)` on a fresh local, which the translator models | refused | E240 | same | the builder calls are still `extCall` in TSIR when `throws.ts` runs, so a modelled update counts as an unknown throw | **bug** | none found | **high**: validate, collect, throw |
| R3 | the same with a call of another function that has an external | refused | E240 | same | the thrown types go through the call graph | not built yet | none found | high |
| R4 | `try { ext(x) } catch { … }` | refused | E239 | `catch over an unknown-thrown union` | same source as R1 | not built yet | none found | high |
| R5 | `try { JSON.parse(s) } catch { throw new Error("bad") }` | refused | E240 | `the built-in's own SyntaxError; an error built by new Error` | one thrown type per function; the engine's `SyntaxError` is its own type | design decision (v0) | none found | high |
| R6 | one `console.log(x)` anywhere | refused, the whole function | E214 | `` `es/Console#log` is an external the model knows nothing about `` | T-P6-89 reads every unlisted member as varying. `console.log` returns `undefined`, so its result is fixed | not built yet | none found | **high** (19 in 9 corpus files, much more in applications) |
| R7 | a call of a package function, even in one branch | refused | E214 | `acme/acme#pure is an external the model knows nothing about` | T-P6-89; `registry/index.ts:38`, no entry | soundness limit without a contract; the contract way is not built | none found | **high** |
| R8 | a function passed by name: `xs.filter(Boolean)`, `xs.map(String)`, `xs.map(Number)`, `xs.map(pkgFn)` | refused | E213 | `identifier Boolean names an ambient declaration` | a global function has no value form; only its call is mapped | not built yet | none found | high |
| R9 | `for (const [k, v] of m)`, of `Object.entries(o)`, of `xs.entries()` | refused | E230 | `destructuring for…of bindings` | statement lowering; T-P6-19 did `const` / `let` only | not built yet | none found | **high** (44 in 26 corpus files) |
| R10 | spread argument: `Math.max(...xs)`, `o.push(...xs)` | refused | E214 | `SyntaxKind 231` | no spread in a call | not built yet | T-P6-249 (port operation only) | high |

**Objects**

| ID | Form | Result | Code | Root cause (short) | Kind | Open task | Frequency |
|---|---|---|---|---|---|---|---|
| A2 | the same with the third argument (the array), `thisArg`, or `reduce` without a seed | accepted as external |  | no form for the shape | not built yet | T-P6-261 (no parameter) | low to medium |
| A3 | `findIndex` `findLast` `findLastIndex` `flatMap` `forEach` (pure) `reduceRight` `join` `reverse` `toReversed` `toSpliced` `with` `fill` `lastIndexOf` `flat(n)` `Array.from` `Array.of` | external |  | no form | not built yet | none found | **high** for `join` (19), `flatMap`, `findIndex`, `Array.from` |
| A4 | `includes` / `indexOf` on `string[]`, or with a start index | external |  | the form accepts numbers only | not built yet | T-P6-271 is about string methods, not this | **high**: string lists are the usual case |
| A5 | `forEach` with `t += x`, or with `out.push(x)` | refused | E302, E313 | a closure writes a captured local | design decision (ADR-EL-012); a loop rewrite would be possible (*inference*) | none found | **high** (`forEach` 19 in 9 files) |
| A6 | `const o = [...xs]; o.sort(cmp)` as a statement | refused | E313 | `sort` is not in the owned-local builder list, though `[...xs].sort(cmp)` works | not built yet | none found | high |
| A7 | `o.push(x)` with its result used; `splice` with its result used, or with non-literal arguments; `xs.length = n` | refused | E313, E314 | builder calls are statements only | not built yet | none found | low to medium |
| A8 | `entries()` `keys()` `values()` of arrays, Map, Set; `[...it]`; `Array.from(m.entries())` | refused | E102, E230 | an iterator object has a symbol-keyed member; no iterator type | not built yet | none found | high |
| A9 | `new Array(n)`, `Array(n)`, `Array.from({ length: n }, f)` | refused | E205, E213, E101 | no row; holes are not modelled | not built yet | none found | high for `Array.from({length})` |
| S2 | `slice` `substring` `indexOf` `startsWith` `endsWith` `charAt` `charCodeAt` `codePointAt` `toUpperCase` `toLowerCase` `padStart` `padEnd` `repeat` `concat`, `replace` with a **string** pattern | external |  | no form. All are simple functions of UTF-16 units, except the case mapping | not built yet | none found | **high**: this is the largest useful gap in the library |
| S3 | `localeCompare` `normalize` `toLocale*Case` | external |  | need Unicode or locale tables | soundness limit, or large tables | none found | medium |
| S4 | `String(x)` with `x: string \| undefined`, `null`, bigint | refused | E214 | the form reads one primitive | not built yet | none found | medium |
| N2 | `Number.parseInt`, `Number.parseFloat`, `Number.isSafeInteger` | external |  | the global spellings are modelled, and `Number.parseInt === parseInt` by the standard; the rows were not joined | **bug-like omission** | none found | high |
| N3 | `toFixed` `toString(radix)` `toPrecision` `toExponential` `toLocaleString` | external, and wrong claims (W1) |  | `frac` has no value | soundness limit (ADR-EL-008) | none found | high for `toFixed` |
| N4 | `Number.MAX_VALUE`, `MIN_VALUE`, `Math.SQRT2`, `LN2`, `LN10`, `LOG2E`, `LOG10E`, `SQRT1_2` | refused | E213 | missing in `es/constants.ts`; the message says "ambient declaration", which is wrong for these | not built yet | none found | low |
| M1 | `abs` `ceil` `floor` `max` `min` `pow` `round` `sign` `trunc` | works in Lean, but `floor(7 / 2)` stops the model | `nonIntegral` | ADR-EL-008 erases the fraction | soundness limit | none found | **high** |
| M2 | `sqrt` `log*` `sin` … (26 members) | external |  | no real numbers | soundness limit | none found | medium |
| M3 | `Math.random()` | refused | E214 | T-P6-89: right | soundness limit | done | medium |
| O2 | `Object.keys(r)`, `Object.values(r)`, `Object.hasOwn(r, k)` with the same `r` | refused | E305 | "not exact", though `entries` of the same value is accepted and has the same requirement | **inconsistent, bug-like** | T-P6-241 (values/entries result type) only | **high** |
| O3 | `Object.keys(p)` of a record parameter | refused | E305 | R-Exact: the runtime object may have more keys | design decision (ADR-EL-012, H-12) | none | medium |
| O4 | `Object.assign({}, a, b)` | refused | E214 | `{}` has no record type | not built yet | none found | medium |
| O5 | `Object.freeze(x)` of a parameter, `seal`, `preventExtensions` | refused | E313 | the frozen state is not in the model | design decision | none | low |
| O6 | `create` `defineProperty` `setPrototypeOf` `getPrototypeOf` descriptors | refused | E100, E310 | reflection on a value with fields only | design decision | none | low |
| O7 | `Object.is`, `Object.groupBy` | refused | E207, E305 | -0 is not visible; the result has a null prototype | soundness limit / not built yet | none found | low |
| C2 | `Map.has(k)` | external |  | no form, though `Set.has` and `Map.get` have one | **omission** | none found | **high** |
| C3 | `union` `intersection` `difference` `symmetricDifference` | refused | E305 | the `ReadonlySetLike` parameter; three others (`isSubsetOf` …) are external | not built yet | none found | low (new) |
| C4 | object keys in `Map` / `Set` | refused | E113, E304 | no object identity | design decision (ADR-EL-012) | none | medium |
| C5 | `m.set(k, v)` on a parameter | refused | E313 | a write that the caller sees | design decision | none | medium |
| D1 | all getters, setters on a fresh local, `UTC`, `parse`, `now`, `new Date()`, `new Date(ms)`, `new Date(s)`, `d1 < d2` | works in Lean (`now` as one fresh input) |  |  |  |  | high |
| D2 | `toISOString` and every other text output (11 members), `` `${d}` `` | refused | E214, E219 | no row marks them as fixed. `toISOString` needs only the time value | not built yet | none found | **high** (`toISOString` 134 in 31 files) |
| D3 | `new Date(y, m, d)` | refused | E214 | no form; needs the inverse of the local offset | not built yet | none found | **high** in date code (`new Date(` 186 in 62 files, all shapes) |
| X2 | `new RegExp(p)`, a `RegExp` parameter, every property (`source`, `flags`, `lastIndex`) | refused | E205, E313, E214 | a regular expression is a literal in the model, not a value | not built yet | none found | medium |
| X3 | named groups, look-behind, `\p{…}`, flag `y`, `i` with `u`, `[\d-x]`, literal `{` | refused | E247 | the modelled engine | not built yet | none found | medium (named groups) |
| J2 | `stringify` with indent, a key list, a typed local, an optional field | external (wrong claims W1) |  | the key order is not known | soundness gap | none found | high |
| J3 | `stringify(param)`, of a list, of a `Record`, of a Map | refused | E305 | R-Exact | design decision | T-P5-10 done | high |
| J4 | reviver, replacer function | refused | E100, E214 | `any` in the lib types | design decision (ADR-EL-006 (d)) | none | low |
| J5 | `toJSON`: a class with `toJSON`; a `Date` in the value | refused | E107, E214 | calls a user method implicitly | not built yet | none found | medium |
| P1 | `await f(x)`, `await Promise.all([f(a), g(b)])`, loops, `try` | works in Lean (sequential model) |  |  |  |  | high |
| P2 | `Promise.all(xs.map(f))` | refused | E406 | elements must be written calls | not built yet | none found | **high** |
| P3 | `then` `catch` `finally` `race` `any` `allSettled` `resolve` `reject` `new Promise` `withResolvers` `try` | refused | E407, E103, E100 | no scheduler in the model (EL-COMP-011 §11) | design decision; `Promise.resolve(v)` could be sequential (*inference*) | none found | high |
| P4 | `const p = f(); … await p` | refused | E406 | same | design decision | none found | medium |
| E2 | `catch (e) { e instanceof Error … e.message }` | refused | E213, E101 | an error value is written, never read (T-P6-17) | not built yet | none found | **high** (`instanceof` 52 in 11 files) |
| E3 | `class MyError extends Error` | refused | E121, E205 | no inheritance from a library class | not built yet | none found | high |
| E4 | `new Error(m, { cause })`, `AggregateError` | refused | E205 | the options may have a getter | design decision | none | low |
| E5 | a function that returns `never` | refused | E116 | `` `never` is unresolvable in v0 `` | not built yet | none found | medium: usual `fail(msg)` helper |
| Y1 | all of `Symbol` | refused | E102, E213, E303 | no symbol values | not built yet | none found | low to medium |
| I1 | `BigInt(n)`; methods external | refused / external | E213 | no conversion form | not built yet | none found | low |
| T1 | the 12 typed arrays, `DataView`, `ArrayBuffer`, `SharedArrayBuffer`, `Atomics` | refused | E104, E118, E205 | shared bytes seen through several views | not built yet; needs a heap (*inference*) | none found | medium in binary, crypto and media code, else low |
| T2 | generators, `Iterator` helpers, `Iterable<T>` parameters | refused | E102, E115, E251, E313 | no lazy values | not built yet | none found | medium |
| T3 | `Intl.*` | refused | E205, E214, E230, E118 | locale data of the host | soundness limit; an assumed external would be possible | none found | medium (38 in 11 files) |
| T4 | `WeakMap` `WeakSet` `WeakRef` `FinalizationRegistry` | refused | E118, E205, E102 | object identity, garbage collection | design decision | none | low |
| T5 | `Proxy`, `Reflect.*` | refused | E310, E313, E305 | realm assumption 2 | design decision | none | low |
| T6 | `Temporal`, `using`, `DisposableStack` | refused | E118, E111, E102 | new API | not built yet | none found | low |
| F1 | `f.call` `f.apply` `f.bind`, `f.name`, `f.length` | refused | E313, E230, E214 | `this` and function objects | design decision | none | low to medium |
| G1 | `encodeURIComponent` and the three others | refused | E213 | the row has no form, so the call never becomes an external; pure function of a string | not built yet | none found | medium (web) |
| G2 | `structuredClone(x)` | refused | E213 | host global; for plain data it is the identity on values | not built yet | none found | medium |

**Host APIs**

| API | Code | What happens |
|---|---|---|
| `fetch`, `Response`, `Request`, `Headers` | E118 | the **type** is refused (`recursive type Headers`), so a function that only takes a `Response` is refused too |
| `new URL(s)`; `u: URL`; `URL.canParse` | E205; E118; E214 | parsing a URL is pure, but has no model |
| `TextEncoder`, `TextDecoder` | E205, E104 | results are typed arrays |
| `btoa`, `atob` | E213 | pure on strings |
| `crypto.randomUUID()`, `getRandomValues`, `createHash` | E214, E205, E230 | random values correctly refused; the hash is refused because of the stream types |
| `setTimeout`, `setInterval`, `queueMicrotask` | E407 | no event loop in the model |
| `console.*` | E214 | see R6 |
| `performance.now()` | E214 | could be a clock read as `Date.now()` is (*inference*) |
| `process.env.X`, `argv`, `stdout`; `cwd()`; `exit()` | E213; E214; E116 | `env` has no model as an input |
| `node:fs` sync; promises | E214; E406 |  |
| `node:path` `join`, `basename`; `path.sep` | E214; E213 | **pure functions of strings**, refused only because no list names them |
| `Buffer` | E213, E104 |  |
| DOM: `document`, elements, events, `localStorage`, `window`, `navigator` | E104, E230, E103, E213, E214 | the element types cannot be mapped at all |
| `WebSocket`, `Blob`, `EventEmitter`, `AbortController` | E205 |  |
| `import.meta` | E214 |  |

**npm packages with only `.d.ts`**

| Shape | Result | Code |
|---|---|---|
| call with number, string, options, generic, overload, default export, factory | refused | E214 (T-P6-89) |
| call that receives an array, a callback or an object of ours | refused | E309 (`contract declares no modifies clause`) |
| async function | refused | E406 |
| result or argument typed `any` | refused | E100 |
| `new Client()` | refused | E205 |
| a constant (`VERSION`, `LIMIT: 10`) | refused | E213, although a literal type fixes the value |
| package function passed as a callback | refused | E213 |
| `import type`, reading a field of a package object | extracted |  |
| package function received as a parameter or in a record of functions | extracted, with `a:function-input.*` |  |

## Appendix G. ECMAScript library members by status

"modelled" = a Lean model for at least one shape; "external" = opaque; "unprobed" = not run. `s_` marks a static member.

`s_` marks a static member. Typed arrays: `Uint8Array` stands for all 12.

- **Object**: refused 21: `constructor` `valueOf` `hasOwnProperty` `isPrototypeOf` `propertyIsEnumerable` `s_assign` `s_getOwnPropertySymbols` `s_is` `s_setPrototypeOf` `s_getOwnPropertyDescriptors` `s_groupBy` `s_new` `s_()` `s_prototype` `s_getPrototypeOf` `s_getOwnPropertyDescriptor` `s_create` `s_defineProperty` `s_defineProperties` `s_seal` `s_preventExtensions`; external 8: `toString` `toLocaleString` `s_values` `s_getOwnPropertyNames` `s_freeze` `s_isSealed` `s_isFrozen` `s_isExtensible`; modelled 4: `s_keys` `s_entries` `s_fromEntries` `s_hasOwn`
- **Function**: refused 13: `name` `[Symbol.hasInstance]` `apply` `call` `bind` `prototype` `length` `arguments` `caller` `[Symbol.metadata]` `s_new` `s_()` `s_prototype`; external 1: `toString`
- **Array**: modelled 22: `find` `[Symbol.iterator]` `includes` `flat` `at` `toSorted` `length` `pop` `push` `concat` `shift` `slice` `sort` `splice` `unshift` `indexOf` `every` `some` `map` `filter` `reduce` `s_isArray`; external 18: `findIndex` `fill` `copyWithin` `toLocaleString` `flatMap` `findLast` `findLastIndex` `toReversed` `toSpliced` `with` `toString` `join` `reverse` `lastIndexOf` `forEach` `reduceRight` `s_from` `s_of`; refused 9: `entries` `keys` `values` `[Symbol.unscopables]` `s_[Symbol.species]` `s_new` `s_()` `s_prototype` `s_fromAsync`
- **String**: external 41: `codePointAt` `endsWith` `normalize` `repeat` `startsWith` `anchor` `big` `blink` `bold` `fixed` `fontcolor` `fontsize` `italics` `link` `small` `strike` `sub` `sup` `padStart` `padEnd` `trimLeft` `trimRight` `toLocaleLowerCase` `toLocaleUpperCase` `localeCompare` `isWellFormed` `toWellFormed` `toString` `charAt` `charCodeAt` `concat` `indexOf` `lastIndexOf` `slice` `substring` `toLowerCase` `toUpperCase` `substr` `valueOf` `s_fromCodePoint` `s_fromCharCode`; modelled 14: `includes` `[Symbol.iterator]` `match` `replace` `search` `split` `trimEnd` `trimStart` `matchAll` `replaceAll` `at` `trim` `length` `s_()`; refused 3: `s_raw` `s_new` `s_prototype`
- **Number**: external 9: `toLocaleString` `toString` `toFixed` `toExponential` `toPrecision` `valueOf` `s_isSafeInteger` `s_parseFloat` `s_parseInt`; modelled 10: `s_EPSILON` `s_isFinite` `s_isInteger` `s_isNaN` `s_MAX_SAFE_INTEGER` `s_MIN_SAFE_INTEGER` `s_()` `s_NaN` `s_NEGATIVE_INFINITY` `s_POSITIVE_INFINITY`; refused 4: `s_new` `s_prototype` `s_MAX_VALUE` `s_MIN_VALUE`
- **Boolean**: external 1: `valueOf`; refused 2: `s_new` `s_prototype`; modelled 1: `s_()`
- **BigInt**: external 5: `toString` `toLocaleString` `valueOf` `s_asIntN` `s_asUintN`; refused 3: `[Symbol.toStringTag]` `s_()` `s_prototype`
- **Symbol**: refused 25: `[Symbol.toPrimitive]` `[Symbol.toStringTag]` `description` `toString` `valueOf` `s_iterator` `s_prototype` `s_()` `s_for` `s_keyFor` `s_hasInstance` `s_isConcatSpreadable` `s_match` `s_replace` `s_search` `s_species` `s_split` `s_toPrimitive` `s_toStringTag` `s_unscopables` `s_asyncIterator` `s_matchAll` `s_metadata` `s_dispose` `s_asyncDispose`
- **Math**: external 26: `s_clz32` `s_imul` `s_log10` `s_log2` `s_log1p` `s_expm1` `s_cosh` `s_sinh` `s_tanh` `s_acosh` `s_asinh` `s_atanh` `s_hypot` `s_fround` `s_cbrt` `s_f16round` `s_acos` `s_asin` `s_atan` `s_atan2` `s_cos` `s_exp` `s_log` `s_sin` `s_sqrt` `s_tan`; modelled 11: `s_sign` `s_trunc` `s_E` `s_PI` `s_abs` `s_ceil` `s_floor` `s_max` `s_min` `s_pow` `s_round`; refused 8: `s_[Symbol.toStringTag]` `s_LN10` `s_LN2` `s_LOG2E` `s_LOG10E` `s_SQRT1_2` `s_SQRT2` `s_random`
- **Date**: refused 13: `[Symbol.toPrimitive]` `toLocaleString` `toLocaleDateString` `toLocaleTimeString` `toString` `toDateString` `toTimeString` `toUTCString` `toISOString` `toJSON` `toTemporalInstant` `s_()` `s_prototype`; modelled 38: `valueOf` `getTime` `getFullYear` `getUTCFullYear` `getMonth` `getUTCMonth` `getDate` `getUTCDate` `getDay` `getUTCDay` `getHours` `getUTCHours` `getMinutes` `getUTCMinutes` `getSeconds` `getUTCSeconds` `getMilliseconds` `getUTCMilliseconds` `getTimezoneOffset` `setTime` `setMilliseconds` `setUTCMilliseconds` `setSeconds` `setUTCSeconds` `setMinutes` `setUTCMinutes` `setHours` `setUTCHours` `setDate` `setUTCDate` `setMonth` `setUTCMonth` `setFullYear` `setUTCFullYear` `s_new` `s_UTC` `s_parse` `s_now`
- **RegExp**: refused 27: `flags` `sticky` `unicode` `[Symbol.match]` `[Symbol.replace]` `[Symbol.search]` `[Symbol.split]` `dotAll` `[Symbol.matchAll]` `hasIndices` `unicodeSets` `source` `global` `ignoreCase` `multiline` `lastIndex` `compile` `s_new` `s_()` `s_[Symbol.species]` `s_"prototype"` `s_"$1"` `s_"input"` `s_"lastMatch"` `s_"lastParen"` `s_"leftContext"` `s_"rightContext"`; modelled 2: `exec` `test`; external 1: `s_escape`; unprobed 13: `s_"$2"` `s_"$3"` `s_"$4"` `s_"$5"` `s_"$6"` `s_"$7"` `s_"$8"` `s_"$9"` `s_"$_"` `s_"$&"` `s_"$+"` `s_"$ˋ"` `s_"$'"`
- **JSON**: refused 1: `s_[Symbol.toStringTag]`; modelled 2: `s_parse` `s_stringify`
- **Map**: modelled 7: `clear` `delete` `get` `set` `size` `[Symbol.iterator]` `s_new`; refused 9: `forEach` `entries` `keys` `values` `[Symbol.toStringTag]` `getOrInsert` `getOrInsertComputed` `s_prototype` `s_[Symbol.species]`; external 2: `has` `s_groupBy`
- **Set**: modelled 7: `add` `clear` `delete` `has` `size` `[Symbol.iterator]` `s_new`; refused 11: `forEach` `entries` `keys` `values` `[Symbol.toStringTag]` `union` `intersection` `difference` `symmetricDifference` `s_prototype` `s_[Symbol.species]`; external 3: `isSubsetOf` `isSupersetOf` `isDisjointFrom`
- **WeakMap**: refused 9: `delete` `get` `has` `set` `[Symbol.toStringTag]` `getOrInsert` `getOrInsertComputed` `s_new` `s_prototype`
- **WeakSet**: refused 6: `add` `delete` `has` `[Symbol.toStringTag]` `s_new` `s_prototype`
- **WeakRef**: refused 4: `[Symbol.toStringTag]` `deref` `s_prototype` `s_new`
- **FinalizationRegistry**: refused 5: `[Symbol.toStringTag]` `register` `unregister` `s_prototype` `s_new`
- **Promise**: refused 14: `[Symbol.toStringTag]` `finally` `then` `catch` `s_race` `s_prototype` `s_new` `s_reject` `s_resolve` `s_[Symbol.species]` `s_allSettled` `s_any` `s_withResolvers` `s_try`; modelled 1: `s_all`
- **Error**: refused 7: `cause` `name` `message` `stack` `s_()` `s_prototype` `s_isError`; modelled 1: `s_new`
- **AggregateError**: refused 3: `errors` `s_new` `s_()`; unprobed 1: `s_prototype`
- **SuppressedError**: refused 4: `error` `suppressed` `s_new` `s_()`; unprobed 1: `s_prototype`
- **EvalError**: modelled 1: `s_new`; refused 1: `s_()`; unprobed 1: `s_prototype`
- **RangeError**: modelled 1: `s_new`; refused 1: `s_()`; unprobed 1: `s_prototype`
- **ReferenceError**: modelled 1: `s_new`; refused 1: `s_()`; unprobed 1: `s_prototype`
- **SyntaxError**: modelled 1: `s_new`; refused 1: `s_()`; unprobed 1: `s_prototype`
- **TypeError**: modelled 1: `s_new`; refused 1: `s_()`; unprobed 1: `s_prototype`
- **URIError**: modelled 1: `s_new`; refused 1: `s_()`; unprobed 1: `s_prototype`
- **Iterator**: refused 17: `[Symbol.iterator]` `map` `filter` `take` `drop` `flatMap` `reduce` `toArray` `forEach` `some` `every` `find` `[Symbol.toStringTag]` `next` `return` `throw` `s_from`
- **Generator**: refused 3: `next` `return` `throw`; unprobed 1: `[Symbol.iterator]`
- **AsyncGenerator**: refused 3: `next` `return` `throw`; unprobed 1: `[Symbol.asyncIterator]`
- **Reflect**: refused 11: `s_apply` `s_construct` `s_defineProperty` `s_deleteProperty` `s_get` `s_getOwnPropertyDescriptor` `s_has` `s_ownKeys` `s_preventExtensions` `s_set` `s_setPrototypeOf`; broken 1: `s_getPrototypeOf`; external 1: `s_isExtensible`
- **Proxy**: refused 2: `s_revocable` `s_new`
- **ArrayBuffer**: refused 13: `[Symbol.toStringTag]` `maxByteLength` `resizable` `resize` `detached` `transfer` `transferToFixedLength` `byteLength` `slice` `s_[Symbol.species]` `s_new` `s_prototype` `s_isView`
- **SharedArrayBuffer**: refused 9: `byteLength` `slice` `[Symbol.toStringTag]` `growable` `maxByteLength` `grow` `s_prototype` `s_new` `s_[Symbol.species]`
- **DataView**: refused 28: `[Symbol.toStringTag]` `getBigInt64` `getBigUint64` `setBigInt64` `setBigUint64` `getFloat16` `setFloat16` `buffer` `byteLength` `byteOffset` `getFloat32` `getFloat64` `getInt8` `getInt16` `getInt32` `getUint8` `getUint16` `getUint32` `setFloat32` `setFloat64` `setInt8` `setInt16` `setInt32` `setUint8` `setUint16` `setUint32` `s_prototype` `s_new`
- **Atomics**: refused 14: `s_add` `s_and` `s_compareExchange` `s_exchange` `s_load` `s_or` `s_store` `s_sub` `s_wait` `s_notify` `s_xor` `s_[Symbol.toStringTag]` `s_waitAsync` `s_pause`; external 1: `s_isLockFree`
- **DisposableStack**: refused 8: `disposed` `dispose` `use` `adopt` `defer` `move` `[Symbol.dispose]` `s_new`; unprobed 2: `[Symbol.toStringTag]` `s_prototype`
- **AsyncDisposableStack**: unprobed 8: `disposed` `use` `adopt` `defer` `move` `[Symbol.asyncDispose]` `[Symbol.toStringTag]` `s_prototype`; refused 2: `disposeAsync` `s_new`
- **Uint8Array**: refused 50: `toLocaleString` `[Symbol.iterator]` `entries` `keys` `values` `[Symbol.toStringTag]` `includes` `at` `findLast` `findLastIndex` `toReversed` `toSorted` `with` `BYTES_PER_ELEMENT` `buffer` `byteLength` `byteOffset` `copyWithin` `every` `fill` `filter` `find` `findIndex` `forEach` `indexOf` `join` `lastIndexOf` `length` `map` `reduce` `reduceRight` `reverse` `set` `slice` `some` `sort` `subarray` `toString` `valueOf` `toBase64` `setFromBase64` `toHex` `setFromHex` `s_new` `s_from` `s_prototype` `s_BYTES_PER_ELEMENT` `s_of` `s_fromBase64` `s_fromHex`

## Appendix H. Wrong or old statements in documents and messages

Merged from seven inventories.

| # | Document or message | Says | In fact |
|---:|---|---|---|
| 1 | EL-COMP-016 `ClassDeclaration` | refused E107 | Classes with read-only fields work in part |
| 2 | EL-COMP-016 `AwaitExpression` | refused E214 | Works for the program's own async functions |
| 3 | EL-COMP-016 `RegularExpressionLiteral` | refused E208 | Works; the code is retired |
| 4 | EL-COMP-016 `EnumDeclaration` | modelled | Only the type; no member can be read |
| 5 | EL-COMP-016 `BigIntLiteral` | modelled | Refused as "`any`"; `+` and comparison with a literal are refused |
| 6 | EL-COMP-016 conditional, `infer`, mapped, indexed types | refused | Work on concrete types |
| 7 | EL-COMP-016 `ThisKeyword`, `SuperKeyword` | refused | `this` works in accepted classes; `super` does not |
| 8 | EL-COMP-016 `DeleteExpression` | refused E202 | The tool gives E214; E202 is never produced |
| 9 | EL-COMP-016 `PostfixUnaryExpression`, assignment | refused E215 | Work as statements and in three value positions |
| 10 | EL-COMP-016 `DebuggerStatement` | E214 | E230 |
| 11 | EL-COMP-016 `ImportDeclaration` | modelled | Not for `import * as` values or an anonymous default |
| 12 | EL-COMP-016 `ImportType` | refused E214 | Works |
| 13 | EL-COMP-016 `SwitchStatement` | fall-through refused | Also refuses two forms that do not fall through |
| 14 | EL-COMP-016 `ForOfStatement` | arrays and sets; string refused | Strings and maps work; destructuring is refused and not mentioned |
| 15 | EL-COMP-016 calls and property reads | modelled | For the library this holds for 126 members only; no column for "opaque" |
| 16 | EL-COMP-006 §3.1 | `Math.floor(a / b)` is recognised | It is not; 7 and 2 give a fault |
| 17 | EL-COMP-006 §6 | bitwise rules | Every bitwise form is refused |
| 18 | EL-COMP-006 §7 | unary `+` on strings and booleans is refused | It works and equals Node |
| 19 | EL-COMP-007 §4 and ADR-EL-012 | mutating parameters become backward functions | The front end refuses them all; only §13 says so |
| 20 | EL-COMP-007 §6, presence test | "Verified code makes none" | False: S3 |
| 21 | EL-COMP-007 §10 | a shared value live across `await` is refused | False: S11 |
| 22 | EL-COMP-007 §11 | E311 and E312 fire | E312 is nowhere in the code; E311 only inside a text |
| 23 | EL-COMP-008, fix hint of E239 | "the handler may only rethrow" | A handler that rethrows is refused E101 |
| 24 | EL-COMP-012 §13 | ASCII case conversion; regex patterns refused | The translator emits an opaque constant; patterns work in part |
| 25 | EL-COMP-013 §3 | true of every external that reaches Lean | False: S6 to S8 |
| 26 | EL-COMP-013 §3, example `Math.sin(x)` | a safe external | Has the problem of S6 when `x` is a fraction |
| 27 | EL-COMP-013 §3, callbacks | "writes nothing it is handed" | Covers only the value handed over: S10 |
| 28 | `async.ts` header and `a:realm.4` | shared state across `await` is refused | False for parameters and module constants |
| 29 | T-P5-10 | leaving `JSON.stringify` external is a refusal | It gives a false theorem |
| 30 | T-P6-243, *Why* (first version) | the cause is a cast or a predicate | Method parameters need neither; corrected on 26 December |
| 31 | T-P6-EXIT, instruction 6 | zod needs 78 of 288 | 99 of 288 with the real ceilings |
| 32 | ADR-EL-010 | a tuple lowers to `for` | A tuple is refused E500 |
| 33 | ADR-EL-010, ADR-EL-012 | "Proposed" | Built and enforced |
| 34 | `docs/unsupported-features.md` | `let`, loops and `Promise` refused | Describes the old dialect. It says so, but it is the only user page |
| 35 | Message in `classes.ts:102` | generic classes land in T-P0-19 | That task is done; they are still refused |
| 36 | Message in `classes.ts:467` | constructors are T-P6-09's | That task is done; still refused |
| 37 | Title and hint of E123 | no type may admit both nils | `T \| null \| undefined` works since T-P6-56 |
| 38 | Message in `collect.ts:247` | "numeric index signature" | It is a string one |
| 39 | Message in `mono.ts:571` | "polymorphic recursion" | Ordinary recursion |
| 40 | Call of an interface method (E213) | "callee does not resolve" | The tool has no method call |
| 41 | E213 "ambient declaration" | for `Number.MAX_VALUE`, `Boolean`, `encodeURIComponent` | These are standard library values |
| 42 | E309 | "contract declares no modifies clause" | A user cannot write a contract |
| 43 | E214 for `toISOString` | "may differ between two calls" | The standard fixes the result |
| 44 | E240 | "an opaque external call may throw anything" | Also given for a modelled `push` |
| 45 | E313 | "is not a fresh temporary" | Also given for a fresh local with a later use; for `replace` with a callback it does not describe the code |
| 46 | Title of E212 | "`+` operand mix" | Given for `-`, `*`, `/`, `%`, `**`, `<` |
| 47 | Title of E235 | "fall-through" | Printed for labels that are no literals |
| 48 | "SyntaxKind 50", "SyntaxKind 231" | internal numbers | Should name `&` and the spread argument |
| 49 | JSON import message | "an expression statement at module level" | The JSON file is read as a script |
| 50 | Nightly DRT report, `bench/front.json` | current | From 29 November |

## Appendix I. Deliberate refusals, and whether the reason still holds

The judgement is that of each inventory's author.

**Expressions**

| Rule | Source and reason | Does the reason still hold? (my judgement) |
|---|---|---|
| A fraction has no value; integers are checked at 2^53 | ADR-EL-008: IEEE-754 in the kernel would dominate P1; exact rationals would still need binary64 rounding | The soundness reason holds. The scope reason was for P1; the target is now all of TypeScript, and this blocks every ratio, price, average and percentage |
| Zero has no sign; `Object.is` and `1 / -0` refused or failed | ADR-EL-008 | Holds, low cost: such code is rare |
| No `===` on objects | ADR-EL-012, EL-COMP-007 §5: a value model has no references | Holds until a heap model exists (T-P8-01, T-P8-02, both `todo`) |
| Writes through a name others may hold | ADR-EL-012, `TSL-E314` | Holds for real aliases (G34). It does not explain `const o`, nor an array that never leaves the function |
| A closure that writes a captured local | ADR-EL-012, `TSL-E302` | Holds for the value model |
| A spread that is not first, object rest, `Object.keys` of a parameter | EL-COMP-007 §6 R-Exact, gate H-12 option (b) (realm assumption 6): the value may have keys its type does not show | Sound. But `{ x: 1, ...opts }` and `{ ...a, ...b }` are ordinary code (I12 to I14), and assumption 6 already accepts a first-position spread. `//@ exact` exists as a way out; I did not test it |
| `unknown` only inspected or passed through | T-P0-45, T-P0-46, ADR-EL-006 | Holds |
| Coercing equality (`"1" == 1`) | EL-COMP-008 `TSL-E200` | Holds for mixed types. `== null` coerces nothing |
| ToString of an object or array | T-P0-51: it runs user code | Holds for objects. Not needed for `string \| number`, where each kind has a known text (D17) |
| A tuple is a product, not a list | EL-COMP-016, `TupleType` row | A choice of representation. It blocks `[...t, 3]` and `LIST.includes(x)` over an `as const` array (J07, Q53, Q54) |
| An array pattern on a string or a `Set` | EL-COMP-008 `TSL-E230`: the pattern runs the iterator | The reason is a missing lowering; T-P6-231 plans the code points for `[...s]` |

**Statements, functions, modules**

| Refusal | Decision and reason | Does it still hold? |
|---|---|---|
| Caught value unusable (E101, E239) | T-P0-18, T-P0-33, review D-7: the thrown value is untyped | **Partly.** For a `try` whose thrown types are all known, the analysis already knows the type, yet the handler may not use it. `unknown` values are inspectable elsewhere since T-P0-45 |
| One thrown type per function (E240) | same review: TSIR had no union variant | **Doubtful.** TSIR now has `union` and `typeofUnion` types |
| Jump in `finally` (E504) | ADR-EL-010: cannot be preserved by the lowering | A lowering limit, not a semantic one (inference) |
| Array mutated while iterated (E306, E313) | ADR-EL-010: a snapshot is iterated | Yes, with value semantics |
| Closure writes (E302), parameter writes (E313, E314) | ADR-EL-012: aliasing is unsound in Tier 1 | Yes until shared state exists. For a local that never escapes, such as `xs.forEach((x) => { t += x })`, the reason is weaker (inference) |
| Functions in functions (E232) | "hoist unpredictably" | **No** at the top level of a function body in strict code: hoisting there is well defined |
| `var` (E231) | hoists across blocks | Well defined too; low value |
| Module `let` (E231) | mutable state | Yes when written; **no** for a `let` nothing writes |
| Top-level statements (E242), namespaces with values | EL-COMP-005 §2.1: the model does not run module code | Yes, but it blocks registries and CommonJS |
| Promise as a value, scheduling (E406, E407) | ADR-EL-016, EL-COMP-011 §11 | Yes for interleaving; not for the forms listed in 7.10 |
| Async methods (E406) | receiver is shared across awaits | Not for a class with only `readonly` fields of immutable type |
| Generators (E238, E251) | adapter-owned (P5) | A scope choice. P5 delivered `Effect.gen` only |
| `any` in `catch (e: any)`, `JSON.parse` (E100) | ADR-EL-006 (d) | Yes |
| `arguments` (E210), properties of functions (E214) | outside the subset | Yes; low value |
| `never` (E116) | none found ("unresolvable in v0") | No reason recorded. `never` is an empty type, which Lean has |

**Classes, mutation**

| Refusal | Source | Does the reason still hold? |
|---|---|---|
| object identity E303, E304, E113 | ADR-EL-012, H-11 | yes, while records are plain values |
| Proxy, Reflect, defineProperty E310 | realm assumptions, ADR-EL-012 | yes |
| decorators E242 | T-P2-56 | yes |
| getter through a class type E310 | T-P6-09 | yes without a class tag; a final class or a tag would lift it |
| `#private` E121 "no private slot" | T-P6-09 pitfall 2 | weak: TypeScript `private` is accepted as a normal field; `#x` differs only in reflection and `#x in o`, which could be refused on their own (inference) |
| mutable field E121 | T-P6-09 pitfall 1 | yes in Tier 1 |
| `let`-only record writes E314 | T-P0-48: "a `const` local cannot be rebound (Lean rejects the module)" | **no**: `const` array builders are already emitted as `let mut` |
| any callback on a builder E313 | T-P2-31: the callback receives the array | only when the callback has a third parameter, or is not a literal lambda (inference) |
| module `let` E231 | spec 005 §2.1 | yes in Tier 1 |

**Types**

| Refusal | Decision | Reason given | Still holds? (my judgement) |
|---|---|---|---|
| `any` | ADR-EL-006 clause (d), H-14; H-19 waives zod's property goal | an `any` carries no claim to verify | As a value: yes. For an *unused* field or a type constraint: no, nothing is claimed about it. It could be an opaque field, as `unknown` is |
| Reflection on a wider record (E305) | spec 007 section 6, H-12 | a wider value has more keys at run time | Yes for parameters. It is a real property of TypeScript. The way out is `//@ exact` or a runtime check |
| Object identity (E303) | ADR-EL-012 | the value model has no identity | Yes, until the heap work (T-P8-01/02) |
| Mutation of shared values (E313, E314, E302) | ADR-EL-012 | aliases would see the write | Yes, until the heap work |
| Getters and coercion methods (E310) | realm assumption 6 | the model cannot see the call | Yes for getters. For a data field *named* `toString` it is wider than the reason |
| Calls of dependencies | ADR-EL-006, spec 007 | no body, a declaration file may lie | Yes. A contract for each function is the known way out |
| Instance cap 16 | constant in `mono.ts` | size of the output | Arbitrary: one more instance refuses all of them |
| Spread and index reads with the two flags off (E246) | ADR-EL-006 clause (e) | the checker's type is then not true | Yes. See section 7 |
| Recursion through a function or Map (E109) | spec 005 | Lean's positivity check | Yes for functions. For Map and Record a nested inductive over a list may pass (inference, not tried) |
| Tuple is a product, not a list | spec 016, *Deliberate limits* | elements have different types | Not when all elements have one type: `[number, number]` to an array is then well defined |

**Library and hosts**

| Refusal | Rule | Reason given | Does it still hold? |
|---|---|---|---|
| `Math.random`, unknown externals, host, npm | T-P6-89, spec 013 §3 | two calls would be provably equal | Yes for varying functions. Too wide for `console.*` (result `undefined`) and for pure listed functions such as `path.join` |
| `any` in lib types: reviver, `Object.create`, descriptors | ADR-EL-006 (d) | `any` is not evidence | Yes in general; the lib's own `any` could get a local type (*inference*) |
| object identity, object keys, Weak collections | ADR-EL-012 | the model has values, not references | Yes, until there is a heap |
| `Object.keys` / `stringify` of parameters | ADR-EL-012 R-Exact, H-12 | the runtime object may have more keys | Yes for records. **Not consistent** for `Record<string, V>` (O1 against O2) |
| `Proxy`, `Reflect`, `defineProperty` | realm assumptions 1 to 3 | the model cannot see traps | Yes |
| `then`, timers, `race` | EL-COMP-011 §11 | sequential semantics only | Yes |
| fractions, -0, unsafe integers | ADR-EL-008 | checked integers | Sound inside the model; **not** at an external (W1) |
| one thrown type per function | E240, v0 | no sum type | A v0 limit, not a principle |
| reading an error value | T-P6-17 | `stack`, engine messages | True for `stack` and engine texts; not for the `message` of an error that the program built |
| `throw` + external | `throws.ts` | an external may throw anything | **No.** For a listed ES member the standard fixes it |

**Real code**

| Refusal | Rule | Does it hold? |
|---|---|---|
| `any` | ADR-EL-006 (d) | Sound, but not compatible with 60 % on this corpus. An owner's decision is needed: treat `any` as `unknown` with an assumption, or change the goal. D-18 found that replacing `any` by `unknown` at four places in zod gives 85 type errors, so users will not do it. It does **not** hold for R6, where the user wrote no `any` |
| Aliased writes, identity | spec 007, E300 to E314 | Holds while there is no heap. The heap memo T-P8-01 is still to do, and nothing else lifts this group |
| `Object.keys`, `JSON.stringify` on inexact values | spec 007 R-Exact | Holds. An "exact" assumption, as for casts, would unlock much real code |
| Fractions | spec 006 | Sound, but it excludes most business arithmetic |
| Unchecked JavaScript | D-13 §7, E007 | Holds |
| `Math.random`, `console.log` | T-P6-89 | Holds for random values. For `console.log`, whose result is `void`, the reason is weak (inference) |
| Loose `== null` | E200 | The message speaks of coercion. `x == null` does not coerce, so the reason does not hold for it |

## Appendix J. Gain of each step

All values are upper bounds. "Loss" = declarations lost when everything except this step is built. A loss above 72 makes 60 % impossible. Codes are those of file 8.

| Step | Work | Own / reached | Alone: semver / tempo / zod | Alone | In the best order: round, gain | Loss |
|---|---|---|---|---|---|---|
| S2 | One Lean type per TypeScript type in all modules | 13 / 29 | 0 / 0 / 0 | 0 | 3, +40 shared by 4 | 29 |
| S6 | Cheap syntax (`case undefined`, `for…of` destructuring, spread arguments, index flags, `+date`, ...) | 24 / 78 | 0 / 4 / 1 | 5 | 2, +21 shared by 2 | **75** |
| J1a | `any` opaque | 72 / 155 | 0 / 0 / 3 | 3 | 4, +149 shared by 14 | **136** |
| J1b | `any` typed precisely | 24 / 130 | 0 / 0 / 0 | 0 | 4 | **122** |
| J1c | Universal value, tested at use | 37 / 142 | 0 / 0 / 0 | 0 | 4 | **131** |
| J3 | Records with an unknown rest, computed keys, `in` | 16 / 35 | 0 / 0 / 0 | 0 | 4 | 32 |
| M-A | Writes to owned values and parameters | 9 / 27 | 1 / 8 / 0 | 9 | 3 | 27 |
| M-B1 | Named state: module variables, caches | 10 / 139 | 0 / 0 / 15 | **15** | 1, +15 | **131** |
| M-B2 | Unknown identity bit for `===` | 3 / 25 | 7 / 0 / 0 | 7 | 2 | 25 |
| M-C | Typed object heap (= C9, S8) | 16 / 129 | 0 / 0 / 0 | 0 | 4 | **121** |
| M-D | Separation logic | 0 | 0 | 0 | none | 0 |
| C1 | Thrown types | 3 / 3 | 0 / 0 / 0 | 0 | 6, +3 | 3 |
| C2 | Method calls on a known class, calls of function values | 47 / 159 | 1 / 5 / 0 | 6 | 3 | **151** |
| C3 | Constructors | 39 / 108 | 0 / 0 / 0 | 0 | 4 | **100** |
| C4 | Polymorphic functions | 7 / 107 | 0 / 0 / 2 | 2 | 4 | **99** |
| C5 | Hierarchy, dispatch, `instanceof` | 38 / 107 | 0 / 0 / 0 | 0 | 4 | **99** |
| C6 | Generic classes | 40 / 107 | 0 / 0 / 0 | 0 | 4 | **99** |
| C7 | State threading for closures, `never` | 7 / 21 | 0 / 0 / 0 | 0 | 5, +35 shared by 2 | 21 |
| C8 | Contracts on base methods | 0 | 0 | 0 | none | 0 |
| N1 | Refuse externals that lose information | 0 | 0 | 0 | none; may lower the score | 0 |
| N2 | number as binary64 | 0 | 0 | 0 | none | 0 |
| N3 | 32-bit operators, bigint | 1 / 22 | 0 / 0 / 0 | 0 | 4 | 21 |
| N4 | Printing, parsing, modelled strings | 0 | 0 | 0 | none (11 opaque ones already count) | 0 |
| N5 | User contracts, default for unknown code (numbers 5, 6) | 0 | 0 | 0 | none | 0 |
| N7 | Regular expressions: dynamic patterns, groups | 16 / 65 | 4 / 0 / 1 | 5 | 3 | 64 |
| N8 | `Intl`, local time, clock | 14 / 28 | 0 / 4 / 0 | 4 | 5 | 28 |
| T-A | Guard for mutable values across `await` | 0 | 0 | 0 | none; may lower the score | 0 |
| T-B | Async forms with disjoint state | 3 / 102 | 0 / 0 / 0 | 0 | 4 | **94** |
| T-C | State shared across `await` | 12 / 106 | 0 / 0 / 0 | 0 | 4 | **98** |
| T-D | Protocols, refinement, replay (tla D to F) | 0 | 0 | 0 | none | 0 |
| X1 | Untagged unions, intersections, optional tuples, null with undefined | 32 / 148 | 0 / 2 / 2 | 4 | 4 | **133** |
| X2 | Namespaces, symbols, getters in literals | 5 / 124 | 0 / 0 / 2 | 2 | 4 | **113** |

## Appendix K. Sources

All links of the tool notes, by topic. Each was read on 26 December 2026 by the research agents; search summaries are marked in the notes.

**Coverage, levels, trust** (92). [OOPSLA 2019, §7.2](https://pm.inf.ethz.ch/publications/AstrauskasMuellerPoliSummers19b.pdf); [hax evaluation](https://hax.cryspen.com/frontend/evaluation/); [Verifying the Rust Standard Library](https://arxiv.org/pdf/2606.17374); [Le Blanc and Lam](https://arxiv.org/pdf/2510.01072v3); [Charon paper](https://arxiv.org/pdf/2410.18042v3); [CAV 2026](https://ilyasergey.net/assets/pdf/papers/velvet-cav26.pdf); [issue 142](https://github.com/AeneasVerif/charon/issues/142); [Corten, comparison table](https://arxiv.org/pdf/2609.04372); [README](https://github.com/AeneasVerif/aeneas); [README](https://github.com/cryspen/hax); [issues](https://github.com/pereq-dev/hax/issues?q=label%3Aunsupported-rust); [Verus guide](https://verus-lang.github.io/verus/guide/features.html); [Kani support table](https://model-checking.github.io/kani/rust-feature-support.html); [Stone](https://docs.adacore.com/spark2014-docs/html/ug/en/source/stone_level.html); [user guide](https://docs.adacore.com/spark2014-docs/html/ug/en/usage_scenarios.html); [Matthews slides](https://frama-c.com/download/framaCDay/SSAS18/quality_05_matthews.pdf); [Silver](https://docs.adacore.com/spark2014-docs/html/ug/en/source/silver_level.html); [user guide source](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelUserGuide.lean); [Verus](https://verus-lang.github.io/verus/guide/calling-unverified-from-verified.html); [Verus](https://verus-lang.github.io/verus/guide/tcb.html); [Stainless](https://epfl-lara.github.io/stainless/wrap.html); [Kani paper](https://arxiv.org/pdf/2607.01504); [Dafny manual](https://dafny.org/latest/DafnyRef/DafnyRef); [Gradual C0](https://arxiv.org/pdf/2210.02428v3); [Verus 3160](https://github.com/verus-lang/verus/issues/3160); [Dafny 6871](https://github.com/dafny-lang/dafny/issues/6871); [slides](https://frama-c.com/download/framaCDay/FCSD17/talk/04_Correnson.pdf); [Cedar paper](https://arxiv.org/pdf/2407.01688); [de Moura, ETAPS 2026](https://leodemoura.github.io/static/etaps-industry-2026/); [LeetProof](https://arxiv.org/pdf/2604.16584); [tracker](https://github.com/verus-lang/verus/issues?q=label%3Asoundness); [tracker](https://github.com/model-checking/kani/issues?q=label%3A%22%5BF%5D+Soundness%22); [tracker](https://github.com/creusot-rs/creusot/issues?q=label%3Asoundness); [tracker](https://github.com/viperproject/gobra/issues?q=label%3Asoundness); [tracker](https://github.com/dafny-lang/dafny/issues?q=soundness); [6786](https://github.com/dafny-lang/dafny/issues/6786); [3172](https://github.com/verus-lang/verus/issues/3172); [3171](https://github.com/verus-lang/verus/issues/3171); [3156](https://github.com/verus-lang/verus/issues/3156); [2369](https://github.com/creusot-rs/creusot/issues/2369); [2368](https://github.com/creusot-rs/creusot/issues/2368); [3342](https://github.com/verus-lang/verus/issues/3342); [6534](https://github.com/dafny-lang/dafny/issues/6534); [6535](https://github.com/dafny-lang/dafny/issues/6535); [1129](https://github.com/viperproject/gobra/issues/1129); [6791](https://github.com/dafny-lang/dafny/issues/6791); [6866](https://github.com/dafny-lang/dafny/issues/6866); [583](https://github.com/AeneasVerif/charon/issues/583); [3498](https://github.com/verus-lang/verus/issues/3498); [3502](https://github.com/verus-lang/verus/issues/3502); [1232](https://github.com/creusot-rs/creusot/issues/1232); [3154](https://github.com/verus-lang/verus/issues/3154); [3188](https://github.com/verus-lang/verus/issues/3188); [6546](https://github.com/dafny-lang/dafny/issues/6546); [Sound State Encodings, 2026](https://arxiv.org/pdf/2603.20001); [paper](https://cdn.amazon.science/d3/59/30251a9a487587b042c510007a33/testing-dafny-experience-paper.pdf); [report](https://arxiv.org/pdf/2612.06013); [paper](https://arxiv.org/pdf/2604.19448); [post](https://www.anthropic.com/research/finding-logic-bugs); [de Moura's postmortem](https://leodemoura.github.io/blog/2026-8-1-postmortem-for-kernel-soundness-bug-14576/); [paper](https://arxiv.org/pdf/2403.14064); [PLDI 2024](https://arxiv.org/pdf/2404.03614); [Zero-Trust Formal Methods, Nov 2026](https://arxiv.org/pdf/2611.28704); [3287](https://github.com/verus-lang/verus/issues/3287); [repository](https://github.com/strata-org/Strata); [architecture](https://github.com/strata-org/Strata/blob/main/docs/Architecture.md); [designer guide source](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelDesignerGuide.lean); [CSLib paper](https://arxiv.org/pdf/2602.04846); [Zulip](https://leanprover-community.github.io/archive/stream/563135-CSLib:-Code-Reasoning/topic/Changes.20in.20Boole.20after.20integrating.20.60.23strata_gen.60.html); [Loom, POPL 2026](https://ilyasergey.net/assets/pdf/papers/loom-popl26.pdf); [the audit](https://arxiv.org/pdf/2605.23772); [paper](https://arxiv.org/pdf/2505.23135v2); [paper](https://arxiv.org/pdf/2509.22908); [paper](https://arxiv.org/pdf/2602.09464); [paper](https://arxiv.org/pdf/2603.19329); [paper](https://arxiv.org/pdf/2602.18307); [paper](https://arxiv.org/pdf/2608.13522); [site](https://rdi.berkeley.edu/blog/vero); [preprint](https://cs.stanford.edu/people/brando9/professional_documents/papers/NeurIPS_2026_VeriBench.pdf); [Stoiber, TU Wien 2025](https://doi.org/10.34726/hss.2025.115621); [Bogner and Merkel, 2022](https://arxiv.org/pdf/2203.11115); [2026 study](https://arxiv.org/pdf/2602.17955); [about](https://2025.stateofjs.com/en-US/about/); [features](https://2025.stateofjs.com/en-US/features/); [usage](https://2025.stateofjs.com/en-US/usage/); [MSR 2023](https://arxiv.org/pdf/2303.09802); [EMSE 2025, abstract via ICSE 2026](https://conf.researchr.org/details/icse-2026/icse-2026-journal-first-papers/61/Understanding-the-adoption-of-modern-Javascript-features-An-empirical-study-on-open-); [MSR 2026](https://arxiv.org/pdf/2601.21186); [Octoverse 2025](https://github.blog/news-insights/octoverse/octoverse-a-new-developer-joins-github-every-second-as-ai-leads-typescript-to-1/); [front end](https://2025.stateofjs.com/en-US/libraries/front-end-frameworks/); [back end](https://2025.stateofjs.com/en-US/libraries/back-end-frameworks/); [Wei et al.](https://www.academia.edu/79738134/Empirical_study_of_the_dynamic_behavior_of_JavaScript_objects).

**Mutation and heap** (66). [manual](https://dafny.org/latest/DafnyRef/DafnyRef); [Schmid & Kunčak](https://arxiv.org/pdf/2103.07699); [releases](https://github.com/dafny-lang/dafny/releases); [tutorial](https://viper.ethz.ch/tutorial/permissions.html); [viper-ide](https://github.com/viperproject/viper-ide/releases); [tutorial](https://github.com/viperproject/gobra/blob/master/docs/tutorial.md); [repo](https://github.com/viperproject/gobra); [wiki](https://github.com/marcoeilers/nagini/wiki); [CAV 2018](https://pm.inf.ethz.ch/publications/EilersMueller18.pdf); [repo](https://github.com/marcoeilers/nagini); [README](https://github.com/prusti/prusti); [README](https://github.com/verifast/verifast); [Paskevich, April 2026 slides](https://usr.lmf.cnrs.fr/~jcf/1.9/torino-april-2026/talks/andrei.pdf); [manual](https://www.why3.org/doc/syntaxref.html); [why3.org](https://www.why3.org/); [guide](https://guide.creusot.rs/representation_of_types/mutable_borrows.html); [changelog](https://github.com/creusot-rs/creusot/blob/master/CHANGELOG.md); [OOPSLA 2023](https://arxiv.org/pdf/2303.05491); [features](https://verus-lang.github.io/verus/guide/features.html); [repo](https://github.com/verus-lang/verus); [ICFP 2022](https://arxiv.org/pdf/2206.07185); [2026 paper](https://arxiv.org/pdf/2609.15648); [repo](https://github.com/AeneasVerif/aeneas); [PLDI 2024](https://iris-project.org/pdfs/2024-pldi-refinedrust.pdf); [GitLab](https://gitlab.mpi-sws.org/lgaeher/refinedrust-dev); [book](https://fstar-lang.org/tutorial/book/pulse/pulse.html); [PLDI 2025](https://pldi25.sigplan.org/details/pldi-2025-papers/62/PulseCore-An-Impredicative-Concurrent-Separation-Logic-for-Dependently-Typed-Program); [releases](https://github.com/FStarLang/FStar/releases); [Iris in Lean, 2026-09](https://arxiv.org/pdf/2609.24252); [README](https://github.com/leanprover-community/iris-lean); [CAV 2026](https://ilyasergey.net/assets/pdf/papers/velvet-cav26.pdf); [POPL 2026](https://ilyasergey.net/assets/pdf/papers/loom-popl26.pdf); [repo](https://github.com/verse-lab/velvet); [README](https://github.com/verse-lab/splean); [AFP](https://www.isa-afp.org/entries/AutoCorres2.html); [OpenJML](https://www.openjml.org/tutorial/FrameConditions); [post](https://www.key-project.org/2026/07/); [repo](https://github.com/OpenJML/OpenJML/releases); [project site](https://aeneasverif.github.io/aeneas); [SPEC](https://github.com/midspiral/LemmaScript/blob/main/SPEC.md); [DESIGN](https://github.com/midspiral/LemmaScript/blob/main/DESIGN.md); [HeapParameterization.lean](https://github.com/strata-org/Strata/blob/main/StrataLaurel/Implementation/HeapParameterization.lean); [ModifiesClauses.lean](https://github.com/strata-org/Strata/blob/main/StrataLaurel/Implementation/ModifiesClauses.lean); [paper](https://www.doc.ic.ac.uk/~pg/publications/FragosoSantos2018JaVerT.pdf); [paper](https://arxiv.org/pdf/2105.14769); [repo](https://github.com/GillianPlatform/Gillian); [PLDI 2014, tables 5 and 6](https://www.trustworthy.systems/publications/nicta_full_text/7629.pdf); [case study](https://arxiv.org/pdf/2107.08824); [manual](https://epfl-lara.github.io/stainless/imperative.html); [Uniqueness is Separation, 2026](https://arxiv.org/pdf/2602.06386); [Racordon et al. 2022](https://www.jot.fm/issues/issue_2022_02/article2.pdf); [site source](https://github.com/hylo-lang/hylo-lang.github.io/blob/main/index.md); [thesis](https://thesis.unipd.it/retrieve/c1ccf1f6-8073-4b42-abb7-51af9e3518a2/thesis-pdfA.pdf); [AFP theory](https://isa-afp.org/browser_info/current/AFP/AutoCorres2/open_struct.html); [JFP 2021](https://doi.org/10.1017/S095679682100023X); [Cheung et al.](https://arxiv.org/pdf/2112.05964v1); [ST.lean, v4.34.0](https://github.com/leanprover/lean4/blob/v4.34.0/src/Init/System/ST.lean); [4.35.0 notes](https://lean-lang.org/doc/reference/latest/releases/v4.35.0/); [manual](https://lean-lang.org/doc/reference/latest/The--vcgen--tactic/); [#12965](https://github.com/leanprover/lean4/pull/12965); [#14195](https://github.com/leanprover/lean4/pull/14195); [#14529](https://github.com/leanprover/lean4/pull/14529); [#16093](https://github.com/leanprover/lean4/pull/16093); [#16254](https://github.com/leanprover/lean4/pull/16254); [vcgenSepLogic.lean](https://github.com/leanprover/lean4/blob/v4.34.0/tests/elab/vcgenSepLogic.lean); [docs](https://github.com/verse-lab/velvet/blob/main/docs/doc.md).

**Classes, generics, functions, exceptions** (81). [Lean 4](https://github.com/leanprover/lean4/releases); [Dafny](https://github.com/dafny-lang/dafny/releases); [Aeneas](https://github.com/AeneasVerif/aeneas); [Stainless](https://github.com/epfl-lara/stainless/releases); [hax](https://github.com/cryspen/hax/releases); [Nagini](https://github.com/marcoeilers/nagini/releases); [Verus](https://github.com/verus-lang/verus/releases); [OpenJML](https://github.com/OpenJML/OpenJML/releases); [Creusot](https://github.com/creusot-rs/creusot/releases); [KeY](https://github.com/KeYProject/key/releases); [Strata Laurel](https://github.com/strata-org/Strata); [LemmaScript](https://github.com/midspiral/LemmaScript); [PastaLean](https://arxiv.org/abs/2610.34205); [Laurel User Guide, "Overriding and dynamic dispatch"](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelUserGuide.lean); [Implementor Guide](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelImplementorGuide.lean); [KeY Book ch. 9](https://formal.iti.kit.edu/~schmitt/Chapter-9-Modular.pdf); [KeY Java coverage](https://keyproject.github.io/key-docs/user/features/java-coverage/); [Dafny Ref §5.9.2](https://github.com/dafny-lang/dafny/blob/master/docs/DafnyRef/Types.md); [Release notes](https://github.com/dafny-lang/dafny/blob/master/RELEASE_NOTES.md); [dafny#1588](https://github.com/dafny-lang/dafny/issues/1588); [subtyping test](https://github.com/marcoeilers/nagini/blob/master/tests/functional/verification/test_behavioural_subtyping.py); [super test](https://github.com/marcoeilers/nagini/blob/master/tests/functional/verification/test_super.py); [isinstance test](https://github.com/marcoeilers/nagini/blob/master/tests/functional/verification/test_isinstance.py); [analyzer.py](https://github.com/marcoeilers/nagini/blob/master/src/nagini_translation/analyzer.py); [Inheriting Specifications](https://www.openjml.org/tutorial/InheritingSpecifications); [The Spec# Experience](https://www.microsoft.com/en-us/research/wp-content/uploads/2011/06/krml196.pdf); [Signature inheritance](https://github.com/verus-lang/verus/blob/main/source/docs/guide/src/reference-signature-inheritance.md); [Features](https://github.com/verus-lang/verus/blob/main/source/docs/guide/src/features.md); [#3502](https://github.com/verus-lang/verus/issues/3502); [#3164](https://github.com/verus-lang/verus/issues/3164); [#3557](https://github.com/verus-lang/verus/issues/3557); [Imperative](https://github.com/epfl-lara/stainless/blob/main/core/src/sphinx/imperative.rst); [Laws](https://github.com/epfl-lara/stainless/blob/main/core/src/sphinx/laws.rst); [CHANGELOG](https://github.com/creusot-rs/creusot/blob/master/CHANGELOG.md); [Traits.lean](https://github.com/AeneasVerif/aeneas/blob/main/tests/lean/Traits.lean); [Dyn.lean](https://github.com/AeneasVerif/aeneas/blob/main/tests/lean/Dyn.lean); [Primitives.lean](https://github.com/AeneasVerif/aeneas/blob/main/backends/lean/Aeneas/Std/Primitives.lean); [#1500](https://github.com/AeneasVerif/aeneas/issues/1500); [#1343](https://github.com/AeneasVerif/aeneas/issues/1343); [PastaLean §2.2, A.11](https://arxiv.org/pdf/2610.34205); [TS handbook](https://www.typescriptlang.org/docs/handbook/type-compatibility.html); [hax Lean input language](https://github.com/cryspen/hax/blob/main/docs/manual/lean/input-language.md); [Closures.lean](https://github.com/AeneasVerif/aeneas/blob/main/tests/lean/Closures.lean); [README](https://github.com/AeneasVerif/aeneas/blob/main/README.md); [Move Prover paper §3.3](https://arxiv.org/pdf/2110.08362); [SPEC.md](https://github.com/midspiral/LemmaScript/blob/main/SPEC.md); [DESIGN_LS_IN_LS.md](https://github.com/midspiral/LemmaScript/blob/main/DESIGN_LS_IN_LS.md); [Verifiable Scala, "Equality"](https://github.com/epfl-lara/stainless/blob/main/core/src/sphinx/verifiablescala.rst); [Designer Guide](https://github.com/strata-org/Strata/blob/main/docs/verso/LaurelDesignerGuide.lean); [KeY generics](https://keyproject.github.io/key-docs/user/projects/generics/); [fn_ptr_generic.rs](https://github.com/AeneasVerif/aeneas/blob/main/tests/src/fn_ptr_generic.rs); [hax language](https://github.com/cryspen/hax/blob/main/docs/manual/input-language/language.md); [Verus closures](https://github.com/verus-lang/verus/blob/main/source/docs/guide/src/exec_closures.md); [Verus functions as values](https://github.com/verus-lang/verus/blob/main/source/docs/guide/src/exec_funs_as_values.md); [Dafny lambdas](https://github.com/dafny-lang/dafny/blob/master/docs/DafnyRef/Expressions.md); [Cameleer](https://arxiv.org/pdf/2104.11050); [LemmaScript DESIGN](https://github.com/midspiral/LemmaScript/blob/main/DESIGN.md); [Wolff et al., OOPSLA 2021](https://pm.inf.ethz.ch/publications/WolffBilyMathejaMuellerSummers21.pdf); [Specification and verification of closures, 2010](https://doi.org/10.3929/ethz-a-006843251); [OpenJML exceptions](https://www.openjml.org/tutorial/SpecifyingExceptions); [wiki](https://github.com/marcoeilers/nagini/wiki); [test](https://github.com/marcoeilers/nagini/blob/master/tests/functional/verification/test_exception.py); [Lean reference, Predicate Transformers](https://lean-lang.org/doc/reference/latest/The--mvcgen--tactic/Predicate-Transformers/); [SUBSET.md](https://github.com/midspiral/LemmaScript/blob/main/SUBSET.md); [ARCHITECTURE_NARROWING.md](https://github.com/midspiral/LemmaScript/blob/main/ARCHITECTURE_NARROWING.md); [Nagini, CAV 2018](https://pm.inf.ethz.ch/publications/EilersMueller18.pdf); [test_union_types.py](https://github.com/marcoeilers/nagini/blob/master/tests/functional/verification/test_union_types.py); [Lean reference, Recursive Definitions](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/); [v4.17.0, 2025-03-03](https://github.com/leanprover/lean4/releases/tag/v4.17.0); [lean4#16987](https://github.com/leanprover/lean4/issues/16987); [lean4#16887](https://github.com/leanprover/lean4/issues/16887); [lean4#17078](https://github.com/leanprover/lean4/issues/17078); [#17087](https://github.com/leanprover/lean4/issues/17087); [ITree.lean](https://github.com/AeneasVerif/aeneas/blob/main/backends/lean/Aeneas/Data/Coinductive/ITree.lean); [#1622](https://github.com/AeneasVerif/aeneas/pull/1622); [Termination](https://github.com/creusot-rs/creusot/blob/master/guide/src/termination.md); [exec_termination](https://github.com/verus-lang/verus/blob/main/source/docs/guide/src/exec_termination.md); [Specifications](https://github.com/dafny-lang/dafny/blob/master/docs/DafnyRef/Specifications.md); [Introduction](https://github.com/epfl-lara/stainless/blob/main/core/src/sphinx/intro.rst); [release notes](https://lean-lang.org/doc/reference/4.33.0-rc1/releases/v4.31.0/); [compare](https://github.com/leanprover/lean4/compare/v4.37.0...v4.38.0-rc2).

**Numbers and libraries** (85). [lean4 #14079](https://github.com/leanprover/lean4/pull/14079); [lean4 #14091](https://github.com/leanprover/lean4/pull/14091); [v4.33.0 source](https://github.com/leanprover/lean4/blob/v4.33.0/src/Init/Data/Float/Model/Float.lean); [releases](https://github.com/leanprover/lean4/releases); [source](https://github.com/leanprover/lean4/blob/v4.34.0/src/Init/Data/Float/Model/Float.lean); [lean4 #14180](https://github.com/leanprover/lean4/pull/14180); [lean4 #14110](https://github.com/leanprover/lean4/pull/14110); [master source](https://github.com/leanprover/lean4/blob/master/src/Init/Data/Float/Float.lean); [lean4 #17261](https://github.com/leanprover/lean4/pull/17261); [#17235](https://github.com/leanprover/lean4/pull/17235); [#17236](https://github.com/leanprover/lean4/pull/17236); [#15989](https://github.com/leanprover/lean4/pull/15989); [lean4 #15823](https://github.com/leanprover/lean4/pull/15823); [v4.34.0 core source](https://github.com/leanprover/lean4/tree/v4.34.0/src/Init/Data/Float); [repo](https://github.com/lean-dojo/FloatLib); [paper](https://arxiv.org/abs/2609.19352); [repo](https://github.com/kim-em/lean-hardware-float); [repo](https://github.com/Beneficial-AI-Foundation/FloatSpec); [repo](https://github.com/opencompl/fp-lean); [repo](https://github.com/tunnellm/lean-ieee754); [repo](https://github.com/josephmckinsey/Flean); [mathlib4 #44425](https://github.com/leanprover-community/mathlib4/pull/44425); [paper, Table 4](https://arxiv.org/pdf/2609.19352); [TRUST.md](https://github.com/lean-dojo/FloatLib/blob/main/TRUST.md); [Rocq manual](https://rocq-prover.org/doc/master/refman/language/core/primitive.html); [Flocq and Gappa](https://hal.archives-ouvertes.fr/hal-03233227); [Gappa paper](https://arxiv.org/pdf/0801.0523); [#6323](https://github.com/dafny-lang/dafny/pull/6323); [#6400](https://github.com/dafny-lang/dafny/pull/6400); [releases](https://github.com/dafny-lang/dafny/releases); [#6415](https://github.com/dafny-lang/dafny/pull/6415); [#6514](https://github.com/dafny-lang/dafny/pull/6514); [#2229](https://github.com/verus-lang/verus/pull/2229); [example](https://github.com/verus-lang/verus/blob/main/examples/float.rs); [float.rs](https://github.com/creusot-rs/creusot/blob/master/creusot-std/src/std/float.rs); [feature list](https://github.com/model-checking/kani/blob/main/docs/src/rust-feature-support.md); [intrinsics](https://github.com/model-checking/kani/blob/main/docs/src/rust-feature-support/intrinsics.md); [WP manual](https://www.frama-c.com/download/frama-c-wp-manual.pdf); [README](https://github.com/marcoeilers/nagini); [paper, Table 2](https://arxiv.org/pdf/2101.08733); [paper, Fig. 7](https://inria.hal.science/hal-01522770); [issue 828](https://github.com/AeneasVerif/aeneas/issues/828); [proposal-decimal](https://github.com/tc39/proposal-decimal); [lean-decimals](https://github.com/jessealama/lean-decimals); [ECMA-262 §6.1.6.1.9-11](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html); [§21.2.2](https://tc39.es/ecma262/multipage/numbers-and-dates.html); [Std BVDecide](https://lean-lang.org/doc/api/Std/Tactic/BVDecide/Syntax.html); [ryu-lean4](https://github.com/lexicone42/ryu-lean4); [shortest-decimal](https://github.com/lexicone42/shortest-decimal); [verify-rust-std](https://github.com/model-checking/verify-rust-std); [survey, 2026](https://arxiv.org/abs/2603.06581); [ECMA-262 §22.1.3.29](https://tc39.es/ecma262/multipage/text-processing.html); [core source](https://github.com/leanprover/lean4/blob/v4.34.0/src/Init/Data/String/Modify.lean); [unicode-lean](https://github.com/jpyxal-straylight/unicode-lean); [Dafny manual](https://dafny.org/latest/DafnyRef/DafnyRef); [Cedar paper](https://arxiv.org/html/2407.01688v1); [repo](https://github.com/LindenRegex/Warblre); [paper](https://arxiv.org/pdf/2403.11919); [paper](https://arxiv.org/abs/2507.13091); [repo](https://github.com/LindenRegex/Linden); [organisation](https://github.com/LindenRegex); [repo](https://github.com/pandaman64/lean-regex); [repo](https://github.com/bergmannjg/regex); [repo](https://github.com/ezhuchko/extended-regexes); [proposal-temporal](https://github.com/tc39/proposal-temporal); [Std.Time source](https://github.com/leanprover/lean4/tree/v4.34.0/src/Std/Time); [guide](https://verus-lang.github.io/verus/guide/calling-unverified-from-verified.html); [guide](https://github.com/viperproject/prusti-dev/blob/master/docs/user-guide/src/verify/external.md); [changelog](https://github.com/creusot-rs/creusot/blob/master/CHANGELOG.md); [guide](https://github.com/creusot-rs/creusot/blob/master/guide/src/erasure.md); [stubbing](https://github.com/model-checking/kani/blob/main/docs/src/reference/experimental/stubbing.md); [contracts](https://github.com/model-checking/kani/blob/main/docs/src/reference/experimental/contracts.md); [std-models.md](https://github.com/AeneasVerif/aeneas/blob/main/documentation/std-models.md); [paper](https://arxiv.org/pdf/2612.15270); [AWS blog](https://aws.amazon.com/blogs/opensource/lean-into-verified-software-development); [paper](https://arxiv.org/pdf/2407.01688); [ops.rs](https://github.com/verus-lang/verus/blob/main/source/vstd/std_specs/ops.rs); [ITrees](https://arxiv.org/pdf/1906.00046); [server](https://arxiv.org/pdf/1811.11911); [guarded ITrees, POPL 2024](https://pure.au.dk/ws/files/451737119/3632854.pdf); [paper](https://doi.org/10.1145/3632916); [Std.Time source](https://github.com/leanprover/lean4/blob/v4.34.0/src/Std/Time/DateTime/Timestamp.lean); [paper](https://cdn.amazon.science/c2/54/eb71939b4377b40b9f4af1cc12d0/scipub-approval152129-46591344-verifying-the-rust-standard-library.pdf); [std_specs](https://github.com/verus-lang/verus/tree/main/source/vstd/std_specs); [README](https://github.com/AeneasVerif/aeneas).

**JavaScript semantics and `any`** (68). [S5 paper, fig. 3](https://cs.brown.edu/~sk/Publications/Papers/Published/pclpk-s5-semantics/paper.pdf); [repo](https://github.com/brownplt/LambdaS5); [One Year On, table 1](https://www.doc.ic.ac.uk/~pg/publications/Gardner2015Trusted.pdf); [repo](https://github.com/jscert/jscert); [paper](https://fsl.cs.illinois.edu/publications/park-stefanescu-rosu-2015-pldi.pdf); [repo](https://github.com/kframework/javascript-semantics); [paper](https://www.doc.ic.ac.uk/~pg/publications/FragosoSantos2018JaVerT.pdf); [Gillian part II](https://arxiv.org/pdf/2105.14769); [repo](https://github.com/GillianPlatform/Gillian); [README](https://github.com/es-meta/esmeta); [paper](https://arxiv.org/html/2403.11919v3); [repo](https://github.com/lakatos-ts/thales/tree/a0870a29a); [results.md](https://github.com/lakatos-ts/thales/blob/a0870a29a/test262/results.md); [Value.lean](https://github.com/lakatos-ts/thales/blob/a0870a29a/Tarski/Value.lean); [Validate.lean](https://github.com/lakatos-ts/thales/blob/a0870a29a/ThalesDsl/Validate.lean); [README](https://github.com/cristianoc/TScert/blob/ef8c0f0e6/README.md); [DESIGN, trust surface](https://github.com/cristianoc/TScert/blob/ef8c0f0e6/docs/DESIGN.md#trust-surface); [SUBSET](https://github.com/midspiral/LemmaScript/blob/767a7c841/SUBSET.md); [MODEL](https://github.com/midspiral/LemmaScript/blob/767a7c841/MODEL.md); [LANGUAGE](https://github.com/nathsou/ariadne/blob/5bd2d560d/docs/LANGUAGE.md); [README](https://github.com/nathsou/ariadne/blob/5bd2d560d/README.md); [CONTEXT](https://github.com/lakatos-ts/thales/blob/a0870a29a/CONTEXT.md); [subset](https://github.com/jessealama/thales/blob/main/docs/subset.md); [bounds](https://github.com/aidenybai/tla-ts/blob/59c20b02f/packages/website/docs/types-and-bounds.md); [limits](https://github.com/aidenybai/tla-ts/blob/59c20b02f/packages/website/docs/limits.md); [README](https://github.com/theoremts/theorem); [repo](https://github.com/Millillion/proofscript); [repo](https://github.com/monotykamary/gdp-wired); [paper, 4.1](https://arxiv.org/pdf/1604.02480); [repo](https://github.com/UCSD-PL/refscript); [README](https://github.com/ExpoSEJS/ExpoSE); [README](https://github.com/Samsung/jalangi2); [SOURCE-FRAGMENT](https://github.com/cristianoc/TScert/blob/ef8c0f0e6/docs/SOURCE-FRAGMENT.md); [extract-types.ts, line 1239](https://github.com/midspiral/LemmaScript/blob/767a7c841/tools/src/extract-types.ts); [SPEC](https://github.com/midspiral/LemmaScript/blob/767a7c841/SPEC.md); [Architecture](https://github.com/strata-org/Strata/blob/7523c9100/docs/Architecture.md); [organisation](https://github.com/strata-org); [test](https://github.com/strata-org/Strata/blob/7523c9100/StrataLaurel/Tests/UseCases/ThrowAnyValue.lean); [prelude](https://github.com/strata-org/Strata-Python/blob/aa90e1581/StrataPython/PythonRuntimeLaurelPart.lean); [PythonToDyn, section 14](https://github.com/strata-org/Strata-Python/blob/aa90e1581/docs/PythonToDyn.md); [paper, 2.4 and B.5](https://arxiv.org/pdf/2610.34205); [typeinfo.py](https://github.com/viperproject/nagini/blob/55d721316/src/nagini_translation/lib/typeinfo.py); [SOURCE-CONTRACTS](https://github.com/cristianoc/TScert/blob/ef8c0f0e6/docs/SOURCE-CONTRACTS.md); [JS guide](https://dafny.org/dafny/DafnyRef/integration-js/IntegrationJS); [Microsoft Research](https://www.microsoft.com/en-us/research/publication/safe-efficient-gradual-typing-typescript/); [Takikawa et al., section 6](https://www2.ccs.neu.edu/racket/pubs/popl16-tfgnvf.pdf); [paper](https://bhargavan.info/pubs/gradual-typing-embedded-securely-in-javascript-popl14.pdf); [paper](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ECOOP.2015.76); [arXiv v3](https://arxiv.org/pdf/2210.02428v3); [NSF copy](https://par.nsf.gov/biblio/10585410); [gvc0](https://github.com/gradual-verification/gvc0); [TSTest](https://users-cs.au.dk/~amoeller/papers/tstest/paper.pdf); [SOURCE-MODEL](https://github.com/cristianoc/TScert/blob/ef8c0f0e6/docs/SOURCE-MODEL.md); [DESIGN](https://github.com/nathsou/ariadne/blob/5bd2d560d/docs/DESIGN.md); [ECMA-262, OrdinaryOwnPropertyKeys](https://tc39.es/ecma262/#sec-ordinaryownpropertykeys); [ECMA-262, EnumerateObjectProperties](https://tc39.es/ecma262/#sec-enumerate-object-properties); [handbook, Type Compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html); [issue 12936](https://github.com/microsoft/TypeScript/issues/12936); [Design Goals](https://github.com/microsoft/TypeScript/wiki/TypeScript-Design-Goals); [releases](https://github.com/microsoft/TypeScript/releases); [Soundness example](https://www.typescriptlang.org/play/typescript/language/soundness.ts.html); [Everyday Types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions); [Object Types](https://www.typescriptlang.org/docs/handbook/2/objects.html#readonly-properties); [issue 13347](https://github.com/microsoft/TypeScript/issues/13347); [strictFunctionTypes](https://www.typescriptlang.org/tsconfig/#strictFunctionTypes); [issue 9998](https://github.com/microsoft/TypeScript/issues/9998); [LaurelDesignerGuide](https://github.com/strata-org/Strata/blob/7523c9100/docs/verso/LaurelDesignerGuide.lean); [SES README](https://github.com/endojs/endo/blob/HEAD/packages/ses/README.md).

**TLA+ and concurrency** (99). [TLC](https://github.com/tlaplus/tlaplus); [Explicit states; needs a finite constrained domain; any execution length](https://quint.sh/docs/model-checkers); [Apalache](https://github.com/apalache-mc/apalache); [no fairness or ENABLED in 2022](https://conf.tlapl.us/2022/PhilipOfftermattTemporalPropsApalache.pdf); [TLAPS](https://github.com/tlaplus/tlapm); [Support "only recently added" in 2022; no recursive operators then](https://arxiv.org/pdf/2211.07216); [Quint](https://github.com/quint-co/quint); [Alloy 6](https://alloytools.org/alloy6.html); [P](https://github.com/p-org/P); [PEx is exhaustive, PVerifier proves](https://p-org.github.io/P/advanced/pobserve/pobserve/); [Ivy](https://github.com/kenmcmil/ivy); [FizzBee](https://github.com/fizzbee-io/fizzbee); [plus probability and performance models](https://fizzbee.io/testing/); [Spin](https://github.com/nimble-code/Spin); [mCRL2](https://github.com/mCRL2org/mCRL2); [mu-calculus](https://www.mcrl2.org/web/index.html); [Event-B / Rodin](https://wiki.event-b.org/index.php/Rodin_Platform_3.10_Release_Notes); [13th workshop May 2026](https://wiki.event-b.org/index.php/Rodin_Workshop_2026); [Veil](https://github.com/verse-lab/veil); [Quint changelog](https://github.com/quint-co/quint/blob/main/CHANGELOG.md); [quint-check README](https://github.com/sequelcore/quint-check); [TLA+ Foundation](https://foundation.tlapl.us/industry/index.html); [P case studies](https://p-org.github.io/P/casestudies/); [arXiv 2607.13276](https://arxiv.org/pdf/2607.13276); [NSDI 2025](https://www.usenix.org/system/files/nsdi25-howard.pdf); [Konnov, arXiv 2612.06013](https://arxiv.org/pdf/2612.06013); [guide](https://github.com/verse-lab/veil/blob/main/docs/TemporalChecker-Guide.md); [TLA-Verus, arXiv 2610.14923](https://arxiv.org/pdf/2610.14923); [SysMoBench results reported in arXiv 2607.13092](https://arxiv.org/pdf/2607.13092); [Discrepancies found in every program studied](https://arxiv.org/abs/2404.16075v2); [MongoDB server: failed after ten weeks](https://mongodb.com/blog/post/engineering/conformance-checking-at-mongodb-testing-our-code-matches-our-tla-specs); [PGo: Modular PlusCal to Go](https://github.com/DistCompiler/pgo); [FoundationDB](https://apple.github.io/foundationdb/testing.html); [Loom](https://github.com/tokio-rs/loom); [Shuttle](https://github.com/awslabs/shuttle); [Coyote](https://github.com/microsoft/coyote); [Amazon Science](https://www.amazon.science/publications/using-lightweight-formal-methods-to-validate-a-key-value-storage-node-in-amazon-s3); [AWS](https://aws.amazon.com/blogs/storage/how-automated-reasoning-helps-us-innovate-at-s3-scale/); [TLA-ts](https://github.com/aidenybai/tla-ts); [LemmaScript](https://github.com/midspiral/LemmaScript); [lemmascript-quint](https://github.com/midspiral/lemmascript-quint); [A function with `await` "is unmodellable"](https://github.com/midspiral/LemmaScript/blob/main/SPEC.md); [quint-connect-ts](https://github.com/dearlordylord/quint-connect-ts); [FizzBee MBT](https://github.com/fizzbee-io/fizzbee/tree/main/mbt/lib/typescript); [tla-precheck](https://github.com/kingbootoshi/tla-precheck); [No arbitrary JavaScript, closures or side effects](https://github.com/kingbootoshi/tla-precheck/blob/main/docs/TECHNICAL_REFERENCE.md); [react-tla](https://github.com/kitten/react-tla); [everystate](https://github.com/mattzcarey/everystate); [fast-check scheduler](https://fast-check.dev/docs/advanced/race-conditions); [Chronos](https://github.com/sx4im/chronos); [Antithesis](https://antithesis.com/docs/reference/sdk/javascript_sdk.md); [NACD](https://drops.dagstuhl.de/storage/00lipics/lipics-vol333-ecoop2025/html/LIPIcs.ECOOP.2025.9/LIPIcs.ECOOP.2025.9.html); [types and bounds](https://tla-ts.com/docs/types-and-bounds.md); [limits](https://tla-ts.com/docs/limits.md); [separate models](https://tla-ts.com/docs/separate-models.md); [proving](https://tla-ts.com/docs/proving.md); [Codrops, 2026-12-19](https://tympanus.net/codrops/?p=131971); [raft-lemmascript](https://github.com/midspiral/raft-lemmascript); [retrospective](https://github.com/midspiral/raft-lemmascript/blob/main/RETROSPECTIVE.md); [Verus async](https://github.com/verus-lang/verus/pull/1993); [a pinning soundness report](https://github.com/verus-lang/verus/issues/3813); [Verus transition systems](https://verus-lang.github.io/verus/state_machines/); [Aeneas](https://github.com/AeneasVerif/aeneas); [`async fn` cannot be extracted today](https://github.com/AeneasVerif/aeneas/issues/1265); [Dafny](https://dafny.org/latest/DafnyRef/DafnyRef); [Nagini](https://github.com/viperproject/nagini); [termination and deadlock freedom](https://link.springer.com/10.1007/978-3-319-96145-3_33); [Gobra](https://github.com/viperproject/gobra); [IronFleet](https://www.microsoft.com/en-us/research/publication/ironfleet-proving-practical-distributed-systems-correct/); [Repository](https://github.com/microsoft/Ironclad); [Verdi](https://github.com/uwplse/verdi); [Grove](https://par.nsf.gov/biblio/10533353-grove-separation-logic-library-verifying-distributed-systems); [Iris-Lean](https://github.com/leanprover-community/iris-lean); [paper, Sept 2026](https://arxiv.org/abs/2609.24252); [CSLib](https://github.com/leanprover/cslib); [Lentil](https://github.com/verse-lab/Lentil); [TlaLink](https://github.com/microsoft/tlalink); [ECMA-262, Jobs](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html); [Gray, Crichton, Krishnamurthi, OOPSLA 2026](https://arxiv.org/pdf/2608.20677); [executable Redex model of JavaScript async](https://docs.racket-lang.org/oopsla26-async-await/index.html); [Loring, Marron, Leijen, DLS 2017](https://www.microsoft.com/en-us/research/publication/semantics-asynchronous-javascript/); [Madsen, Lhoták, Tip, OOPSLA 2017](https://plg.uwaterloo.ca/~olhotak/pubs/oopsla17b.pdf); [ESMeta](https://github.com/es-meta/esmeta); [Flanagan and Freund](https://arxiv.org/html/2407.08070v2); [Tran et al.](https://trustworthy.systems/publications/papers/Tran_PSK_25.pdf); [Civl](https://repositum.tuwien.at/handle/20.500.12708/18644); [Effect 4 Scheduler source](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/Scheduler.ts); [Xia et al., POPL 2020](https://arxiv.org/abs/1906.00046v2); [PolyFun](https://github.com/Verified-zkEVM/PolyFun); [stated correspondences between them](https://github.com/Verified-zkEVM/PolyFun/blob/main/docs/guides/computation-models.md); [CSLib](https://github.com/leanprover/cslib/blob/main/Cslib/Foundations/Control/Monad/Free/Effects.lean); [mit-plv/lean4-itree](https://github.com/mit-plv/lean4-itree); [HITrees](https://arxiv.org/abs/2510.14558); [boogie-org/lean-itrees](https://github.com/boogie-org/lean-itrees); [`coinductive` predicates since 4.25](https://lean-lang.org/doc/reference/stable/releases/v4.25.0/); [`partial_fixpoint`](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/); [Loom for Lean](https://github.com/verse-lab/loom); [iBuchi, Nov 2026](https://arxiv.org/abs/2611.27553); [Distributed DSL](https://github.com/verse-lab/veil/blob/main/docs/Distributed-DSL.md).

## Appendix L. Forms measured beside the real libraries

40 forms. Most repeat a row of appendices B to F; they are kept because they were measured a second time, in the setting of the three libraries. R1 is S2, R2 is T-P6-295 (filed later).

| ID | Form | Result | Code | Cause | Task | How common |
|---|---|---|---|---|---|---|
| R1 | `{ _tag: t as "A", v: 1 }`, then read `_tag` | **WRONG VALUE**: `t = "Q"`: Node `Q`, Lean `A` |  | the variant is chosen from the claimed type; recorded as cast assumption `a:cast.1` | T-P6-243 | medium |
| R2 | cross-module record with union field | extract, translate pass; **Lean rejects** |  | one copy of the type per module | none | high |
| R3 | class with generic base, mutable or private fields | refused at extract | E121, E122, E107 | `types/classes.ts:102-427` | none | high |
| R4 | constructor parameter property; `super(…)` in a derived constructor | refused at extract | E121 | same | none | high |
| R5 | `any` written or reached | refused at extract | E100 | `types/map-type.ts:101`, ADR-EL-006 (d) | none (T-P8-03 research) | high |
| R6 | `const m: Map<K, V> = new Map()` | refused at extract; `new Map<K, V>()` works | E100 | same; the `any` comes from the lib file's constructor overload | none | high |
| R7 | `out.push(x)` inside `forEach` | refused at extract; push in a `for` works | E313 / E302 | `lower/receiver-mutation.ts:96` | none | high |
| R8 | `o.n = 1` on a parameter | refused at extract | E314 | `lower/receiver-mutation.ts:313` | none | high |
| R9 | local `Date`, setter, then `d.getTime()` | extracted; with `+d` instead refused | E313 | `lower/receiver-mutation.ts:96`: `+d` counts as an escape | none | medium |
| R10 | `a === b` on objects | refused at extract | E303 | `ownership/identity.ts:95` | none | high |
| R11 | `x == null` on `string \| null \| undefined` | refused at extract | E200 | operands must be one primitive type | none | high |
| R12 | optional field that is also `null` | refused at extract | E123 | `types/map-type.ts:423` | none | high |
| R13 | `[a: string, c?: string]` read | refused at extract | E115 | `types/structural.ts:52` | none | medium |
| R14 | `for (const [k, v] of m)` | refused at extract | E230 | `lower/stmt.ts:1271` | none | high |
| R15 | `Math.max(...xs)` | refused at extract | E214 | `lower/expr.ts:205` | none | high |
| R16 | `"a" in o` | refused at extract | E201 | `lower/expr.ts:3154` | none | medium |
| R17 | `string[] \| Set<string>` with `Array.isArray` | refused at extract | E103 | `types/schema.ts:232` | none | medium |
| R18 | `` `${a}` `` with `a: string \| number` | refused at extract | E219 | `lower/expr.ts:2950` | none | high |
| R19 | `((x) => x + 1)(a)` | refused at extract | E213 | callee must be a name | none | medium |
| R20 | `b = c = a` as a statement | extracted; an assignment as a value elsewhere refused | E215 | `lower/stmt.ts:687` | none | medium |
| R21 | function declared inside a function | refused at extract | E232 | `lower/stmt.ts:201` | none | high |
| R22 | `case undefined:` | refused at extract | E235 | `lower/stmt.ts:1075` | none | low |
| R23 | `let m;` typed by assignments | refused at extract | E100 | `types/map-type.ts` | none | medium |
| R24 | `filter(Boolean)` | refused at extract | E213 | built-in as a value | none | high |
| R25 | `new RegExp(…)`; named groups; lookbehind | refused at extract | E205, E214/E247, E247 | `lower/expr.ts:2121` | none | medium |
| R26 | module `let` or cache | refused at extract | E231, E244 | `lower/module.ts:1743`, `module-init.ts:1453` | none | high |
| R27 | `namespace` with values | refused at extract | E242 | `types/classes.ts:96` | none | low |
| R28 | `Intl.*` | refused at extract | E205, E230 | `lower/expr.ts:2121` | none | medium |
| R29 | `JSON.stringify(o)`, `Object.keys(o)` on a parameter | refused at extract; `Object.entries(record)` works | E305 | spec 007 R-Exact: extra keys may exist | none | high |
| R30 | `console.log(s)` | refused at extract | E214 | unknown external; the model would treat two calls as equal | none | high |
| R31 | `return Promise.all(…)` not awaited | refused at extract | E406 | awaited where created only | none | high |
| R32 | `fetch(u)`, `setTimeout` | refused at extract | E118, E407 | recursive lib type; sequential model | none | high |
| R33 | `function*` | refused at extract | E238 | only inside a registered adapter | none | low |
| R34 | `encodeURIComponent(s)` | refused at extract | E213 | ambient value | none | medium |
| R35 | `Math.random()` | refused at extract | E214 | not a function of its arguments (T-P6-89) | none | medium |
| R37 | string `slice`, `join`, `replace`, … | extracted, translated, **opaque** |  | Finding E | none | high |
| R38 | `a + 0.1`, `Math.round(c * 1.2)`, `a / 2 > 1`, `n / 3 === n / 3` | works in Lean, but evaluates to the model fault `nonIntegral` |  | spec 006: a fraction has no value | none | high |
| R39 | `1e8 * 1e8` | works in Lean, model fault `unsafeNumber` (Node 10000000000000000) |  | spec 006: safe integers only | none | low |
| R40 | `xs[0]! + 1` on `[]` | works in Lean, model fault `unsupported` (Node `NaN`) |  | assumption `nonNull` | none | high |
| R42 | file named `shapes.ts` | refused at translate | E510 | reserved module name | none | low |
