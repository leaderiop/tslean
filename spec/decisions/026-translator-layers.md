# ADR-EL-026: The translator has layers that import in one direction; the recursion of its emitters goes through the scope
> **Status:** Proposed
> **Date:** 2026-12-27
> **Extracted-from:** [D-33](../../.tasks/decisions/D-33-architecture-for-speed.md) decision 3
> **Change:** CCR-EL-430

## Context

On 2026-12-26, 11,615 of the 19,015 lines of `packages/translate/src` were in one import cycle of 7 files. Two of them were then split into modules (T-P6-360, T-P6-362), and the cycle had 88 files. Nothing in a cycle can be tested, cached or built without the rest, so a change of one expression made every test of the translator run again.

One of the causes is real: a statement holds expressions, an operand is an expression, a lambda holds statements, and an `Effect.gen` block holds both. The others were things that stood in the wrong file: the limits of Lean's elaborator beside the emission of functions, the comparison of two Lean types beside the conversions, and what the Effect adapter says of a type beside what it emits.

## Decision

**The layers**, lowest first. A layer imports only the ones named.

| Layer | What it answers | Imports |
|---|---|---|
| text | how Lean text is spelled, printed and measured, and how a refusal is raised | nothing |
| types | what the program declares and what each library member is: the Lean name, type and codec | text |
| scope | what the emission of one declaration knows, the shape of what it gives, and what is read of its statements and places without emitting them | text, types |
| conversions | whether two types are one in Lean, how a value lands at another type, and at which type a value is held | the above |
| expressions | the Lean term of an expression, library adapters included | the above |
| statements | the `do` lines of a statement | the above |
| run | the value of a constant, and what it costs the kernel | the layers up to expressions, never statements |
| module | the declarations, the files and the result of a translation | all |

**The recursion is a table in the scope.** `scope.ts#Emitters` has one function for expressions and one for statements, `emitters.ts` fills it, and every scope carries it. A module that meets a part it does not emit itself asks its scope: `ctx.emit.expr(…)`. The module of one kind of expression does so for its operands, so it does not import the dispatch over all kinds, `expr/emit.ts`.

**The run stands beside the emission.** It asks the expressions what their emission checks, and it gets no term: the emitters of its scopes throw. No question reaches an emitter today (checked over the call graph), and one that did would stop the translator, not give a wrong answer.

**A test keeps this, with no exception.** `tests/import-layers-translate.test.ts` holds the table. It fails on a cycle of value imports, on an import against the layers (type imports too, because a package needs the types of what it imports), and on a file that is in no layer.

## Alternatives considered

- **Expressions and statements in one file.** This lost because the file would have 6,000 lines, and each change of it would reach everything, as today.
- **A module variable that the statements set when they load.** This lost because a module that forgets the import fails at run time, and the order of the imports then has a meaning.
- **A scope without emitters as a type of its own, for the questions of the run.** The compiler would then hold the rule that a question makes no term. This lost because more than a hundred signatures would name the second type, and the failure it prevents is loud.
- **A list of allowed exceptions in the test.** This lost because each exception puts its two files back into one unit.

## Consequences

**Positive**: a layer can be tested with only those below it, and T-P6-373 can make packages of the layers.

**Negative**: a call through the scope is one step longer to follow than a call of an import.

**Trade-off accepted**: `declarationScope` takes the emitters as a parameter, so a test that builds a scope passes them.
