# EL-COMP-008 — TSL diagnostic registry

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-008 |
> | Revision | 1.43 |
> | Effective Date | 2026-10-04 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.43 (2026-10-10): CCR-EL-231 — T-CHK-16 (C09.14, C09.22; D-09) registers `TSL-E006` in the loader block (it was reserved): a project source nested deeper than the front reads. Every pass over a program recurses on its syntax, so a source nested a few hundred levels (a call chain, a left-nested sum or concatenation, parentheses, nested array, object or function literals, an `else if` ladder, nested generic types) overflowed the JavaScript stack with `RangeError: Maximum call stack size exceeded` (which also left the native checker's request channel half read, so the next call failed with a decoding error) and took the native checker cubic time (a 200-deep nested array literal takes seconds, a 400-deep one minutes). The loader measures the syntactic depth of every project source before the checker or any pass runs and refuses the project at the first node past 256 levels, located, as `TSL-E005` refuses a source outside the root. The deepest file of the qadi core nests 44 levels and the deepest of this repository's packages 36. Producer `packages/front/src/nesting.ts`, thrown as `ProjectRefusal` by `withProject`; tests `packages/front/test/scale-sweep.test.ts` and `packages/cli/test/scale-bound.test.ts`. |
> | Change History | 1.42 (2026-10-10): CCR-EL-232 — T-OUT-18 (C10.15; D-05) extends `TSL-E502` to a module constant, a pure-term initialiser included, that reads a constant of the same module declared after it (a temporal dead zone: JavaScript throws a `ReferenceError` when the module loads, while Lean, ordering callee-first, would give a value). The read counts when it runs at load: directly, in a record field, array item or operand, or in a function or lambda that the initialiser calls or passes to a call; a lambda that is only stored does not run, so a read in it is not one. The detail names the later constant (and the function it was reached through). The example and the fix column name the form. |
> | Change History | 1.41 (2026-10-10): CCR-EL-228 — T-OUT-15 (C10.12; D-05) narrows `TSL-E502` to the module constant whose initialiser needs a monadic step and is not a total, pure value: a call of a function that may throw, has a library effect, reaches an unmodelled external, writes into a parameter, is recursive or has a `while` loop, or that is declared after the constant (a temporal dead zone in JavaScript); a computation whose type holds a function; and a constant that meets a function-typed record field. A call of a total, pure, non-recursive module function, and the arithmetic of constants, is a value now: the `def` runs the `JsResult Empty` computation and extracts it (`Option.get`, with `rfl` as the proof that it completes). The detail names the call and the reason. A computation that leaves the verified model (`2 ** 60`, `1 / 2`, a loop past Lean's recursion depth) fails the `rfl` proof: a Lean elaboration error at the constant, never a different value (located refusal: T-OUT-17). The example and the fix column say which form is still refused.
> | Change History | 1.40 (2026-10-08): CCR-EL-226 — T-CHK-34 (C09.34; D-05) states what `TSL-E235` refuses and narrows it to a clause that can reach its end. A `switch` clause that every path leaves is not a fall-through: a `try` whose block and handler both leave (return, throw, `break`, `continue`, a jump out of it), or whose `finally` leaves; a nested `switch` that has a `default` and whose clauses all leave with no `break` of that nested switch (a `break` leaves the nested switch and continues after it, so it completes the clause); `while (true)`, `for (;;)` and `do … while (true)` with no `break` that targets the loop; statements after a statement that cannot complete are dead. They were refused "this case falls through" although no path reaches their end (the predicate knew only a trailing jump and an `if` whose branches both jump). Every other shape stays "can complete" (a loop with another test, `for…of`, a `do … while` whose test is not the literal `true`, a nested `switch` without a `default`, a `try` whose handler or block falls out), so the answer is never less conservative than JavaScript. The row also names the clauses the code has refused since T-P0-52 and T-CHK-32 (a non-empty `case`; a `default` above another clause, an empty one included) and the label rule it has always refused with (T-CHK-33 narrowed it): a `case` label is a string, boolean, `null` or integer literal, an integer possibly with a leading `-`; `NaN`, `Infinity`, `undefined`, a constant, `+1`, `~1` and a cast are refused. |
> | Change History | 1.39 (2026-10-08): CCR-EL-227 — T-CHK-35 (C09.35; D-09) registers `TSL-E218`, the refusal of a numeric literal that is not a finite double (`1e999`, `2e308`, `0.1e1000`, a binary or hex literal past 2^1024, in any position: a value, an operand, a `case` label, an initializer, a default, a type). JavaScript reads such a literal as an infinity, but the native checker cannot hand out the type of one (its value is `+Inf`, which the JSON response cannot carry), so every query that returns the type panics. Before, a declaration that spelled the literal was refused `TSL-E241` ("the checker panicked"), and a literal in an alias, interface or enum (or a type naming one) ended the extraction of the whole project in an uncaught panic. Now the declaration that spells the literal is refused `TSL-E218`, located at the literal and naming it, before any checker query about it; a declaration that depends on one (a constant, alias, parameter, member or call result typed by it) is refused `TSL-E218` with the cause (the code names the permanent condition, not a generic panic), and the rest of the project is extracted. A literal that is a property NAME (`{ 1e999: 1 }`, `interface I { 1e999: number }`) is a key, not a value, and stays supported. `Infinity` and `-Infinity` are the supported spellings (`JsNum.posInf` / `negInf`). No other code, row or behaviour changes. |
> | Change History | 1.38 (2026-10-08): CCR-EL-225 — T-FLOW-16 (C01.12; D-02 Decision 6) makes `x as T` over an option to its payload convert: the `assumeCast` unwrap of `TSL-E512` is no longer only the non-null assertion's. An `as` cast whose operand is `T | undefined` (or `T | null`) and whose target is `T` unwraps through `getDM` exactly like `x!`, so `none` is a model failure (`TsLean.failModel TsLean.ModelError.unsupported`) and the cast keeps its recorded `cast` assumption (ASSUMED). The example column no longer lists the `as` cast of an option as a refusal; an option flowing to its payload with no assertion is still refused. No code is added or removed. |
> | Change History | 1.37 (2026-10-07): CCR-EL-199 — T-CHK-12 (C09.10; D-09) registers `TSL-E005` in the loader block (it was reserved). A project whose configuration or source graph leaves the repository root (the tsconfig itself, an `include` or `files` entry, a relative import, a `paths`-mapped import) used to stop the run with `ts-lean internal error: source file is outside repository root` (or `project path is outside repository root`) from the first span built; the root is the unit of path identity (spans, source maps, declaration ids are repository-relative), so it is never widened silently and the project is refused at load instead, located at the tsconfig, naming each offending file relative to the root's parent. Library and `node_modules` files are not project sources and stay filtered. `TSL-E003` is now emitted for a tsconfig TypeScript could not open (it was `ts-lean internal error: TypeScript did not open project`). `TSL-E004` (a requested file outside the project) is the opposite direction and is unchanged. `TSL-E006`–`TSL-E009` stay reserved. |
> | Change History | 1.36 (2026-10-06): CCR-EL-216 — T-OUT-03 (C05.6; D-05 Decision 7, D-10 §9) rebuilds backward functions as a mode of the main emitter and deletes the dormant `backward.ts`, so `TSL-E501` narrows to what the mode still refuses: a mutated parameter that is not proven uniquely owned (spec 007 §4) or that escapes (§3), and a function that passes its own parameter at a mutated position of a backward function without being a backward function over it. The fix column no longer promises that in-place updates are carried "once backward functions land": a function whose written parameters are all owned is emitted, and its caller writes the parameters back (an index write stays `TSL-E500`, a write-back inside a `try` stays `TSL-E505`). Review of the same change adds `TSL-E500` refusals at the call and lambda level (and widens the lambda write-back refusal to the lambda's own parameter, whose update would not reach the lambda's caller), no new code: a lambda that can throw, built inside a backward function before a write to a mutated parameter (its throw would carry the post-state at its creation, where JavaScript keeps the later write), and a call of a backward function that passes the same local, or a place inside another, at two mutated positions (the two write-backs would overwrite one another). |
> | Change History | 1.35 (2026-10-06): CCR-EL-211 — T-BLT-08 (C03.5, C03.11; fulfils T-P2-59) adds the constructor-argument details of `TSL-E205`: `new Map(...)` and `new Set(...)` with an argument that is not a modelled form (a string, an iterator or other non-array iterable, an undefined/null/optional argument, a mismatched element type) are refused with the argument's kind in the message. |
> | Change History | 1.34 (2026-10-05): CCR-EL-206 — T-CHK-06 (C09.2; T-P0-67) admits fixed tuples. `TSL-E115` now refuses exactly the tuples with an optional, rest or variadic member (its message names the first such member's kind and index) and a tuple whose member kinds cannot be read; a fixed tuple is mapped. `TSL-E500` is the refusal of the positions where a tuple meets an operation that would treat it as a list or a record: a read at a computed index (the members have different types), a `for…of`, an array row or external with a tuple receiver, `concat` with a tuple argument, `flat` over tuple elements, `===`/`!==`, a spread inside a tuple literal or of a tuple into an object, `.member` other than `length`, and `?.` over a tuple. A tuple converting to an array, or to a tuple of other member types, is `TSL-E512` (no conversion). A rest parameter typed by a fixed tuple (a declaration, a lambda, or a function type `(...a: [A, B]) => R`) is `TSL-E230`: a call passes the members as separate arguments. No new code. |
> | Change History | 1.33 (2026-10-05): CCR-EL-200 — T-VAL-05 narrows `TSL-E509`: a value thrown under the opaque error carrier is refused only when its type has no `tsl-value/0` form (`null`, `bigint`, a function, an option whose none is `null`, an alias-only cycle, or a refused declaration), with the form's own reason as the detail. A record, a union and a tuple, and lists, options and maps of them, are thrown as their encoding by the module's `<Module>.Codec` (EL-COMP-009 revision 1.7, §7.3). `TSL-E510` also refuses a module whose Lean module is `<Root>.<M>.Codec` (compared exactly: `p/CODEC.ts` is another namespace) when a name that module declares (function, constant or type) is a name the codecs of module `<M>` define there: `enc_<site>`, `dec_<site>` and, for a union or a record holding one, `encS_<site>`, spelled by the codec emitter, for each record and union that has a codec (found by review: `p.ts` with a record `R` and `p/codec.ts` with a function `enc_Record_R`; Lean reported "already declared" only in the corpus build). The message names the clashing names. A holder with only an enum or an alias, a record whose codec is refused, or a pair with no common name is not refused; a module another layout problem refuses is reported once, by that problem. 1.31 (2026-10-05): CCR-EL-196 — T-FLOW-05 (C01.1, C01.6, C01.10; D-02 Decision 6) registers `TSL-E512`. The translator converted a value to a declared type at nine hand-picked sites (`coerceTo`) and left every other site "to Lean's own unification", which emitted ill-typed Lean wherever a record, a variant, an option or a function value crossed one (a whole-local assignment, a `spreadMerge` property, a logic operand, an array item, an optional slot, a variant record of a separate declaration into its union, a non-null assertion over an option). `convert.ts` is now the one place a conversion is emitted, applied once per flow site that `programFlows` enumerates; a value whose type has no conversion to its site's target refuses the declaration with `TSL-E512`, located at the declaration and naming the site's rule and path. The non-null assertion `x!` lowers to the value it asserts (`none` is a model failure, never an `Option` left where a `T` is required). |
> | Change History | 1.32 (2026-10-05): CCR-EL-201 — T-BLT-05 names the catalogue as the source of `TSL-E310`'s reflected realm operations: the `facts.realm` of the built-in catalogue's rows, checked early in `lower/expr.ts#lowerCall` (message: `ownership/realm.ts#realmOperationRefusal`), replaces the `REALM_REFUSED` set (EL-COMP-007 revision 1.11 §10). No code or condition changes. |
> | Change History | 1.31 (2026-10-05): CCR-EL-196 — T-FLOW-05 (C01.1, C01.6, C01.10; D-02 Decision 6) registers `TSL-E512`. The translator converted a value to a declared type at nine hand-picked sites (`coerceTo`) and left every other site "to Lean's own unification", which emitted ill-typed Lean wherever a record, a variant, an option or a function value crossed one (a whole-local assignment, a `spreadMerge` property, a logic operand, an array item, an optional slot, a variant record of a separate declaration into its union, a non-null assertion over an option). `convert.ts` is now the one place a conversion is emitted, applied once per flow site that `programFlows` enumerates; a value whose type has no conversion to its site's target refuses the declaration with `TSL-E512`, located at the declaration and naming the site's rule and path. The non-null assertion `x!` lowers to the value it asserts (`none` is a model failure, never an `Option` left where a `T` is required). |
> | Change History | 1.30 (2026-10-04): CCR-EL-195 — T-OUT-04 (C10.3, documentation half; D-05 Decisions 3 and 5) names the real producers of `TSL-E507` and `TSL-E511`. The translator block said that `funs.ts` "closes `TSL-E507` over the module" and, through the transitional whole-program view of T-P2-55, over the whole program, and that `translateModules` in `emit.ts` returns the `TSL-E511` project refusal; none of these exists after T-REF-01 and T-OUT-01. Both refusals are one fixpoint by declaration id over the program reference graph, `ProgramIndex.link` in `packages/translate/src/program.ts` (`Linked`), reached through the one entry `translate()` in `packages/translate/src/translation.ts`, which also places the refusal line and returns the project refusals as `Translation.projectRefusals`. Prose only: no code, row, example or behaviour changes. |
> | Change History | 1.29 (2026-10-04): CCR-EL-193 — T-NAME-01 (C05.3) moves the producer of the Lean-layout half of `TSL-E510`, and of the type-only-cycle project refusal of `TSL-E511`, into the translator. The check lived in `packages/cli/src/corpus.ts` (`leanLayoutProblems`, with its own copy of the module-name spelling that `layout.ts` also held), and the translator read its root namespace from a module-global. `LeanNames.layoutProblems` (`packages/translate/src/lean-names.ts`), a function of the modules and the root namespace of one translation, is now the producer, and `translateModules(modules, { root })` returns it, with the `TSL-E511` cycles, as `projectRefusals`; the CLI (`leanCorpusFiles`) turns them into the located diagnostics, with the same codes, messages and spans, byte for byte. The other half of `TSL-E510`, two modules mapping to one TSIR document, stays with `tsirGoldenFiles` (it is about TSIR files, not Lean). No code is added, no message changes, and no behaviour changes: a wording change to the producers. |
> | Change History | 1.28 (2026-10-04): CCR-EL-191 — T-CHK-10 (C09.8) decodes the binding kind of a `for…of` head. `TSL-E231` now also covers `for (var x of xs)`: the head was read with no binding-kind decode, so a `var` head whose variable is never read after the loop was extracted, and one that is read was refused only by accident as `TSL-E213`. It is refused as `var`, located at the loop. A `let` head whose body assigns the binding stays modelled (checked against Node on the Lean oracle). No new code. | 1.27 (2026-10-04): CCR-EL-189 — T-CHK-09 (C09.7) registers `TSL-E245`, the refusal of `using` and `await using` inside a function body. `lowerDeclarationList` tested the declaration-list flags with `flags & 2` (`Const`), and `await using` carries `Using | Const`, so `await using r = open()` in a body lowered as a `const`: the disposal and its `await` that Node runs at the end of the block were silently dropped (plain `using` was refused with the `var` text of `TSL-E231`, which names the wrong construct). Module level already refused both (`TSL-E242`). A body now refuses both forms, a `for (using x = …;;)` initialiser and a `for (using x of …)` / `for (await using x of …)` head, located at the statement, with `TSL-E245`; `TSL-E231` is `var` only again. |
> | Change History | 1.26 (2026-10-01): CCR-EL-176 — T-P2-56 registers the module initialization block `TSL-E242`–`TSL-E244`. A top-level statement that is not a declaration was refused as the unlocated outcome `v:<file>#unknown-<kind>` `TSL-E230` while the constants it writes and their readers stayed extracted (`W.A = 5` through an alias: Lean `aliasTopVal 0 = 1`, Node 5), and `declare const kdi = "q"` was a program constant (Lean returned, Node throws `ReferenceError`). `TSL-E242` locates every module-level statement, namespace body, `export default <expr>`, top-level `using` and decorator the model does not run; `TSL-E243` refuses every ambient value; `TSL-E244` refuses the state that unmodelled code can write (EL-COMP-005 §2.1) and `TSL-E217` every declaration whose source names it. |
> | Change History | 1.25 (2026-10-01): CCR-EL-179 — T-P2-55. The translator emitted a reference to a module declaration as its bare name and imported another module only for a call, so a constant read from another module was `Unknown identifier` — or, where the reading module declared a constant of the same name, silently THAT constant (`import { LIMIT as A_LIMIT }` next to `export const LIMIT = 3`: `def OTHER := LIMIT` was 3 where JavaScript gives 64, and `verify` passed every step; found by the T-P2-12 census and review). Every reference to a declaration is now qualified by its owning module and the module imports every module it names, and the modules of a project are translated as one program. Three rows follow: `TSL-E507` covers a declaration that uses a refused declaration of ANY module, or a declaration the translated program does not contain (before: the same module only; another module's refused declaration was named in the Lean text and failed the build); `TSL-E510` also refuses a Lean module name component spelled like the root namespace or `TsLean` (a qualified reference resolves inside the namespaces enclosing it first, so `lib/tsLean/jsNum.ts` declaring `add` would become the `TsLean.JsNum.add` of every module under `<Root>.Lib`); and `TSL-E511` registers the import cycle: TypeScript resolves cyclic imports, a Lean `import` cannot be cyclic, so every declaration that mentions a declaration of another module of the same cycle is refused (and its users, `TSL-E507`), or, for a cycle made by type declarations alone (which no declaration refusal breaks; the front end never produces one), the project is refused. |
> | Change History | 1.24 (2026-10-01): CCR-EL-182 — T-BUG-05/T-P3-12 produces `TSL-E310` (EL-COMP-007 §10 rev 1.8), registered by T-P3-01 but not yet produced: a reflected realm operation or a user data type with an accessor/`valueOf`/`toString`/`[Symbol.toPrimitive]` member, both recognised by resolved origin only (ADR-EL-005). See EL-COMP-007 revision 1.8's Change History for the full account. |
> | Change History | 1.23 (2026-09-30): CCR-EL-177 — T-P3-15: `TSL-E305` also refuses the structural flow of a value whose runtime kind is not an object record (an array, a string, a `Map`, a `Set`, a function, a number, …) into a declared record type (EL-COMP-007 §6 *Non-record values*): its message names the flow, the target type and the value's runtime kind. No code is added. The lowering also produces it, located at the argument, for a non-record argument of a library, external or adapter call (or a `new` on a library constructor) whose resolved parameter type is a record (review of T-P3-15). |
> | Change History | 1.22 (2026-09-30): CCR-EL-170 — T-P2-43 registers `TSL-E510`, a whole-project refusal of the generated layout: a module whose Lean module name component is not a plain identifier (`2fa.ts`, `../x.ts`) or is a keyword (`type.ts`), a module mapping to a Lean module the layout reserves (`<Root>.External`, `<Root>.Shapes`, `<Root>.Oracle`, `<Root>.<M>.Oracle`), two modules mapping to one Lean module (compared without case, as a case-insensitive file system does), or two modules mapping to one TSIR document (`a/b.ts` and `a__b.ts`; `program.ts` and the program index). Before, a project other than the corpus could not reach the translator, and the corpus has none of these; one generated file would have silently overwritten another. Producer `packages/cli/src/corpus.ts` (`leanLayoutProblems`, `tsirGoldenFiles`); negative tests `packages/cli/test/verify.test.ts` and `extract.test.ts`. The loader block is unchanged, but `TSL-E001`/`TSL-E002` now refuse the project in `ts-lean extract` and `ts-lean verify` (exit 2, located), closing GAP-EXTRACT-PROJECT-ERRORS. |
> | Change History | 1.21 (2026-09-30): CCR-EL-168 — T-P2-39 registers `TSL-E509`. A value thrown by a function whose error type is the opaque carrier `TsLean.TslValue` (the thrown type is not a declared record or union: `throw 7`, `throw "negative"`) was emitted as itself, `throwJs (JsNum.int 7)`, which does not elaborate against `TslValue`, so the whole emitted module failed. The translator now throws the value's `tsl-value/0` encoding (EL-COMP-009) by the library encoders the DRT oracle uses (`TsLean.Oracle.encNum`, `encStr`, `encBool`, `encUnit`, `encList`, `encOption`, `encMap`, `encSet`; a `TslValue` already, such as an opaque library value, as it is), and refuses with `TSL-E509` a thrown value the library cannot encode (a record or union, whose codecs live in the oracle modules; `null`, which is no `tsl-value/0` value; a `bigint`, a function, a tuple). A variant record cast to its union and thrown where the union is the declared error type takes the union's constructor. |
> | Change History | 1.20 (2026-09-30): CCR-EL-164 — T-P0-52. `TSL-E215` narrows: an assignment, a compound assignment (`+=`, `-=`, `*=`, `/=`, `%=`) or `++`/`--` (prefix or postfix) whose value is discarded — an expression statement, a `for` initialiser or update, an operand of a comma list there — lowers to `assign` (`x = x ± 1` over the checked `JsNum` arithmetic, exact for every number: ToNumeric of a number is the number); it stays refused at a value position (`xs[i++]`, `const y = x++`), on a place that is not a `number` (ToNumeric of a bigint or an object is not modelled), and for `**=`/logical assignments. `TSL-E214` now covers `**` (it lowered to `floorDiv`: `2 ** 3` was 0 in the model, 8 in JavaScript). `TSL-E235` is produced only for a case that can reach its end: a case ending in `continue`, `break L`, `continue L`, `throw`, or an `if` whose branches all leave, cannot fall through; a `break` ends a case of a switch outside any loop (it was `TSL-E230`, "`break` outside a loop"). `TSL-E237` is retired (registered, never produced): the translator carries a `continue` of any enclosing labelled loop out of the inner ones (ADR-EL-010 as amended, T-P2-32), and the loop label stack is now pushed and popped by every loop kind (a `continue outer` at the level of a labelled `while` holding a `for` was refused). New `TSL-E241`: a declaration whose lowering throws is refused with a located diagnostic naming the failure, and the other declarations still lower (a `for` update `i += 1` threw `node.getStart is not a function` out of `extractProgram`, losing every declaration of every module). |
> | Change History | 1.19 (2026-09-30): CCR-EL-162 — T-P3-11 (human gate H-12, option b): `TSL-E305` is produced by extraction on every program, with no option to turn it off (EL-COMP-007 §6, §13). A first-position spread over a non-exact value of a declared record is admitted under the sixth realm assumption and produces no `TSL-E305`; a widening of a non-exact value to a record type naming a field the value's type does not declare is a new `TSL-E305` case. `TSL-E260` accepts the keyword `exact` (`//@ exact <param>`, one parameter name), and `TSL-E262` covers an `//@ exact` naming no parameter of its function. No code is added. |
> | Change History | 1.18 (2026-09-29): CCR-EL-159 — T-P2-32 registers the translator block `TSL-E500`–`TSL-E508`. The translator emitted a Lean comment in place of every construct it could not translate (`-- loop: emitted by loops.ts` for `while`/`for (;;)`/`do … while`, `-- TSL-E5xx: …` for an early exit across nested loops, `-- genBlock …`): the Lean compiled and computed as if the statement were absent (`sumBelow(4)` = 0 against JavaScript's 6, found by the T-P4-02 oracle). Every such construct is now a registered refusal of its whole declaration, and a declaration of the same module that uses a refused one is refused with `TSL-E507`. The placeholder `TSL-E5xx` of the parameter-writing guard (T-P3-08) is `TSL-E501`. The same task then emits the loops (`TsLean.Loop.run`, ADR-EL-010 as amended), `return`/`break`/`continue` across loop and `try` boundaries, `try … finally` (`TsLean.tryFinally`), early `switch` breaks and reassigned parameters; what remains refused is listed in the translator block. |
> | Change History | 1.17 (2026-09-29): CCR-EL-157 — T-PS-12 registers the spec-annotation block `TSL-E260`–`TSL-E263`: a malformed `//@` line (unknown keyword, no expression, or an expression that does not parse), a `//@` block not directly above an extracted function, a spec that does not type-check or that the lowering refuses (a call), and an annotated function with a parameter named `__result`. Before, `//@` annotations never reached `TsirFunction.specs` and a malformed one was silently ignored. Reviewer amendment: `TSL-E261` also covers a block whose next line is not where the named function is declared (a nested declaration spelled like an extracted function). |
> | Change History | 1.16 (2026-09-29): CCR-EL-156 — T-P5-02 opens the adapter block (`TSL-E400`–`TSL-E499`, CONVENTIONS §5) for the Effect adapter (EL-COMP-011 §9): `TSL-E400` withholds an Effect computation whose lowering is admitted but whose Lean emission does not exist yet (the translator's Effect adapter, T-P5-03b) — refused, never emitted as something else; `TSL-E401` an Effect API or type outside the admitted surface (a non-row export, a data-last or `pipe` form, `Effect.all` with options or over a record, `catchTag` with an array of tags or a fallback, the options form of `Effect.gen`, `yield*` of a non-Effect, a data class with members, an Error/Pipeable member of a data class, an Effect runtime type such as `Exit`); `TSL-E402` Layer wiring (recognized, never verified); `TSL-E403` a service port outside its admitted shape (a tag used as a value, a tag member other than `use`/`useSync`/a static accessor, a requirement that is not a port, two ports sharing a key with different operations, a service class used as a value type, a service-class member other than a static accessor — refused on its own, a Layer member with `TSL-E402`); `TSL-E404` `throw`/`try` inside an `Effect.gen` body (the defect channel and generator finalization are not lowered); `TSL-E405` composed channels that do not embed (`catchTag` off a `_tag` union, a handler whose success or error type does not embed). `TSL-E406`–`TSL-E499` stay reserved. |
> | Change History | 1.15 (2026-09-29): CCR-EL-152 — T-P3-08 produces `TSL-E300`, `TSL-E301`, `TSL-E304`, `TSL-E306` and `TSL-E307` in extraction (the ownership passes of EL-COMP-007 §13 refuse their declaration after lowering, located at its span; its users get `TSL-E217`). `TSL-E305` is computed and reported but produced only under the extraction option `enforceExactness` until human gate H-12 (T-P3-11). No code is added or changes meaning. |
> | Change History | 1.14 (2026-09-29): CCR-EL-151 — T-P0-47 registers `TSL-E313` (a built-in that mutates its receiver — `xs.push(v)`, `m.set(k, v)`, `s.add(v)`, `xs.sort()`, `Object.assign(target, …)` — is called on a value that is not a fresh temporary) and produces it in the lowering (`packages/front/src/lower/receiver-mutation.ts`). The mutation is not carried by the value semantics of the emitted Lean, so `fixtures/apps/group-by-head.ts#groupByHead` and its copy in `field-path-project.ts` extracted to functions that could only return the empty map; both are now refused. `TSL-E314` (an interior assignment `o.f = v` / `xs[i] = v` / `xs.length = n`) is registered with it: the emitted Lean rebinds only the root name, so an aliased `let` local built and kept the value from before the assignment (`let p = o; o.n = 2; p.n` is 2 in JavaScript, 1 in Lean). See EL-COMP-007 §4a. |
> | Change History | 1.13 (2026-09-29): CCR-EL-148 — T-P0-37 registers `TSL-E123` (a type that admits both `null` and `undefined` alongside a non-nullish member, including an optional field `x?: T \| null`): the model has one absent value per type and `null === undefined` is false, so `T \| null \| undefined` is refused instead of mapped to a conflating option. `T \| undefined` and `T \| null` keep mapping to `option`. The same task refuses a parameter with a default value under `TSL-E230` (the initializer was dropped, so an omitted or `undefined` argument would not select it: for `T \| null` the model read that `undefined` as the carried `null`). |
> | Change History | 1.12 (2026-09-29): CCR-EL-147 — T-P0-34: `TSL-E302` now also fires for the READ half of R-Capture: a lambda that reads a captured local the enclosing function assigns after the lambda is created (or in a loop that also creates it). A callback consumed in place by an `Array` method is exempt. See EL-COMP-007 §9. |
> | Change History | 1.11 (2026-09-29): CCR-EL-146 — T-P0-30: the lowering itself now produces two rows of the ownership block: `TSL-E302` for a block-bodied lambda that assigns a captured local (`n = …`, `n += …`, `n++`) or writes through a captured object, and `TSL-E303` for `===`/`!==` on a non-primitive-typed operand (`isPrimitiveIdentityType`: numbers, strings, booleans, literals, string enums, aliases of primitives and options of them; a comparison with `undefined`/`null` is a nullness test). A lambda that assigns its own parameter, or a field of it, is `TSL-E230`. `TSL-E214` no longer covers block-bodied lambdas. A `throw` and a `try` inside a block-bodied lambda count for the enclosing function (`TSL-E239` when its thrown union includes the unknown). |
> | Change History | 1.10 (2026-09-29): CCR-EL-145 — T-P0-29 registers `TSL-E217` (a function or constant that uses a declaration which is not in the program, because that declaration was refused: the user is refused with the dependency's code named, transitively across the call graph and across modules, never emitted against a dangling `v:` reference) and sharpens two type-block rows: `TSL-E109` now means recursion that CLOSES A CYCLE through a Map/Set value or a function type (a Map holding a recursive type that is not itself on the cycle is no longer refused; recursion through arrays, options and tuples is supported), and `TSL-E118` is also the refusal of a generic or anonymous recursive type at its first re-entry (it has no non-generic declaration to refer to), instead of at the depth bound. A union whose member field cannot map is refused with THAT field's code and a message naming the union, member and field (it used to be reported as `TSL-E103`, `no common string-literal tag property`, although the union is discriminated). |
> | Change History | 1.9 (2026-09-29): CCR-EL-142 — T-P0-25 registers `TSL-E216` (an object-literal spread source that `spreadMerge` cannot merge exactly: a non-record source, or a source whose optional key may hold an explicit `undefined`, which the `Option` carrier cannot tell from an absent key). `TSL-E214` keeps the other unsupported members and forms. |
> | Change History | 1.8 (2026-09-28): CCR-EL-134 — T-P3-06 pins the capture and realm rules to their enforcement modules: `packages/front/src/ownership/captures.ts` (`scanCaptureMutations` — the syntactic `=`/compound/`++` scan over a lambda's captured locals — feeds `TSL-E302`) and `packages/front/src/ownership/realm.ts` (the five verbatim realm assumptions as k:`realm` TSIR assumptions attached per module, `reflectedOperationRefusal` — Proxy/Reflect/Object.defineProperty/setPrototypeOf/`__proto__` — and `accessorRefusal` for user data types under `TSL-E310`); lowering integration is T-P3-08. |
> | Change History | 1.7 (2026-09-28): CCR-EL-133 — T-P3-03 pins the R-Identity pair to its enforcement module: `packages/front/src/ownership/identity.ts` (`checkIdentityEquality` emits `TSL-E303`, `checkIdentityKey` emits `TSL-E304`; `isPrimitiveIdentityType` defines the primitive domain — scalars, literals, option-of-primitive, string enums through the registry resolver) with the nullness carve-out (a comparison against undefined/null on an option-typed operand is a typeTest, not identity) and the spec 007 §5 counterexample as a regression test; wiring into the lowering is T-P3-08. |
> | Change History | 1.6 (2026-09-28): CCR-EL-132 — T-P3-01 registers the `TSL-E300`–`TSL-E312` ownership block for the Tier-1 rules of EL-COMP-007 (revision 1.0): escape-then-mutation, unproven parameter uniqueness, capture mutation, object identity on `===` and identity-keyed collections, inexact reflection, live iteration, throw-path post-state, cross-`await` shared mutation, uncontracted external hand-off, accessor/valueOf observables, `this`-mutation without a uniquely-owned receiver, and borrowed-place mutation; `TSL-E313`–`TSL-E399` are reserved for the ownership lane; each row is the refusal of one EL-COMP-007 rule with the rule's JS counterexample as its negative-fixture seed (T-P3-07). |
> | Change History | 1.4 (2026-09-27): CCR-EL-122 — T-P0-09's generator lowering registers E251 (generator function outside a registered block owner) and E252 (bare `yield` inside a generator block); `yield*` inside a registered block owner lowers to yieldStar and the block-owner registry status gates the lowering. |
> | Change History | 1.3 (2026-09-27): CCR-EL-119 — T-P0-06's expression lowering registers the `TSL-E200`–`TSL-E215` block: loose equality, `in`, `delete`, `void`, the comma operator, unregistered constructor calls, tagged templates, `Object.is`, regex literals, `eval`, the `arguments` object, `this` outside methods, `+` operand mixes without implicit coercion, unresolvable identifiers, unsupported expression forms and assignment expressions at value position; each row has a negative test in the lowering battery. |
> | Change History | 1.2 (2026-09-27): CCR-EL-118 — T-P0-05's type mapper registers the `TSL-E100`–`TSL-E120` block: `any`, `unknown`, `symbol`, non-discriminated and literal/object-mixed unions, index signatures outside `Record<string, V>`, unresolved conditional and mapped types, classes, non-record intersections, Map/Set positivity recursion, template literal types, uninstantiated type parameters, unsupported generic instantiations, non-primitive map keys, non-string enums, rest/optional tuple members, unresolvable type references, and the mapper depth bound; E119/E120 are reserved and MUST NOT be emitted. |
> | Change History | 1.1 (2026-09-26): CCR-EL-100 enforces the TypeScript category boundary: error-category diagnostics emit `TSL-E001`, missing `strict` emits `TSL-E002`, and non-error plugin diagnostics remain advisory. Recommended compiler options are recorded as assumptions rather than refusals. |
> | Change History | 1.0 (2026-09-26): Loader diagnostic block, source-span contract, and stable text format established by CCR-EL-097. |

This document is the allocation authority for `TSL-E###` diagnostics. A code
has one meaning for its lifetime. Producers add a row here in the same change
that begins emitting a code; reserved rows MUST NOT be emitted.

## Source and formatting contract

Every diagnostic contains a repository-relative `/`-separated file path,
UTF-16 `start` and `end` offsets, and one-based `line` and `column` values. The
start points at the first token, excluding leading trivia. Human-facing output
uses this exact shape:

```text
file:line:column: TSL-E### message
```

Messages state what was refused and why. The registered fix hint tells the
author what valid input to write instead. Error-category diagnostics prevent
the affected input from being lowered; advisory diagnostics remain evidence
and do not change the verification verdict, as required by ADR-EL-006.

The project loader MUST classify native TypeScript diagnostics by
`DiagnosticCategory`, not by numeric-code range. Each native error becomes a
`TSL-E001` refusal retaining its TypeScript code and located file span. Warnings,
messages, suggestions, and language-service plugin diagnostics are advisory.
`strict` is required and its absence emits `TSL-E002` at the project config;
missing `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` is recorded
as a `compilerOption` assumption. API-backed checker and program handles are
valid only inside the synchronous project callback; the loader closes their
native process on both normal and exceptional callback exits.

The repository root is the unit of path identity: spans, source maps and
declaration ids are repository-relative. The loader therefore never widens it.
A project whose `tsconfig.json`, or any source file of its program (an
`include`/`files` entry, a relative or `paths`-mapped import), lies outside the
root is refused with `TSL-E005` located at the project config, before any span is
built; the message names each offending file relative to the root's parent (at
most five, then a count). Default-library and `node_modules` files are not
project sources and are not refused. A `tsconfig.json` TypeScript cannot open
is `TSL-E003`. Neither refusal is an internal error: `extractProgram` returns a
program with no modules and the located diagnostic, and the CLI exits 2.

A source file whose syntax nests deeper than 256 levels below the file node is refused with `TSL-E006`, located at the first node past the bound, before the checker or any pass reads it: the passes recurse on syntax, so a deeper source overflows the stack, and the native checker needs cubic time on it. The refusal is of the project, as `TSL-E005` is, and the CLI exits 2; the message counts the other files that nest past the bound. The deepest file of the qadi core nests 44 levels, and a generated ladder of 80 `else if` branches (about 250 levels) is still read.

## Loader block (`TSL-E001`–`TSL-E010`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E001` | loader | The file has an error-category TypeScript diagnostic. | `Type 'string' is not assignable to type 'number'.` | Fix every error-category TypeScript diagnostic before extraction. |
| `TSL-E002` | loader | A required compiler option is missing or disabled. | `strict must be enabled.` | Enable `strict` and every required strictness option in `tsconfig.json`. |
| `TSL-E003` | loader | The selected `tsconfig.json` is missing or invalid. | `Cannot read tsconfig.json.` | Pass an existing, valid `tsconfig.json` file. |
| `TSL-E004` | loader | A requested file is outside the selected TypeScript project. | `src/example.ts is not included by the project.` | Include the file in the selected project or select its owning `tsconfig.json`. |
| `TSL-E005` | loader | The project's configuration or a source file of its graph lies outside the repository root: the `tsconfig.json` itself, an `include` or `files` entry, or a relative or `paths`-mapped import. Library and `node_modules` files are not project sources. | `Project source outside the repository root: shared/a.ts (named by the tsconfig include or files)` | Select a `tsconfig.json` in a directory that contains every source file of the project, or keep the project's include, files, paths and imports inside its own directory. |
| `TSL-E006` | loader | A source file of the project nests syntax deeper than the front reads (256 levels below the file): a long call chain, a left-nested sum or string concatenation, deeply parenthesised or nested array, object or function literals, an `else if` ladder, deeply nested generic types. The refusal is of the project, located at the first node past the bound. | `Source nested deeper than 256 levels at index.ts:1:293` | Name intermediate results with `const` bindings, or split a long chain, sum, ladder or literal into steps. |
| `TSL-E007` | loader | Reserved. | — | Do not emit. |
| `TSL-E008` | loader | Reserved. | — | Do not emit. |
| `TSL-E009` | loader | Reserved. | — | Do not emit. |
| `TSL-E010` | loader | Reserved. | — | Do not emit. |

## Type mapper block (`TSL-E100`–`TSL-E120`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E100` | types | A value typed `any` cannot be verified in v0. | `TSL-E100 a is typed any` | Give the value a concrete type. |
| `TSL-E101` | types | A value typed `unknown` cannot be verified in v0. | `TSL-E101 a is typed unknown` | Narrow the value to a concrete type before it crosses the boundary. |
| `TSL-E102` | types | A symbol-typed value is outside the verified subset. | `TSL-E102 s is typed symbol` | Use a string or numeric representation instead of `symbol`. |
| `TSL-E103` | types | The union is not discriminated. | `Union string \| Point has no tag.` | Give every member the same string-literal tag property (prefer `_tag`). |
| `TSL-E104` | types | Index signatures are outside `Record<string, V>`. | `numeric index signature` | Use an explicit interface, or `Record<string, V>` with a mappable value type. |
| `TSL-E105` | types | This conditional type does not resolve to a supported shape. | `unresolved conditional type` | Replace the conditional with the concrete type each branch produces. |
| `TSL-E106` | types | This mapped type does not resolve to a supported shape. | `unresolved mapped type` | Write the mapped-out object type explicitly. |
| `TSL-E107` | types | Class types are outside the verified subset. | `class WithHeritage (classes are outside v0 records)` | Use an interface plus plain functions instead of a class. |
| `TSL-E108` | types | This intersection is not a merge of object types. | `intersection with a non-object member` | Merge the fields into one interface, or drop the non-object member. |
| `TSL-E109` | types | A type recursing through Map or Set (or a function type) breaks positivity. | `MapTree recurses through a Map/Set/function position` | Recursion must go through a named interface, array, tuple or option. Only a reference that closes a cycle is refused: an alias or interface that merely holds a recursive type in a Map is fine. |
| `TSL-E110` | types | Template literal types are outside the verified subset. | `template literal type` | Use `string` or a string-literal union instead. |
| `TSL-E111` | types | This type parameter is not instantiated. | `unresolved substitution or type parameter` | Supply type arguments so the checker sees a concrete type. |
| `TSL-E112` | types | This generic instantiation is outside the verified subset. | `array without exactly one element type` | Use one of the supported generic types (Array, Map, Set, Record) or register the library model. |
| `TSL-E113` | types | A map key must be a primitive type. | `map key type Point` | Use `string`, `number`, `boolean` or a string-literal union as the key type. |
| `TSL-E114` | types | Enums with non-string members are outside the verified subset. | `enum Mixed` | Use a string enum (`enum X { A = "a" }`) or a string-literal union. |
| `TSL-E115` | types | Tuples with optional, rest or variadic members are outside the verified subset (a fixed tuple, every member required, is mapped). | `tuple with an optional member (member index 1)`; `tuple with a rest member`; `tuple with a variadic member`; `tuple whose member kinds cannot be read` | Use a fully specified fixed-length tuple (no `?`, `...` members), or an array. |
| `TSL-E116` | types | This type reference does not resolve to a declared type. | `never` | Declare the type in a project file included by the tsconfig. |
| `TSL-E117` | types | This union mixes literal and object members. | `union mixes literal and object members` | Split the union: object members become a discriminated union, literals stay separate. |
| `TSL-E118` | types | This type nests deeper than the mapper supports, or is a recursive type with no non-generic declaration. | `type nesting exceeded the mapper depth bound`; `recursive type Wrapper<number> has no non-generic declaration to refer to` | Name intermediate types with interfaces or type aliases; declare a recursive type as a non-generic interface or alias (T-P0-29: named declarations are collected first and referenced, so only a generic or anonymous recursive type reaches this). |
| `TSL-E119` | types | Reserved. | — | Do not emit. |
| `TSL-E120` | types | Reserved. | — | Do not emit. |

Registered by T-P0-05 (CCR-EL-118). Producers emit these from
`packages/front/src/types.ts`; the meanings are frozen for the code's
lifetime.

## Expression lowering block (`TSL-E200`–`TSL-E218`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E200` | expr | Loose equality is outside the verified subset. | `TSL-E200 loose equality` | Use strict equality (`===` / `!==`). |
| `TSL-E201` | expr | The `in` operator is outside the verified subset. | `TSL-E201 in operator` | Test the property with a record field access or `Object.hasOwn`. |
| `TSL-E202` | expr | The `delete` operator is outside the verified subset. | `TSL-E202 delete operator` | Rebuild the record without the field (spread the rest). |
| `TSL-E203` | expr | The `void` operator is outside the verified subset. | `TSL-E203 void operator` | Use `undefined` directly. |
| `TSL-E204` | expr | The comma operator is outside the verified subset. | `TSL-E204 comma operator` | Split into separate statements. |
| `TSL-E205` | expr | Constructor call is outside the registry. | `new Error("boom")` | Only `new Map()`, `new Map(m)`, `new Map(entries)`, `new Set()`, `new Set(xs)` and `new Set(s)` are supported in v0; for an unsupported argument the message names its kind (a string, an iterator, a non-array iterable, an undefined or optional argument, a mismatched element type). |
| `TSL-E206` | expr | Tagged template literals are outside the verified subset. | `tag\`v${x}\`` | Use an untagged template literal or a function call. |
| `TSL-E207` | expr | Object.is is outside the verified subset. | `Object.is` | Use strict equality; NaN comparisons go through the numeric model. |
| `TSL-E208` | expr | Regular expressions are outside the verified subset. | `/ab+c/` | Use string methods (startsWith, endsWith, includes, indexOf). |
| `TSL-E209` | expr | eval is outside the verified subset. | `eval("1 + 1")` | Refactor to direct calls. |
| `TSL-E210` | expr | The `arguments` object is outside the verified subset. | `arguments` | Use a rest parameter (`...args: T[]`). |
| `TSL-E211` | expr | `this` outside a method is outside the verified subset. | `this` | Pass the receiver as an explicit parameter. |
| `TSL-E212` | expr | `+` operand mix has no implicit coercion in v0. | `+` operands are neither both numeric nor string-involved | Make both operands numbers, or convert explicitly with String(...) or Number(...). |
| `TSL-E213` | expr | Identifier does not resolve to a local or a collected declaration. | `identifier mystery does not resolve` | Declare the value in the lowered function or at module level. |
| `TSL-E214` | expr | This expression form is outside the verified subset. | `unsupported expression form`; `a ** b` (no model operation, T-P0-52) | Restructure the expression with supported forms. |
| `TSL-E215` | expr | An assignment, compound assignment or `++`/`--` whose value is used, or one on a place that is not a `number`. | `xs[i++]`; `const y = x++`; `k++` with `k: bigint`; `x **= 2` | Write the update as its own statement (`x++;`, `x += e;`, also in a `for` update), on a `number` place. |
| `TSL-E216` | expr | An object spread source cannot be merged exactly. | `{ ...a, ...b }` where `b` is not a record, or where `b` declares `k?: T \| undefined` (an explicit `undefined` overrides `a.k` in JavaScript, and the `Option` field cannot tell it from an absent key) | Spread a record whose optional keys are declared without `\| undefined`, or write the override as an explicit property. |
| `TSL-E217` | expr | This declaration depends on a declaration that is not extracted. | `describe uses v:apps/m.ts#hasDigit, and it is refused (TSL-E208)` | Make the callee or constant extractable (it is refused for its own reason), or inline what this declaration needs from it. |
| `TSL-E218` | expr | A numeric literal is not a finite double: `1e999`, `2e308`, `0.1e1000` (JavaScript reads it as an infinity), in any position except a property name. The native checker cannot answer a query about the type of such a literal, so the declaration that spells it, or depends on it (a constant, alias, parameter, member or call result typed by it), is refused. Refused, located at the literal (at the declaration, for a dependent). | `(): number => 1e999`; `x === -1e999`; `case 1e999:`; `type T = 1e999`; `const K = 2e308` (and `K`'s readers) | Write `Infinity` or `-Infinity`. |

Registered by T-P0-06 (CCR-EL-119; `TSL-E216` by T-P0-25, CCR-EL-142; `TSL-E217` by T-P0-29, CCR-EL-145; `TSL-E218` by T-CHK-35, CCR-EL-227). Producers emit these from
`packages/front/src/lower/expr.ts`; each row has a negative test in
`packages/front/test/lower-expr.test.ts`.

## Statement lowering block (`TSL-E230`–`TSL-E238`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E230` | stmt | This statement form is outside the verified subset. | destructuring `const` binding; a parameter with a default value (`(a: T = d)`, T-P0-37); a tuple-typed rest parameter of a declaration, a lambda or a function TYPE (`(...a: [A, B]) => R`, T-P0-67) | Restructure with the supported statement forms (let/const, if, switch, loops, try); take an optional argument as `T \| undefined` and apply the default in the body. |
| `TSL-E231` | stmt | `var` hoists across blocks. | `var legacy = 1`; `for (var x of xs)` (located at the loop, read after it or not) | Use `let`, or `const` when never reassigned. |
| `TSL-E232` | stmt | Function declaration inside a block. | `function inner() {…}` in a block | Declare at module level (P0-08) or bind an arrow to a const. |
| `TSL-E233` | stmt | for…in is outside the verified subset. | `for (const k in o)` | Collect the keys you store explicitly and iterate them with for…of. |
| `TSL-E234` | stmt | `with` statements are outside the verified subset. | `with (o) {…}` | Read the properties through explicit field accesses. |
| `TSL-E235` | stmt | A `switch` clause that can reach its end (a non-empty `case`, or a `default` that is not the last clause), or a `case` label that is not a literal. | `case "A": x = 1` (no break); a `default:` above a `case`; `case NaN:`, `case +1:` | End every non-empty `case`, and every `default` above another clause, so that no path reaches its end: with `break`, `continue`, `return` or `throw` (labelled jumps included), an `if`/`else` whose branches all leave, a `try` whose block and handler leave (or whose `finally` leaves), a nested `switch` with a `default` whose clauses all leave without a `break` of that `switch`, or a `while (true)`/`for (;;)`/`do … while (true)` that only a `return`, `throw` or jump out of it leaves; empty cases may group, and a last `default` may fall out of the switch. A `case` label is a string, boolean, `null` or integer literal (an integer may be written with a leading `-`); anything else (`NaN`, `Infinity`, `undefined`, a constant, a cast, `+1`, `~1`) is refused: use an `if`/`else if` chain. |
| `TSL-E236` | stmt | Label does not mark an in-scope loop. | `spot: { break spot }` | Label only loops, and break/continue the label of the innermost labeled loop. |
| `TSL-E237` | stmt | Retired by T-P0-52 (CCR-EL-164): registered, never produced. It refused a `continue` to an outer labelled loop, which the translator now carries (ADR-EL-010 as amended). | — | — |
| `TSL-E238` | stmt | yield outside a registered generator block. | `yield 1` | Generator bodies are adapter-owned (P5); use a plain function returning values. |

Registered by T-P0-07 (CCR-EL-120). Producers emit these from
`packages/front/src/lower/stmt.ts`; each row has a negative test in
`packages/front/test/lower-stmt.test.ts`.

## Module lowering block (`TSL-E121`–`TSL-E122`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E121` | module | Class is outside the v0 record+methods shape. | `class X extends Y` / `class X { x = 1 }` | v0 supports classes without heritage whose members are readonly fields plus methods. |
| `TSL-E122` | module | Generic declaration is outside the verified subset. | `function f<T>(x: T)` | Monomorphization lands in T-P0-19; concretize the type parameters. |

Registered by T-P0-08 (CCR-EL-121). Producers emit these from
`packages/front/src/lower/module.ts`; each row has a negative test in
`packages/front/test/lower-module.test.ts`.

## Lowering containment (`TSL-E241`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E241` | module | The lowering failed on this declaration: a construct reached a path that does not handle it. The declaration is refused (nothing it produced is kept) and the other declarations still lower. | `the lowering of boom failed: node.getStart is not a function` | Rewrite the declaration with supported forms, and report the message: it names a front-end defect. |

Registered by T-P0-52 (CCR-EL-164). `packages/front/src/lower/module.ts` (`containFailure`) produces it; the negative test is
`packages/front/test/lower-containment.test.ts`.

## Module initialization block (`TSL-E242`–`TSL-E244`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E242` | module | Module-level code the model does not run: a top-level statement that is not a declaration (an expression statement, a loop, a block, `if`, `try`, `switch`, `throw`, a labeled statement), the body of a namespace with values, `export default <expression>` / `export =` of anything but a name, a top-level `using` / `await using` (it disposes when the body ends), or a decorator (it runs at load and may replace what it decorates). Refused, located at the statement (the decorator). | `W.A = 5`; `init()`; `for (const x of xs) L.n += x`; `namespace NW { NM.n = 3 }`; `export default (DF.n = 8)`; `@track class C {}` | Move the code into a function the program calls, or delete it. |
| `TSL-E243` | module | An ambient declaration has no value in the program: a `declare const` / `let` / `var` (with or without an initializer) or a `declare function`. The host provides it, or nothing does (Node throws `ReferenceError`); its readers are refused `TSL-E217`. An ambient class, enum or namespace declares types only (a value read of it does not resolve, `TSL-E213`). | `declare const kdi = "q"`; `declare function hostF(n: number): number` | Define the value in the program, or pass it in as a parameter. |
| `TSL-E244` | module | Module state that code the model does not run can change (EL-COMP-005 §2.1): a non-primitive module variable, a class, a non-`const` enum, a namespace or a default-exported value reached by unmodelled code (a `TSL-E242` statement, a refused initializer, the body of a refused function or class) whose reach writes. Refused, located at the declaration; the message names the code and its location; every declaration whose source names it is refused `TSL-E217`, including a computed key that reads it at compile time. | `M holds module state that a module-level statement (alias.ts:3:1) can write, and the model does not run that code` | Keep the state out of reach of that code, or make the code extractable. |

Registered by T-P2-56 (CCR-EL-176). `TSL-E242` and `TSL-E243` are produced by `packages/front/src/lower/module.ts`
(`lowerTopLevel`, `lowerAmbient`, `lowerModuleConst`, `lowerClass`); `TSL-E244` and the `TSL-E217` of its readers by
`packages/front/src/lower/module-init.ts` (`moduleInitRefusals`), run after the ownership refusals. The negative tests are
`packages/translate/test/module-statements.test.ts` (every row located, and the readers agreeing with Node where they
survive) and `packages/front/test/receiver-mutation.test.ts` (`shared`). Before T-P2-56 a non-declaration statement was the
unlocated outcome `v:<file>#unknown-<kind>` `TSL-E230`, and a `declare` value with an initializer was a program constant.

## Disposal block (`TSL-E245`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E245` | stmt | `using` / `await using` inside a function body: the value is disposed (and the disposal awaited) when the block ends, and the model does not run that. Refused, located at the statement (the `for` head for a loop binding). Module level is `TSL-E242`. | `await using r = open()` in a function body; `using r = open()`; `for (await using x of xs)` | Use a `const` and call the disposal yourself. |

Registered by T-CHK-09 (CCR-EL-189). Produced by `packages/front/src/lower/stmt.ts` (`refuseDisposal`, from `lowerDeclarationList` and
`lowerForOf`); the negative tests are `packages/front/test/await-using-refusal.test.ts` (at `extractProgram`).

## Nullish union block (`TSL-E123`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E123` | types | A type admits both `null` and `undefined` alongside a non-nullish member, directly or through an instantiated type parameter or `void`. | `number \| null \| undefined`; `x?: number \| null`; `<T>(x: T \| undefined)` with `T = number \| null`; `void \| null` | Use `T \| undefined` or `T \| null`: the model has one absent value per type, and `null` and `undefined` are different values (`null === undefined` is false). |

Registered by T-P0-37 (CCR-EL-148). Emitted by `packages/front/src/types.ts` (`mapUnion`, `mapPropertyField`); each shape (parameter, return, local, field, optional field, array/map element, alias, optional chain) has a negative test in `packages/front/test/null-undef.test.ts`. `null | undefined` alone stays `TSL-E103`. A type parameter bound to an absent-able type under the OTHER absent value (`T | undefined` with `T = number | null`) nests `null` under `undefined` in a Lean `Option (Option _)` whose argument coercion passes `null` as the outer `none`; it is refused in `mapUnion` (`absentKinds`), same-kind nests stay.

## Generator block (`TSL-E251`–`TSL-E252`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E251` | expr | Generator function is not owned by a registered block entry. | `generator function outside a registered block owner` | Generators lower only as arguments of registered block owners (e.g. Effect.gen). |
| `TSL-E252` | expr | Bare yield is outside v0 generator blocks. | `yield` | Use `yield*` on an owned Effect value. |

Registered by T-P0-09 (CCR-EL-122). Emitted by
`packages/front/src/lower/gen.ts` and `packages/front/src/lower/expr.ts`.

## Adapter block (`TSL-E400`–`TSL-E499`): the Effect adapter (`TSL-E400`–`TSL-E405`)

The library-adapter lane (ADR-EL-016, CONVENTIONS §5) owns this block; the
Effect adapter's refusal posture is EL-COMP-011 §9. Every row is a located
`error`-category diagnostic.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E400` | adapters | An Effect computation has no Lean emission in this version: the declaration's lowering is admitted (EL-COMP-011 §10), the translator's Effect adapter does not emit it yet, so it is withheld. | `const f = () => Effect.gen(function* () { … })` | Keep the logic you want verified in plain functions that the Effect.gen body calls; the Effect computation itself is emitted once the translator's Effect adapter (T-P5-03b) lands. |
| `TSL-E401` | adapters | Effect API or type outside the admitted surface (EL-COMP-011 §4–§7). | `Effect.die(e)`; `Effect.map(f)` (data-last); `ea.pipe(…)`; `Effect.all([a, b], { concurrency: 2 })`; `Effect.catchTag(ea, ["A", "B"], h)`; `yield* new NotFound(…)`; `e.message` on a `Data.TaggedError`; an `Exit` parameter | Use a row of EL-COMP-011 §4 in its data-first form (Effect.succeed, fail, sync, map, flatMap, catchTag, catch, result, option, gen, all over a tuple). |
| `TSL-E402` | adapters | A Layer construction is dependency-injection wiring: recognized, never verified (EL-COMP-011 §5). | `const Live: Layer.Layer<Db> = Layer.succeed(Db, impl)` | Keep Layer wiring outside the verified functions: verified code reaches a port only through `yield*`, and proofs quantify over the services record. |
| `TSL-E403` | adapters | A service port is used outside its admitted shape (EL-COMP-011 §5). | `const t = DbTag`; `DbTag.key`; `Store.of(impl)`; `Effect.Effect<A, E, Plain>` with `Plain` not a port; two tags with one key and different operations | Declare ports with Context.Service (const or class form) and reach them through `yield* Tag`, a static accessor defined with `Tag.use`, or `Tag.use`/`Tag.useSync`. |
| `TSL-E404` | adapters | `throw` or `try` inside an Effect.gen body is outside v0 (a JavaScript exception there is a defect; `finally` runs on generator finalization). | `Effect.gen(function* () { if (bad) throw new Error("x") })` | Fail on the typed channel with `return yield* Effect.fail(e)`; move exception handling into a plain function. |
| `TSL-E405` | adapters | The channels of a composed Effect do not embed (EL-COMP-011 §4, composition widening). | `Effect.catchTag(ea, "A", h)` where the error type is not a `_tag` union with an `"A"` variant, or `h` succeeds with another type | Make the error type of every composed effect `never` or a sub-union of the enclosing one, catch a tag only on a `_tag` union that has it, and keep a handler's success type equal to the protected effect's. |

Registered by T-P5-02 (CCR-EL-156). Emitted by
`packages/front/src/adapters/effect.ts`, `packages/front/src/lower/gen.ts`,
`packages/front/src/lower/stmt.ts` and `packages/front/src/lower/module.ts`;
each row has a negative test in `packages/front/test/adapter-effect.test.ts`.
`TSL-E406`–`TSL-E499` are reserved for the adapter lane and MUST NOT be
emitted until registered here.

> **Revision 1.6 note (T-P1-14, CCR-EL-131):** no codes added or changed.
> The P1 hardening round fixed two native-checker fault classes behind the
> registered refusals — the trust scanner queried the type of type-only
> import clauses (checker nil deref; import subtrees are now skipped), and
> the monomorphization unifier walked structurally recursive types without
> a depth bound (bounded at depth 16; beyond it the tuple refuses honestly
> under TSL-E122). The qadi cold-extraction failure set fell 31 → 0.

## Spec-annotation block (`TSL-E260`–`TSL-E263`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E260` | spec | Malformed spec annotation: the keyword is not `requires`/`ensures`/`exact`, the expression is missing, it does not parse, or an `exact` line does not name exactly one identifier. | `//@ ensure __result > 0`; `//@ ensures __result >`; `//@ exact p q` | Write `//@ requires <boolean expression>`, `//@ ensures <boolean expression over __result and the parameters>` or `//@ exact <parameter>`. |
| `TSL-E261` | spec | Spec annotation not attached to an extracted function. | a `//@` line inside a function body, at the end of a file, or above a refused declaration | Put the `//@` lines directly above the function they specify, and make sure that function extracts. |
| `TSL-E262` | spec | Spec does not type-check, or its lowering is refused; or an `//@ exact` names no parameter of its function. | `//@ ensures __result > "a"`; `//@ requires Date.now() > n` (a call: specs are side-effect free); `//@ exact q` above `(p: P) => …` | A spec is a Boolean TypeScript expression in the verified subset over `__result` and the parameters; `//@ exact` names one of the function's parameters. |
| `TSL-E263` | spec | Annotated function has a parameter named `__result`. | `//@ ensures __result > 0` above `function f(__result: number)` | Rename the parameter: `__result` is reserved for the result in specs. |

Registered by T-PS-12 (CCR-EL-157). Emitted by the extraction spec pass
(`attachSpecAnnotations`, `packages/front/src/specs.ts`), located on the
annotation text; the function keeps `specs: null` (a partially attached spec
would drop an ensures silently). Each row has a negative test in
`packages/front/test/specs-wiring.test.ts`; `ts-lean analyze` lists them. Since T-P3-11
(CCR-EL-162) the same block syntax carries `//@ exact <param>` (EL-COMP-007 §6), read by
`collectExactBoundaries` before the ownership passes; its `TSL-E260`/`TSL-E262` cases are tested in
`packages/front/test/ownership-exact.test.ts`.

## Thrown-type and catch-policy block (`TSL-E239`–`TSL-E240`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E239` | stmt | Catch binds an unknown-thrown value without rethrowing. | `catch (e) { return e; }` around an opaque external call | Around an opaque external call the handler may only rethrow; handle known errors before the try. |
| `TSL-E240` | stmt | Function throws values of several distinct types. | one branch throws a string, another a number | v0 requires a single thrown type per function; monomorphized throw sums land with T-P2-06. |

Registered by T-P0-18 (CCR-EL-126). Emitted by the thrown-type analysis in
`packages/front/src/throws.ts`; each row has a negative test in
`packages/front/test/throws.test.ts`.

## Ownership block (`TSL-E300`–`TSL-E314`)

The Tier-1 ownership and identity rules of
[EL-COMP-007 §11](007-ownership-tier1.md#11-diagnostics-tsl-e300tsl-e314) allocate this
block. Every row is a located `error`-category diagnostic.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E300` | ownership | A place is mutated after its root escaped (or after a move). | an object is pushed into a longer-lived array, then a field of it is written | Mutate before the value escapes, or allocate a fresh copy after the escape. |
| `TSL-E301` | ownership | A mutating parameter lacks proven unique ownership at some call site. | `touch(config)` where another alias of `config` is live | Pass a freshly allocated value, or make the call the last use of the argument. |
| `TSL-E302` | ownership | A closure mutates a captured local, or the capture is observed through another path (the enclosing function assigns the local after the closure is created). | `items.forEach(() => { n += 1 })`; `let k = 1; const f = (x) => x + k; k = n` | Return the accumulated value from the callback instead of mutating the capture; bind the value to a new `const` before creating the closure. |
| `TSL-E303` | ownership | `===`/`!==` on non-primitive-typed operands. | `a === b` for record-typed `a`, `b` | Compare a primitive key (an id field), or restructure the check. |
| `TSL-E304` | ownership | Object-valued `Map`/`Set` keys or `includes`/`indexOf` membership. | `new Map([[config, 1]])` | Key collections by a primitive field of the record. |
| `TSL-E305` | ownership | A reflective operation (or a spread not admitted under realm assumption 6, or a widening that reads a field the value's type does not declare) on a value that is not exact; or a value whose runtime kind is not an object record (array, string, `Map`, `Set`, function, number, …) flowing into a declared record type, including an argument of a library or external call whose resolved parameter type is one (refused at the lowering). | `Object.keys(JSON.parse(src))` against a non-exact annotation; `{ tag: "t", ...r }` for a parameter `r`; `const n: Noted = r` with `r: Rule`; `const v: Len = xs` with `interface Len { readonly length: number }` and `xs: number[]` | Narrow to an exact record (validate at the boundary) before reflecting; put the spread first; build the wider record field by field; build a record from the value (`{ length: xs.length }`) instead of viewing it as one. |
| `TSL-E306` | ownership | The iterated array is mutated inside its own loop. | `for (const x of a) { if (x < 3) a.push(x) }` | Iterate a copy, or collect the mutations and apply them after the loop. |
| `TSL-E307` | ownership | Post-state on the throw path cannot be carried to a rebinding owner. | a borrowed parameter's field is written, then the function throws | Rebind on both paths: return the updated value together with the failure. |
| `TSL-E308` | ownership | Shared mutable state is live across an `await` boundary. | a mutated record is read after `await` in another alias | Copy the value into the resumption, or re-read it after the await. |
| `TSL-E309` | ownership | A call hands a value to an external without the matching contract clause. | an external call takes a mutable value it may write, `modifies` undeclared | Declare `modifies`/`captures` on the external, or pass a copy. |
| `TSL-E310` | ownership | A data type requires an accessor or `valueOf` observable by the model. | a record member is a getter computing from hidden state | Use a plain field of the exact record shape. |
| `TSL-E311` | ownership | `this`-mutation without a uniquely-owned receiver at every call site. | a method body assigns through `this` on a shared instance | Return the updated receiver and rebind it at each call. |
| `TSL-E312` | ownership | Mutation of a place rooted at a borrowed local. | writing a field of a read-only borrowed parameter | Request ownership (and satisfy R-UniqueParam) instead of borrowing. |
| `TSL-E313` | ownership | A built-in that mutates its receiver (or, for a static, its first argument) is called on a value that is not a fresh temporary. | `const groups = new Map(); groups.set(k, v)`; `xs.push(v)` on a parameter; `xs.sort()`; `Object.assign(target, patch)` | Build a new value instead (`[...xs, v]`, `new Map([...m, [k, v]])`, `[...xs].sort()`, a `reduce` accumulator); an in-place update is only carried once backward functions land (T-P3-05). |
| `TSL-E314` | ownership | An interior assignment (`o.f = v`, `xs[i] = v`, `xs.length = n`, compound forms) updates a value other names may hold: the emitted Lean rebinds only the root name. | `let p = o; o.n = 2; p.n`; `a[0] = 9` after `const b = a`; a closure reading `o` created before `o.n = 5`; `b.n = 5` on a parameter | Rebuild the value instead (`o = { ...o, f: v }`); an in-place update is only carried once backward functions land (T-P3-05). |

Registered by T-P3-01 (CCR-EL-132); `TSL-E313` and `TSL-E314` by T-P0-47 (CCR-EL-151), produced by the lowering. Since T-P3-08 (CCR-EL-152) extraction produces `TSL-E300`, `TSL-E301`, `TSL-E304`, `TSL-E306` and `TSL-E307` (EL-COMP-007 §13); `TSL-E305` since T-P3-11 (CCR-EL-162, H-12 option b; a first-position spread admitted under realm assumption 6 produces none); `TSL-E310` since T-BUG-05/T-P3-12 (CCR-EL-182): a reflected realm operation (keyed by resolved origin: the built-in catalogue's `facts.realm === "refused"` rows, `ownership/realm.ts#realmOperationRefusal`, checked early in `lower/expr.ts#lowerCall`) or a user data type with an accessor/`valueOf`/`toString`/`[Symbol.toPrimitive]` member (`types.ts`'s `isRealmMember`, `ownership/realm.ts#accessorRefusal`); `TSL-E308`, `TSL-E309`, `TSL-E311` and `TSL-E312` are not produced yet (`TSL-E309`: T-P3-10; `TSL-E308`, `TSL-E311`: P5-05). `TSL-E315`–`TSL-E399` are reserved for the
ownership lane and MUST NOT be emitted until registered here; consumers are
T-P3-02 (the analysis), T-P3-03/T-P3-04 (identity and exactness refinement), and the
negative fixtures of T-P3-07.

## Translator block (`TSL-E500`–`TSL-E508`)

The translator (`packages/translate`) refuses a declaration instead of
emitting Lean that would drop or mis-translate a construct. A refused
declaration is the line `-- TSL-E5NN: function|constant <name>: <detail>` in
place of its `def` (no definition is emitted); the source map
([EL-COMP-004](004-source-maps.md)) reports it with `reporter: "translator"`
and the DRT oracle has no entry for it.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E500` | translate | The translator has no emission for this TSIR construct; emitting anything else would drop it or name a definition the facade does not have. | a generator block or `yield*`; a runtime type test the static type does not decide (`isArray`, `isUndef`, `isNull`, an undecided `typeof`); a library constant or call with no facade row; `for…of` over a value that is neither an array nor a set (a tuple, a map); an assignment to an array element; a call of a backward function inside a lambda that writes back to the enclosing scope or to the lambda's own parameter; a lambda that can throw, built inside a backward function before a write to a mutated parameter; a backward call passing overlapping places (`f(c, c)`, `f(o, o.inner)`) at two mutated positions (T-OUT-03); a tuple read at a computed index, an array method on a tuple receiver, `===` on a tuple, `[...t, x]` (T-CHK-06) | Rewrite the declaration with supported forms; the message names the construct. |
| `TSL-E501` | translate | A mutated parameter that is not proven uniquely owned (spec 007 §4 R-UniqueParam) or that escapes (§3); also a function that passes its own parameter at a mutated position of a backward function without being a backward function over it. A function whose every written parameter is proven uniquely owned and does not escape is not refused: it is emitted in backward mode (it returns the parameters with its result and on its throw channel, and its caller writes them back; spec 007 §4, §8). | a TSIR function whose effect summary has `mutatesParams` and whose `ownership` lists the parameter outside `ownedLocals`, or in `escapingLocals` (the front-end refuses these itself today: `TSL-E300`/`TSL-E301`/`TSL-E307`/`TSL-E313`/`TSL-E314`); a function `f(c)` whose body calls the backward `bump(c)` but whose effect summary does not list `c` | Make the parameter uniquely owned at every call site, or return the updated value; a function that hands its parameter to a backward callee is itself a backward function over it. |
| `TSL-E502` | translate | A module constant has a fallible initialiser: its value needs a monadic step and is not a total, pure value. A call of a total, pure, non-recursive, loop-free module function (and arithmetic on constants) is a value, evaluated in the `def` (T-OUT-15); the constant is refused when its initialiser reaches a function that may throw (JavaScript fails to load the module), has a library effect or reaches an unmodelled external, writes into a parameter, is recursive or contains a `while`, `for (;;)` or `do … while` loop (not reduced by Lean; a `for…of` is), or is declared after the constant (a temporal dead zone in JavaScript, where the translator orders callee-first); when the constant's type holds a function; or when it meets a function-typed record field. Any module constant, whatever its initialiser (`export const C = LATER`, `D = C + 1`, `{ a: LATER }`), is also refused when it reads, at module load, a constant of the same module that starts after it, a later declarator of its own statement included (`export const C = LATER, LATER = 5`) (T-OUT-18): directly, through an operand, field or item, or through a function, lambda or constant it calls or passes to a call; JavaScript throws a `ReferenceError` when such a module loads (T-OUT-18 judges by source position, never by the emit order). A lambda that is only stored (alone, in a record or array, behind an alias) is not run, so a read in it is not one; a constant of another module is initialised first. The detail names the call and why. A computation that leaves the verified model (an unsafe integer such as `2 ** 60`, a non-integral number such as `1 / 2`, a loop past Lean's recursion depth) is not a value either: Lean rejects the `def` (the `rfl` proof of completion fails) with an elaboration error at the constant and never takes a different value; the translator cannot see it, and a located refusal is T-OUT-17. | `export const LIMIT = compute(3)` where `compute` recurses, loops, throws or is declared below `LIMIT`; `export const F = makeAdder(2)`; `export const C = LATER` followed by `export const LATER = 5` | Make it a function, or call only a total, pure, non-recursive function declared above it; declare a constant above every constant that reads it. |
| `TSL-E503` | translate | A type alias recurses through aliases and containers only; it denotes no inductive family and stays an `opaque` type. | `type J = ReadonlyArray<J>` in a foreign TSIR (the front-end produces no alias declaration) | Recurse through a named interface or a discriminated union. |
| `TSL-E504` | translate | `return`, `break` or `continue` inside a `finally` block: it overrides the completion of the `try` statement, which is not modeled. | `try { … } finally { return 0 }` | Move the exit after the `try` statement. |
| `TSL-E505` | translate | A `try` statement assigns a local declared outside it: an assignment made before a throw would be lost on the throw path (the body and the handler are separate `do` terms). | `let r = 0; try { r = f() } catch { r = -1 }` | Compute the value in a helper function and assign it after the `try`, or declare the local inside the `try`. |
| `TSL-E506` | translate | A `break` leaves a `switch` case before its end from a position the translator cannot restructure (an early `break` under `if` is restructured: the rest of the case moves into the other branch). | `case 1: try { if (c) break } catch {} …` | End the case with its `break`, or move the early exit into an `if`/`else`. |
| `TSL-E507` | translate | The declaration uses a function or constant the translator refused, of its own module or of another (the refusal closes over the whole program), or a declaration the translated program does not contain: its Lean text would name a constant that is not emitted. | `user` calls `touch`, refused under `TSL-E501`; `export const USES_BAD = BAD` where `a.ts`'s `BAD = checked(LIMIT)` (a call of a function that throws) is refused under `TSL-E502` | Make the used declaration translatable, or inline what is needed. |
| `TSL-E508` | translate | A local is declared without an initialiser and its type has no `undefined`: the model has no value to start it from. | `let n: number; if (c) n = 1; else n = 2` | Initialise it at the declaration (`let n = c ? 1 : 2`), or declare it `number \| undefined`. |
| `TSL-E509` | translate | A value thrown under the opaque error carrier `TsLean.TslValue` has a type with no `tsl-value/0` form (EL-COMP-009 §7.3): `null`, a `bigint`, a function, an option whose `none` is `null`, an alias-only cycle, or a declaration whose own codec is refused. Any other thrown value (a number, string, boolean, `undefined`, a record, a union, a tuple, or an array, option, map or set of them) is thrown as its encoding. | `throw null` | Throw a number, a string or a declared record type of its own. |

Registered by T-P2-32 (CCR-EL-159). Producers: `packages/translate/src/refusal.ts`
(the code table), raised from `stmt.ts`, `expr.ts` and `funs.ts`,
reached through `translate()` (`packages/translate/src/translation.ts`), which
places the refusal line of a declaration (`assembleFunctions`). `TSL-E507` is
produced by the program reference graph, not per module: `ProgramIndex.link`
(`packages/translate/src/program.ts`, T-P2-55, CCR-EL-179, T-REF-01) takes the
refusals the emission raised and closes `TSL-E507` over the references of the
whole program, one fixpoint by declaration id: a use of another module's
refused declaration, or of a declaration the translated program does not
contain. `translate()` reads the result (`Linked`) for the refusal line, the
declaration's outcome and the module's imports (negative test:
`cross-module-ref.test.ts`).
Each code has a negative test in `packages/translate/test/`
(`stmt.test.ts`, `funs.test.ts`, `sourcemap.test.ts`, `alias-groups.test.ts`).
`TSL-E509` is registered by T-P2-39 (CCR-EL-168), raised from `stmt.ts`
(negative test: `throw-values.test.ts`); T-VAL-05 (CCR-EL-200) narrows it to a type with no value form.

`TSL-E510` (T-P2-43, CCR-EL-170) is not a declaration refusal: it refuses a
whole project whose modules the generated layout cannot hold, before
anything is written, with one located diagnostic (`<module>:1:1`) per module
involved. Producers: `packages/translate/src/lean-names.ts`
(`LeanNames.layoutProblems` for the Lean tree, returned by
`translate()` as `Translation.projectRefusals` and raised by `ts-lean translate` and
`ts-lean verify --project` through `leanCorpusFiles`); `packages/cli/src/corpus.ts`
(`tsirGoldenFiles` for the TSIR documents, raised by `ts-lean extract --out`
and `verify --project`). Negative tests: `packages/translate/test/layout-problems.test.ts`,
`packages/cli/test/verify.test.ts` ("refuses modules the generated Lean layout
cannot hold") and `packages/cli/test/extract.test.ts`.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E510` | translate | The project's modules do not fit the generated layout: a Lean module name component that is not a plain identifier or is a keyword, a component spelled like the root namespace or `TsLean` (every reference the generated Lean makes is qualified, `<Root>.<M>.x` or `TsLean.JsNum.add`, and Lean resolves such a name inside the namespaces enclosing it first; T-P2-55), a module mapping to a Lean module the layout reserves (`<Root>.External`, `<Root>.Shapes`, `<Root>.Oracle`, `<Root>.<M>.Oracle`), two modules mapping to one Lean module (compared without case), or a module `<m>/codec.ts` that declares a name the codecs of `<m>.ts` define in the same Lean namespace `<Root>.<M>.Codec` (`enc_Record_R`, `dec_`, `encS_`; T-VAL-05), or two modules mapping to one TSIR document. One generated file would overwrite another, or name a module Lean cannot import. | `a-b.ts` and `aB.ts` (both `<Root>.AB`); `oracle.ts`; `2fa.ts`; `program.ts` next to `program.tsir.json`; `p/codec.ts` declaring `enc_Record_R` next to `p.ts` declaring a record `R`; `lib/tsLean/jsNum.ts` | Rename the file. |

`TSL-E511` (T-P2-55, CCR-EL-179) refuses the references an import cycle
makes. Each module is one Lean module that imports every module whose
declarations its Lean text names (every reference is qualified by its owning
module), and a Lean `import` cannot be cyclic, while TypeScript resolves
cyclic imports. Every module constant and function that mentions a
declaration of another module of the same cycle (a strongly connected
component of the module graph) is refused, located at its declaration, none
preferred over another; `TSL-E507` then refuses its users, and the imports
that remain are acyclic. A cycle made by type declarations alone cannot be
broken by a declaration refusal (the front end synthesizes the types a module
uses in that module, so it never produces one): the project is refused, with
one located diagnostic (`<module>:1:1`) per module of the cycle, nothing
written. Producers: the program reference graph, `ProgramIndex.link` in
`packages/translate/src/program.ts` (`Linked`: the declaration refusals, one
fixpoint by declaration id together with `TSL-E507`, and the type-only
cycles), reached through `translate()` in `packages/translate/src/translation.ts`
(the project refusal as `Translation.projectRefusals`), raised by
`packages/cli/src/corpus.ts` (`leanCorpusFiles`).
Negative tests: `packages/translate/test/cross-module-ref.test.ts` and
`packages/cli/test/cross-module-ref.test.ts`.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E511` | translate | The declaration mentions a declaration of another module of the same import cycle (a Lean import cannot be cyclic); or, as a project refusal, the modules' type declarations alone import one another. | `a.ts`'s `f` calls `b.ts`'s `g`, and `b.ts`'s `g` calls `a.ts`'s `f` (both refused, and `b.ts`'s `readK`, which reads `a.ts`'s `K`) | Move the declarations the modules share into one of them (or into a third module both import), so the imports form no cycle. |

`TSL-E512` (T-FLOW-05, CCR-EL-196) refuses a value that flows into a declared
type the translation cannot convert to. Every value lands at a declared type
through a flow site (EL-COMP-005 §6.1, `programFlows`); `emitExpr` converts it
to the site's target through `packages/translate/src/convert.ts`, the only
module that emits a conversion: identity, a record rebuilt field by field, a
variant injected into its union (the variant record of the union itself, or a
separately declared record rebuilt as the variant its discriminant names), an
option (`some`, `none`, `Option.map`), an array element-wise, a function value
adapted over the parameters it declares (parameters contravariant, the result
covariant), and the unwrap of an `assumeCast` over an option, `Option T` → `T`,
whatever its assumption: the non-null assertion `x!` (`nonNull`) and the cast
`x as T` (`cast`) are one construct in the model and take the same total unwrap
(a model failure on `none`, CCR-EL-225). Any other pair of types has no
conversion, and the declaration is refused rather than left to Lean's own
unification, which elaborated some of those pairs and rejected others. The
message names the site's rule and path and the two types, so the refusal is
located at the value. A conversion that fills a field with `none` (the source's
declaration lacks an optional field of the target) exists only where the
front-end's `missingOnWidening` reports the same first path; R-Exact (`TSL-E305`)
refuses those unless the value is exact. Producers: `packages/translate/src/convert.ts`
(`conversion`), applied by `emitExpr` in `packages/translate/src/expr.ts`.
Negative tests: `packages/translate/test/convert.test.ts` and
`packages/translate/test/flow-conversions.test.ts`.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E512` | translate | A value flows into a declared type the translation cannot convert to: its type is neither the site's target type nor one the conversion catalogue (record, variant injection, option, array, function value, the unwrap of `x!` or `x as T`) can turn into it. | `const x: Tuple = pair` with `pair` and `Tuple` tuples of different record types | Give the value the declared type (build it where it is declared), or change the declared type. |

`TSL-E513`–`TSL-E599` are reserved for the translator lane and MUST NOT be
emitted until registered here.
