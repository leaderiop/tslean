# EL-COMP-008 — TSL diagnostic registry

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-008 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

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
author what valid input to write instead. Both are true for each program that
gets them: a message names the place that has to change and, where one code
covers several causes, the cause that the code found there. It holds no task id
and no number of a syntax kind, and it asks for nothing that an author cannot
write. `packages/front/test/messages-name-the-cause.test.ts`
holds a row for each cause and searches the sources (T-P6-330). Error-category diagnostics prevent
the affected input from being lowered; advisory diagnostics remain evidence
and do not change the verification verdict, as required by ADR-EL-006.

The project loader MUST classify native TypeScript diagnostics by
`DiagnosticCategory`, not by numeric-code range. Each native error becomes a
`TSL-E001` refusal retaining its TypeScript code and located file span. Warnings,
messages, suggestions, and language-service plugin diagnostics are advisory.
`strict` and every strict-family flag are required (ADR-EL-006 clause (a)):
`strict` off emits `TSL-E002` at the project config; with `strict` on, every
option of the strict family (`alwaysStrict`, `noImplicitAny`, `noImplicitThis`,
`strictBindCallApply`, `strictBuiltinIteratorReturn`, `strictFunctionTypes`,
`strictNullChecks`, `strictPropertyInitialization`,
`useUnknownInCatchVariables`) is required at its effective value, and a flag
that is off emits its own `TSL-E002` at the project config, naming the flag.
`noCheck` on, in the tsconfig or in what it extends, emits a `TSL-E002` after
them: the checker reports no type error in any file then. So do `noLib` and
`libReplacement` on, which put other declarations of the standard library in the
place of TypeScript's own; `noResolve` on and `noUncheckedSideEffectImports`
off, which hide an imported file that the checker did not read; `preserveSymlinks`
on, which makes two files of one; and an option that ts-lean has no class for,
whatever its value. These come in the order of their names, one diagnostic per option.
Every option of the pinned TypeScript has a class (`OPTION_CLASSES` of the front
end): it changes neither types nor values, it must have a certain value, it
changes the types, the files or the program and is modelled, or it is refused.
An option that says which file an import means (`paths`, `rootDirs`,
`moduleSuffixes`, `customConditions` and their like) is of the third class: a
result is about the files that the checker found with it, and each import is
compared with the file that Node loads for it, by what is found and never by the
option (`import`, `export … from`, `import()`, a side effect, `import … =
require`; not an import that only asks for types).

- **Another file**: the project is refused with `TSL-E010` at the import. So is
  a second module of the same file (`./s.ts?x`), a module of Node that `paths`
  replaces, a file of the program behind a declaration file, JavaScript that the
  compiler makes of another source than the one the checker read, there or not
  yet, and a text without an ending (`./v`) that stands for another source
  without `moduleSuffixes`.
- **Not known from the files alone**: accepted, and the report has one entry of
  the whole program, `a:files.1`, ASSUMED. It names each such import with the
  checker's file, five at most, and counts the rest: Node finds no file (`@/v`
  through `paths`, which a bundler resolves); Node finds a file only for another
  text (`./v` for `v.ts` or `v/index.ts` under `moduleResolution: bundler`: for
  `import` Node looks for no ending and no index file; where the compiler writes
  `require` it does, and nothing is said); Node loads JavaScript of the same
  package as the TypeScript source (`dist/v.js` for `src/v.ts`, or `v.js` beside
  `v.ts`), which has to be what the compiler makes of it, in the same words
  whether `dist` is built or not; the file is another one when Node is started
  with `--conditions`; the name begins with `#/`, which Node knows since 24.14
  and 25.4 only; or it is a plain `require` in JavaScript, outside `const x =
  require(…)`, for which the checker does not say which file it read, and its
  text alone does not say it (`#v`, a package, a declaration file beside the
  JavaScript). Where Node's file is not in the program, and no declaration file,
  package or build explains that, such a `require` is refused as another file.
- **The same**: nothing is said. `./v.js` counts as the source that stands there.

The same entry names the files of the project that Node itself does not load,
because the compiler writes them in one format and Node reads them in the other.
TypeScript reports nothing of it under `moduleResolution: bundler`, and a bundler
takes such a file. The compiler writes a `.mts` file as an ES module, a `.cts`
file as CommonJS (under `preserve` as it stands there), and any other by the
option `module`. Node goes by the ending, and for `.ts` by the `type` of the
nearest package.json; without one it goes by the syntax. So the entry names a
file with `import` or `export` where package.json says `"type": "commonjs"`, as
`npm init` of npm 11 writes it; one that `module: commonjs` writes with `exports`
where it says `"type": "module"`; a `.cts` file with `export` under `preserve`;
and one with `import … = require(…)` or `export =` beside `import` or `export`,
or in a `.mts` file. For each reason it names five files at most, says that the
result holds only for a program that a bundler has made, and how Node would load
them. Nothing is said of a file without import and export, under `node16` to
`nodenext`, where the compiler writes what Node asks for, and of JavaScript that
is CommonJS by hand (`exports.a = 1`). Nothing is said either of a package.json
whose `type` is no text (`{"type": null}`): TypeScript reads it as one without a
`type`, and Node refuses the package.json itself and loads no `.js` file by it.
This is known and left open.

An import that the compiler drops, since nothing uses it or only types do, is
named like any other: Node's own type stripping keeps it, unless it says `type`.

A file without import and export is no module for the checker, which then has no
name for it. Such an import (`import "./w.ts"`) means one of these files of the
program; where Node loads another file, the project is refused in the same way.

