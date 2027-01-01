# Getting started

This guide goes from an empty folder to a theorem about a TypeScript
function, checked by the Lean kernel. It takes a few minutes, most of them
spent on the first Lean build.

## Install

You need:

- [Node](https://nodejs.org) 22.12 or later. CI uses the version in
  [`.node-version`](../.node-version).
  We compared Node 22.22.0 and 26.13.0 by running them. Of 22.12 we compared
  the list of its built-ins, which is that of 22.22.0. What a report says is
  about all of them, so a built-in that Node 22 does not have
  (`Math.f16round`, `RegExp.escape`) is refused. We found one computation with
  another value: the last digit of `**` and `Math.pow` can differ
  (`10 ** -5` is `0.000009999999999999999` in Node 22). There Lean gives no
  value; it has one only for whole powers that are exact. What depends on the
  Unicode tables can differ too, such as `toUpperCase` of a few letters; Lean
  gives no value for those either.
- [pnpm](https://pnpm.io) 10.
- [elan](https://github.com/leanprover/elan), the Lean version manager. You
  don't install Lean yourself: elan reads [`lean-toolchain`](../lean-toolchain)
  and fetches that version on first use. ts-lean refuses a `lean` of any other
  version, because the kernel audit is only meaningful against the pinned one.

```sh
git clone https://github.com/leaderiop/tslean.git
cd tslean
pnpm install --frozen-lockfile
pnpm ts-lean --help
```

Run every command below from the repository root. The repository that provides the
TsLean library is the one that this `ts-lean` belongs to, wherever you start it: a
Lake project in the folder of somebody else is never taken for it, because Lake runs
its `lakefile.lean` with your rights as soon as it reads the project. `--root` names
another repository; name only one that you trust.

## 1. Write a TypeScript project

Make a folder anywhere, for example `~/demo`, with a `tsconfig.json`:

```json
{
  "compilerOptions": { "target": "esnext", "strict": true, "module": "esnext", "moduleResolution": "bundler", "noEmit": true },
  "include": ["./**/*.ts"]
}
```

and an `index.ts`:

```ts
export function double(n: number): number {
  return n * 2
}
```

The project must type-check. An ill-typed project is refused before anything
is translated, with the TypeScript error (`TSL-E001`) at its location.

A file without `import` and `export` is taken as a module of its own, as Node
loads it. What is proven about it does not cover a web page that loads it as a
script beside other code: there all scripts share one scope, and one of them can
change a function of another. When code of the project itself could do that, the
report has the assumption `a:script-files.1`. Code outside the project is not
seen, so add `export {}` to the file and load it with `type="module"`.

What a declaration file says is believed, in the project (`price.d.ts` beside
`price.js`) and in a package: ts-lean does not read the JavaScript there. When
the file promises a name that the script does not export, Node does not load
your file, and ts-lean does not notice. A name that only a `declare` in a
source file gives is noticed, and the project is refused (`TSL-E016`).

## 2. State a theorem

ts-lean translates `index.ts` to a Lean module, `TsLeanProject.Index`. In it,
`double` takes a `TsLean.JsNum` and returns one inside `JsResult`, because a
JavaScript call can throw. Write the theorem in a proof library,
`~/demo/proofs/MyProofs.lean`:

```lean
import TsLeanProject.Index

namespace MyProofs
open TsLean TsLeanProject.Index

theorem double_two : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by rfl

end MyProofs
```

`--proofs` names the library and `--proof-dir` the folder that holds
`MyProofs.lean`. A larger library can add files under `MyProofs/`.

## 3. Verify

```sh
pnpm ts-lean verify --project ~/demo/tsconfig.json \
  --proofs MyProofs --proof-dir ~/demo/proofs
```

`verify` runs five steps and reports each one:

```text
verify: extract: pass — tsconfig.json: 1 modules, 1 declaration outcomes (0 refused); …
verify: translate: pass — 1 modules (TSIR tsir/0.16, strict decoder), 1 declarations translated, …
verify: build: pass — lake build TsLeanProject MyProofs: ok
verify: audit: pass — check-lean-axioms TsLeanProject MyProofs: clean
verify: theorems: pass — 1 theorems in MyProofs, 1 PROVEN, 0 UNPROVEN; kernel replay of 28 declarations ok
  v:index.ts#double: extracted · translated · built · 1 PROVEN / 1 theorems · never compared with Node: the project has no DRT report · assumptions a:realm.1 … c:callers
    double_two: PROVEN · rests on a:realm.1 … (the program runs as the model takes it to: …), c:callers (every caller passes values of the declared types, and no list with an empty place or a member of its own, and no value that contains itself) · every caller of double passes values of the declared types · the model may stop where Node does not, and says nothing of Node there (double) · about a function never compared with Node: …
verify: assumed of 1 declarations (c:callers): every caller passes values of the declared types; TypeScript does not check this at run time (plain JavaScript, a cast, JSON). No list from a caller has an empty place: `[3, , 2]` is not the same as `[3, undefined, 2]`, and none has a member of its own in place of a built-in one, such as a `map`. No value contains itself: a ring of linked objects, or a child that holds its parent, is not covered, and a statement that a call ends depends on this
verify: verdict pass
```

| Step | What it does |
|---|---|
| extract | Reads the project with the TypeScript 7 checker and writes TSIR |
| translate | Turns the TSIR into Lean, one outcome per declaration |
| build | Runs `lake build` on the generated code and your proof library |
| audit | Replays every declaration through the kernel and refuses `sorry`, extra axioms and code the kernel never checked |
| theorems | Lists every theorem, the TypeScript declaration it is about, and its status |

When one of them fails, a theorem is `PROVEN` only if the failure is about something else
that the report names, for example another theorem with `sorry`. Then its line says so.
After any other failure no theorem is.

The `assumptions` of a declaration are its own. A theorem also rests on those of
every declaration it reaches, so each theorem has a row with all of them, the
same as in the JSON report. For example,
`a:realm.1` to `a:realm.7` say that the code runs in an ordinary JavaScript
realm: built-ins are unmodified (where a file of your project writes to one, what
uses it is refused instead), there are no Proxies, recursion depth is
bounded. The report lists them, so that a claim never hides what it depends
on. What the report says of a function holds for a module that has loaded:
where the loading throws, nobody gets the function. `a:realm.1.age.Date.vitest` means: `age` uses `Date`, and another file of
your project hands `Date` to the package `vitest`, as
`expect(x).toBeInstanceOf(Date)` does. The package is assumed not to change it.

Look for your own case in `c:callers` and in `a:realm.7`. Take

```ts
interface Link { readonly v: number; readonly next: Link | null }
const last = (l: Link): number => { let c = l; while (c.next !== null) c = c.next; return c.v }
```

"`last` ends for every `l`" is proven, and it is true of every chain. TypeScript also
takes `ring.next = ring`, and there `last` never returns. A child that holds its parent
is such a value too. The theorem does not speak of them, and `c:callers` says so. In the
same way a `Map` can come from a class that extends `Map` and has another `get`. Where your
function asks a `Map`, a `Set` or a `Date` of a caller, the row has an
`a:realm.7.<name>.<n>`, which says that it is an ordinary one.

Read the end of the row too. The model stops at what it does not hold, such as
`xs[0]!` of an empty list, where Node throws and may go on in a `catch`. So a
theorem like `run (f []) ≠ some (.ok 1)` can be proven only because the model
stopped, while Node answers 1. Such a theorem says `MAY BE FALSE IN NODE` in its
row, and has the boundary `stop-unseen` in the JSON report. To get rid of it,
say what the call gives (`run (f []) = some (.ok 1)`), not what it does not.

Mind what "equal" means when you write `f x = g x`. Two values are equal in Lean
when the model holds them as one, and Node can tell some of those apart: two
objects with the same fields, `{ a: 1, b: 2 }` and `{ b: 2, a: 1 }`, or a key
that holds `undefined` and a missing one. Numbers, strings and truth values are
equal only when they are the same for Node too (0 and -0 are two values). The
report names the theorems this concerns, and has the whole list in the line
`the model holds as one`. It looks for `=`, `≠`, `==` and `!=`: a statement that compares
in another way, such as `xs ∈ [ys]`, is not named, and means the same. If your theorem is about a function that takes a
function `f`, it holds only for an `f` that gives equal answers to equal calls
and tells none of those values apart: `Math.random` and `(o) => Object.keys(o)[0]`
are no such functions. Where your code hands `f` an object or a list, `f` must also not
change it, nor keep it to change it later. Where your code gives `f` more arguments than its
type shows, as `xs.map(f)` gives the index, `f` must not read them. The row of the theorem
names `f` and says which of these it rests on.

Tests count as files of your project if your `tsconfig.json` includes them, and
one write can concern functions far away from it. Where the source shows which
built-in a file changes, what uses it is refused, and the refusal names the write
by file and line. Where the source does not show what is written to, the report
says so once for the program, as `a:realm.1.unshown`, with every such place, and
each declaration that rests on it names it. The library zod shows how much that
can be: of the 29 declarations that are extracted with its own `tsconfig.json`,
15 rest on this assumption. One of its places is the class `ZodError`, which
changes a prototype that the source does not name.

A package is code that `ts-lean` did not read, and so are a program that you start,
a worker, a text that you run as code, and a file for which your project has only a
declaration. Such code can change a list of your project, a `readonly` one too, or
use the debugger of Node to change a number inside a function. TypeScript does not
prevent it. Where your program runs such code, the report says so in two
assumptions, each with every package and place: `a:unread-code`, for what reads a
list, an object or a class of a module, or depends on the order in which your files load, and `a:unread-code.debugger`, for every
claim. If you do not trust a package with that, do not trust those claims.
Somebody who attaches a debugger from outside is not in the report: that can change
any program.

A list or an object of a module that you hand to a package can be refused
(`TSL-E244`), since the package could give it to code of yours that writes it. If it
holds only texts, numbers and truth values, hand over a copy: `words: [...reasons]` in
the place of `words: reasons`. Then the package never has your list, and the refusal
ends. A copy of a list of objects has the same objects in it and does not help.

A theorem says nothing about a call that breaks the types: TypeScript does not
check them at run time, so plain JavaScript, a cast or `JSON.parse` can pass
anything. Check such values before they reach a function you rely on.

A line `the printed statement of T does not show: …` names what Lean's notation
leaves out and the rest of the text does not tell, for example an instance of `≤`
that your library declares, or the type of a number: `(1 : Fin 1) = 0` is true and
is printed as `1 = 0`. The line ends with the statement in full. Read that one.

The report prints each statement with Lean's own notation and with every name
in full, whatever notation your library defines: read it there, not in the
library's source. Building a proof library runs its code. `verify` builds it
and opens its compiled files behind a wall that it makes with `bwrap` (the package `bubblewrap`; Linux on x86-64 or AArch64),
so that code cannot change your files or what the report says. Without that wall
`verify` refuses to build the library and says why. If you know its code, you can
take that on yourself with `--trust-proof-build`: a theorem is then `CONDITIONAL`,
not `PROVEN` (`docs/cli.md`; `spec/components/013-tsl-report.md` §3 says what the wall
leaves open).

Where the wall was tried, in December 2026 and January 2027:

| System | Processor | bubblewrap | The wall |
|---|---|---|---|
| Fedora 44, kernel 7.2.9 | x86-64 | 0.12.0 | holds |
| Ubuntu 26.04.1 (GitHub's runner, [run 53159914708](https://github.com/leaderiop/tslean/actions/runs/53159914708)), kernel 7.0.0-1024-azure | x86-64 and AArch64 | 0.11.1 | holds |
| Ubuntu 24.04.5 (GitHub's runner), kernel 7.0.0-1020-azure | x86-64 | 0.9.0 | none: `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted` |

On Ubuntu 24.04 the likely cause is that AppArmor restricts user namespaces
(`kernel.apparmor_restrict_unprivileged_userns` is 1): a program gets rights in one
only when an AppArmor profile allows it. An administrator can add such a profile for
`bwrap`. [Ubuntu's release notes](https://documentation.ubuntu.com/release-notes/24.04/)
describe how, and the AppArmor project has
[a profile for `bwrap`](https://gitlab.com/apparmor/apparmor/-/blob/master/profiles/apparmor/profiles/extras/bwrap-userns-restrict).
We have not tried it on 24.04; the profile there may be written for a newer AppArmor.
Leave the restriction itself on: it protects the whole system. `ts-lean` changes no
setting.

The report is written to `.reports/tsl/verify/report.json` (`tsl-report/1`),
or to the file named by `--report`. The generated Lake workspace goes to
`workspace/` beside the report, or to `--workspace`. The first run builds
TsLean, which takes a minute or two; later runs reuse that. They notice when one of
these compiled files was damaged or replaced, but not when somebody changed the hash
beside it as well, or put only the damaged file right and left what was built from it
(`docs/cli.md`). Remove `.lake/build` in the repository when in doubt. Your
module and your proofs are built again by each run: `verify` removes `.lake/`
in the generated workspace first, since compiled files that came with a project
are not trusted. A workspace that has something `verify` did not put there is
refused, and nothing in it is removed.

Proofs about this repository's corpus can live in a Lake project of their own:
`ts-lean verify --lake-root <dir> --proofs <LeanLib>`. `verify` copies the
library sources of that project, and of every package it requires, into a
folder of the run and builds them there, in each run. Your folders are only
read, and compiled files that lie there are not used. Known limits:

- A required package must be there already. `verify` fetches nothing; run
  `lake update` in the project first. That command runs code of the packages
  with your rights.
- Each package needs a `lakefile.toml`. One with a `lakefile.lean` is refused,
  so mathlib cannot be used today.
- Its libraries are tables, `[[lean_lib]]` with `name = "…"` and, if you need it,
  `srcDir = "…"`, and a required package has a `path`, or lies where `lake`
  puts it. `verify` refuses other ways to say where a source is, and names them.
- Only the root file and the folder of each library are copied. A package that
  needs other files to build (`include_str` of a file elsewhere, C code, a ready
  build) does not build. The same holds with `--project`: of the folder that you
  give with `--proof-dir`, only `<LeanLib>.lean` and `<LeanLib>/` can be read, and
  what a link in it leads to cannot.

## 4. When a proof does not check

Change the theorem to claim that `double 2` is `5`, and run `verify` again:

```text
verify: build: fail — lake build TsLeanProject MyProofs: 1 error(s)
  ../../proofs/MyProofs.lean:6:82: Tactic `rfl` failed: The left-hand side [in double_two] — at index.ts:1:1 (v:index.ts#double)
verify: audit: skipped — skipped: the build did not pass
verify: theorems: skipped — skipped: the build did not pass, so no theorem can be read from the environment
verify: verdict fail
```

The error names the proof file and line, the theorem, and the TypeScript
declaration the theorem is about. `verify` exits with 1.

A generated module brings in the TsLean library and Lean's standard library
`Std`. The tactics of Lean work with that: `simp`, `omega`, `decide`,
`grind`, `mvcgen`, and macros made of them. (`bv_decide` runs too, but like
`native_decide` it trusts compiled code, so `verify` does not accept a proof
that uses it.) Two things need one line more at the top of the proof file: a
macro that passes a name on where a tactic expects a pattern (such as
`rcases h with ⟨$x, _⟩`), and a lemma about a type of Lean's compiler:

```lean
import Lean
```

Until December 2026 the library brought the whole compiler in, so a proof
written before may have used it without that line. It then fails with an
error such as ``Unknown identifier `Lean.RBMap.find?` `` or a mismatch of two
kinds of `Lean.TSyntax`, and `verify` names the line to add. Elaborators and
simprocs of your own are refused by the audit, with that line and without it. So is
a declaration under a name that Lean's compiler uses itself, such as
`reduceIte`: put your declarations in a namespace.

Build a record of the generated code by its field names, `{ name := n, perms := [] }`,
never by position, `⟨n, []⟩`. The order of the fields in the generated code may change.
Where two fields have the same type, a record built by position would still check, and
the theorem would be about another record.

Until December 2026 every fraction was one value, `JsNum.frac`. Now it
carries the number: `JsNum.frac f`, and 0.1 and 0.2 are two values. That
changes a proof that names it:

| Before | Now |
|---|---|
| `x = .frac` for "x is a fraction" | `x.isFraction = true` |
| `x = .frac` for one fraction, such as 0.5 | `x = .frac .oneHalf`, or the literal as the generated Lean writes it |
| the case `\| frac =>` | `\| frac _ =>` |
| `x ≠ .frac` for a number that is an integer | `JsNum.ne_frac` |
| `(.int a).div (.int b) = … .frac` | `JsNum.div_int_frac` |

A theorem that no longer holds was false in Node, as `0.1 = 0.2` was. The
library still does no arithmetic on fractions. -0 is `JsNum.negZero`,
another value than `.int 0`, as `Object.is` has it: a proof by cases on a number
has one case more, and a product, a quotient, a remainder or a negation of
integers needs to know that its result is no -0 before it is an `.int`.

## 5. When code is outside the subset

A declaration that ts-lean does not support is refused with a `TSL-E` code
at its TypeScript location, and the other declarations are still
translated. For example, a class with a mutable field:

```text
index.ts:5:1: TSL-E107 Class types are outside the verified subset: class Counter: TSL-E121 member is a mutable field (count): …
extract: 2 declarations, 1 extracted, 1 refused, 2 error diagnostics
```

Every code is explained, with a suggested rewrite, in
[spec/components/008-tsl-diagnostics.md](../spec/components/008-tsl-diagnostics.md).

## Next steps

- Prove something about a loop.
  [`EmittedLoopProofs.lean`](../lean/TsLean/Examples/EmittedLoopProofs.lean)
  proves `sumBelow` correct for every input, with a loop invariant and a
  measure.
- Test the translation itself with `pnpm ts-lean drt`, which runs the same
  random inputs in Node and in the Lean oracle.
- Look for counterexamples with `pnpm ts-lean analyze`.
- Look up any flag or exit code in the [CLI reference](./cli.md).

## Legacy pipeline

Before ts-lean, this repository held *effect-lean*, a translator for a
curated dialect of Effect code (`src/cli.ts`, `lean/EffectLean`, ELIR). It is
still built and checked by `pnpm check` until the cut-over phase removes it.
Its commands are listed at the end of the
[CLI reference](./cli.md#legacy-effect-lean-commands).
