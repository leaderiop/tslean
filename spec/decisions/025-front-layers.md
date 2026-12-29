# ADR-EL-025: The front end has layers that import in one direction; its recursions go through the contexts
> **Status:** Proposed
> **Date:** 2026-12-27
> **Extracted-from:** [D-33](../../.tasks/decisions/D-33-architecture-for-speed.md) decision 3
> **Change:** CCR-EL-437

## Context

On 2026-12-27, 65 of the modules of `packages/front/src` were in one import cycle: the type mapper, the library adapters, the lowering of expressions and of statements. The mapper imported the Effect adapter, the adapter imported the lowering, and the lowering imported the mapper. Nothing in a cycle can be tested, cached or built without the rest, so a change of one expression made every test of the front end run again. [ADR-EL-026](./026-translator-layers.md) is the same decision for the translator.

Two of the causes are real. A type holds types, and the types of a class of another module come from the collection of that module. An expression holds expressions, and a lambda holds statements. The others were things that stood in the wrong file: what the Effect adapter says of a type beside what it lowers, what an async function is beside the lowering of `await`, how a class is shaped beside the mapping of its type, and binding patterns, which parameters have too, among the statements.

## Decision

**The layers**, lowest first. A layer imports only the ones named.

| Layer | What it answers | Imports |
|---|---|---|
| values | what is true of one TSIR value, type or name, whatever the program | nothing |
| source | what the program and the checker say: the project, the origin of a symbol, the exact text of a literal, the registry of libraries, the refusals | nothing |
| types | the TSIR type of a checker type, the declarations it needs, and what the Effect adapter says of a type | values, source |
| ownership | who owns, writes, throws and keeps what, read from the lowered program | values, source |
| scope | what the lowering of one declaration knows, and the shape of what it gives | values, source, types |
| questions | what is asked of an expression, a place or a call before it is lowered | the above |
| expressions | the TSIR of an expression, a pattern, a parameter or a generator block, library adapters included | the above |
| statements | the TSIR of a statement | the above |
| module | the declarations, the files and the result of an extraction | all |

**The two recursions are tables in the contexts.** `types/context.ts#TypeMapper` has the mapping of a type and the collection of a module's declarations; `types/mapper.ts` fills it. `lower/context.ts#Lowerers` has the lowering of an expression and of a body; `lower/lowerers.ts` fills it. Every context carries its table. `mapType` and `lowerExpr` ask it, so a module that meets a type or an expression calls them as before and does not import the module that knows every kind.

**Ownership stands beside the types.** Its rules read the TSIR program, never the checker's types. The mapper tells R-Exact one thing, the keys that a class keeps on its prototype, through `prototype-keys.ts`, a table of its own.

**A test keeps this, with no exception.** `tests/import-layers.test.ts` holds the table. It fails on a cycle of value imports, on an import against the layers (type imports too, because a package needs the types of what it imports), and on a file that is in no layer. The registry finds its areas by the names of the files beside it, and the test names that one import, whose path is computed. Any other computed import fails it. The test and the one of the translator read the imports from the syntax tree, with one reader, `tests/support/import-layers.ts`.

## Alternatives considered

- **`ctx.mapper.map(…)` and `ctx.lowerers.expr(…)` at each call**, as in the translator. This lost because `mapType` and `lowerExpr` have hundreds of callers, and one function in the context gives the same graph with none of them changed.
- **The mapper below the adapters, which hand it their rules when they load.** This lost because a module that forgets the import fails at run time, and the order of the imports then has a meaning.
- **Questions and expressions in one layer.** This lost because a third of the lowering lowers nothing: it reads the checker and the scope. A test of it then needs no lowering.
- **Reading the imports by regular expressions.** The test of the translator did, and a comment inside the brackets of a dynamic import hid it.

## Consequences

**Positive**: a layer can be tested with only those below it, and T-P6-373 can make packages of the layers.

**Negative**: a call of `mapType` or `lowerExpr` is one step longer to follow than before, and one stack frame deeper.

**Trade-off accepted**: a context is made by `types/mapper.ts#createTypeMapContext` and `lower/lowerers.ts#makeLowerContext`, which know every module of their recursion. A test that builds a context loads them all.