What Node loads is told by the resolution algorithm of its documentation
(`packages/front/src/node-file.ts`), which reads package.json files and runs
nothing. It does not ask the Node that runs ts-lean, so the answer does not
depend on its version. It is for a Node that is started without
`--preserve-symlinks`, hooks (`--import`), a package map or `NODE_PATH`.
JavaScript sources are verified only when the checker checks them (ADR-EL-006
clause (b)): when the program holds a JavaScript file (`.js`, `.jsx`, `.mjs`,
`.cjs`) and `checkJs` is not on, the project is refused with one `TSL-E007` at
the project config, after the `TSL-E002` refusals. The message names the files
in the order of their paths, five at most, and counts the rest. The setting
`allowJs` alone refuses nothing. A file whose last `@ts-check`/`@ts-nocheck`
pragma, read as below, is `@ts-check` was checked and does not count; a file
that comes in through a package always counts. The whole project is refused, not
only what reaches the file, because a file nobody checked can change what
another file reads.
A project source under `@ts-nocheck` is not checked, whatever its language and
whatever `strict` and `checkJs` say, so the project is refused with `TSL-E008`,
one per such file, located at the pragma comment and naming the file, after the
configuration refusals and before the `TSL-E001` refusals. The pragma is read
where TypeScript reads it: a `//` comment among the file's leading comments
whose pragma name is `ts-nocheck` (case-insensitive), the last
`@ts-check`/`@ts-nocheck` among them winning. The pragma name is the run of
ASCII letters and `-` after `//` or `///`, spaces or tabs, and `@`, as the
TypeScript 7 checker reads it (`@ts-nocheck.` and `@ts-nocheck1` are
`ts-nocheck`; `@ts-nocheckx` and `@ts-nocheck-foo` are other names).
Declaration files are out of scope.
One source file that the program holds under two paths (a symbolic link and its
target, or two ways through a linked folder) refuses the project with
`TSL-E009` at the project config, naming both paths, five files at most: Node
goes by the real path, so there is one module with one state. A linked file or
package that is reached by one path only is read as it stands.
`noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are handled per
construct (ADR-EL-006 clause (e)): with a flag off, a construct whose
translation rests on a type the flag weakens is lowered from the model or
refused at its site; no `compilerOption` assumption is recorded. API-backed checker and program handles are
valid only inside the synchronous project callback; the loader closes their
native process on both normal and exceptional callback exits.

The repository root is the unit of path identity: spans, source maps and
declaration ids are repository-relative. The loader therefore never widens it.
A project whose `tsconfig.json`, or any source file of its program (an
`include`/`files` entry, a relative or `paths`-mapped import), lies outside the
root is refused with `TSL-E005` located at the project config, before any span is
built; the message names each offending file relative to the root's parent (at
most five, then a count). Default-library and `node_modules` files are not
project sources and are not refused. A file is one of
`node_modules` when both of its paths have such a folder, the one it is imported
by and the real one, each below the root where it is in there. So a linked
package of the workspace belongs to the project, and so does what a link of the
project shows of an installed package; their type errors count. What the `tsconfig.json` names itself belongs too. A declaration file
outside the root is a package's. A `tsconfig.json` TypeScript cannot open
is `TSL-E003`, and so are the three cases of a project with `references` below. Neither refusal is an internal error: `extractProgram` returns a
program with no modules and the located diagnostic, and the CLI exits 2.

TypeScript reports no error in the sources of a project that is named in
`references`: it puts them in the place of the declaration files and leaves
their check to their own project. The loader MUST check the program that it
extracts, so it opens a project with `references` without them, through a
configuration that exists only in memory, lies beside the user's one and extends
it. Every source of a referenced project is then checked with the options of the
project that is extracted. The user's own project is opened too, for comparison:

- The options, the files that are named, and the file that each import means
  must be the same, else the project is refused with `TSL-E003`: at the import
  when it means another file with the options of the referenced project. The
  declaration file that the referenced project writes for a source counts as
  that source.
- A referenced project that is imported as a package counts through its built
  declaration files, as every other package does: its types are read, its
  values are not in the program, and neither are its writes; the entry
  `a:unwritten` covers them. When it is not built, the message says so and
  the hint gives the `tsc -b` command (`TSL-E001`).
- `TS6059` and `TS6307`, which are about where output goes, count only when the
  user's own project has them. Every other diagnostic of either project counts.
- When a referenced project whose sources are in the program makes class fields
  in another way (`target`, `useDefineForClassFields`), the project is refused
  with `TSL-E002`.
- A referenced configuration that cannot be read, one that writes `references`
  in a way that only TypeScript reads (an escape, a capital), and a `tsconfig.json` with
  `references` and no files of its own, are `TSL-E003`.

A source file whose syntax nests deeper than 256 levels below the file node is refused with `TSL-E006`, located at the first node past the bound, before the checker or any pass reads it: the passes recurse on syntax, so a deeper source overflows the stack, and the native checker needs cubic time on it. The refusal is of the project, as `TSL-E005` is, and the CLI exits 2; the message counts the other files that nest past the bound. The deepest file of the qadi core nests 44 levels, and a generated ladder of 80 `else if` branches (about 250 levels) is still read.

## Loader block (`TSL-E001`–`TSL-E013`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E001` | loader | The file has an error-category TypeScript diagnostic. | `Type 'string' is not assignable to type 'number'.` | Fix every error-category TypeScript diagnostic before extraction. |
| `TSL-E002` | loader | A required compiler option is missing or disabled: `strict` is off, or `strict` is on and a strict-family option is turned off (one diagnostic per such option, naming it); or `noCheck` is on, which switches the checker off for every file; or `noLib` or `libReplacement` is on, which replaces the standard library's declarations; or `noResolve` is on or `noUncheckedSideEffectImports` is off, which hides a file that was not read; or `preserveSymlinks` is on; or an option is set that ts-lean does not know; or a referenced project makes class fields in another way. | `strict must be enabled.` / `<option> is turned off, but ts-lean requires every option strict enables.` | Enable `strict` and remove every `<option>: false` of the strict family and the option that the message names from `tsconfig.json`. |
| `TSL-E003` | loader | The selected `tsconfig.json` is missing or invalid; or it lists a file whose name has no ending and for which TypeScript finds no other file (T-P6-553); or it has `references`, and one of them cannot be read, it has no files of its own, or an import means another file without them. | `Cannot read tsconfig.json.`; `"files": ["a.ts", "b"]` with a file `b` and no `b.ts` | Pass an existing, valid `tsconfig.json` file. Give the listed file the ending of what it holds, or take it out of `files`. |
| `TSL-E004` | loader | A requested file is outside the selected TypeScript project. | `src/example.ts is not included by the project.` | Include the file in the selected project or select its owning `tsconfig.json`. |
| `TSL-E005` | loader | The project's configuration or a source file of its graph lies outside the repository root: the `tsconfig.json` itself, an `include` or `files` entry, or an import, also one of a linked package. Library and `node_modules` files (by both paths) and declaration files outside the root are not project sources. | `Project source outside the repository root: shared/a.ts (named by the tsconfig include or files)` | Select a `tsconfig.json` in a directory that contains every source file of the project, or keep the project's include, files, paths and imports inside its own directory. |
| `TSL-E006` | loader | A source file of the project nests syntax deeper than the front reads (256 levels below the file): a long call chain, a left-nested sum or string concatenation, deeply parenthesised or nested array, object or function literals, an `else if` ladder, deeply nested generic types. The refusal is of the project, located at the first node past the bound. | `Source nested deeper than 256 levels at index.ts:1:293` | Name intermediate results with `const` bindings, or split a long chain, sum, ladder or literal into steps. |
| `TSL-E007` | loader | The program holds a JavaScript file that the checker did not check: `checkJs` is not on and the file has no `// @ts-check` (ADR-EL-006 clause (b)). The checker reports no error in it, so its types are not evidence; the project is refused at the project config, and no declaration of it is extracted. | `JavaScript sources are not type-checked: checkJs is off, so the checker reports no error in next.config.js, src/legacy.js, and the types there are not evidence.` | Set `"checkJs": true` in `tsconfig.json`, or write `// @ts-check` at the top of each named file, and fix what the checker reports; or leave the files out of the project. |
| `TSL-E008` | loader | A project source is not type-checked: it carries a `@ts-nocheck` pragma (a `//` comment among its leading comments, the last `@ts-check`/`@ts-nocheck` there winning), so the checker reports no error in it, even under `strict` and `checkJs`, and its types are not evidence. The project is refused, one diagnostic per such file, located at the pragma; no declaration is extracted. Declaration files are out of scope. | `Source file is not type-checked: src/legacy.ts carries a @ts-nocheck comment, so the checker reports no error in it and its types are not evidence.` | Remove the `@ts-nocheck` comment and fix what the checker reports, or leave the file out of the project. |
| `TSL-E009` | loader | The program holds one source file under two paths: a symbolic link and what it points to, or two ways through a linked folder. Node goes by the real path and loads it once; the checker reads two files, so a write through one path is not seen through the other. The project is refused at the project config. A hard link is two modules for Node too, and declaration files are out of scope. | `One file under two paths: l.ts and s.ts. Node loads it once, and the checker reads it as two files, so what is written through one path is not seen through the other.` | Import the file by one path only, or leave the link out of the project. |
| `TSL-E010` | loader | An import means one file for the checker and another for Node (`types` in a package.json, `customConditions`, `moduleSuffixes`, `paths` over an installed package, a link in another folder, a `%` in the text). It stands at the import. An import whose file cannot be known, and a file that only a bundler loads, is accepted, with the entry `a:files.1` in the report. | `Import means another file for Node: "#v" is v1.ts for the checker, and Node loads v2.ts.` | Let TypeScript and Node find the same file: import it by its relative path, or give the `types` condition, `paths` and `moduleSuffixes` the file that runs. |
| `TSL-E011` | loader | A name with a value (a variable, a function, a class, an enum, a namespace) that a source file without `import` and `export` declares is used in another file; or it is used in its own file, and another such file, a package or the standard library declares it too. The checker takes such a file for a script, whose names are global. Node loads each file as a module, where they are local, so the use means something else there, or nothing. The project is refused at the first use of each name in each file. The setting does not matter (`module`, `moduleDetection`), nor whether a page or a bundler makes one scope of the files: that is not accepted. A use in a type is no use of the value. What only `declare` or a declaration file declares is no value of a source file and is read as before. | `Name shared between files: "G" is declared in g.ts, which has no import and no export, and is used in a.ts.` | Export the name from its file and import it where it is used, or make the file a module with `export {}`. |
| `TSL-E012` | loader | One scope declares a name twice, and TypeScript does not make one thing of the two. It reports them, and a comment (`@ts-ignore`, `@ts-expect-error`) can silence that. Then the checker takes one of the two, and the program that runs has the other one, or Node does not load the file. So the declarations are read and not the errors (`packages/front/src/declared-twice.ts`): of a variable, a function, a class, a type, a parameter, an import (which declares its name too), a member of a class or a type, a key of an object literal, an exported name, a label. One thing are: the overloads of a function or a method with one body; interfaces, namespaces and enums of one name; a class with an interface or a later namespace, a function with a later namespace; a type beside a value; a getter with its setter; a `var` beside a `var` or a parameter. The two are exported in one way. Two bodies of an interface that have one property write it alike. Two `export *` that bring one name from two places are refused, unless the file exports the name itself. Some pairs are errors of JavaScript alone: a `var` and a function in one block, a caught error and a function in its block. The project is refused at the second declaration, and the message has the place of the first. | `Name declared twice: "a" is an import at a.ts:2:10 and a constant here, in one scope. Node does not load such a file, or it keeps one of the two, which need not be the one that the checker takes.` | Give one of the two another name. |
| `TSL-E013` | loader | A comment (`@ts-ignore`, `@ts-expect-error`) silences an error of TypeScript that the program runs into. (1) A value is used that is imported or exported as a type only (TS1361, TS1362): the checker reads the name as the value, and Node has none. (2) An error after which JavaScript cannot read the file: a second `default`, a `const` without a value, a `return` outside of a function, a private name that its class does not have. These are the numbers of `NOT_READ` (`packages/front/src/project.ts`), each run in Node in several forms, outside of what is dropped with the types. A number that Node takes in some forms (a modifier, a regular expression) is not among them. (3) An import or an export, not of a type, of a name that is not there, that its file keeps to itself or exports as another one (TS1192, TS2305, TS2459, TS2460, TS2595, TS2597, TS2613, TS2614, TS2616, TS2724, TS2304, TS2552): Node does not load the file, or reads `undefined` in CommonJS. What a comment silences is asked of a second checker, which sees the same files without the words of these comments; a project without such a comment does not start it. The project is refused at each of these errors. Any other silenced error leaves the entry `tsIgnore` in the report. | `Silenced error that the program runs into: TS1361: 'v' cannot be used as a value because it was imported using 'import type'. The program runs without the value, and the checker reads the name as if it were there.` | Repair what TypeScript reports without the comment. |
| `TSL-E014` | loader | An `import` or an `export … from` that is not of a type has an attribute that Node does not take for the file. Node (22.12 to 26) knows `type: "json"` alone, and for a JSON file; after any other it loads nothing of the file that imports. TypeScript asks no question about it. An attribute that a bundler knows (`type: "css"`) is refused too. `with {}` is no attribute. An `import()` refuses the declaration that calls it (`TSL-E213`), with an attribute or without, and a JSON file of the project is refused itself (`TSL-E242`). The same attribute twice is no JavaScript, and is refused too. The JSON file of a package imported without the attribute, which Node does not load and a bundler takes, is named in the entry `a:files.1`. The project is refused at the import. | `Import attribute that Node does not take: "./b.ts" with type: "json". Node loads nothing of this file: Node takes it for a JSON file only.` | Leave the attribute out. |
| `TSL-E015` | loader | A file holds syntax that TypeScript takes without an error, that the compiler writes as it stands, and that Node does not read: it loads nothing of the file, so no result about the file is about a program. What counts is what the compiler makes of the source, as for an enum. (1) A deferred import, `import defer * as m from` or `import.defer(…)`, for every target; also one that nothing uses, which the compiler leaves out unless `verbatimModuleSyntax` is set. (2) A decorator, where `target` is `esnext`, unless `experimentalDecorators` is on or `useDefineForClassFields` is off: then the compiler rewrites it. (3) An `accessor` field, where `target` is `esnext`. For a lower target the compiler rewrites (2) and (3), and the class is refused alone (`TSL-E242`, `TSL-E121`). (4) A binding or a label with the name `await`, where TypeScript says nothing (a parameter, an enum, a namespace), in a file that Node reads as an ES module: it imports or exports, `moduleDetection`, its ending or the nearest `package.json` says so, and the compiler writes no CommonJS for it. (5) A class, an enum, a namespace, an `import … =` or an import with the name `eval` or `arguments`; an import that nothing uses only under `verbatimModuleSyntax`, as the compiler drops it otherwise. An escape in a name changes nothing. An export, or an import of one, whose name has half a pair of units (`'\uD800'`). (6) A private name in a destructuring pattern. (7) A function or a class that is the whole body of an `if` or a loop. (7a) A write to what JavaScript cannot write to, by what is left when the types are gone: `(eval as any) = 1`, `(o?.q as any)++`, `[([x])] = b`, `for ((1 as any) of b)`, for each operator that writes, each pattern and both loops. The compiler drops parentheses that stand directly around an assertion, and no others. A write to a call (`(g() as any) = 1`) is read by Node and throws when it runs: it is not refused here. (7b) A comma behind the rest of a pattern. (7c) A `delete` of a variable or of a private field. (7d) A class under an assertion that stands first in a statement (`(class {} as any).q = 1`): the compiler writes `class {}.q = 1`; also where Node would read the rest as another statement (`(class Q {} as any)[0]`). (7e) What the compiler turns into another program: TypeScript 7.0.2 and 7.1.2 drop the parentheses that stand directly around `as`, `<T>` or `satisfies`, and do not look at what then meets. `-(-x as T)` is `--x`, and `+(+x as T)` is `++x`: a sign before the same sign, or before `--` or `++`, unless a comment stands between them, which `removeComments` takes away. `return (/* a comment of several lines */ x as T)` ends before `x`, and so do `yield` and `throw`, also with more behind the parentheses (`… as T) + 1`); with a `//` comment the compiler keeps them, and under `removeComments` nothing is left of either. For a target below es2017 the same holds for the value of `await`, since the compiler writes a `yield` for it, and for every target for the body of an arrow function without a block: the compiler writes a `return` for it when the function needs a variable of its own, and whether it does depends on the whole function and on the target, so such a body is refused also where it stays as it is; `yield*` may have a line break behind it, and for a target below es2018 what an async generator gives stands in a call. `(class {} as T).q = 1` at the start of a statement is a declaration, also where its value does not change (`(class K {} as T)[0]`), and where it stands alone, since it then gives its name to the block around it. The value would be another one than the result says, and Node, when it takes the types out itself, gives the right one; the project is refused for both, since nobody knows here how the file is run. The same loss needs no assertion where the compiler itself moves a comment that stands on a line of its own: behind `=>`, before the body of an arrow function without a block in which it needs a variable (most uses of `?.` and `??` below es2020, `??=`, `||=` and `&&=` below es2021, a private name and a class below es2022, a class with an `accessor`, or with `useDefineForClassFields` off, for every target); behind `await` below es2017; behind the `delete` of a `?.` below es2020; and before the name of a class with an `accessor`. The comment alone is not refused, and any such part of the function counts, also where the compiler does without a variable. TypeScript 7.1.2 writes the first of these right, and not in an arrow function within another. The test also puts a comment into each gap between two tokens of some 250 programs and asks the compiler for every `return`, `throw`, `yield`, `break`, `continue` and `async` that ends its line too early, so that it does not rest on this list. Refused though the program is the same: such a comment before a value that binds less closely than the operator behind the parentheses, for which the compiler sets new ones (`return (/* … */ x < y as T) + 1`), also where a `?.` stands in them or behind them, for a target below es2020. The message says that the compiler turns it into another program. `another-program.test.ts` compares the values of some 11,000 generated programs, as the compiler writes them and as Node reads the source. `(x as T /* a comment of several lines */)++` ends before the `++`, which then belongs to what follows, or to nothing. (7f) An `in` under an assertion in the first part of a `for`, which becomes a `for … in`; `for (async of …)` without `await`, also `for ((async as T) of …)`; `arguments` in a field or a static block of a class, where no function around it gives it and the compiler leaves it in the class: `target` es2022 or later, and with `useDefineForClassFields` off not a public field of the instance, which it moves into the constructor. `("use strict" as T)` among the first statements of a function with a default value, a pattern or a rest among its parameters, which becomes a directive; for a target below es2018 also where the compiler writes those parameters in another way. An `in` also where a `yield` stands for `await` (below es2017), and too much is refused behind `||=`, `&&=` and `??=` of a lower target. (7g) An `await` in the computed name of a method or an accessor (`{ [await x]() {} }`), which the compiler rewrites as if it stood in the method: below es2017, and for es2017 where either the method or the function around it is an async generator and the other is not. Node loads nothing of the file, or the name becomes `[object Object]`. Below es2017 also an `await` in what a class outside of a function extends, where TypeScript says nothing (`class extends g(await (await x)) {}`). (7h) `export default class` without a name, for which the compiler uses the name `default_1` and never writes it: below es2022 with a private member, an `accessor` or a field with a computed name, unless a static field or a static block stands in it, for which the compiler writes the name; where a member has a decorator, each private member and each `accessor`, whatever else stands there; from es2022 on a static `accessor`, where no member has a decorator. With a decorator on the class itself the compiler writes the name. With `experimentalDecorators` a decorator on a parameter counts as one on the member, or for the constructor as one on the class. (7i) An `await` or a `yield` that the compiler puts into a function of its own, where the word means nothing: anywhere in a class of which the class itself or a member has a decorator, outside of its methods and for each target, unless `experimentalDecorators` is on (`class K extends g(await x) { @d() m() {} }`); in a namespace (`namespace N { export class K extends g(await x) {} }`); in an enum. (8) What Node 22 does not read, which ts-lean supports, and Node 26 does: `using` and `await using`, where `target` is `esnext`; `import.source(…)`; a regular expression with flags for a group (`(?i:a)`) or with one name for two groups, by the pattern of the literal. The message says `Node 22`. A file of the project that no other imports counts as any other, since the report has its functions. Refused though the compiler writes nothing of them: `const enum await` or `eval` and a namespace of that name that holds nothing else, which it keeps under `isolatedModules`, a deferred import that only a type uses, and an `import eval = N.T` that names a type, an import named `eval` of a type without the word `type` that the file exports again or names in an `import T = eval.I`, and one of a `const enum`, whose values the compiler writes in its place. JSX that `jsx: "preserve"` leaves is not refused here: a bundler always follows, which makes JavaScript of it. Where TypeScript reports an error in the project, or a comment silences one in the file (`TSL-E013`), that is said and not this. What `declare` or `abstract` says, and a declaration file, have no code and are not refused. The forms are the table `FORMS` (`packages/front/src/node-syntax.ts`); each was run in Node 22.23 and 26.13, and `syntax-against-node.test.ts` compares (4), (5) and (7a) to (7d) with Node in both directions on some 20,000 generated programs. The project is refused at the first use of each form in a file. | `Syntax that Node does not read: a deferred import. Node loads nothing of this file.` | Leave `defer` out of an import. For a decorator, `accessor` or `using`, set target to es2025 or lower, for which the compiler rewrites it. Give a thing with the name `await`, `eval` or `arguments` another name, write to a variable, to a member without `?.` or to a pattern without parentheses, read a private field by itself, and put braces around the body; use an import without a phase for `import.source(…)`, give flags to the whole expression and each group its own name. |
| `TSL-E016` | loader | A file that Node reads as an ES module asks another for a name that its JavaScript does not give, or exports a name that it does not have: Node joins the files before it runs one, and loads nothing of the one that asks. TypeScript asks only whether the name is declared, and `declare` declares one without a value (`export declare const w: number`, also a function, a class, an enum and a namespace; `declare const w: number; export { w }`; a name of `declare global` or of a `declare module` beside the file). The files are read as the compiler writes them, and each name is looked for as ECMA-262 does (§16.2.1.7.2.2): through `export … from`, `export *`, a name that a file imports and exports again, and circles of files. An import that the compiler drops is no question: one of a type, one that only types use or an `import r = k.q` that nothing uses, a name that is declared only behind an `export type *`, and what says `type`; under `verbatimModuleSyntax` only the last. A `const enum` is there under `isolatedModules`, `preserveConstEnums` and `verbatimModuleSyntax`. Two `export *` with one name are `TSL-E012`. A file that Node reads as CommonJS asks for nothing before it runs: there the name is `undefined` and the rest runs (what reads it is refused, `TSL-E243`). Where an ES module asks a CommonJS file of the project, Node looks for the names in its text: it finds `default`, each name that the file exports itself, also one without a value (`declare const w: number; export { w }`, `export { w } from`), and the same of each CommonJS file behind an `export *`, but nothing of an ES module there. Of an `export =`, and of a `module.exports =` in a JavaScript file, it finds the first names of an object literal, as far as they stand alone and without an escape (`export = { a, b }`); every other named import of such a file is refused, and the default import stays. In a JavaScript file it also finds what is set on `exports` or `module.exports` by its name (`exports.a = 1`, `exports["a"] = 1`). `Object.defineProperty(exports, …)` and `module.exports = require(…)` written by hand, and a name in quotes with an escape (`exports["\u0076"] = 1`), give a name too, and are refused here without need. **What a declaration file says is believed**, in the project (`i.d.ts` beside `i.js`) and in a package: nobody reads the JavaScript beside it here, so a name that it promises and the script does not give is not found. Refused though Node joins the files: under `preserveConstEnums` alone, a use of a `declare const enum`, whose values the compiler writes in its place. `unlinked-names.test.ts` has Node join some 8,000 small groups of files, with six sets of options, some 560 with a CommonJS file with four, and some 250 with one in JavaScript, and finds no difference in either direction. |

**What is assumed of a file that `TSL-E011` lets through (T-P6-687).** A file without import and export is taken as a module of its own, as Node
loads it. A web page can load such files as scripts, in one scope, and then code can change what they declare, from another file or through the global
object. The report says so with one entry, `a:script-files.1`, ASSUMED, which names the files, five at most. It stands at the modules that are such a
file. With two or more of them it always stands. With one it stands unless every name and every member that the running files read is on a list of
what is known to be harmless. There is no list of what is harmful, since nobody can show that such a list is whole. Harmless are:

- a name or a member that the program declares with a value or a type (not one behind `declare`), or that the library of the language declares, but for
  `eval`, `Function`, `constructor`, `Reflect`, `Proxy`, `globalThis` and `__proto__`. The library of a page has none of them, `console` included;
- and its type is known: a primitive type, or an object type that the program or the language declares. `any`, `unknown`, `object`, a type parameter and
  a type of a page or of a package are not known, also as a part of a union, and also where the source only names them in a type;
- a member under a key is read by a number, or by a text that the type of the key says. A member that a declared pattern takes is asked like any other;
  an assigned object pattern and `...rest` are not harmless;
- `this` in a class, or in a function of a module that is no arrow function.

A write to an object that the source does not show (the search of EL-COMP-007 §10) is harmless by a member name that the file does not declare.

**Not covered:** code that is no part of the project, such as other scripts of the page or a package, can change the names of such a file as well. So can a function, a class or an object with a setter that such code hands in, when it makes code of what it
is given (`run("…")` with a parameter `run`). One
file whose program passes the test above has no entry, and a page that loads it as a script beside such code is outside the claim. Load it as a module.
The rule is `scriptFiles` in `packages/front/src/script-files.ts`; its test runs each form in Node and as scripts in one context.

## Type mapper block (`TSL-E100`–`TSL-E120`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E100` | types | A value typed `any` cannot be verified, whatever the origin of the `any`: written, JSDoc, `.d.ts`, or implicit (ADR-EL-006 clause (d)). The checker's error type is refused with it. The message names the origin: `explicit \`any\`` (written in TypeScript at the site), `` `any` written in JSDoc ``, `` `any` from a declaration file ``, `implicit \`any\` of an untyped JavaScript binding` (a JavaScript parameter; unreachable in an admitted project: TS7006), `implicit \`any\` of a variable declared without a type or an initializer` (`let y` that is given an `any`), `` `any` reached through another declaration `` (no `any` written at the site), `` the callback gives back `<type>`, which has an `any` in it `` (a call of a library, external or adapter function whose place decides its type, where the checker infers a type with an `any` at any depth for what the callback gives back; T-P6-487), or `the checker's error type`. | `A value typed \`any\` cannot be verified: explicit \`any\`` | Give the value a concrete type. |
| `TSL-E101` | types | A value typed `unknown` is used other than by an inspection (T-P0-45) or a passthrough (T-P0-46). An `unknown` value is admitted where every use inspects it (`typeof`, `Array.isArray`, `=== null` / `=== undefined`, `Object.hasOwn` / `keys` / `values` of a narrowed object, a read at the narrowed kind, a property read at a string key of a narrowed object, `includes` over a list of `unknown` values, a pass to a function that accepts it, a return) or passes it through (T-P0-46): a field typed `unknown` of a plain record of the program (an interface, an alias, an object type), required or optional (`Option TsLean.Unknown`, `none` for an absent key), and a value whose type holds `unknown` only in a passthrough shape (the carrier, a list, an option or a tuple of such shapes, a function type over them, such a record or a union of such records, a string-keyed map of them) bound, passed, returned, built by a record, tuple or list literal or a spread copy (T-P6-74, T-P6-218), and read field by field and element by element. Any other use is refused, located at the use and naming it: truthiness, a numeric or ToString operand, a cast, the read of an optional `unknown` field, a field typed `unknown` the ES library declares (`Error`'s `cause`) or no declaration spells (a mapped type's property) or of a generic instance or a class, a set, a library type or a module constant holding `unknown`, a read or an update of a map of it, a caught or thrown value, a value read (a return, a binding, a typed argument or operand) of a value narrowed to an array of typed elements (`v is number[]`) or to a union of kinds (`string \| number`, `"a" \| "b"`, `string \| undefined`, by a type predicate or by `typeof` tests), an argument of a library call or external that does not inspect it (`Object.entries` / `Object.fromEntries` of a `Record<string, unknown>` and `Array#map` / `Array#filter` over passthrough shapes move the values without inspecting them and are admitted, T-P6-74). An inspection of a value narrowed to a typed array or a union of kinds (`typeof`, `=== null` / `=== undefined`, `Array.isArray`, a pass to an `unknown` parameter, a return at `unknown`, a member of an object or list literal at an `unknown` place, T-P6-218) reads the carrier and is admitted. `v === w` of two `unknown` values (or of two records holding one) is `TSL-E303`; `k in v` at a string key, of a local read as the carrier narrowed to an object, is an inspection (T-P0-77, `TsLean.Unknown.hasProperty`); any other `in` is `TSL-E201`. A holder record (T-P0-79: a passthrough record a function keeps an `unknown` value in between two of its own inspections, such as an explicit stack's frame) is kept in a local list by an array literal or `push`/`unshift` and taken out by `pop`/`shift` or an element read. | `(v: unknown) => (v ? 1 : 0)`; `` (v: unknown) => `${v}` ``; `(c: { readonly p?: unknown }) => c.p`; `interface F extends Error {}` | Inspect the value (`typeof`, `Array.isArray`, `=== null`, `Object.hasOwn`/`keys`/`values`) or narrow it to a concrete type before any other use. |
| `TSL-E102` | types | A symbol-typed value is outside the verified subset. | `TSL-E102 s is typed symbol` | Use a string or numeric representation instead of `symbol`. |
| `TSL-E103` | types | The union is not discriminated. | `Union string \| Point has no tag.` | Give every member the same string-literal tag property (prefer `_tag`). A union of primitive members, alone or with an array of strings, or with a `Date`, one record or both, needs none; no other member may be assignable to the record. Records of which any two are told apart by a field one requires and the other does not declare need none either (EL-COMP-018). An empty list (`[]`, `never[]`) beside an array needs none: its one value is a value of the array type, so the member is dropped. |
| `TSL-E104` | types | Index signatures are outside `Record<string, V>`. | `numeric index signature`, `several index signatures`, `index signature mixed with properties` | Use an explicit interface, or `Record<string, V>` with a mappable value type. |
| `TSL-E105` | types | This conditional type does not resolve to a supported shape. | `unresolved conditional type` | Replace the conditional with the concrete type each branch produces. |
| `TSL-E106` | types | This mapped type does not resolve to a supported shape. | `unresolved mapped type` | Write the mapped-out object type explicitly. |
| `TSL-E107` | types | Class types are outside the verified subset. | `class WithHeritage (classes are outside v0 records)` | Use an interface plus plain functions instead of a class. |
| `TSL-E108` | types | This intersection is not a merge of object types. | `intersection with a non-object member` | Merge the fields into one interface, or drop the non-object member. |
| `TSL-E109` | types | A type recursing through Map or Set (or a function type) breaks positivity. | `MapTree recurses through a Map/Set/function position` | Recursion must go through a named interface, array, tuple or option. Only a reference that closes a cycle is refused: an alias or interface that merely holds a recursive type in a Map is fine. |
| `TSL-E110` | types | String-mapped types are outside the verified subset (a template literal type maps to `string`, T-P0-74). | `string-mapped type` | Use `string` or a string-literal union instead. |
| `TSL-E111` | types | This type parameter is not instantiated. | `unresolved substitution or type parameter` | Supply type arguments so the checker sees a concrete type. |
| `TSL-E112` | types | This generic instantiation is outside the verified subset. | `array without exactly one element type` | Use one of the supported generic types (Array, Map, Set, Record) or register the library model. |
| `TSL-E113` | types | A map key or a set element must be a string, a number or a boolean: the `TsLean.JsKey` a map or a set holds has no other constructor. An option of a primitive is held by none; a set of objects, or of an option of an object, is `TSL-E304`. A union of string literals and a string enum are strings (T-P6-168, T-P6-186); the alias of a `Record` over one is a record, not a map, and has no form in this spelling. | `map key type Point`; `set element type undefined` | Use `string`, `number`, `boolean` or a string-literal union as the key or element type. |
| `TSL-E114` | types | Enums with non-string members are outside the verified subset. | `enum Mixed` | Use a string enum (`enum X { A = "a" }`) or a string-literal union. |
| `TSL-E115` | types | Tuples with optional, rest or variadic members are outside the verified subset (a fixed tuple, every member required, is mapped). | `tuple with an optional member (member index 1)`; `tuple with a rest member`; `tuple with a variadic member`; `tuple whose member kinds cannot be read` | Use a fully specified fixed-length tuple (no `?`, `...` members), or an array. |
| `TSL-E116` | types | This type reference does not resolve to a declared type. | `never` | Declare the type in a project file included by the tsconfig. |
| `TSL-E117` | types | This union mixes literal and object members. | `union mixes literal and object members` | Split the union: object members become a discriminated union, literals stay separate. String and number literals beside one record, and a `Date`, need no split. |
| `TSL-E118` | types | This type nests deeper than the mapper supports, or is a recursive type with no non-generic declaration. | `type nesting exceeded the mapper depth bound`; `recursive type Wrapper<number> has no non-generic declaration to refer to` | Name intermediate types with interfaces or type aliases; declare a recursive type as a non-generic interface or alias (T-P0-29: named declarations are collected first and referenced, so only a generic or anonymous recursive type reaches this). |
| `TSL-E119` | types | Reserved. | — | Do not emit. |
| `TSL-E120` | types | Reserved. | — | Do not emit. |

Three forms that the checker types without a written type are no `any` (T-P6-323). A bigint literal type (`1n`), and a union of them, is `bigint`. `new Map()` with no type arguments and no entries is the map its place takes, also below a `?:`, a `??`, a `||` and a literal; where there is no such place, or the place is `unknown`, it keeps `TSL-E100`. `let x;` is declared at the one type, of those of its reads and of the values assigned to it, that takes all of them: with `undefined` when a read may come before an assignment. A closure that reads it before a later assignment keeps `TSL-E302` or `TSL-E100`. A name that is given an `any`, and one whose types have no such one, keep `TSL-E100`.

Registered by T-P0-05 (CCR-EL-118). Producers emit these from
`packages/front/src/types.ts`; the meanings are frozen for the code's
lifetime.

## Expression lowering block (`TSL-E200`–`TSL-E219`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E200` | expr | Loose equality is outside the verified subset, except `a == b` / `a != b` whose operands' mapped checker types are one primitive type (`number`, `string` or `boolean`, a literal of one of them, a literal union of strings or a string enum; the mapper inlines an alias of one of them; T-P6-68: ECMA-262 §7.2.14 step 1, lowered as `===` / `!==`). Also except `x == null`, `x == undefined`, their negations and their mirrors, where the type of `x` has one of the two (T-P6-766: §7.2.14 steps 2-3, `null` and `undefined` equal each other and no other value): lowered as the strict comparison with the nil that the type has, and with both as `x === null \|\| x === undefined` (`&&` for `!=`), where `x` is a local or a field path of one, as it is read twice. A union of several primitives, an option against a value, `x == null` at a type without a nil, `unknown`, `bigint`, an object operand and an operand whose type the mapper refuses stay refused. | `TSL-E200 loose equality whose operands are not both of one primitive type (…) coerces (ECMA-262 §7.2.14 steps 2-14): …` | Use strict equality (`===` / `!==`). `x == null` is lowered where the type of `x` has `null` or `undefined`; with both, `x` has to be a local or a field of one. |
| `TSL-E201` | expr | The `in` operator is outside the verified subset, except `k in v` at a string key with `v` a local read as the `unknown` carrier and narrowed to an object (T-P0-77: the inspection `TsLean.Unknown.hasProperty`, see `TSL-E101`), and `"f" in x` with `x` records with no tag and `f` a field that some members require and the others leave out (T-P6-178, EL-COMP-018). | `TSL-E201 in operator` | Test the property with a record field access or `Object.hasOwn`. |
| `TSL-E202` | expr | The `delete` operator is outside the verified subset. | `TSL-E202 delete operator` | Rebuild the record without the field (spread the rest). |
| `TSL-E203` | expr | The `void` operator is outside the verified subset. | `TSL-E203 void operator` | Use `undefined` directly. |
| `TSL-E204` | expr | The comma operator is outside the verified subset. | `TSL-E204 comma operator` | Split into separate statements. |
| `TSL-E205` | expr | Constructor call is outside the registry. | `new URL(s)`; `new Error("boom", { cause })`; `new Error(n)` with `n: number` | Only `new Map()`, `new Map(m)`, `new Map(entries)`, `new Set()`, `new Set(xs)` and `new Set(s)`, and `new Error()` / `new Error(s)` and the six NativeErrors (`EvalError`, `RangeError`, `ReferenceError`, `SyntaxError`, `TypeError`, `URIError`) with no argument or one string message `s` (T-P6-17), are supported in v0; for an unsupported argument the message names its kind (a string, an iterator, a non-array iterable, an undefined or optional argument, a mismatched element type; for an error constructor, a message that is not a string or an `options` argument). |
| `TSL-E206` | expr | Tagged template literals are outside the verified subset. | `tag\`v${x}\`` | Use an untagged template literal or a function call. |
| `TSL-E207` | expr | Object.is is outside the verified subset. | `Object.is` | Use strict equality; NaN comparisons go through the numeric model. |
| `TSL-E208` | expr | Retired by T-P6-07 (CCR-EL-308): registered, never produced. It refused every regular-expression literal, which now lowers to the modelled engine (EL-COMP-012 §6.1); what the engine does not carry is `TSL-E247`. | — | — |
| `TSL-E209` | expr | eval is outside the verified subset. | `eval("1 + 1")` | Refactor to direct calls. |
| `TSL-E210` | expr | The `arguments` object is outside the verified subset. | `arguments` | Use a rest parameter (`...args: T[]`). |
| `TSL-E211` | expr | `this` outside a method is outside the verified subset. | `this` | Pass the receiver as an explicit parameter. |
| `TSL-E212` | expr | The model has no such operation on operands of these types: `+` on operands that are not two numbers and of which none is a `string`; arithmetic or `**` on operands that are not both numbers; a relational comparison (`<`, `<=`, `>`, `>=`) on an operand that is neither a number, a string nor a union of string and number members (T-P6-20: those compare, EL-COMP-005 §6 `rel`). | `` `+` with a `boolean` operand: the model adds two numbers, or joins text when one side is a `string` ``; `` `%` with a `bigint` operand: the model has arithmetic on numbers only `` | Make both operands numbers, or convert explicitly with String(...) or Number(...). |
| `TSL-E213` | expr | This name stands for no value of the program or the model. | `identifier mystery does not resolve`; a value of the library or of the host that the model does not have; the content of a JSON file; a call of a method; a call of the value of an expression, `g()()` | Declare the value in the function or at module level, or write the call or the constant of the standard library that you need in terms of what the model has. (`x instanceof Date` is admitted where `x` is typed `Date` or a union of primitive members and `Date`; discriminate any other value by a tag.) |
| `TSL-E214` | expr | This expression form is outside the verified subset. | `{ ...u, ...(c ? { x: 1 } : { k: "d", y: f() }), x: f() }` at a tagged union, whose conditional spread decides the member beside a source that calls (T-P6-462); `` `&` works on the bits of a number, and the model has no bits ``; `String(n)` with `n: number \| undefined` (a global conversion or function called on an argument its form does not read, T-P6-18); `table[key]` on a `const` object literal with `key: string` (a key type that is not a union of the literal's own keys, T-P6-23); unary `+` on an operand that is not a number, a string or a boolean (`+o` on a record or an array, `+x` with `x: string \| number`, `+s` with `s: string \| undefined`, `+b` on a bigint; T-P6-30), and unary `-` on one (`-xs` on an array, `-b` on a bigint; T-P6-183), except on a union of primitive members, `TSL-E212`; a member read of an error value (`new Error(m).message`, `e["name"]`; the error record is thrown, not read in the program, T-P6-17); a clock read (`Date.now()`, `new Date()`, or a call of a function that makes one) in a loop, in a function value or in an Effect computation, a function that reads the clock used as a function value, and a clock read reached by the initialiser of a module constant: each read is one fresh value, and there one place would stand for several (EL-COMP-007 §10, T-P6-60); a call of an external whose result its arguments do not fix (`Math.random()`, a host global such as `performance.now()`, `crypto.randomUUID()` or `console.log(s)`, a package function): the model holds an external as one function of its arguments (EL-COMP-013 §3, T-P6-89); a call of an external that may read what the model drops from an operand, where neither the call nor the run has it: the sign of a zero (`const z = -0; z.toLocaleString()`), the keys of an object and their order (`JSON.stringify(o, null, 2)` of two declared keys), its identity or frozen state (`Object.isFrozen(o)`), the indexes of an object `Array.from` reads that is not written at the call (`const o = { length: n }; Array.from(o, f)`), a function's text, a callback whose calls are not known (a `JSON.stringify` replacer that answers an object), or a key its type does not declare and the type of the result does (`Array.from<{ v: number; k?: string }>(xs)` with `xs: { v: number }[]`) (EL-COMP-013 §3, T-P6-293); a `Date` call no form models (T-P6-52, realm.7): `new Date(v)` and `Date.parse(v)` of an argument that is not a string (`new Date(s)` / `Date.parse(s)` of a string are the forms `Date.new:parse` / `Date.parse`, T-P6-55), `new Date(year, month, …)` and the local-time members (`d.getHours()`, `d.setDate(n)`, `d.getTimezoneOffset()`: the host time zone), and the string conversions (`d.toString()`, `d.toISOString()`, `d.toJSON()`, `d.toLocale*()`); a property read of an ES `Map` other than a built-in member (selected by its resolved origin: `Map#size` is kept; a `Map` holds its entries apart from its properties; T-P2-143, CCR-EL-317; a property read of a string-keyed plain object, `Record<string, V>`, is the modelled own-property read since T-P2-158); an element read of a string-keyed plain object at a key that is not a string (`m[0]`: ToPropertyKey is not modelled; T-P2-158, CCR-EL-328); `JSON.stringify(v)` with `v: number \| undefined` (an argument, or the result of a replacer function, for which it answers `undefined`, T-P6-94, EL-COMP-011 §12); a call of a library member whose declared types are only a claim (one no form models, and `xs.flat<A, 2>()`) (T-P6-301, EL-COMP-011 §12): `Array.from<number>({ length: n })` (an element the object does not have is `undefined`), `xs.flat(-1)`, `xs.flat(d)` with `d?: 2` (an absent depth is 1), `xs.findLast((x): x is A => …)`, `s.replace("a", (m, at: string) => …)`; a call of a function of the ES library that the checker types by an overload which the program or a package adds to it (`interface ReadonlyMap<K, V> { get(k: K): V }`, then `m.get("x")` as a `number`), `new Map(x)`, `String(n)` and `Math[k](x)` included (T-P6-544, `MOD-EL-002` TYPE-IN-3); an element read that the checker types by a member with a number for a name that the program or a package adds (`interface ReadonlyArray<T> { 5: T }`, then `xs[5]` or `const [, , , , , b] = xs`), and one of a number or a boolean (T-P6-561) | Restructure the expression with supported forms. Test the value before `JSON.stringify` (`v === undefined ? … : JSON.stringify(v)`), or serialize it inside an array or a record. Write the type JavaScript gives (`Array.from<number \| undefined>({ length: n })`), make each element with a function and write the object at the call (`Array.from({ length: n }, () => 0)`), assign the operand to the type with the key before the call (`const ws: W[] = xs`), or test the value that is found. Remove the added overload, or write a function of the program that does what it says (`const need = (m: ReadonlyMap<string, number>, k: string): number => { const v = m.get(k); if (v === undefined) { throw new Error(k) } return v }`). |
| `TSL-E215` | expr | An assignment, compound or logical assignment or `++`/`--` whose value is used anywhere but as the whole initializer of a declaration, the whole returned value or the whole right-hand side of a plain assignment statement (or there, with a target an element index or a path through the object the update replaces, or in a later declarator of a `for` initialiser); a logical assignment to an element; one on a place that is not a `number` for the numeric forms; `**=`. | `xs[i++]`; `const y = k + k++`; `while ((k -= 1) > 0)`; `xs[i] = i++`; `xs[0] ??= 7`; `k++` with `k: bigint`; `x **= 2` | Write the update as its own statement (`x++;`, `x += e;`, also in a `for` update) or as the whole initializer / returned value / right-hand side, on a `number` place. |
| `TSL-E216` | expr | An object spread source cannot be merged exactly. | `{ ...a, ...b }` where `b` is not a record, or where `b` declares `k?: T \| undefined` (an explicit `undefined` overrides `a.k` in JavaScript, and the `Option` field cannot tell it from an absent key) | Spread a record whose optional keys are declared without `\| undefined`, or write the override as an explicit property. |
| `TSL-E217` | expr | This declaration depends on a declaration that is not extracted. | `describe uses v:apps/m.ts#hasDigit, and it is refused (TSL-E208)` | Make the callee or constant extractable (it is refused for its own reason), or inline what this declaration needs from it. |
| `TSL-E218` | expr | A numeric literal is not a finite double: `1e999`, `2e308`, `0.1e1000` (JavaScript reads it as an infinity). The native checker cannot answer a query about the type of such a literal. A constant, function or class that spells one (in any position except a property name) is refused, unless the lowering refuses it for another cause and the checker answered every query of that lowering: then that older cause is reported alone (a class outside the v0 shape `TSL-E121`, a generator `TSL-E238`, an Effect value `TSL-E401`, an ambient `TSL-E243`, a bitwise `~` `TSL-E214`, a generic `TSL-E122`, …), because it is what the user must change whichever literal the declaration holds. An interface, alias or enum is refused only when a query about it cannot be answered: a literal in a key position the checker reads (`Omit<I, 1e999>`, `{ [k in 1e999]: X }`) is not refused, and one the type mapper refuses for another cause keeps that cause (`I[1e999]` `TSL-E100`, `Pick<I, 1e999>` `TSL-E101`). A declaration that depends on one (a constant, alias, parameter, member or call result whose type the checker cannot answer for, `keyof typeof o` with `o = { 1e999: 1 }` included) is refused too. Refused, located at the literal (at the declaration, for a dependent, whose message names the declaration that carries the literal). | `(): number => 1e999`; `x === -1e999`; `case 1e999:`; `type T = 1e999`; `type R = Record<1e999, number>`; `const K = 2e308` (and `K`'s readers) | Write `Infinity` or `-Infinity`. |
| `TSL-E219` | expr | Implicit ToString of a non-primitive operand: a template literal part, a string `+` operand, a string `+=` value, or the argument of an explicit `String(v)` / `Number(v)` call (T-P6-18), whose type is not primitive (a record, an array, a tuple, a `Map`, a `Set`, a function, a union, an opaque or library object, or an option of one). JavaScript converts it with ToPrimitive (ECMA-262 §7.1.1), which calls its `toString` / `valueOf`; the model does not run them. Refused, located at the operand. Primitives (`number`, `string`, `boolean`, `bigint`, `undefined`, `null`, literals), options of them, string enums and aliases of these are kept. | `` `${p}` `` with `p: { n: number }`; `"x" + xs` with `xs: number[]`; `s += m` with `m: Map<string, number>`; `String(p)` | Convert the operand explicitly (`p.n`, a `join` you write out, a formatting function), so the concatenation reads only primitives. |

Registered by T-P0-06 (CCR-EL-119; `TSL-E216` by T-P0-25, CCR-EL-142; `TSL-E217` by T-P0-29, CCR-EL-145; `TSL-E218` by T-CHK-35, CCR-EL-227; `TSL-E219` by T-P0-51, CCR-EL-258, also emitted from the string `+=` desugar in `packages/front/src/lower/stmt.ts`). Producers emit these from
`packages/front/src/lower/expr.ts`; each row has a negative test in
`packages/front/test/lower-expr.test.ts`, except `TSL-E218`, which `packages/front/src/lower/module.ts` and
`packages/front/src/types.ts` emit and `packages/front/test/numeric-literal-range.test.ts` tests (T-CHK-39, CCR-EL-250).

## Statement lowering block (`TSL-E230`–`TSL-E238`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E230` | stmt | This statement form is outside the verified subset. | in a destructuring `const`/`let` declaration of a function body, a `for (let [i, n] = …; …)` initialiser included (T-P6-19; the declaration itself is lowered: a temp holds the initializer, evaluated once, and each name reads it by position or by property, recursively; the names of a `let` pattern, nested ones included, are mutable; a default value `[a = e]`, `{ k = e }` is taken, and evaluated, only when the model's read is `undefined`, T-P6-86), a default value over a read the model cannot test for `undefined` (an `unknown` or `void` value, an element type that is only `null`, a property its type does not declare or declares differently in the members of a union), a rest element (`[a, ...r]`, `{ a, ...r }`), a computed or numeric key (`{ [k]: v }`, `{ 0: v }`), an array pattern over a value that is not an array or a tuple (a string, a `Map`, a `Set`: it runs the iterator), an object pattern over a value that is not a record or a union; in a destructuring parameter of a declaration, a method or a lambda (T-P6-45; the parameter itself is lowered: one parameter `l:pat'` of the signature's parameter type, and the head binds the names as the declaration does, after `pat' ?? d` for a default), the same forms, any default value inside the pattern (`([a = 1]) => …`), a rest parameter whose name is a pattern (`...[a, b]`), a destructuring parameter of a function with no single call signature to read its type from, and a write into a lambda's destructured name; a module-level destructuring declaration, `for…of` head or `catch` binding; a parameter with a default value whose type does not map to `T \| undefined` (`(a: unknown = d)`; a default of any other parameter is lowered, T-P6-31: `T \| undefined` at the call and `a' ?? d` at the head of the body, so `d` is evaluated per call and only for an `undefined` argument; with `null` admitted it is `T \| null \| undefined` at the call and `a' === undefined ? d : a'` at the head, T-P6-56); a tuple-typed rest parameter of a declaration, a lambda or a function TYPE (`(...a: [A, B]) => R`, T-P0-67); an overloaded method, a function type with more than one call signature (an overloaded function used as a value included), and a module-level overload set the implementation signature does not account for (T-P6-85; any other is lowered from its implementation, at the parameter types and the result of the signature the implementation writes itself, defaults, binding patterns and an inferred result included, T-P6-93): an overload whose result type is not the implementation's (narrower: a claim nobody checks; wider: not the type of the value returned), one that passes a type the implementation's parameter does not have as a constituent (primitives: is not assignable from; `any`), omits a parameter that takes no `undefined`, or has more parameters; one single overload whose parameter types are not the implementation's exactly; an object type literal written in each signature (`arg(x: { readonly a: number })` in every one: the checker compares identities, and a literal is a new type wherever it is written; the message says so), or a function type literal in each that does not state the same (`(part: Part) => boolean` in every one is one type, T-P6-98: the same parameter types, optionality, rest and result by identity, and no type parameter, `this` parameter or type predicate); a type parameter, a type predicate or an assertion, or a rest parameter in any signature; a function, declared once or as an overload set, generic or not, to which another declaration of its name adds a call signature (a module augmentation, a declaration in another script file; T-P6-96) | Restructure with the supported statement forms (let/const, if, switch, loops, try); type a defaulted parameter so that it maps to an option whose nils include `undefined` (not `unknown`); give every overload the result type its implementation declares, or split the set into one function per result type; name a type literal once (`type P = { readonly a: number }`) and use the name in every signature of the set; annotate the implementation's result when the inferred one is not the overloads' type; remove the call signature a module augmentation adds, or write it in the function's own file as an overload its implementation accounts for. |
| `TSL-E231` | stmt | A `var`, or a variable of the module that changes. | `var legacy = 1`; `for (var x of xs)` (located at the loop, read after it or not); a module-level `let` that the program writes anywhere, in code that is refused or never runs too, that an `eval` in its file can write, or that has no value where it is declared (any other is a constant, T-P6-325) | Use `let` in a function, or `const` when never reassigned; a function takes what changes as a parameter and returns it. |
| `TSL-E232` | stmt | Function declaration inside a block. | `function inner() {…}` in a block | Declare at module level or bind an arrow to a const. |
| `TSL-E233` | stmt | for…in is outside the verified subset. | `for (const k in o)` | Collect the keys you store explicitly and iterate them with for…of. |
| `TSL-E234` | stmt | `with` statements are outside the verified subset. | `with (o) {…}` | Read the properties through explicit field accesses. |
| `TSL-E235` | stmt | A `switch` clause that can reach its end while a clause below it has a body, or a `case` label that is not a literal. | `case "A": x = 1` (no break) above `case "B": y = 2`; `default: x = 1` (no break) above such a clause; `case NaN:`, `case ~1:` | End every clause that has a body, except the last such clause, so that no path reaches its end: with `break`, `continue`, `return` or `throw` (labelled jumps included), an `if`/`else` whose branches all leave, a `try` whose block and handler leave (or whose `finally` leaves), a nested `switch` with a `default` whose clauses all leave without a `break` of that `switch`, or a `while (true)`/`for (;;)`/`do … while (true)` that only a `return`, `throw` or jump out of it leaves; a clause without a body shares the body of the next clause that has one, whether either is a `case` or the `default`, and the last body may fall out of the switch. A `case` label is a string, boolean, `null` or integer literal (an integer may be written with a leading `-` or `+`); anything else (`NaN`, `Infinity`, `undefined`, a constant, a cast, `~1`) is refused: use an `if`/`else if` chain. |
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
| `TSL-E122` | module | Generic declaration is outside the verified subset. | `function f<T>(x: T)` | Concretize the type parameters. Since T-P0-19 a generic is extracted as one monomorphic instance `f__<key>` (id `v:<module>#f__<key>`) per type-argument tuple of its call sites; it is still refused when no call site resolves a tuple, when its tuples exceed the instance cap (16), when it recurses polymorphically, or when an instance name `f__<key>` is the name of a value declaration of its module (a function, class, enum or variable binding: the two would share one declaration id; T-P6-35, CCR-EL-271). Rename that declaration. |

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
| `TSL-E242` | module | Module-level code the model does not run: a top-level statement that is not a declaration (an expression statement, a loop, a block, `if`, `try`, `switch`, `throw`, a labeled statement; the content of a JSON file too), the body of a namespace with values, `export default <expression>` / `export =` of anything but a name, a top-level `using` / `await using` (it disposes when the body ends), or a decorator (it runs at load and may replace what it decorates). Refused, located at the statement (the decorator). A `throw` at module level, itself or in a bare block, also refuses every declaration of its module and of each module that surely loads it: their loading always fails. | `W.A = 5`; `init()`; `for (const x of xs) L.n += x`; `namespace NW { NM.n = 3 }`; `export default (DF.n = 8)`; `@track class C {}` | Move the code into a function the program calls, or delete it. |
| `TSL-E243` | module | An ambient declaration has no value in the program: a `declare const` / `let` / `var` (with or without an initializer) or a `declare function`. The host provides it, or nothing does (Node throws `ReferenceError`); its readers are refused `TSL-E217`. An ambient class, enum or namespace declares types only (a value read of it does not resolve, `TSL-E213`). | `declare const kdi = "q"`; `declare function hostF(n: number): number` | Define the value in the program, or pass it in as a parameter. |
| `TSL-E244` | module | Module state that code the model does not run can change (EL-COMP-005 §2.1): a non-primitive module variable, a class, a non-`const` enum, a namespace or a default-exported value reached by unmodelled code (a `TSL-E242` statement, a refused initializer, the body of a refused function or class) whose reach writes, or by JavaScript behind a declaration of the project that loads the file (T-P6-673); and an export of a CommonJS file, a number too, that code writes as a member of the object of the exports (T-P6-609). Refused, located at the declaration; the message names the code and its location; every declaration whose source names it is refused `TSL-E217`, including a computed key that reads it at compile time. Also (T-P6-490, EL-COMP-007 §10): a function or a constant that uses a built-in which a file of the project writes to; the message names the built-in, the line that uses it and the write. | `M holds module state that a module-level statement (alias.ts:3:1) can write, and the model does not run that code` | Keep the state out of reach of that code, or make the code extractable. |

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

## Written name (`TSL-E253`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E253` | stmt | The program writes a name that is declared as constant: a function, a class or a `const`, of the module or (a `const`) of a function. TypeScript reports the write, and a comment (`@ts-ignore`, `@ts-expect-error`) can silence that. The name of a function or a class is a variable in JavaScript, so its readers get what was written. The declaration is refused, naming the place of the write, and its readers with it (`TSL-E217`; a use of a class with the code of that use), as those of a `let`. A write is every assignment target: `=`, a compound or logical one, `++`, `--`, a name in a pattern, the head of `for (x of …)` and `for (x in …)`, `delete`; in parentheses and under a cast; by another name (an import, a re-export); in every file of the program, in code that is refused, that is not extracted or that nobody calls too. A direct call of `eval` in a file writes the functions and the classes of the file, since its text can do so and TypeScript has no error for it; not one of a literal text that only reads (`eval("1 + 1")`, `eval("n")`): one in printable ASCII without `=`, `(`, a backtick, `++`, `--` and `delete`. What is written through the value that it gives (`eval("module").exports.g = …`) is judged with the state of the module (`TSL-E244`). At a write to a `const` or to an import an ES module throws, and yet it is refused: of a file that is compiled to CommonJS an exported `const` is written. Not a write: one through the object of a module (`import * as m`, `m.v = 2`), at which an ES module throws; what writes the exports of a CommonJS file is judged with the state of the module. | `function g(): number { return 1 }`, then `// @ts-ignore` and `g = () => 2` | Declare a `let` for what changes. |

Registered by T-P6-682 (CCR-EL-682). Emitted by `packages/front/src/lower/module.ts` (`refuseWritten`, `lowerClass`), `packages/front/src/types/classes.ts` (`recordClassShape`) and
`packages/front/src/lower/stmt.ts` (`refuseWrittenLocal`); the writes are found by `packages/front/src/lower/written-names.ts`. Each form of a write on each kind of name is in `packages/front/test/written-name.test.ts`, with what Node gives.

## Silenced error (`TSL-E254`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E254` | stmt | A comment (`@ts-ignore`, `@ts-expect-error`) silences an error of TypeScript after which a value may have another type than the program says. TypeScript is asked again without the comments, and it is the only judge. (1) An error in a function that is declared at the top of its file, or that is the value of a constant there, refuses that declaration, and its users with `TSL-E217`. (2) Any other error (in a type, an interface, a class or a member of it, a signature without a body, the value of a constant, a statement at the top, an import) refuses each function and constant of the file and of every file that reaches it by imports, over any number of files: `import`, `import type`, `import("…")`, `export … from`, `export *`, `require`. If one of these files is no module, or has `declare global` or `declare module "…"`, it refuses each function and constant of the project. A type stays, as it claims nothing alone. Not refused: TS2367 and TS2678 (a comparison of types without overlap: the model compares the values, and where they are equal the operand is `never`, whose use is refused), TS6133, 6138, 6192, 6196, 6198 and 6199 (names that are not read), TS7027 and 7028 (code that no run reaches, a label without a jump), TS7016 (a package without types: what comes from it is `any`). An error with any other number refuses. One is judged: TS2345 or TS2769 at a call of a function of the program with overloads is not refused if the call fits the implementation: the number of its arguments, the type of each, and the result that TypeScript gives the call; where one of these is `any` or `unknown`, is spread, or goes to a rest parameter, it is refused, and so is a second error in the declaration. | `// @ts-ignore` and `return "ab".padEnd(b)` with `b: bigint` | Repair what TypeScript reports without the comment. |

Registered by T-P6-762 (CCR-EL-762). Emitted by `packages/front/src/silenced-errors.ts`, before every pass that believes the types. An error that ends the load of the file is `TSL-E013`, and it refuses the project. A file under `@ts-nocheck` is `TSL-E008`.
Limit: an error in a member of a class refuses the whole file. Limit: a function without a `return` whose result type has `undefined`, `(n: number): number | undefined => {}`, is refused (TS2355) though Node gives a value of the type; `return undefined` is the way out. Each form is in `packages/front/test/silenced-type-errors.test.ts`, with what Node gives.

## Built-in that Node 22 lacks (`TSL-E255`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E255` | module | The code of a declaration uses a built-in of the language that Node 22 does not have, which ts-lean supports, and Node 26 does: the call throws there, or a read gives `undefined`. It is refused in every project, whatever its `engines` say, as syntax is that Node 22 does not read (`TSL-E015`): one rule, and no project with two kinds of results. A use is a call, a read, `typeof`, a key that the source shows, `in`, or an element of a pattern; also through another name for the object, or through a constant that holds the built-in or a value made with it. The declaration of TypeScript decides, and not the name: a member `toHex` of an interface of the program is none. A type alone is no use. A declaration that is refused for another reason is told this one too. The list is `NODE_22_LACKS` (`packages/tsir/src/builtins/node-lacks.ts`), written by `scripts/node-lacks.mjs` from Node 22.12.0, 22.22.0 and 26.13.0. | `RegExp.escape(text)`; `const f = Math.f16round` | The message names what to write instead. |

Where the type does not say which built-in a name means, as with `(Math as any).f16round(x)`, a value of type `any` that holds `Math`, or an interface of the program that a `Map` fits, `TSL-E255` does not see it. Such a use is refused all the same by the rule for what stands in its way: a value typed `any` (`TSL-E100`), a name or a method that the model does not have (`TSL-E213`), a built-in object where a record of the program is expected (`TSL-E305`), and what uses one of these (`TSL-E217`).

Registered by T-P6-830 (CCR-EL-843). Found by `Users.ofLacking` (`packages/front/src/lower/changed-built-in.ts`), before every pass that reads what a call can throw. Each entry that TypeScript declares, and each way to use one, has a row in `packages/front/test/node-lacks.test.ts`.
Limit: `[Symbol.dispose]` of an iterator is declared for everything that can be disposed of, so it is not told apart; a key that is a symbol is refused anyway (`TSL-E102`).

## Nullish union block (`TSL-E123`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E123` | types | A type admits a nil beneath the absent values of an option (through an instantiated type parameter or `void`). Since T-P6-56 a value type holding both `null` and `undefined` beside a non-nullish member (`number \| null \| undefined`, an optional parameter `x?: number \| null`) is lowered: the option whose `none` is `both`, Lean `TsLean.Nilable`; since T-P6-766 an optional field `x?: number \| null` too. | `<T>(x: T \| undefined)` with `T = number \| null`; `void \| null` | Use `T \| undefined` or `T \| null` with a `T` that has neither: the model has no place for a second null or undefined beneath the first. |

In an instance of a generic function (T-P6-265), `T & {}` is what `T` is bound to without its nils: so is `NonNullable<T>`, and the value of an optional field `f?: T`. `number & {}` is `number`, as `string & {}` is `string`. Any other member beside a type parameter keeps `TSL-E108`, and so does an argument that has no value but a nil. A `null` in the argument is a value of the field `f?: T`, not its missing key: the option has both nils. `T | undefined` with a `T` that has `undefined` and no `null` is `T`: the two are one value.

Registered by T-P0-37 (CCR-EL-148). Emitted by `packages/front/src/types.ts` (`mapUnion`); each shape (parameter, return, local, field, optional field, array/map element, alias, optional chain) has a test in `packages/front/test/null-undef.test.ts`. `null | undefined` alone stays `TSL-E103`. A type parameter bound to an absent-able type under the OTHER absent value (`T | undefined` with `T = number | null`) nests `null` under `undefined` in a Lean `Option (Option _)` whose argument coercion passes `null` as the outer `none`; it is refused in `mapUnion` (`absentKinds`). Under the SAME absent value (`T | undefined` with `T = number | undefined`) it is the option of `T` itself (T-P6-265).

## Generator block (`TSL-E251`–`TSL-E252`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E246` | expr | A construct rests on a checker type that a compiler flag left off weakens (ADR-EL-006 clause (e)). With `noUncheckedIndexedAccess` off: an index read `a[i]` / `s[i]` whose element is declared at a type that omits `undefined` and whose use needs the element (the checker types it as the element where JavaScript reads `undefined` out of range; an element declared `unknown` or `T \| undefined` is typed and narrowed alike with the flag on, so it is read alike); a use that takes `undefined`, one JavaScript defines on `undefined` around which the checker computes no type from the element, is lowered option-typed instead (the left operand of `??`, when the right one is assignable to the element type; `===`/`!==`, except of a read the checker gives a single value with anything but a literal or `undefined`; the assertion `x!`; `typeof`, except as the scrutinee of a `switch` without a `default`; an interpolation of a template literal typed `string`; a returned value, an argument or an arrow body typed `T \| undefined`, and an argument whose parameter is declared `any`, `Number(xs[i])`; any place typed `unknown`: a returned value, an argument, an arrow body, a declaration `const x: unknown = xs[i]`, an assignment whose own value nothing reads, and an item of a literal or a branch of a conditional on its way to one; an item of a literal, or a branch of a conditional, on its way to a place typed `T \| undefined`, where nothing narrows that place by the checker's own type of the literal (T-P6-269); a thrown value; the operand of `as T` where `T` admits `undefined`; the test of `if`, `while`, `do`, `for` or `?:`, through `!`, `&&` and `\|\|`; `!xs[i]` as a `boolean`), and these are refused: an item of an enclosing literal or a conditional branch below a `satisfies` or an `as const`, or at a place that takes no `undefined`, or takes it and is narrowed by what it is given (a conditional alone at an assignment or a module constant; a literal at a union of which a member that it fits has the element there, `{ v: string } \| { v: undefined }`; a literal that a pattern destructures; the value of an assignment, a type parameter's argument), the value of `xs[i] \|\| d`, `xs[i] && e` or `xs[i]?.p`, a type parameter's argument, a template literal typed by its parts, a module constant's initializer, and `switch (typeof xs[i])` without a `default` clause (the checker decides from the element that its clauses are exhaustive, and narrows the variables they assign). A local bound to such a read, by a declaration or a destructuring pattern, holds `T \| undefined`, and each use of it follows this rule, or reads the element where a test of the program proves the name is not `undefined` (`if`, `?:`, `while`, `for`, `&&`, `\|\|`, or an earlier `if` whose other branch leaves the statement list; by truthiness, `===`/`!==` with `undefined` or a literal, or `typeof`); a name that is assigned again, or declared at another type than the element's or `unknown`, is refused at its declaration. A read of an element typed `null`, or `T \| null`, is refused whatever its use, `xs[i] === null` included. For `null`, no type of the model is `null \| undefined` (`TSL-E103` with the flag on). For `T \| null` it is a limit of the lowering with the flag off, which builds only `T \| undefined`: the model holds `T \| null \| undefined`, and with the flag on the front-end lowers the read at that type. An index-signature read `o[k]` (a map) follows the same rule. With `exactOptionalPropertyTypes` off: a key-presence observation (`Object.keys`/`values`/`entries`/`hasOwn`/`getOwnPropertyNames`/`getOwnPropertyDescriptor(s)`/`assign`, `hasOwnProperty`, `propertyIsEnumerable`) on a value whose type declares an optional property, or an object spread merged from a source with an optional key (`k?: T` may then hold an explicit `undefined`, which the model's `Option` field cannot tell from an absent key). Refused, located at the construct. | `const x = xs[i]; return x + 1` with `noUncheckedIndexedAccess` off (at the `x` of `x + 1`); `Object.keys(p)` with `p: { a?: number }` and `exactOptionalPropertyTypes` off | Turn the flag on, or give the read a use that takes `undefined` (`xs[i] ?? d`), or test the name first (`if (x === undefined) return …`), or observe the field's value instead of its key. |
| `TSL-E247` | expr | A regular expression uses a construct the modelled engine does not carry (EL-COMP-012 §6.1): lookbehind, a named group or `\k`, `\p{…}`, a group modifier, the flag `d`, `y` (sticky: `lastIndex` is state) or `v`, `i` together with `u` (simple case folding), a back-reference under `i`, an Annex B spelling the subset does not read (a legacy octal escape, an identity escape of a letter or a digit, a lone `{`, a quantified lookahead, a class range with a class escape at one end), or under `u` a `\B` or negative lookahead on a path that reads no character (V8 tries a match between the two halves of a surrogate pair, the model does not). Located at the literal; the message names the construct and its offset. | `/(?<=a)b/`; `/a/y`; `/(a)\1/i`; `/\B/u` | Rewrite the pattern within the model, or use string methods. |
| `TSL-E248` | module | The project takes a module of Node that can change any running code: `node:inspector`, `node:inspector/promises`, `node:repl` or `node:ffi` (EL-COMP-005 §2.1). Every function and constant is refused, and the message names the place. | `import { Session } from "node:inspector"` | Keep that file out of the project (`exclude`), or import only its types: a debugger can change the locals of a running function, so nothing beside it is verified. |
| `TSL-E249` | module | A constant, a class or a default export needs a value of another module while the modules load, and it can run before that value exists: the imports of the two lead back to each other, or the import stands below the code under CommonJS (EL-COMP-005 §2.1). So is a value whose way leads through a file that may not have handed the name on yet. What an `export default x` or an `import x = A.x` copied too early stays wrong and is refused too, and under CommonJS what `export *` or `export =` copied on a cycle. CommonJS gives `undefined`, and ES modules do not load. The message names the place of the read. | `import { a } from "./a"; export const b: number = a`, where `a.ts` imports `./b` | Move what both modules need into a third one that imports neither, or read the value in a function that is called later. |
| `TSL-E251` | expr | Generator function is not owned by a registered block entry. | `generator function outside a registered block owner` | Generators lower only as arguments of registered block owners (e.g. Effect.gen). |
| `TSL-E252` | expr | Bare yield is outside v0 generator blocks. | `yield` | Use `yield*` on an owned Effect value. |

Registered by T-P0-09 (CCR-EL-122). Emitted by
`packages/front/src/lower/gen.ts` and `packages/front/src/lower/expr.ts`.

## Adapter block (`TSL-E400`–`TSL-E499`): the Effect adapter (`TSL-E400`–`TSL-E405`, `TSL-E408`) and the async adapter (`TSL-E406`–`TSL-E407`)

The library-adapter lane (ADR-EL-016, CONVENTIONS §5) owns this block; the
Effect adapter's refusal posture is EL-COMP-011 §9. Every row is a located
`error`-category diagnostic.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E400` | adapters | Retired (revision 1.87, T-P5-03b): no longer emitted, reserved. It withheld an Effect computation whose lowering was admitted (EL-COMP-011 §10) while the translator had no emission for it; the translator now emits it (EL-COMP-011 §10 *Lean emission*) or refuses it with `TSL-E500`. | (none since T-P5-03b) | No action. |
| `TSL-E401` | adapters | Effect API or type outside the admitted surface (EL-COMP-011 §4–§7). | `Effect.die(e)`; `Effect.map(f)` (data-last); `ea.pipe(…)`; `Effect.all([a, b], { concurrency: 2 })`; `Effect.catchTag(ea, ["A", "B"], h)`; `yield* new NotFound(…)`; `e.message` on a `Data.TaggedError`; an `Exit` parameter; `Match.value(x).pipe(Match.when("a", f), Match.orElse(g))` | Use a row of EL-COMP-011 §4 in its data-first form (Effect.succeed, fail, sync, map, flatMap, catchTag, catch, result, option, gen, all over a tuple), or a `Match` in the form of its §4.1. |
| `TSL-E402` | adapters | A Layer construction is dependency-injection wiring: recognized, never verified (EL-COMP-011 §5). | `const Live: Layer.Layer<Db> = Layer.succeed(Db, impl)` | Keep Layer wiring outside the verified functions: verified code reaches a port only through `yield*`, and proofs quantify over the services record. |
| `TSL-E403` | adapters | A service port is used outside its admitted shape (EL-COMP-011 §5). | `const t = DbTag`; `DbTag.key`; `Store.of(impl)`; `Effect.Effect<A, E, Plain>` with `Plain` not a port; two tags with one key and different operations | Declare ports with Context.Service (const or class form) and reach them through `yield* Tag`, a static accessor defined with `Tag.use`, or `Tag.use`/`Tag.useSync`. |
| `TSL-E404` | adapters | `throw` or `try` inside an Effect.gen body is outside v0 (a JavaScript exception there is a defect; `finally` runs on generator finalization). | `Effect.gen(function* () { if (bad) throw new Error("x") })` | Fail on the typed channel with `return yield* Effect.fail(e)`; move exception handling into a plain function. |
| `TSL-E405` | adapters | The channels of a composed Effect do not embed (EL-COMP-011 §4, composition widening). | `Effect.catchTag(ea, "A", h)` where the error type is not a `_tag` union with an `"A"` variant, or `h` succeeds with another type | Make the error type of every composed effect `never` or a sub-union of the enclosing one, catch a tag only on a `_tag` union that has it, and keep a handler's success type equal to the protected effect's. |
| `TSL-E406` | adapters | A Promise is used outside `await` (EL-COMP-011 §11): a call of an async function that is not awaited where it is created, `await` of anything but a call of an async function of the program, a `Promise.all` that is not awaited, whose elements are not calls of async functions that do not await, or whose later elements take an argument that is not a local, a parameter or a literal, a function that returns a Promise without being `async`, an `async` function held by a constant whose declared type does not say that a promise comes back, an async lambda, method or generator, `for await`, a top-level `await`. | `f(a)` as a statement; `const p = f(a)`; `return f(a)` in an async function; `await a`; `await Promise.all([g(a), f(a)])` where `g` awaits; `xs.map(async (x) => x)`; `const f: () => void = async () => {}`; `for await (const x of xs)` | Await every call of an async function where it is created (`const x = await f(a)`, `return await f(a)`), run independent calls with `await Promise.all([f(a), g(b)])` over async functions that do not await, and declare async functions at module level. |
| `TSL-E407` | adapters | A scheduling operation the sequential model does not run (EL-COMP-011 §11): a `Promise` static other than `all`, `new Promise`, `then`/`catch`/`finally`, a timer or `queueMicrotask`, an event registration. | `await Promise.race([f(a), g(a)])`; `f(a).then(h)`; `await new Promise((r) => r(1))`; `await Promise.resolve(a)`; `setTimeout(cb, 0)`; `el.addEventListener("x", h)` | Await calls of async functions instead: only `await` and `Promise.all` are modelled. |
| `TSL-E408` | adapters | An Effect declaration comes from an `effect` version outside the governed range (EL-COMP-001 pin policy, EL-COMP-011 §1): the `package.json` at the root of the `effect` package the declaration lies in (any layout: `dist/`, `dist/dts/`, the root) records a version outside the range `4.x` of the registry entries (`4.0.0-rc.*` included), records none, names another package, or is missing. Located at the reference (the call, the value read or the type); the message names the version found and the range. | `Effect.succeed(1)` with `effect@3.10.0` or `effect@5.0.0` installed; `x: Effect.Effect<number>` with an `effect` package that records no version | Install an `effect` version inside the governed range of EL-COMP-001 (major 4, `4.0.0-rc.*` included); a new major is a controlled change of the adapter matrix (EL-COMP-001 pin policy 3). |

Registered by T-P5-02 (CCR-EL-156). Emitted by
`packages/front/src/adapters/effect.ts`, `packages/front/src/lower/gen.ts`,
`packages/front/src/lower/stmt.ts` and `packages/front/src/lower/module.ts`;
each row has a negative test in `packages/front/test/adapter-effect.test.ts`.
`TSL-E406` and `TSL-E407` are registered by T-P5-05 (CCR-EL-246) and emitted by
`packages/front/src/adapters/async.ts` (called from `lower/expr.ts`,
`lower/stmt.ts` and `lower/module.ts`); each has negative tests in
`packages/front/test/adapter-async.test.ts`.
`TSL-E408` is registered by T-P5-15 (CCR-EL-336) and emitted by
`packages/front/src/adapters/effect.ts` (the range is the `packageRange` of the
entries of `packages/front/src/registry/effect.ts`, read by `packageRangeOf` and
compared by `admitsPackageVersion` of `packages/front/src/registry/index.ts`); its negative
tests are in `packages/front/test/t-p5-15-effect-version-policy.test.ts`.
`TSL-E409`–`TSL-E499` are reserved for the adapter lane and MUST NOT be
emitted until registered here.

> **Revision 1.6 note (T-P1-14, CCR-EL-131):** no codes added or changed.
> The P1 hardening round fixed two native-checker fault classes behind the
> registered refusals — the trust scanner queried the type of type-only
> import clauses (checker nil deref; import subtrees are now skipped), and
> the monomorphization unifier walked structurally recursive types without
> a depth bound (bounded at depth 16; beyond it the tuple refuses honestly
> under TSL-E122). The qadi cold-extraction failure set fell 31 → 0.

## Spec-annotation block (`TSL-E260`–`TSL-E264`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E260` | spec | Malformed spec annotation: the keyword is not `requires`/`ensures`/`exact`, the expression is missing, it does not parse, or an `exact` line does not name exactly one identifier. `//@` with a space, or with no name, always starts a specification. With no space (`//@name`) it does when `name` begins with a tag or is one misspelled, in any case, by at most a third of its letters (rounded down); any other name is the tag of another tool (`//@ts-ignore`, `//@jsx h`), and the line is a plain comment. | `//@ ensure __result > 0`; `//@ ensures __result >`; `//@ exact p q` | Write `//@ requires <boolean expression>`, `//@ ensures <boolean expression over __result and the parameters>` or `//@ exact <parameter>`. |
| `TSL-E261` | spec | Spec annotation not attached to an extracted function. The declaration below the block is found in the syntax tree, comments between them do not matter, and the message names what stands there. A contract that has not the form of a block has the code too: `//@` with a tag behind code, and `/*@` with a tag (T-P6-681). | a `//@` line inside a function body, at the end of a file, or above a refused declaration, a class, a field, a member of an object literal, a signature without a body or a function with type parameters; `return n } //@ ensures __result > 0`; `/*@ requires n > 0 */` | Put the `//@` lines directly above the function they specify, and make sure that function extracts. |
| `TSL-E262` | spec | Spec does not type-check, or its lowering is refused; or an `//@ exact` names no parameter of its function. | `//@ ensures __result > "a"`; `//@ requires Date.now() > n` (a call: specs are side-effect free); `//@ exact q` above `(p: P) => …` | A spec is a Boolean TypeScript expression in the verified subset over `__result` and the parameters; `//@ exact` names one of the function's parameters. |
| `TSL-E263` | spec | Annotated function has a parameter named `__result`. | `//@ ensures __result > 0` above `function f(__result: number)` | Rename the parameter: `__result` is reserved for the result in specs. |

| `TSL-E264` | spec | **Advisory.** A contract in the words of a comment, which ts-lean does not read (T-P6-697, CCR-EL-690; see below). | `/** @requires n >= 1 */` or `// @requires n >= 1` above a function | Write `//@ requires n >= 1` on a line of its own directly above the function, if it is meant as a contract. |

**A contract in the words of a comment** is `@requires`, `@ensures` or `@exact` (also `@require` and `@ensure`, in any case) anywhere in a `//` or block
comment, also in the line of an annotation behind its own `@`. A longer word (`@requires-x`) is another one, and other words (`@pre`) are not looked for.
Its text goes on to the next tag that has a space before it, or to the end of the comment, over empty lines too, and from a `//` comment into the `//` lines directly below.

The rule is that each one counts: it is named, and after a `requires` the inputs of its functions are not known (EL-COMP-010), so that no counterexample
of them is confirmed. Its functions are those that a `//@` line at the same place would be of, or could be of where the syntax tree does not show it.
Nothing is said, and nothing held back, only where the whole text, from its first character to its last, has a form that is known to ask nothing that is unread.
One word more, and it counts:

| Known to ask nothing | Example | Counts |
| --- | --- | --- |
| an annotation of the function that is read says the same, token by token but for a point or a semicolon at the end | `n >= 1.` and `//@ requires n>=1` | `n >= 15` beside `n >= 1.5`, a part beside the whole |
| it is prose that says nothing of a value, and an annotation of the function with that tag is read | `positive numbers` and `//@ requires n > 0` | a text with a digit, a mathematical sign (`\p{Sm}`: `=`, `∈`, `≡`, also an arrow), `&&`, `!`, a call or `instanceof`; a name alone; a text with the name of a parameter, of a field that a value of a parameter has, or `result` |
| it is the name of one module: `module:x`, a path, `node:fs`, `@scope/name`, or what the file imports from; also as `{@link …}` or in backquotes, with a point at the end | `@requires ./utils` | `path must not be empty`, `module:x,n>=1`; an imported word that is also the name of a parameter or a field of one |
| it is the version of one tool or of one package that the file imports from, `<name> <comparison> <version>`, in a comment with `@file`, `@fileoverview`, `@module` or `@packageDocumentation` | `@requires node >= 18` | `count >= 1`, `node 18`, `node >= 18, npm >= 9`; a name that is also one of a parameter or a field |

The tools are `node`, `nodejs`, `node.js`, `npm`, `pnpm`, `yarn`, `bun`, `deno`, `typescript`, `tsc` and `ecmascript`. A comparison is `<`, `<=`, `>`, `>=`, `=`, `==`, `===`, `≤`, `≥`, `^` or `~`.

It is no error, and fails no step: ts-lean cannot tell a contract from a remark for certain.

**Declaration files.** Nothing is extracted from a `.d.ts` file, so an annotation there is `TSL-E261`, which says so, and a contract in the words of a
comment there is `TSL-E264` by the same table. The declaration files asked are those of the project; the ones of a package below `node_modules` are not.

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
| `TSL-E239` | stmt | Catch binds an unknown-thrown value without rethrowing. | `catch (e) { return e; }` around an opaque external call | Leave the call that may throw anything outside the `try`, so that the caller gets its error, and check what can go wrong before the call. |
| `TSL-E240` | stmt | Function throws values of several distinct types. | one branch throws a string, another a number | v0 requires a single thrown type per function (no throw sum is modelled); `new Error(m)` and the NativeErrors build one type, so they count once (T-P6-17). |

Registered by T-P0-18 (CCR-EL-126). Emitted by the thrown-type analysis in
`packages/front/src/throws.ts`; each row has a negative test in
`packages/front/test/throws.test.ts`.

What a library call throws by itself (CCR-EL-431). The `throws` fact of a built-in's catalogue
row (`packages/tsir/src/builtins/catalogue.ts`), read from the ECMAScript text, says one of:

- *nothing*: `n.valueOf()`, `s.trim()`, `m.set(k, v)`;
- *a named error unless a condition of the call holds*: `n.toFixed(d)` throws a `RangeError`
  unless `d` is a number from 0 to 100 or absent, `xs.reduce(f)` a `TypeError` unless there is
  an initial value, `out.push(x)` a `TypeError` unless `out` is storage that `TSL-E313` admits as
  fresh and writable, `xs.join()` anything unless its elements are primitives;
- *anything*: a member with no entry, and every external that is no ECMAScript built-in.

A condition on the *value* of an argument is read from what the program computes: a literal, its
negation, `undefined`, or a `const` whose initialiser is one, also under a cast. A type is no
evidence of a value. `dyn() as 2`, a type predicate `n is 2`, an assertion function, a parameter,
a field or a result of type `2` can each hold 200, and the model does not test it. A condition on
the *kind* of an argument (a primitive, a list, a regular expression) is read from its type: the
model tests the kind where a cast or a predicate claims it, so a value of another kind leaves the
model. A condition that the call does not show is taken not to hold. What a callback throws is
counted where the callback is written or named, not at the member that runs it. That a
program stays inside the limits of its engine (the stack, the greatest length of a text or a
list) is a realm assumption (EL-COMP-007 §10). A row names the `RangeError` of a text that is too
long only where the arguments of the call alone pass the limit: `"a".padEnd(1073741824)`.

A `catch` is refused (`TSL-E239`) only where something in the function can throw *anything*: a
named error of a built-in is a known type. A `try` with only a `finally` catches nothing and
is not refused. A function that throws several errors, all of them raised by library code and
none a value of the program, throws one value of unknown type, since the model has no type for
any of them; with a value of the program among them it is refused (`TSL-E240`).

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
| `TSL-E305` | ownership | A reflective operation (or a spread not admitted under realm assumption 6, or a widening that reads a field the value's type does not declare) on a value that is not exact (an object literal, an exact local, an unwritten module `const` initialised by an object literal with no spread and no `__proto__` member, or a function returning only such values is exact, EL-COMP-007 §6); or a value whose runtime kind is not an object record (array, string, `Map`, `Set`, function, number, …) flowing into a declared record type, or into the record member of a union (`string \| Options`, T-P6-108), including an argument of a library or external call whose resolved parameter type is one (refused at the lowering); or a cast into `Date`, or into a union with a `Date` member (`string \| Date`, T-P6-57), of a value that is not a `Date` (nor, for the union, a primitive) (realm.7 covers ES-lib Dates only, T-P6-52); or, for a union of records with no tag, a flow into a type that declares a field some member leaves out, a value narrowed to a member and read whole (a read of its field is the present field, T-P6-178), or a read of such a field that nothing says is present, in the instance of a generic body (T-P6-160), or a value that may hold a key with `undefined` or `null` flowing into it, or narrowed to it by a type predicate, where a member leaves the field out (T-P6-297, T-P6-298); or `typeof`, `Array.isArray` or a truth test of a value whose type an ordinary text, number, boolean, bigint, list or function has as it is (`object`, `{ length: number }`), for which the answer is another one than for an object (T-P6-843). | `Object.keys(JSON.parse(src))` against a non-exact annotation; `typeof o` for a parameter `o: object`; `Array.from(o, f)` for a parameter `o: { length: number }`, which may have an index (T-P6-355); `{ tag: "t", ...r }` for a parameter `r`; `const n: Noted = r` with `r: Rule`; `const v: Len = xs` with `interface Len { readonly length: number }` and `xs: number[]`; `o as object as Date` with `o: Rule`; `const u: { a: number } \| { b: string } = { a: 0, b: undefined }` | Narrow to an exact record (validate at the boundary) before reflecting; put the spread first; build the wider record field by field; build a record from the value (`{ length: xs.length }`) instead of viewing it as one; take an `unknown` where the kind of the value is asked; leave a key out instead of giving it `undefined` (`{ a, ...(b !== undefined ? { b } : {}) }`). |
| `TSL-E306` | ownership | The iterated array is mutated inside its own loop. | `for (const x of a) { if (x < 3) a.push(x) }` | Iterate a copy, or collect the mutations and apply them after the loop. |
| `TSL-E307` | ownership | Post-state on the throw path cannot be carried to a rebinding owner. | a borrowed parameter's field is written, then the function throws | Rebind on both paths: return the updated value together with the failure. |
| `TSL-E308` | ownership | Shared mutable state is live across an `await` boundary: a function that awaits reads or writes a module-level mutable binding (`let`/`var`), located at the reference (EL-COMP-011 §11; async lambdas and methods are `TSL-E406`, so module-level bindings are the only state an async body can share). | `let counter = 0`; `async function f(a) { const x = await g(a); return x + counter }` | Pass the value as a parameter, or read it before the async call and hand the copy in. |
| `TSL-E309` | ownership | A call hands a value that can be written to code that the model does not hold: a value that can hold a writable slot and is not uniquely owned, handed to an uncontracted external (a package export, a host global outside ECMA-262) or to a function value whose body is not in the program, other than one the caller of an exported function supplies, which is relied on; or such a function value handed to a built-in that calls it with a writable operand (EL-COMP-007 §9 R-External; no external carries a contract clause yet). | `sink(box)` for a package `sink`; `f(xs)` for an `f` read out of an array or answered by a call; `xs.map(f)` for such an `f` (`map` hands `f` the array `xs`) | Pass a fresh copy (`sink({ ...box })`, `f([...xs])`), call a lambda (`xs.map((x) => f(x))`), or keep the external call outside the verified code. |
| `TSL-E310` | ownership | A data type requires an accessor or `valueOf` observable by the model. | a record member is a getter computing from hidden state | Use a plain field of the exact record shape. |
| `TSL-E311` | ownership | `this`-mutation without a uniquely-owned receiver at every call site. | a method body assigns through `this` on a shared instance | Return the updated receiver and rebind it at each call. |
| `TSL-E312` | ownership | Mutation of a place rooted at a borrowed local. | writing a field of a read-only borrowed parameter | Request ownership (and satisfy R-UniqueParam) instead of borrowing. |
| `TSL-E313` | ownership | A built-in changes a value in place where the model has no update for it: it mutates its receiver (or, for a static, its first argument) on a value that is not a fresh temporary, and not as the update of an owned local builder (EL-COMP-007 §4a: a `push`/`unshift`/`pop`/`shift`/`Map#set`/`delete`/`clear`/`Set#add`/`delete`/`clear` statement on a fresh, never-assigned local of the function's body that no other name, call argument or closure holds, emitted as a rebinding since T-P2-31, and of a lambda's block body, used only in that body, since T-P2-140; an `Array#splice` statement on such a builder whose `start` and `deleteCount` are typed `number` or a numeric literal, since T-P2-139; and `const x = b.pop()` / `b.shift()` on such a builder, the element read followed by the rebinding, since T-P0-79; a `Date#setTime` / `setUTC*` statement on an owned local `Date` of the same provenance, the rebinding of the local to the new time value's cell, since T-P6-53; such a builder initialised by a call of a user function whose every return is fresh and unshared, EL-COMP-007 §1 *Fresh result*, judged on the whole program after lowering, since T-P6-75). An `Array` member that writes in place is refused on a tuple, optional or not, whoever holds it, a fresh temporary included: its length and members are fixed by its type (EL-COMP-007 §1, T-P6-300). | `const alias = out; out.push(v)`; `const t: [number[]] = [[1, 2]]; t.pop()`; `const a = d; a.setUTCDate(5)`; `const d = pick(x); d.setUTCDate(1)` (`pick` returns its argument); `xs.forEach((x) => out.push(x))`; `xs.push(v)` on a parameter; `return out.pop()`; `const removed = out.splice(0, 1)`; `out.splice(0, n)` with `n: number \| undefined`; `xs.sort()`; `Object.assign(target, patch)` | Keep the builder to one name and update it by statements (`const out = []; for (…) out.push(x); return out`), or build a new value (`[...xs, v]`, `new Map([...m, [k, v]])`, `[...xs].sort()`, a `reduce` accumulator). |
| `TSL-E314` | ownership | An interior assignment (`o.f = v`, `xs[i] = v`, `xs.length = n`, compound forms) updates a value other names may hold: the emitted Lean rebinds only the root name. Also where no other name holds it, but the emitted Lean cannot rebuild the record that is written: no single record with that field is known at the write (T-P6-296). | `let p = o; o.n = 2; p.n`; `a[0] = 9` after `const b = a`; a closure reading `o` created before `o.n = 5`; `b.n = 5` on a parameter; `s.n = 4` on a `let` of a union whose members share `n`, not narrowed to one; `o.toString = f` | Rebuild the value instead (`o = { ...o, f: v }`), or narrow a union to one member by its tag first |

Registered by T-P3-01 (CCR-EL-132); `TSL-E313` and `TSL-E314` by T-P0-47 (CCR-EL-151), produced by the lowering. Since T-P3-08 (CCR-EL-152) extraction produces `TSL-E300`, `TSL-E301`, `TSL-E304`, `TSL-E306` and `TSL-E307` (EL-COMP-007 §13); `TSL-E305` since T-P3-11 (CCR-EL-162, H-12 option b; a first-position spread admitted under realm assumption 6 produces none); `TSL-E310` since T-BUG-05/T-P3-12 (CCR-EL-182): a reflected realm operation (keyed by resolved origin: the built-in catalogue's `facts.realm === "refused"` rows, `ownership/realm.ts#realmOperationRefusal`, checked early in `lower/expr.ts#lowerCall`) or a user data type with an accessor/`valueOf`/`toString`/`[Symbol.toPrimitive]` member (`types.ts`'s `isRealmMember`, `ownership/realm.ts#accessorRefusal`); `TSL-E308` since T-P5-05 (CCR-EL-246): a function that awaits and reads or writes a module-level `let`/`var`, located at the reference (`adapters/async.ts#crossAwaitStateRefusal`, EL-COMP-011 §11); `TSL-E309` since T-P3-10 (CCR-EL-270): R-External, an ownership pass over extracted code (`ownership/external.ts`, EL-COMP-007 §9 and §13); `TSL-E311` and `TSL-E312` are not produced yet (`TSL-E311`: P5-05). `TSL-E315`–`TSL-E399` are reserved for the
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
| `TSL-E500` | translate | The translator has no emission for this TSIR construct; emitting anything else would drop it or name a definition the facade does not have. | a generator block or `yield*` outside its `Effect.gen` call; an Effect row or form with no emission (EL-COMP-011 §10: a `catchTag` that narrows the error type, a row callback that is not an expression-bodied arrow of one parameter, `Effect.all` over anything but a tuple literal, channels that embed only by a union injection); an `Effect.sync` thunk that may fail; inside an Effect computation, a `throw`, a `try`, or a call of a function with a declared thrown type, of a function value that a local holds, of an external or of a backward function (a JavaScript exception there is a defect, never a typed failure, T-P5-03b); a runtime type test the static type does not decide (`isArray`, `isUndef`, `isNull` or `typeof` of an operand of an opaque or library type, or an option of one; every other type decides it, T-P2-36); a library constant or call with no facade row; `for…of` over a value that is not an array, a set, a string (iterated by code point) or a map (iterated by entry, T-P2-36): a tuple, an option; an assignment to an array element; a call of a backward function inside a lambda that writes back to the enclosing scope or to the lambda's own parameter; a lambda that can throw, built inside a backward function before a write to a mutated parameter; a backward call passing overlapping places (`f(c, c)`, `f(o, o.inner)`) at two mutated positions (T-OUT-03); a tuple read at a computed index, an array method on a tuple receiver, `===` on a tuple, `[...t, x]` (T-CHK-06); an array method called through an optional chain whose receiver is a tuple (`o?.t.slice()`: the same tuple-receiver refusal, for the chain spelling), and an optional-chain call whose recorded type is neither an option nor `undefined`/`void`/`null` (the chain's value cannot be anything else; reachable only from hand-built TSIR) (T-BLT-12); an expression, or an array element, whose type is a nested option, an option of an option (`Option (Option _)`: JavaScript has one `undefined`, so the model has one absent value per type; the front never records one, reachable only from hand-built TSIR) (T-BLT-15) (CCR-EL-243); a read `t?.[k]` of a tuple member that is only `null` (T-P6-792) (CCR-EL-795); a function whose emitted `do` block is estimated deeper than the elaboration budget, `ELABORATION_BUDGET` = 400 elaboration steps, against Lean's `maxRecDepth` of 512 (`elaborationDepth` in `packages/translate/src/funs.ts`: each element of a block nests inside the elaboration of the elements before it, a nested block below the element that holds it, and each `else if` rung of a flat chain, what a `switch` lowers to, one rung deeper), refused at the function with the detail "has a body too deep for Lean to elaborate: its `do` block nests N elaboration steps deep, over the budget of 400 (Lean's `maxRecDepth`); split it into smaller functions" (N the estimate), and its callers are `TSL-E507`, so the rest of the module elaborates; the estimate is calibrated on real Lean (4.34), a heuristic, not a proof: it does not promise that every function Lean rejects on depth is refused, a function it admits that Lean still rejects is a loud elaboration error at that function, never a silent value, and a function estimated between the budget and Lean's limit is refused although Lean would accept it (T-OUT-21) (CCR-EL-244); a read of a property other than the discriminant on a union value not narrowed to one variant, or on an option of one through an optional chain (`u.n`, `u?.n`; a literal-typed candidate the discriminant rule did not choose included, `t.mode` when `level` discriminates), refused at the read with the detail "`.n` of a value of the union `U` has no emission: the union is discriminated by `tag`, and `n` is read only on a value narrowed to one variant (test `tag` first)" (a Lean inductive has no such field; T-P6-14) (CCR-EL-277); an element read `[…]` of an ES `Map` value (a `map` without the `plain` marker), or a property read of one other than `size` (a `Map` holds its entries apart from its properties; reachable only from hand-built TSIR; T-P2-143) (CCR-EL-317); a property read of a string-keyed plain object (a `map` marked `plain`) whose type is narrowed from the value type (the own-property read yields the value type; reachable only from hand-built TSIR; T-P2-158) (CCR-EL-328); a `&&` / `||` over operands that are not both booleans whose value is read (bound, returned, passed as an argument, an operand of a value) and has no single Lean carrier, the detail "`&&` over a `num` and a `bool` value with a `ref` result has no single Lean carrier" (`const x = n && b`); the same expression read only for its truthiness (an `if`, `while`, `do … while` or `for` test, the test of `? :`, the operand of `!`, an operand of such a condition: `if (v1.length && !v2.length)`) is not refused: it is emitted as ToBoolean of each operand, `b` evaluated only when `a` does not decide (ECMA-262 §13.13.1; T-P6-50) (CCR-EL-318); a value of type `void` that is read: by an operator, a test, a template, a library member that compares, prints or tests it, or a place of another type (`unknown`, a cast), as it may be any value (EL-COMP-005 §4). One shown to be `undefined` is read as such: the result of a function of the program, or of a local that holds a function literal, each of whose `return`s gives nothing or such a value (T-P6-262) (CCR-EL-435); a module constant that holds functions which throw at two types (two declared ones, a declared one and an opaque one, or a declared one in a function-typed record field, which is at `TslValue`): a constant is stated at the one error type of the functions it holds (T-P6-351) (CCR-EL-465); a parameter, a result, a value or a field of a type that Lean's compiler would write out in more than 8,388,606 parts (a guard for the memory), and what holds or uses such a record; and, in `verify` and `analyze`, a declaration that Lean gave up on (EL-COMP-013 §1.2). The compiler writes lists, options and function types out on every path and stops at the name of a record, so a chain such as `type T0 = (x: T1) => T1` of 22 levels is over the limit, and an interface with two fields at one level brings it below. A tuple is not refused for its size (*Tuples that are too large for a product*, below, CCR-EL-833). A library type (`Result<A, E>`, `Effect<A, E>`) counts the same way and is named in the refusal as the program names it (T-P6-672). Measured on Lean 4.34.0: a parameter of 1,572,863 parts builds, and no chain of pairs from 2,097,151 parts on built in any place; below the limit Lean decides, for what it can take depends on the place of the type and on what else the declaration has. An alias that nothing uses is not refused (T-P6-448) (CCR-EL-479) | Rewrite the declaration with supported forms; the message names the construct. |
| `TSL-E501` | translate | A mutated parameter that is not proven uniquely owned (spec 007 §4 R-UniqueParam) or that escapes (§3); also a function that passes its own parameter at a mutated position of a backward function without being a backward function over it. A function whose every written parameter is proven uniquely owned and does not escape is not refused: it is emitted in backward mode (it returns the parameters with its result and on its throw channel, and its caller writes them back; spec 007 §4, §8). | a TSIR function whose effect summary has `mutatesParams` and whose `ownership` lists the parameter outside `ownedLocals`, or in `escapingLocals` (the front-end refuses these itself today: `TSL-E300`/`TSL-E301`/`TSL-E307`/`TSL-E313`/`TSL-E314`); a function `f(c)` whose body calls the backward `bump(c)` but whose effect summary does not list `c` | Make the parameter uniquely owned at every call site, or return the updated value; a function that hands its parameter to a backward callee is itself a backward function over it. |
| `TSL-E502` | translate | A module constant has a fallible initialiser: its value needs a monadic step and is not a total, pure value. A call of a total, pure, non-recursive, loop-free module function (and arithmetic on constants) is a value, evaluated in the `def` (T-OUT-15); the constant is refused when its initialiser reaches a function that may throw (JavaScript fails to load the module), has a library effect or reaches an unmodelled external, writes into a parameter or contains a `while`, `for (;;)` or `do … while` loop (not reduced by Lean; a `for…of` is), or is an arrow or function-expression `const` declared after the constant (a temporal dead zone in JavaScript, where the translator orders callee-first; a `function` declaration is hoisted, so one declared below is no dead zone, T-OUT-16); when the constant's type holds a function; or when it meets a function-typed record field. Any module constant, whatever its initialiser (`export const C = LATER`, `D = C + 1`, `{ a: LATER }`), is also refused when it reads, at module load, a constant of the same module that starts after it, a later declarator of its own statement included (`export const C = LATER, LATER = 5`) (T-OUT-18): directly, through an operand, field or item, or through a function, lambda or constant it calls or passes to a call; JavaScript throws a `ReferenceError` when such a module loads (T-OUT-18 judges by source position, never by the emit order). A lambda that is only stored (alone, in a record or array, behind an alias) is not run, so a read in it is not one; a constant of another module is initialised first. The detail names the call and why. The constant is also refused when its evaluation calls a recursive function (a `partial_fixpoint`, not reduced by Lean), whatever holds the function: another constant, a local, a parameter. A recursive function that is only held, or whose call the evaluation does not reach, does not refuse it. A computation that leaves the verified model is not a value either, and is refused as well (T-OUT-17): before it emits the `def`, the translator runs the initialiser, with the functions and constants it reads, against the model (a reference evaluation of the TSIR with the rows of EL-COMP-006 and of the library call forms), and refuses the constant when the run reaches a model failure (a non-integral number met by an operation that needs its value: `0.1 + 0.2`, `PRICE * (1 - TAX)` with `TAX = 0.2`, `Math.floor(1.5)`, two non-integral numbers compared; an integer past 2^53 - 1: `Number.MAX_SAFE_INTEGER + 1`, a product `134217728 * 134217728` through a callee; a division of a non-zero number by zero; a `sort` with a comparator that is no consistent order of the elements), an absent value narrowed to a type without `undefined` (`xs[7]!`, an index out of range), a `throw` that fails the load, a `for…of` left by a labelled jump of a nested loop, more work than 80000 steps, the most the translator allows for one constant, which is some 5 s of processor in each build: then the detail says that the constant is too dear to check and that nothing is said against its value (T-P6-227, T-P6-236). One text of some 6600 bytes in UTF-8 that the run reads takes them all, or several texts together (a text is read when the run measures it, compares it, splits it, loops over it, searches it as a key, …; one only passed on is not read), and beside the bytes count what a `split` compares at each position, what two keys share from their start at each comparison, and what each concatenation copies of the parts before (Lean's kernel goes through a text unit by unit, T-P6-222); so do the pairs of some 60 elements in two nested loops, a `new Set` of some 1100 different whole numbers or of some 130 where one is a fraction, `NaN` or `-0` or comes twice (CCR-EL-831), a `sort(compare)` of some 30, one loop over some 3000, a `map` or a `filter` over some 2000, a `for…of` over a text of some 2300 units, or a depth of more than 5600 (a `Map` or a `Set` with text keys built from a list of some 460 whatever the keys; in a loop that does one operation on what it answered for the element before, some 690 `Math.max(t, x)`, 240 `t === "a" ? "b" : "a"`, 180 `t.slice(0, 1)`; a constant that the initialiser reads is evaluated where it is read, so the depth of its own run is added to that of the operations put off on it, constant after constant: 200 `t.trim()` that end in a constant leave some 100 to a reader that goes on trimming it, and nothing is added where the reader first looks at the value, as `Math.abs(C)`, `C % 7`, `C < x`, a `for…of` over `C` and `C.map(f)` do) (T-P6-227); when the initialiser is too large for Lean to elaborate: more than about 200 sequential operations, or literals that weigh more than 4400 (4 for a list or an object, 1 for any other value, and for a text a half more for each 64 bytes past its first 64, or 5 for 3 units where it holds a lone surrogate); when the list literals of a constant that needs no computation weigh more than 10000 (T-P6-256; a list of 9996 numbers is the largest, a spread counts 4 beside its list, and the arguments of a call with more than 4 count as a list; in a function `TSL-E500`); and when the initialiser holds a form the reference evaluation has no row for. The detail names the operation, its operands and where it is (`line:column`). `1 / 2` itself is a value (the model's non-integral number). Such a constant used to make the whole module fail to elaborate (the proof of completion failed at the constant); it is a located refusal now and the rest of the module elaborates. The run decides whether to emit and never what is emitted: Lean still computes the value, so a disagreement between the run and Lean stays a loud elaboration error at the constant, never a different value. | `export const LIMIT = compute(3)` where `compute` recurses, loops, throws or is an arrow `const` declared below `LIMIT` (a `function` declaration below is fine); `export const F = makeAdder(2)`; `export const C = LATER` followed by `export const LATER = 5`; `export const GROSS = PRICE * (1 - 0.2)`; `export const BEYOND = Number.MAX_SAFE_INTEGER + 1`; `export const UNIQUE = new Set(<a list of 1500 numbers>).size + 1` | Make it a function, or call only a total, pure, non-recursive function (declared above it, or a `function` declaration); declare a constant above every constant that reads it; keep the computation inside the model (integers within ±(2^53 - 1), no arithmetic on a non-integral number, a few hundred elements where each is compared with the others, a few thousand where each is read once, texts of some 6000 bytes in all). |
| `TSL-E503` | translate | A type alias recurses through aliases and containers only; it denotes no inductive family and stays an `opaque` type. | `type J = ReadonlyArray<J>` in a foreign TSIR (the front-end produces no alias declaration) | Recurse through a named interface or a discriminated union. |
| `TSL-E504` | translate | `return`, `break` or `continue` inside a `finally` block: it overrides the completion of the `try` statement, which is not modeled. | `try { … } finally { return 0 }` | Move the exit after the `try` statement. |
| `TSL-E505` | translate | A `try` statement assigns a local declared outside it that the translator cannot carry through the throw path. Since T-P2-33 a `try` whose blocks assign enclosing locals is emitted: the blocks carry those locals (`TsLean.Carry`, `lean/TsLean/Loop.lean`), so an assignment made before a throw reaches the handler, the `finally` block and the code after the statement; since T-P2-61 this includes an assignment inside a `while`/`for (;;)`/`do … while` loop of the `try` or a `for…of` that a labelled jump turns into one (the `Loop.run` runs at the carrying error type). Still refused: (1) a carrying `try` that calls a function writing back to its arguments (a backward function: its write-back and rethrow are emitted with the call); (2) a carrying `try` in a function that writes back to its own parameters. | `let r = 0; try { r = 1; bump(c) } catch { r = -1 }` where `bump` writes back to `c` | Call the backward function outside the `try`, or declare the local inside the `try`. |
| `TSL-E506` | translate | A `break` leaves a `switch` case before its end from a position the translator cannot restructure (an early `break` under `if` is restructured: the rest of the case moves into the other branch). | `case 1: try { if (c) break } catch {} …` | End the case with its `break`, or move the early exit into an `if`/`else`. |
| `TSL-E507` | translate | The declaration uses a function or constant the translator refused, of its own module or of another (the refusal closes over the whole program), or a type refused under `TSL-E599` (T-P6-772), or a declaration the translated program does not contain: its Lean text would name a constant that is not emitted. | `user` calls `touch`, refused under `TSL-E501`; `export const USES_BAD = BAD` where `a.ts`'s `BAD = checked(LIMIT)` (a call of a function that throws) is refused under `TSL-E502` | Make the used declaration translatable, or inline what is needed. |
| `TSL-E508` | translate | A local is declared without an initialiser and its type has no `undefined`: the model has no value to start it from. One whose only nil is `null` is such a type: a variable that nothing has written is `undefined`, never `null` (T-P6-732, CCR-EL-732). A local of a number, string, boolean, bigint, literal, array, `null` or `T \| null` type starts from a placeholder when the translator proves, over the statements after it in its block, that every path writes it before any read (T-P2-36, CCR-EL-268: a plain write `x = e` with `e` not naming it, or an `if` whose test does not name it and whose branches each write it or leave; likewise a `switch` with a `default`, over its clauses, and a `try`, over its body and its handler, with a `finally` that does not name it); the refusal remains for any other type (a record, a union, a map, a set) and for a local named before that proof (in a closure, a loop, a compound assignment, a read on a path that skips the write, as in a `switch` without a `default`). | `let a!: number \| null; if (c) a = null; return a === null`; `let p: Point; if (c) p = a; else p = b` | Initialise it at the declaration (`let n = c ? 1 : 2`), write it with an `if`/`else` before any other use, or declare it `number \| undefined`. |
| `TSL-E509` | translate | A value thrown under the opaque error carrier `TsLean.TslValue` has a type with no `tsl-value/0` form (EL-COMP-009 §7.3): a `bigint`, a function, an alias-only cycle, or a declaration whose own codec is refused; or it holds a `null`, an option whose `none` is `null`, or a `Date`, which have a form only where a type names them (T-P6-632); or its Lean carrier is no `TslValue`, so the wire format has no value for it: a `RegExp` or an Effect value (`Effect`, or the adapter's `Option`, `Result` or `never`), alone or inside an array, a tuple, an option, a set or a map (its keys or its values). A declaration with a field of one of these has no codec, so a value that holds that declaration is refused too. A value that holds an `unknown` is refused too: `unknown` has a form where a type says so (T-P6-412), and a throw under this carrier has none. But for `unknown`, `null` and a `Date`, the detail is the reason the oracle gives for a parameter of the same type (`no oracle for <id>: <reason>`, EL-COMP-009 §7.3). Any other thrown value (a number, string, boolean, `undefined`, a record, a union, a tuple, or an array, option, map or set of them) is thrown as its encoding. | `throw null` | Throw a number, a string or a declared record type of its own. |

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
(negative test: `throw-values.test.ts`); T-VAL-05 (CCR-EL-200) narrows it to a type with no value form
or, since T-P6-07 and T-TRK-55, one that holds `unknown`, a `RegExp`, a `Date` or an Effect value (CCR-EL-377; `noCodecReason`,
`codec.ts`, which the oracle asks too: `no-codec-agreement.test.ts`).

**Tuples that are too large for a product (T-P6-450, CCR-EL-833).** A tuple `readonly [A, B, C]` is the product `A × (B × C)` in Lean. Lean's compiler
writes a product out in all its parts, so a chain of pairs, each of the next one twice, doubles with each level. It stops at the name of a structure. So a
tuple is a structure `Tuple_<n>_<hash>` of `Shapes.lean` where all of these hold:

- it has more than 589,823 parts, each product, list, option, function or library type and each leaf counted once on every path, and a record, a union or an enum
  counted as one (the largest size of a pair that Lean 4.34.0 built in every place measured: 18 levels of pairs of numbers). Only what stands in the
  Lean text counts, so two types that are one Lean type have one size: `() => R` and `(u: undefined) => R` are both `Unit → R`;
- two of its members at the least have parts themselves. So `[string, V]`, the entry that the library gives and takes, is always a product;
- it mentions no declaration that holds such a tuple of itself, as `interface Tree { readonly kids: P }` does where `P` is a large tuple of `Tree`. `Tree` and all
  that leads back to it are declared in one block, in which a tuple has no name. So `P` stays a product, which Lean judges up to 8,388,606 parts and the
  translator refuses above (`TSL-E500`), with the advice to declare one level as an interface.

Its field `fst` is the first member, and `snd` is the last one or the tuple of the others, which the same rule makes a product or a structure. The rule asks the
type alone, so one type has one form in the whole program. `t.1`, `t.2` and `⟨a, b⟩` are the same for both forms; `(a, b)` is a product only. A record that
holds a structure derives no `Repr` and `BEq`. No smaller tuple changes its form or its text. In the signature of an external
call a structure is a type variable, and a comment there has the digest of what the variable hides, so two calls whose types differ keep two names.

Before a definition that we write ourselves, a codec or an entry of the oracle, and that takes such a structure apart, stands `set_option maxHeartbeats 1000000 in`:
Lean's own 200,000 are not enough for the largest product below the first structure. It is a finite number, and it never stands before a function of the
program. `drt` draws no value of more than about 100,000 parts (EL-COMP-009 §8.7), so
no tuple of this size is ever compared with Node, and the report names what was not run; `verify` builds it.

Where the leaves of such a tuple are functions, Lean can still reach its 200,000 heartbeats, at the structure itself or at a function that takes it: a
function type costs Lean more than a number does. So can a function that makes such a tuple into one of another type member by member, as a type predicate
over the elements of a list does: at 30 levels Lean gave it up. Lean then gives up that declaration, and it is left out by name with those that need it (`gave-up.ts`).

The encoder of `JSON.stringify`, the decoder of `JSON.parse` and the check of an operand of an external call are terms over the same types. A part that is
large and repeats a part is bound in them by a `let` once (`term-once.ts`), as in a codec, so their text grows by a constant for each level.
Producers: `packages/translate/src/tuple-forms.ts` (the one place that decides), `shapes.ts`, `codec.ts`. Tests: `tuple-structures.test.ts`, which
compares small structures with Node under a low bound, and `large-types.test.ts`.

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
| `TSL-E510` | translate | The project's modules do not fit the generated layout: a Lean module name component that is not a plain identifier, a component spelled like the root namespace or `TsLean` (every reference the generated Lean makes is qualified, `<Root>.<M>.x` or `TsLean.JsNum.add`, and Lean resolves such a name inside the namespaces enclosing it first; T-P2-55), two modules mapping to one Lean module (compared without case; a component that is a keyword of Lean, or that the layout has for itself as in `<Root>.External`, `<Root>.Shapes`, `<Root>.Oracle` and `<Root>.<M>.Oracle`, gets a `_`, T-P6-325), or a module `<m>/codec.ts` that declares a name the codecs of `<m>.ts` define in the same Lean namespace `<Root>.<M>.Codec` (`enc_Record_R`, `dec_`, `encS_`; T-VAL-05), or two modules mapping to one TSIR document. One generated file would overwrite another, or name a module Lean cannot import. | `a-b.ts` and `aB.ts` (both `<Root>.AB`); `shapes.ts` and `shapes_.ts` (both `<Root>.Shapes_`); `2fa.ts`; `program.ts` next to `program.tsir.json`; `p/codec.ts` declaring `enc_Record_R` next to `p.ts` declaring a record `R`; `lib/tsLean/jsNum.ts` | Rename the file. |

`TSL-E511` (T-P2-55, CCR-EL-179) refuses the references an import cycle
makes. Each module is one Lean module that imports every module whose
declarations its Lean text names (every reference is qualified by its owning
module), and a Lean `import` cannot be cyclic, while TypeScript resolves
cyclic imports. Every module constant and function that mentions a
constant or function of another module of the same cycle (a strongly connected
component of the module graph) is refused, located at its declaration, none
preferred over another; `TSL-E507` then refuses its users, and the imports
that remain are acyclic. A cycle made by type declarations alone cannot be
broken by a declaration refusal (the front end synthesizes the types a module
uses in that module, so it never produces one): the project is refused, with
one located diagnostic (`<module>:1:1`) per module of the cycle, nothing
written.

A type is no part of such a cycle (CCR-EL-456). Where a module of a cycle names a
type of another one, the types of that module and their codecs, and those of
every module that these types name, are declared in `<Root>.Shapes`, which every
module imports. They keep their names, `<Root>.<M>.Record_X`, so a proof that
imports the module names them as before. So a module that needs only a type of a
module that calls it is translated whole. In a program without such a cycle no
file changes. Producers: the program reference graph, `ProgramIndex.link` in
`packages/translate/src/program.ts` (`Linked`: the declaration refusals, one
fixpoint by declaration id together with `TSL-E507`, and the type-only
cycles), reached through `translate()` in `packages/translate/src/translation.ts`
(the project refusal as `Translation.projectRefusals`), raised by
`packages/cli/src/corpus.ts` (`leanCorpusFiles`).
Tests: `packages/translate/test/types-of-a-module-cycle.test.ts`,
`packages/translate/test/cross-module-ref.test.ts` and
`packages/cli/test/cross-module-ref.test.ts`.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E511` | translate | The declaration mentions a constant or a function of another module of the same import cycle (a Lean import cannot be cyclic); or, as a project refusal, the modules' type declarations alone import one another. | `a.ts`'s `f` calls `b.ts`'s `g`, and `b.ts`'s `g` calls `a.ts`'s `f` (both refused, and `b.ts`'s `readK`, which reads `a.ts`'s `K`) | Move the declarations the modules share into one of them (or into a third module both import), so the imports form no cycle. |

`TSL-E512` (T-FLOW-05, CCR-EL-196) refuses a value that flows into a declared
type the translation cannot convert to. Every value lands at a declared type
through a flow site (EL-COMP-005 §6.1, `programFlows`); `emitExpr` converts it
to the site's target through `packages/translate/src/convert.ts`, the only
module that emits a conversion: identity, a record rebuilt field by field, a
variant injected into its union (the variant record of the union itself, or a
separately declared record rebuilt as the variant its discriminant names; one
whose tag is typed as several literals, each the tag of a variant, is the variant
that the value of the tag names, a model failure where a text is none of them, and
so only where the value lands itself or in an option, CCR-EL-796), an
option (`some`, `none`, `Option.map`), an array element-wise, a tuple member by
member into a tuple of the same length (CCR-EL-386), a map value by value into a
map of the same keys unless a value would gain a field (CCR-EL-388; an object literal
at a string-keyed plain object is lowered as its map, CCR-EL-391), a function value
adapted over the parameters it declares (parameters contravariant, the result
covariant), and the unwrap of an `assumeCast` over an option, `Option T` → `T`,
whatever its assumption: the non-null assertion `x!` (`nonNull`) and the cast
`x as T` (`cast`) are one construct in the model and take the same total unwrap
(a model failure on `none`, CCR-EL-225), and the projection of an
`assumeCast` from a tagged union to one of its arms, `s as V` (the arm record,
a separately declared record whose discriminant names the arm, or the arm
written inline): the union's `tsAs_<V>` bound through `getDM`, a model failure
where the value is another variant, then the arm record converted to the target
by the record rule (CCR-EL-245). The cast keeps its ASSUMED `cast` assumption;
over `U | undefined` the option unwrap comes first, each a model failure of its
own. A cast that has no conversion takes the step that a type predicate with the same
claim takes, where there is one: a union to some of its variants, or to variants that
claim a constant of a wider property (CCR-EL-576; EL-COMP-018, *A union to another*).
A union cast to a non-member record or to a union of which a variant of it can be two,
and a projection whose rebuild would fill a field with `none`
(`missingOnWidening` reads no path through a union-to-record cast), stay refused. Inside an optional chain the
assertion's type is the chain's own option, which holds an absent receiver too:
the value is unwrapped where the receiver of its link is there, by the same total
unwrap, and an absent receiver skips it (EL-COMP-016, the note on
`NonNullExpression`, CCR-EL-441). A `!` whose link the emission cannot find is refused (`TSL-E500`). Any other pair of types has no
conversion, and the declaration is refused rather than left to Lean's own
unification, which elaborated some of those pairs and rejected others. The
message names the site's rule and path and the two types, so the refusal is
located at the value. A conversion that fills a field with `none` (the source's
declaration lacks an optional field of the target) exists only where the
front-end's `missingOnWidening` reports the same first path; R-Exact (`TSL-E305`)
refuses those unless the value is exact. Producers: `packages/translate/src/convert.ts`
(`conversion`), applied by `emitExpr` in `packages/translate/src/expr.ts`.
Negative tests: `packages/translate/test/convert.test.ts`,
`packages/translate/test/flow-conversions.test.ts` and
`packages/translate/test/variant-cast.test.ts`.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E512` | translate | A value flows into a declared type the translation cannot convert to: its type is neither the site's target type nor one the conversion catalogue (record, variant injection, option, array, tuple, map, function value, the unwrap of `x!` or `x as T`, the union-arm projection of `s as V`) can turn into it. A `return` without a value gives `undefined`: it is refused where the result type has none, as `number` or `T \| null` (T-P6-732, CCR-EL-732). | `const xs: readonly number[] = pair` with `pair: readonly [number, number]` | Give the value the declared type (build it where it is declared), or change the declared type. |

### An error of the translator itself (`TSL-E599`)

`TSL-E599` (T-P6-464, CCR-EL-491) is a defect of ts-lean and says nothing of the
program. `translate()` met an error that is no refusal, a violated invariant or a stack
overflow, while it emitted one function or constant, or wrote its entry of the
oracle (T-P6-770, CCR-EL-770), or one type, its codec or its canonical shape, or the
signature of an external call (T-P6-772, CCR-EL-772). That declaration is refused, its
users are refused `TSL-E507`, and the rest of the program is what it is when the declaration is refused
for any other reason. For that the program is translated again from its modules with
the declaration refused, so nothing that the error left half done is read
(`packages/translate/src/translation.ts`).

- **Limit.** Each such declaration costs a part of a translation. More than 20
  of them in one program end the translation.
- **What depends on it.** On a type depends each type that holds it and each function
  and constant that mentions one of these, by the references of the TSIR. On a call
  depends the function that makes it. Another declaration that needs the same work
  meets the same error and is refused too.
- **No declaration.** Where nothing says what depends on the text that the error kept
  from us, the translation ends, and the message names the declaration, the module or
  the file: `ts-lean internal error: the layout of the module <path>: <error>`. So it
  does for an error that comes again though its declaration is refused.
- **Loud.** Every command that reads a translation says each such declaration on
  standard error (`ts-lean internal error: TSL-E599 <id>: <detail>`) and ends
  with exit code 4, also where a refusal lets it pass. The translation step of
  `verify` fails, in its report too. `drt` compares nothing. `analyze` writes its
  report. What generates a committed file writes nothing. An error that ends the
  translation is said the same way (`ts-lean internal error: <error>`), with exit
  code 4 as well: `verify` names it in its report, as an error of ts-lean and not
  of the TSIR, and `analyze` goes on without the Lean side, with the line and the
  `translatorFailure` of EL-COMP-010 §7. A refusal of the program as a whole
  (`TSL-E510`, `TSL-E511`) is no such error: `analyze` says it and ends with 0.
- **Stack.** How deep a declaration can be before the stack runs out depends on
  the machine and on what called ts-lean. The detail then says that it was the stack
  and no gap in the coverage. No committed file and no kept result holds the code.
- **Not covered.** An error in the layout, in the link of the declarations, in what a
  whole file is made of, or in the oracle outside of its entries ends the run by name.
  One in the passes before the emission ends it without a name.

A message of the translator, a comment of a Lean file and the reason why a declaration
has no oracle show a lone surrogate in a name of the program as `\u{D800}`: neither a
file nor a Lean `String` can carry one (T-P6-770, CCR-EL-770). A declaration or a port
whose own name has one has no oracle, since no request can name it.

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E599` | translate | ts-lean met an error of its own in this declaration. It is a defect of ts-lean, not of the program. | None is known: a program that shows one is a bug report. | Report it with the declaration. Where the detail says that the stack ran out, split the declaration or give Node a larger stack (`--stack-size`). |

Negative tests: `packages/translate/test/a-defect-refuses-one-declaration.test.ts`,
`packages/translate/test/emission-throw-sweep.test.ts` and
`packages/cli/test/a-defect-is-loud.test.ts`.

`TSL-E513`–`TSL-E598` are reserved for the translator lane and MUST NOT be
emitted until registered here.
