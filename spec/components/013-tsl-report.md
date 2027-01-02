# EL-COMP-013 — The verification report (`tsl-report/1`)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-013 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

This document specifies what `ts-lean verify` checks and what its report may
claim. The rule every clause serves: **the report never overstates**. A
declaration is reported with a theorem only when that theorem exists in the
built proof library; a theorem is PROVEN only on the kernel's own account of
its axioms; and every theorem lists what it rests on.

## 1. Commands

### 1.1 `ts-lean translate`

`ts-lean translate [--tsir <dir>] [--out <dir>] [--namespace <Root>]
[--check]` reads TSIR goldens (`manifest.json` in the `tsir-goldens/1` layout
plus one module document per module named by the manifest: the committed
corpus goldens, or the output of `ts-lean extract --out`, whose program index
`program.tsir.json` is not a module document) and writes the Lean workspace
(`<Root>.lean`, `<Root>/**`: every module the manifest names, `tsl-map/1`
source maps (EL-COMP-004), externals, shapes, DRT oracles). `<Root>` is
`--namespace`, one capitalised Lean identifier that is not `TsLean`, a Lean
toolchain root, a capitalised keyword, or a name the generated Lean uses
unqualified; every generated name is under it (`<Root>.<PascalPath>.<decl>`,
`<Root>.External`, `<Root>.Shapes`, `<Root>.Oracle`), and every reference to
a generated declaration is written with that full name (T-P2-55), so it
denotes the declaration its TSIR id names whatever the namespace it is
written in declares. The modules are translated as one program: each Lean
module imports every module whose declarations it names, a declaration that
uses one the translator refused in any module is refused (`TSL-E507`), and
the references an import cycle makes are refused (`TSL-E511`; a cycle of type
declarations alone refuses the project). The default,
`TsLeanCorpus`, is the corpus: the output is byte for byte what
`scripts/gen-corpus-lean.mjs` produces (one implementation,
`packages/cli/src/corpus.ts`). TSIR is consumed only through the strict
decoder (EL-COMP-005 §8.2): the manifest states the version, and a version
outside the accepted range, an undeclared key at any depth (in a module
document or in the manifest and its rows), or a module document the manifest
does not name is refused. Modules the generated layout cannot hold are
refused as a whole (`TSL-E510`, EL-COMP-008: a module name component that is
not a Lean identifier or is spelled like the root or `TsLean`,
two modules in one Lean module compared without case), located at
each module, nothing written.

The `<Root>/` tree under `--out` is the translator's. In write mode a file
under it that the translator no longer produces (a module deleted or renamed)
is removed, with the directories that empties, so a later `--check` finds no
orphan. A file on a path it writes or removes that it does not generate is
never overwritten or deleted: a generated Lean file starts with `import
TsLean` and carries the translator's own marker line (`-- generated from
<module> — do not edit`, or the docstring line naming
`scripts/gen-corpus-lean.mjs` in `External.lean`, `Shapes.lean` and the
oracles; the words "do not edit" alone do not make a file generated); a
source map is a `tsl-map/1` document; the root module `<Root>.lean` only
imports `<Root>.…`; a symbolic link is never followed. Otherwise the write is
refused before anything is written.

| Exit | Meaning |
| --- | --- |
| 0 | every declaration translated (written, or identical under `--check`) |
| 1 | a declaration was refused by the translator (listed with its code and TS location; files written) |
| 2 | input refused: usage error, unreadable or undecodable TSIR, modules the layout cannot hold (`TSL-E510`), a file under `<Root>/` the translator does not generate |
| 3 | `--check`: a stale, missing or orphan file |

`ts-lean extract --project <tsconfig> --out <dir>` writes what `translate`
reads: one canonical document per module, `program.tsir.json`, and the
`tsir-goldens/1` manifest (`source`: the tsconfig relative to its directory;
`scope`: `.`, every module of the project), and removes a module document of
an earlier run the manifest no longer names. It overwrites or removes only
files it writes (a module document named after its own module path, the
program index, a `tsir-goldens` manifest): another `manifest.json` or
`*.tsir.json` in `--out`, or a symbolic link there, refuses the run (exit 2,
nothing written). Like every extraction of the
CLI it first requires the project to type-check (ADR-EL-006, INV-EL-010):
an error-category TypeScript diagnostic (`TSL-E001`) or a missing `strict`
(`TSL-E002`) refuses the project before anything is lowered, exit 2 with
each diagnostic located (`<file>:<line>:<col>: <code> <message>`), nothing
written.

### 1.2 `ts-lean verify`

`ts-lean verify [--gate] [--report <file>] [--digest <file>] [--root <dir>]
[--lake-root <dir>] [--proofs <LeanLib>]` (the repository corpus) and
`ts-lean verify --project <tsconfig> [--workspace <dir>] [--namespace <Root>]
[--proofs <LeanLib> --proof-dir <dir>] …` (any other project, §1.3) use the
repository `--root`, by default the one that the program itself belongs to; so
do `drt` and `analyze`. Its lakefile and its `lean-toolchain` are run with the
rights of the user, outside the wall, and its `TsLean` says what a theorem
means. So a folder is never taken for it because the command was started there
(T-P6-491). The two forms run five
steps, always in this order, and record each as `pass`, `fail` or
`skipped`. On the corpus:

1. **extract** — the TypeScript project (`fixtures/tsconfig.json`) extracts
   to the committed TSIR goldens, byte for byte. A project that cannot be
   opened, that does not type-check (`TSL-E001`/`TSL-E002`, located), or
   whose source no longer extracts to the goldens, fails.
2. **translate** — the committed goldens, strictly decoded, translate to the
   committed Lean corpus, byte for byte.
3. **build** — `lake build TsLeanCorpus <ProofLib>` succeeds.
4. **audit** — the Lean audit (`auditLibrary`,
   `packages/cli/src/lean/audit.ts`; `scripts/check-lean-axioms.mjs` runs the
   same audit and prints its findings) passes on `TsLeanCorpus` and
   on the proof library: no `axiom`, `sorry`, `admit` or `native_decide`
   token, no declaration depending on an axiom outside `propext`,
   `Classical.choice`, `Quot.sound`, no declaration (of the library or of
   anything it imports outside the Lean toolchain) that the kernel rejects
   on replay into an environment holding only the toolchain, and no
   compiler override or elaboration-time user code (INV-EL-003).
5. **theorems** — every theorem of the proof library is read from the BUILT
   environment and replayed through the kernel (§3); the step fails if the
   replay fails, if any theorem is UNPROVEN, or if a translated declaration
   is missing from the environment.

A step whose input failed is `skipped` (audit and theorems need the build),
never assumed. The verdict is `pass` exactly when every step passed.

**A build that fails says what it built (T-P6-317).** `lake` goes on with every
module that does not import the one Lean rejected. After a failed build of the
generated library, each of its modules is one of three
(`packages/cli/src/pipeline/module-builds.ts`): *rejected*, when an error is
located in its file or `lake` lists it as failed (Lean crashed on it, for
example); *blocked*, when it imports a rejected one at any depth; *built*, when
a further `lake build` of exactly the remaining modules exits 0. So `built` is
always the answer of a passing `lake build`, never the absence of an error, and
never an `.olean` an earlier run left in the workspace. When that build fails
too, the modules it names are rejected and the rest is asked again; when it
names none, or cannot answer, no module has a status. The declarations of the
built modules are then read from the environment of those modules (presence,
`modelFault`, `opaques`, `deps`). The step stays `fail`, with the Lean error at
the TypeScript line; its detail counts the built modules and names the rejected
and the blocked ones; audit and theorems stay `skipped`, so no theorem is
claimed. A failed target with no located error is a failure of its own, by name.

**What Lean gives up on (T-P6-448).** Lean counts the work and the depth it
spends on a declaration, and gives the declaration up past `maxHeartbeats`
(`(deterministic) timeout at …, maximum number of heartbeats (n) has been
reached`, also `(kernel) deterministic timeout`) or `maxRecDepth` (`maximum
recursion depth has been reached`). Both are counts, so every machine gives the
same answer. When a build of a project (§1.3) or of the oracle of `analyze`
fails with one of these at a place of the generated Lean, the declaration that
the place is of is refused (`TSL-E500`, with Lean's message), what uses it is
refused with it (`TSL-E507`; for a type, what holds or uses it), and the project
is translated and built once more. This is repeated while a build names a
further one. The report is that of the last build. No other error is ever turned
into a refusal: an error of the generated text, a rejected proof, the kernel's
`deep recursion detected` (which depends on the stack of the process) and a
build that outlives its bound in seconds fail the step as before. So does a Lean
that ends for lack of memory, which depends on the machine: the failure names the
module and the memory, from Lean's own `INTERNAL PANIC: out of memory` or from the
code 137 of a process that the system killed; `analyze` gives it as the reason why
there is no oracle. The committed Lean of the corpus is never left out of.

| Exit | Meaning |
| --- | --- |
| 0 | verdict `pass` |
| 1 | a step failed or was skipped |
| 2 | usage error, the project was refused before anything was checked, or the Lean toolchain is missing or not the version `lean-toolchain` pins |

`lake` is found from `TSL_LAKE` (which must exist and never falls through to
another lake), then `$ELAN_HOME/bin/lake`, then `~/.elan/bin/lake`, then `lake`
on `PATH`. The `lean` in the same folder is asked for its version in the
repository, which is checked against `lean-toolchain` before the first Lean
step; a `lake` with no `lean` beside it is refused.

`--gate` prints only the step lines and located failures (the per-declaration
table is in the report). In both forms the summary gives the translator's reason
for the first five declarations it refused (`verify: no Lean for <id>: <code>
<reason>`; the report has the codes), and where the verdict is pass it ends with
how many declarations were refused, of which nothing is claimed (T-P6-672).
`--digest` also writes the report's digest (§6).
`--lake-root`/`--proofs` select a proof library in another Lake workspace that
requires this repository (a scratch proof never touches the repository). Lake
takes a compiled file for that of its source when the trace beside it says so,
whoever made both, and no replay compares a definition with its source: at
`--lake-root` a shipped file of `def MyP.claim := True` proved `MyP.claim`, whose
source said `1 = 2`. So `verify` builds that workspace from its sources
(T-P6-515). It copies the libraries of its package and of every package it
requires into a folder of the run, writes their lakefiles and the manifest
itself, builds and audits there, and removes the folder afterwards. The user's
folders are only read. The copied lakefile has the name, the libraries with
their `srcDir` and the required packages; any other key has no effect, and the
keys that the audit refuses are refused. The repository's own package is used
where it is.

The build step fails, and names what is concerned and what can be done, for: a
key that decides where a source is and that `verify` does not read as Lake does
(a library, its `name` or its `srcDir` written in another way than as a table
with `"…"` on a line; a `srcDir` or `packagesDir` of the package; a `path`
written in another way, `source` or `subDir` in a `[[require]]`; a
`package-overrides.json`), since another source could be copied than the one that
Lake builds; a required package that
is not there (`verify` fetches nothing); a `lakefile.lean`; a link, a special
file or a file that Lake or Lean makes in a library; a `srcDir` outside its
package; two packages of one name, or one with two; a module with two sources;
a library whose name is no module name, or which has a module name of a library
of the repository. A file outside
the libraries is not copied, so a proof that reads one with `include_str` does
not build; when something was not there, a further failure says what is copied.
After the build, each module that Lean loaded has exactly one compiled file in the folders where Lean looks, in the build folder of the package
that has its source; any other module is a finding of the audit. This holds for
every target. The lakefiles that `verify` writes, here and for `--project`, say
`enableArtifactCache = false`, and every `lake` of `ts-lean` runs with
`LAKE_ARTIFACT_CACHE=false`, which holds for a package that says nothing: Lake
believes what lies in its artifact cache. The repository's own `lakefile.toml`
says it too, so its compiled files are in nobody's cache: a cache holds hard
links, and a new link changes the time by which `verify` sees a changed file. Any
other program that links one of these files, moves it or changes its rights while
`verify` runs (a backup, or the removal of a cache that an older version of
`ts-lean` let Lake fill) still makes the audit red, with the same bytes: start
`verify` again without it.

**The wall (T-P6-472).** The packages of a user are built behind a wall, and so is a
library of `--proofs` with `--project`. It is made by `bwrap`, with namespaces of
its own for users, files, processes, network, messages and the name of the host.

- Each package is built alone, from copies in a folder of the run (T-P6-517): the
  settings that we write, and the root file and the folder of each library, of
  itself and of the packages that it requires, and those modules of the repository
  that it needs. It finds them, and the Lean toolchain, at places that are the same
  for every project, and it can read the programs of the system. Nothing else of
  the user is there. A link in a library is copied as the file that it leads to
  when that lies in the same library, and is left out otherwise, as is a link to a
  folder.
- It can write the `.lake/build` of the one package that is built, and a `/tmp` and a
  `/dev` of its own. The regular files of that folder are put into the package
  afterwards. The packages are built one after the other, each after those
  that it requires, so the code of one cannot change a compiled file of another, of the
  generated library or of the repository.
- It has no variable of the run, a home folder of its own, no network, no `/run`
  with the services of the system and of the user, and no key of the kernel's
  keyrings. Nothing that the one who starts `verify` has open is open there: it finds an empty
  input and the two outputs that `verify` reads, and where anything else is open it is not started.
- When the call ends, all its processes end, also when the run is interrupted or killed or the bound
  of `--lake-timeout` expires (T-P6-816). The wall is made in an outer namespace, whose first
  process waits for the end of a pipe that only the call holds; the system closes it however the call dies.
- The compiled files are opened behind the same wall, by a program that nobody believes, and the kernel audit
  and the introspection (§3) never open them: they get the declarations as plain data (§3, T-P6-474).

What is of the repository is built before and outside, by its own code. `verify`
tries the wall before it builds anything: a probe behind it writes into each
folder that is only read, and names its namespaces and all that is mounted there.
Nothing may be mounted but what the wall was asked for, and what lies under it, the
root itself, `/tmp`, `/proc` and `/dev`, must be new and not a file system that is
mounted outside too. The probe also makes each call to the kernel's keyrings
(`add_key`, `request_key`, `keyctl`), by every table of numbers that a 64-bit
program can use: on x86-64 its own, that of x32 and that of the 32-bit x86. Each has to
be answered with "not permitted" (T-P6-575). Whose filter refuses it does not
matter, so a container that forbids these calls is as good as our own filter; a
kernel without the table of the 32-bit x86 stops the program, and that holds too when
the program said just before that it is at its call. On
AArch64 there is one table. These programs were run on both machines
(AArch64: run 53159914708 on GitHub, 2027-01-01); on any other there is no wall.
A 32-bit program is not tried; our filter refuses its calls. When one answer is not the right one
there is no wall, and the build step fails with the reason; no code of the
library runs. This is the case on every system but Linux (T-P6-550).

With `--trust-proof-build` the library is then built all the same, with the rights
of the user. A theorem that passes is CONDITIONAL (§3) and rests on
`a:proof-build`, which lists the packages; the verdict line says so too. `--gate`
refuses the flag, the combined report of such a run does not pass, and
every check of this repository asks for PROVEN. Nothing that such a run leaves is
believed by another one: a mark lies in `.lake/ts-lean-trusted` of the repository
while it goes on (where it cannot be written, nothing is built), no other run begins to use the compiled files there until then,
and at its end all of them are removed. After a killed run the next command does
that first. Where nobody can tell whether the process of a mark has ended, because it
is of another container or of the time before a restart, the command is refused and
names what to remove. A run that had begun before it looks again when it has read them, and
claims nothing if such a run came between; two such runs do not go on together. Where the wall holds, the flag has no effect.

What stays open: without a wall the code of a library has all the rights of the user. The
mark keeps later runs from its compiled files; it could also change ts-lean, Lean or the
sources, and nothing here would show it. A process that it started, and that outlives
the run, can still write afterwards. Behind the wall, the libraries of one package can change each other; an error in the
kernel of the system or in `bwrap`; and what a library was allowed to do before the
run, by an editor or by hand.

**A build stays for the next run (T-P6-517).** What was built of a package behind the
wall is kept in `.cache/ts-lean/builds` of the home folder that the system names for
the user; no variable and no setting moves it, and
`TSL_BUILD_STORE=off` does without it. With `--project` the generated library
is then built behind the wall and kept too. A kept build is used only for the same
input, and the audit and the replay read its files in every run as they read new ones.

- The key is the SHA-256 of all that the build sees of the project: the version and
  commit of Lean with its target, the rules of the wall, the command, each file of the
  package, and each file of the packages that it requires, compiled ones included. Each
  file is there with its package, whether it is a source or a compiled one, its path, its
  length and its hash, and each of these after its own length: no two inputs give one text.
  Lake believes the `.hash` file beside a compiled one, which the code of a package
  can write; the key does not.
- Only `verify` writes there, after a build that began with an empty folder,
  succeeded, and left nothing but regular files of the modules of the package; in one
  step, so that no run finds half of an entry.
- An entry is copied, and the copy is held against the list of its files with their
  hashes. Then Lake holds it against the sources, behind the wall, and can write
  nothing. An entry that does not fit is removed, and the package is built.
- Nothing is kept or used without a wall; with a Lean that is no release as `elan`
  installs it; or where the folder is a link, of another user, or can be written by
  others. A run with `--trust-proof-build` and no wall leaves its mark there as in the
  repository, before the library is built and whatever `TSL_BUILD_STORE` says: no other run
  uses the store until it has ended, and it is empty then. Where there was none, one that
  the library made is emptied too.
- The entries take 1 GiB at most; the one used longest ago goes first.

A build also sees the machine, the time and chance, which no key covers: code that
asks the system for something, for the time or for a random number gets the answer
of the first run. A program of the user outside every wall can change an entry with its
list, as it can change the library or `ts-lean` itself.

### 1.3 `ts-lean verify --project`

A project other than the corpus has no committed goldens, Lean tree or
proofs; `verify` generates them in a Lake workspace (`--workspace`, default
`workspace/` next to `--report`) and runs the same five steps there. The
workspace is new or one `verify` generated (its `lakefile.toml` starts with
the generated header): a `lakefile.lean` there (which Lake would run instead),
another `lakefile.toml`, or a `lean-toolchain` other than the repository's in
a directory without the generated lakefile, is a usage error (exit 2); the
`tsir/` and `<Root>/` ownership rules of §1.1 apply.

**Each run makes the workspace anew (T-P6-513).** A project can bring that
folder with it. Lake takes a compiled file for that of the source when the
trace beside it says so, and the replay through the kernel finds a wrong proof,
not a definition that differs from its source: a shipped `Index.olean` of
`n * 3` proved `double 2 = 6` of `n * 2`. So `verify` removes `.lake/` and
`lake-manifest.json` once in each run, when the project was extracted: every
compiled file there, the manifest and what it names are of this run. TsLean, in
`--root`, is not built again. An entry of the workspace that neither `verify` nor Lake puts there, a link in the
place of a generated file or folder or in `.lake/`, `.lake/` or a manifest
without the generated lakefile, and a `--proof-dir` inside the workspace are
usage errors that name what is there; nothing is removed then. What stays from one run
to the next lies outside of every project (§1.2).

The root namespace and
the proof library name are compared with the repository's libraries and with
each other without case:

1. **extract** — the project type-checks (`TSL-E001`/`TSL-E002` refuse it:
   the step fails with each diagnostic at its TypeScript location, every
   other step is `skipped`, exit 2) and extracts; its TSIR and manifest are
   written to `<workspace>/tsir` (what `ts-lean extract --out` writes;
   `TSL-E510` when two modules share a TSIR document).
2. **translate** — that TSIR, read back through the strict decoder, is
   translated under the root namespace `--namespace` (default
   `TsLeanProject`; never a library of `--root`, which the workspace
   requires) to `<workspace>/<Root>.lean` and `<Root>/**`, with the
   ownership rule of §1.1 (`TSL-E510` fails the step).
3. **build** — the generated `lakefile.toml` requires `--root` (this
   repository, for `TsLean`) by path and declares `<Root>`; `lake build
   <Root>` succeeds. A proof library (`--proofs <LeanLib> --proof-dir <dir>`:
   the library's source directory, holding `<LeanLib>.lean`) has a workspace of
   its own in it, `tsl-proofs`, that requires both, and is built there behind the
   wall of §1.2. The workspace's `lean-toolchain` is the
   repository's. A generated module brings `TsLean` and `Std` in, not Lean's
   compiler: a proof that needs a part of it (a macro that converts one kind
   of syntax into another, a lemma about a type of the compiler) says `import
   Lean`, and the message of a failure in a proof file that names a part of
   the compiler, without that import, ends with this advice. Elaborators and
   simprocs stay refused by the audit, with the import and without it.
4. **audit** — the Lean audit (`auditLibrary`,
   `packages/cli/src/lean/audit.ts`; `scripts/check-lean-axioms.mjs` runs the
   same audit and prints its findings) on `<Root>` and the proof library, in
   the workspace (the repository is audited through the `[[require]]`).
   `TsLean` does not import Lean's compiler, so Lean accepts a declaration
   under a name that only the compiler has (`reduceIte`), and refuses to load
   it together with the compiler, which the **theorems** step does. The audit
   names each such constant, with its file and line (`toolchain-name`). A
   second copy of the same theorem is accepted, as between two modules: Lean
   makes an equation lemma in each module that needs it.
   A name that a printed statement would not show as it is, is refused too
   (`unreadable-name`, T-P6-469). A macro can give a constant any text as its
   name: `False      »`, equal to `True`, was the statement of a PROVEN theorem.
   Lean prints a part of a name that is no identifier in `«»`, and cannot do so
   when the part has a `»`. So Lean's parser has to read back each part of a name
   from the text that Lean prints for it. This is asked of every constant of the
   library and of what it imports outside the toolchain, of its universes, and
   of each name bound in its type or its definition. A number stands only in a
   name that Lean makes. A name with a control character reads back and is
   refused all the same: with a line break it writes a line of its own into the
   printed report. So is one with a mark that changes the direction of the text.
   A name that a reader would take for another one is refused as well
   (`lookalike-name`, T-P6-473): `Νat` with a Greek capital Nu is a plain
   identifier for Lean, and as `def Νat : Type := Empty` it made
   `∀ (x : Νat), …` true for every claim. Two names look alike when they are
   equal after each character is replaced by what it looks like, by Unicode's
   table of confusable characters (UTS #39, version 18.0.0), and characters that
   are not seen are dropped. The other name is a constant or a namespace of the
   library, of what it imports or of Lean, or a word of Lean's that is no
   constant (`Prop`, `Type`, `fun`), and for a bound name one of Lean's, a
   constant used in the same declaration or another name bound there. The
   generated library and the proof library are also compared with each other,
   also where no module imports both names: the step for the theorems reads both
   in one environment, so no theorem is reported without this comparison. The
   finding has both names and the code of each unusual character. The same is
   asked about the declarations of the program that are not in Lean, because the
   front end or the translator refused them or Lean gave up on them
   (`lookalike-refused`, T-P6-567): a name of the libraries, a theorem's
   included, that looks like one of them is refused, and the finding says which
   of the two was refused, so what is proven is not about it. So is a constant that
   the proofs define under the very name of a refused one. Two refused names are not
   compared, since nothing is claimed about either. A pair that both libraries
   hold is said once. Names that look like no
   other are accepted in every script. Told apart, and so never a finding between
   each other: the characters of a keyboard (`hl`, `h1`), `ℂℍℕℙℚℝℤ`, and a small
   Greek letter but omicron that is the one letter of its part (`α₁`, `a₁`), not
   one in a word (`Vαlid`, `Valid`). Not covered: names that differ in the
   order of accents on one letter, right-to-left letters beside others without a
   mark of direction, and how a Hangul syllable is composed.
5. **theorems** — as on the corpus (§3). Without a proof library there is
   no theorem and nothing is claimed; the step still requires every
   translated declaration in the built environment.

The report's `project` is `{ tsconfig: <the tsconfig relative to its
directory>, sourceRoot: ".", scope: "." }`: TypeScript locations are
relative to the project's directory, Lean locations to the workspace, and
`proofLibrary` is `null` without a proof library. The verdict and exit codes
are those of §1.2.

## 2. The report

Canonical JSON (sorted keys, two-space indent, trailing newline), no
timestamp, no absolute path: two runs on the same inputs are byte-identical.
The shape, with illustrative values (keys shown sorted by meaning, not as
serialized):

```json
{
  "format": "tsl-report/1",
  "verdict": "pass",
  "project": { "tsconfig": "fixtures/tsconfig.json", "sourceRoot": "fixtures", "scope": "fixtures/apps",
               "tsirSchemaVersion": "tsir/0.4", "tsirProducedVersion": "tsir/0.4",
               "leanToolchain": "leanprover/lean4:4.34.0", "auditProgram": "compiled", "proofLibrary": "TsLeanProofs",
               "modules": [ { "path": "apps/simplify-policy.ts", "tsirHash": "<64 hex digits>" } ],
               "claimLevels": { "PROVEN": "…", "CONDITIONAL": "…", "UNPROVEN": "…", "BOUNDED": "…", "TESTED": "…", "REFUTED": "…", "ASSUMED": "…",
                                "unconfirmed": "…", "unknown": "…", "untested": "…", "stale": "…" } },
  "steps": [ { "step": "extract", "status": "pass", "detail": "…", "failures": [] } ],
  "summary": { "declarations": 323, "extracted": 248, "extractionRefused": 75, "translated": 248,
               "translationRefused": 0, "built": 248, "declarationsWithProvenTheorems": 155,
               "L0": 75, "L1": 0, "L2": 30, "L3": 90, "L4": 30, "L5": 23,
               "theorems": 595, "proven": 595, "unproven": 0, "provenNotCompared": 188, "provenUnderKeyedReads": 0,
               "theoremsAboutNoDeclaration": 125, "theoremsWithExternalHypotheses": 49 },
  "assumptions": [ { "id": "a:realm.6.simplify.1", "kind": "realm-reliance", "level": "ASSUMED", "statement": "…",
                     "scope": "declaration", "modules": ["apps/simplify-policy.ts"],
                     "decls": ["v:apps/simplify-policy.ts#simplify"], "source": { "file": "…", "line": 1, "column": 1 } } ],
  "declarations": [ { "id": "v:apps/simplify-policy.ts#simplify", "module": "apps/simplify-policy.ts",
                      "kind": "function", "span": { "file": "…", "start": 0, "end": 0, "line": 1, "column": 1 },
                      "extraction": { "status": "extracted", "codes": [] },
                      "translation": { "status": "translated", "codes": [], "lean": "TsLeanCorpus.Apps.SimplifyPolicy.simplify" },
                      "build": "built", "modelFault": "possible",
                      "stops": [ { "operation": "/", "through": null, "line": 4, "reasons": ["nonIntegral", "unsafeNumber"] } ],
                      "opaques": [], "deps": ["…"],
                      "assumptions": ["a:realm.1", "a:realm.6.simplify.1"],
                      "theorems": [ { "name": "TsLeanProofs.SimplifyPolicy.…", "status": "PROVEN" } ],
                      "level": { "reached": "L3", "next": "the model may stop in 1 place, the first / (line 4): nonIntegral, unsafeNumber", "opaque": [] } } ],
  "theorems": [ { "name": "…", "file": "proof/TsLeanProofs/SimplifyPolicy.lean", "line": 1, "status": "PROVEN", "kernelChecked": true,
                  "axioms": ["Classical.choice", "Quot.sound", "propext"], "about": ["v:…"], "externals": [],
                  "hypotheses": [ { "binder": "hE", "kind": "external", "constant": "…", "externals": ["…"],
                                    "type": "…", "register": "h:…" } ],
                  "assumptions": ["a:realm.1", "c:callers"], "callers": ["v:…#…"],
                  "hides": [ { "what": "the instance P.leAlways of LE Nat", "in": null } ], "full": "…", "equates": false,
                  "boundaries": ["model-fault", "stop-unseen"], "statement": "…" } ]
}
```

A failure is `{ message, lean, theorem, ts }`: the message, the Lean location
(`file`, `line`, `column`, relative to the Lake workspace) or `null`, the
enclosing Lean declaration or `null`, and the TypeScript declarations it is
about, each `{ decl, file, line, column }` with `file` relative to the
repository (the project's directory under `--project`, §1.3). A refused
project's diagnostics are failures of the extract step whose message is the
located diagnostic (`<file>:<line>:<col>: <code> <message>`).
`project.proofLibrary` is the proof library's name, or `null` when a project
is verified without one.
`project.modules` lists every verified module as
`{ path, tsirHash }`, sorted by path, where `tsirHash` is `moduleHash(module)`
(`@ts-lean/tsir`: the sha256, in lowercase hex, of the module's canonical
JSON): it says which TSIR the report is about, so evidence about another TSIR
is stale (`claims.freshness`) and never combined with this report.
`project.claimLevels` is `CLAIM_LEVEL_DEFINITIONS` (`packages/cli/src/claims.ts`),
the definition of every level and of every non-claim, printed whole.

### 2.1 Declarations

Every TSIR function, constant and type of the goldens, and every front-end
refusal of the manifest, is one row — a refused declaration is reported,
never absent. Per row:

- `extraction`: `extracted`, or `refused` with the `TSL-E` codes;
- `translation`: `translated` (with the Lean name), `refused` by the
  translator (codes), `not-reached` (refused before TSIR), or `missing`;
- `build`: `built` (its module was built and the declaration is in the
  environment), `missing` (its module was built without it), `not-built` (Lean
  rejects its module or one the module imports, §1.2), `not-reached` (not
  translated), or `not-determined` (the build did not run, gave no answer for
  the module, or the environment could not be read);
- `modelFault`: `possible` when `stops` has a place, `none` when the definition
  was judged and has none, `not-determined` when it was not judged (§2.2);
- `stops`: the places where the model may stop, and why (§2.2);
- `node`: whether a comparison with Node reached it, and why not (§2.3);
- `opaques`: the opaque constants that the definition or its type reaches;
- `deps`: the corpus declarations the definition reaches;
- `assumptions`: register ids in force for the declaration (§4);
- `theorems`: the theorems about it (§3), each with its status;
- `level`: how far it got, and what stops the next level (§2.4).

### 2.2 Where the model may stop (T-P6-429)

The model stops with a fault, `TsLean.JsFault.model`, where it does not know the
answer of JavaScript. A theorem says nothing of such an input, and a reader who
sees no mark takes the function to be answered everywhere. So each row says it.

**Cannot stop.** `ModelError` is an enumeration, so a definition gives a reason
only when the constructor of that reason is in the value of a definition it
reaches. The closure follows the VALUES of the definitions of the generated
library and of `TsLean`. It does not follow types: a type names the constructors
and builds none. A definition belongs to a library by the MODULE that
declares it, never by its name: a `private` one is named `_private.…`. The
function cannot stop when the closure has no reason, no opaque constant that can
hide one, and nobody gives it a function that may stop. Nothing is guessed: this
is read from the environment after the build.

**What it is given.** A function of the program has a result `JsResult …` in
Lean, and may stop. Whoever uses a declaration can supply one in two ways, and
the whole type is read for them: a parameter that holds one, at any depth, and
the result, when it takes one later: the parameter of a function that is
returned, in a record or a list, behind a definition, and the services of an
`Effect` (`EffM R E A` is a function of `R`). Definitions are unfolded with their
arguments, and the fields of the types are read. A function with another result
is total in Lean and is none of these (the time zone of the host).

**Not judged.** A declaration that was not built, and one with a type that
cannot be followed to its end (a type without a definition), has `modelFault`
`not-determined` and `stops` `null`. An empty list says that the function cannot
stop, and nothing else has one.

**May stop.** Otherwise `stops` lists the places, in the order of the lines; an
operation that a line has twice is there once. Each has

- `operation`: the operator, the built-in or the read as TypeScript has it, or
  the name of the function called or given (`db.findUser`). A function that is
  given and never called there is listed at the line of the declaration, by the
  name of the parameter, as `parameter 2` when the source has no name for it (a
  pattern), or as `its result`;
- `through`: the id of the function of the program that is called there, or
  `null`; that row has the places inside it;
- `line`: the line in the TypeScript source; `null` when the operation belongs to
  no expression of the source (the end of a body that TypeScript says is never
  reached);
- `reasons`, sorted: `nonIntegral` (a fraction, with which the model does not
  compute), `unsafeNumber` (a whole number beyond
  2^53 − 1), `unsupported` (a case that the
  model does not cover: a value that is not of the type TypeScript says, an
  inconsistent comparator, a regular expression or a JSON text beyond the bound on
  steps, a text longer than the engine allows, the end of a body that is never
  reached), `outside` (a
  built-in without a model: Lean has a name for it and no definition), `given` (a function or a
  service that it is given is called there, or handed on, and stops where that one stops).

The translator records which operations the Lean text of each expression adds
(`DeclarationOutcome.operations`), and Lean says which of them can give a reason.
An operation that Lean finds in the definition and no expression recorded is
listed with `line: null`, and so is a reason that no place has: the reasons of
the places are exactly those of the function.

**"May", never "does".** A place is one that the definition allows, not one that
an input was found for: `xs.length + 1` is listed with a sum beyond 2^53. A
function that may stop can still answer every input; one that cannot stop
answers every input or does not end.

**Numbers.** The `numberInput` entry of the register (`a:trust-<n>`) has the note
of the TSIR, that a caller may give any JavaScript number, and after it what the
model holds of them: each has a value of its own, -0 and each fraction too, so
two numbers that are proven equal are one number in Node. The entry assumes
nothing. The model computes with no fraction and with no whole number beyond
2^53 − 1.

**The printed line.** The row of a declaration in the text summary has
`may stop: line 4 / (a fraction, a number beyond 2^53)`, with
the places separated by `; `. It is there with or without a theorem. A built row
with no such part cannot be stopped. A translated one that was not judged has
`may stop: not determined`.

### 2.3 What was compared with Node (T-P6-469)

The Lean model of a function says how it answers, and that it cannot be stopped.
That the TypeScript answers so is known from a comparison alone. The row of each
translated function and constant has `node: { compared, by, reason }`; any other
row has `null`:

- `itself`: the DRT ran it on cases and Node agreed (`by` and `reason` are `null`);
- `refuted` (T-P6-607): Node answered otherwise than the model. `reason` has the kind, the arguments and the
  command that shows it again. A theorem that rests on it has the boundary `fidelity-refuted` (§3);
- `through`: only `by`, which reaches it over `deps`, was run. `reason` says why it
  was not run itself. The cases were made for `by`, and need not reach each part
  of it;
- `never`: neither, or it ran and nothing can be said. A theorem about it has the boundary `not-compared` (§3).

**What a report of the DRT says of a function** is judged by one rule, for `verify` and for §7
alike (`readDrt`, `judgeFidelity`). A confirmed divergence of the report's list refutes it: a `fault` stands only
there, and refutes also a function that the report does not count; a count without a record refutes too. A divergence for which the project has no
translated function refutes something that `verify` cannot name: `unplacedDivergences`, a key that the report has only then, lists it, and the verdict is `fail`. One of a module whose TSIR has changed since says nothing.
Nothing is said of a function, whatever else agreed, that

- has a divergence that the re-run did not confirm (`flaky`), or a harness failure: also a function that was *not judged*
  (EL-COMP-009 §8.3);
- is of a module that still held a timer or a request when the runner stopped waiting: what it did later nobody saw;
- ran while the oracle's answers could not be told apart (a harness record of no function);
- had every case outside the model, or is of another text of the module.

The other warnings of the DRT report say how much was compared and take nothing away: cases outside the model, a clock read, a
value not compared beyond its bound, cases cut short. `through` counts from a function that agreed only: a refuted one, or one
of which nothing is said, says nothing of what it calls.

`reason` is that of the DRT report for a declaration it does not run (`not
exported`, no codec for a type of it), or: the project has no DRT report; the
report cannot be read; it is of another text of the module; no case of the
function counts; it is a constant, which only a function that reads it can test.
The printed row has `compared with Node only through <function>` or `never
compared with Node: <reason>`, or `REFUTED BY NODE: <reason>`; a row with none of them was compared itself.

### 2.4 The level of a declaration (T-P6-318)

`level` is `{ reached, next, opaque }`. A declaration has a level only with every level below it, so a theorem
about a function that Node never ran does not lift it: the row shows the theorem beside its level.

| Level | What it says | Read from |
|---|---|---|
| `L0` seen | it has no Lean definition that Lean accepted | `extraction`, `translation`, `build` |
| `L1` partial | Lean accepted its definition, which reaches a built-in that has no model | `build` |
| `L2` modelled | it reaches no built-in without a model | `opaques`, `stops` |
| `L3` tested | Node ran it and gave the answers of the model, and Node refutes nothing that it reaches | `node`, `deps` |
| `L4` safe | the model cannot stop in it | `modelFault` is `none` |
| `L5` proved | a theorem about it is PROVEN | `theorems` |

`next` says in words what stops the next level, and is `null` at `L5`. `opaque` lists each use of a built-in without a
model that the declaration reaches: `operation` (as TypeScript has it), `decl` (the declaration that uses it) and `line`. Where
no place was found, `operation` is the Lean constant and `line` is `null`. A declaration that reaches such a built-in has at least
one entry; one without a place can be missing beside one that has a place.

- **The flow of an answer is not followed.** A function that calls such a built-in and throws the answer away stays at `L1`
  too. It is no lower than it should be anywhere in the generality libraries: each of their 11 functions that reach one returns
  what depends on it.
- **`L2` is not "answers everywhere".** A place where the model stops on an input (`stops`: a fraction, a case that the model
  does not cover) takes nothing from `L2` and `L3`: an input outside the model is counted in the comparison with Node. It stops `L4`.
- **What `TsLean` declares itself is no built-in without a model.** `TsLean.JsVoid.of` is opaque on purpose: it hides the value of a call
  that is dropped, which nobody can read by its type. It is in `opaques` and takes nothing from the level.
- **`L4` is no theorem.** It is the judgement of §2.2, read from the definitions after the build. A theorem that excludes the
  stops for some inputs does not give `L4`. It speaks of the model's own stops. It does not say that the
  function ends, nor that the program throws no error.
- **A type** is at `L0` or `L2`: it is never run. One that reaches an opaque constant is at `L1`.
- A project has no DRT report (§2.3), so `verify` gives no level above `L2` there.
- **The score counts these levels** (T-P6-320, §4 *The score*): a function, a constant or a member that its class writes counts from `L3` on.

`summary` counts the functions and constants at each level, `L0` to `L5`, types apart. The validator judges each level again from the
rows, and refuses a report in which one differs. The printed text has the level in the row of each declaration, one line with the counts, and one for each
built-in without a model with what reaches it (at most 20, and then how many more).

## 3. Theorems and claim levels

Theorems are read by a metaprogram from the built environment: every theorem declared in a module of the proof library (by
module, not by namespace) with a declaration range and a non-internal name
(auto-generated ones such as `brecOn` and equation lemmas have no range and
are not claims; private theorems are not listed).

**What a proof library can change (T-P6-465).** A library is not trusted, and
neither is its author. Two programs of `verify` say what is in it: the kernel
audit and the introspection of the theorems. No code of the library takes part
in them:

- They import the modules of the Lean toolchain only, and the compiled form of
  their own text (T-P6-614, below). They run with the
  toolchain's own `lean`, by its full path, in a folder that is not the
  project's, without `LEAN_PATH`, `LEAN_SRC_PATH` and `LEAN_SYSROOT`. The path
  is asked of the `lean` in the folder of `lake`, for the release that
  `lean-toolchain` pins. A `lean-toolchain` that names anything but a release
  of `leanprover/lean4` is refused, and so is a proof library in another Lake
  workspace that pins another one.
- They open no compiled file of the library, but files that were made from its declarations (T-P6-474, below).
- They load the library as data (`importModules` with `loadExts := false`): no
  initializer runs, and no macro, elaborator, unexpander, notation or option of
  it is active. A statement is printed with Lean's own notation, and every
  name in full: `P.Same 1 1`, where the library writes `1 ≡ 1`. Options for the
  printer that a statement carries in its own metadata are left out.
- A `match` is printed as one only when Lean itself makes the same function from
  its patterns, which the kernel compares. Any other function that the library
  registers as a matcher is printed as the call it is: its arms could be taken in
  another order than they are shown.
- Of what a compiled module says of its own constants, these programs read four
  things only: where a declaration is, which constant is a matcher (checked as
  above), which one is a `casesOn` that Lean made with fewer cases (asked of the
  generated library alone), and which type is a structure. The fields of a structure and their
  order are taken from its constructor, and it is a structure only when each
  field has the function that gives it back; otherwise it is printed with calls.
  Whatever else a module says, for example that a type is not to be unfolded,
  does not change what is printed or which premises are found.
- A field is shown with the value it has, also when that is its default, and a
  parent is not left out: `b.toA.x`, where Lean prints `b.x`, and
  `{ toA := { x := 1 }, y := 2 }`. A function of the library could have the
  shorter name.
- The axioms of a constant outside the toolchain are found by following it. The
  list of axioms that a compiled module carries is not read.
- Their report is a file of its own, which opens and closes with a value that
  only this run knows. A line that Lean prints is never part of it. A report
  that is not whole, or has a line that is not known, is a failure.

**How the declarations come to these programs (T-P6-474).** A compiled file of Lean is an
image of its memory, and a program that opens one follows the pointers in it. The code of a library
makes its compiled files. So what the report says of a library comes from no program that has opened
one of them. The program `tsl-carry` (`lean/TsLeanCarry.lean`, where the form of the data is
described) stands between, started twice by `packages/cli/src/lean/carry.ts`:

1. `verify` holds the bytes of each file against the trace of its build. This protects from damage and
   from stray changes. It does not protect from the code of the library, which writes the file and its trace.
2. `tsl-carry give` opens the files, behind the wall, where it finds them and the toolchain and no source. It
   can write into one pipe, and writes the declarations there as plain data: names, levels, terms and
   declarations, each of which names only what stands before it.
3. When no process of it is left, `verify` makes a folder, which nobody could name before. `tsl-carry take` reads the data and writes compiled
   files of its own into it. It opens no file of the library. An unknown kind, a number that is too
   large or is not in its shortest form, something missing and something behind the end each end it with a reason, and so do a declaration that
   comes twice and a module that is missing or that nobody asked for.
4. The kernel audit and the introspection open these files and ours. The folders of the library are
   not among those where they look. The kernel checks every declaration in them.

A program that crashes, does not end within 15 minutes, or writes something else, and a library that
has a module named like one of ours or of Lean's, give a failed audit and no claim: it is never
taken as "nothing found". A declaration with a name of Lean, of `TsLean` or of the generated library is
refused. The one exception is a lemma that Lean makes again in each module that needs it, such as
`TsLean.JsMap.set.eq_1`: it has to be a theorem with the very same statement, and the kernel checks its own proof.

The proofs of this repository go the same way, without the wall, for their code is ours. With
`--trust-proof-build` and no wall the library goes that way too; its theorems are CONDITIONAL all the same.

*What the data does not have.* Syntax within metadata is only marked. Of what a module says beside its
declarations four things come over: which constant is a matcher, which type a structure,
where a declaration stands in its source, and how many entries it has for an extension that the
audit forbids. The rest is for tactics, the compiler and the printer: the build step says how many extensions
were left out. None of it was used before either, so a statement is printed as it was: a library with
`infix:50 " === " => P.Same` has the statement `∀ (n : Nat), P.Same n n` in the report, before and after.
A term with a hole and quotients of a library's own have no form, and the library is refused.

*What may be wrong in it.* Four things are the word of a program that opened the files: the line of a declaration, its module, what a
module imports, and the number of entries of an extension. No theorem holds because of them: a
declaration that is not proved is found under whatever module it is said to be in. An attribute such as
`@[implemented_by]` is found in the source as well; where a macro hides the word, and the count is wrong too, nobody says that the library has
it. That changes no statement and no proof, since no code of the library runs. A declaration that is
left out is missing in the report. A module that is left out fails the audit. An import decides which file the audit opens next, so it is
held against what was known before the code of the library ran: it is a module of the library, one of Lean's, or one of ours that
the sources of the library lead to. Any other is a failed audit that names it.

*Limits.* A term may be 20,000 deep; the deepest of all that Lean itself ships has 266, in 1,218
modules, and the deepest of our proofs 162. A name has at most 1,000 parts and a level a depth of at most 1,000, a number in a
term at most 2^20 bits, and a list of arguments, fields or entries fewer than 2^20 − 1. Together the data has at most 1 GiB: all of Lean's own library has 33 MB.

*What it costs.* For our 47 modules of proofs the two programs take about 1.5 s of processor time, for
Lean's `Std` (489 modules) about 20 s.

*What is still trusted.* The kernel of Lean and its toolchain; `tsl-carry take`, and the programs
below; the wall; and `TsLean` and the generated library, which are opened directly: the files of `TsLean` are held
against committed hashes (next paragraph), those of the generated library against their traces. That of a project is built by the same
run, before any code of others. `tsl-carry` is built by Lake like `tsl-oracle`, and held against its trace before it is asked. Code that ran with the rights of the user before
`verify` began (in an editor, in a build by hand, as a package of `npm`) could have changed each of these, and
nothing in `verify` can find that out.

*The compiled files of `TsLean`.* `packages/cli/src/lean/repository-built.ts` has, for `TsLean` and each module that it imports, the SHA-256 of its
source and of the compiled file that Lean makes of it, the same in every folder. `verify` compares them before the audit opens a file. Where
a compiled file has other bytes, `verify` builds `TsLean` from its sources in a folder of its own, which takes
about 45 s of processor time, and the file has to be the one of that build; if it is not, the build step fails and nothing is
audited. So a file that was replaced together with its trace is found, and a machine on which Lean makes other bytes is
slower and gets the same answer; `project.ownLibrary` is then `built again`. When the sources or the version of Lean are not the committed ones, because
somebody is changing `TsLean`, no hash tells anything, and whoever changes the library is its author: the files are held against their
traces only, `project.ownLibrary` is `changed`, and the screen says so after the verdict. The key is missing when the hashes were enough. This comparison comes before
the code of a proof library runs. The examples and the tests in `lean/TsLean`, and the corpus,
have no hash. A proof library that imports one of these fails the build step, which names the module, before any code of it runs.
A module that somebody has just added to `TsLean` has no hash either, until the next command has run.
`node scripts/gen-judge.mjs` writes the hashes; who changes `TsLean` runs it, and the
full check and the gate of a landing are red without it (`packages/cli/test/lean-own-library.test.ts`).

**The programs themselves (T-P6-614).** What they have in common is one text
(`packages/cli/src/lean/judge-library.ts`), about 2,000 lines, which Lean takes
about eight seconds to read. The repository has it as the module
`lean/TsLeanJudge.lean`, which nothing imports, and `verify` loads the compiled
file in place of the text. Nobody checks the program that audits, so that file
is believed for its SHA-256 alone, and never for its trace, which lies beside it:

- The hash of the compiled file is committed (`judge-built.ts`), with that of
  the text and the version of Lean that it was made of. `scripts/gen-judge.mjs`
  writes them, and a test compiles the text in an empty folder and compares.
- The bytes are read once, before the code of a proof library runs, and their
  hash is compared. Each run of Lean loads its own copy of these bytes, by its
  path: Lean does not search for the module.
- With another hash, text or version of Lean, the text is read. The same holds
  without a wall (`--trust-proof-build`), where no compiled file of the
  repository is believed. On a machine where Lean makes other bytes of the same
  text, `verify` is slower and says the same.
- `project.auditProgram` says which of the two it was: `compiled` or `text`. The
  key is missing when Lean read no library.

What a report says does not depend on it. A library may have a module, or
constants, with the names of ours: they are data like any other.

The build of a library runs its code, and the generated library already lies
there. So the generated library is built first and alone, and its compiled
files and those of all it imports, the sources of every library of the packages
but the proof library's own, and the settings of the workspaces are marked
before the proof library is built (SHA-256, inode, size, time of the last
change). They are compared when the audit has read everything; a difference
fails the audit step, and so does a module of the generated library whose
compiled file was not found to be marked. The compiled file of a module of
`TsLean` that only the proof library imports is not compared: that build may
have made it.
When the code of the proofs was behind the wall, another program changed the
compiled file, and `verify` has no result: exit 5, without a report (T-P6-757).

Lake never looks at the bytes of a compiled file again: with one of them
changed, or with the file that another source gave, `lake build` says that all is
well, and Lean proves theorems about what lies there. So the audit step holds the
compiled file of each module that Lean loaded, outside the Lean toolchain, against the trace of
its build (T-P6-615). Lake writes there the hash of what it made (MurmurHash64A, 64 bits);
`verify` takes that hash of the bytes. A file with another hash, or whose trace does not name one for the `.olean`, fails
the step. The failure names the build folder to remove, the whole of it: what was built
from such a file fits its own trace. `verify` removes nothing itself. This finds damage and stray changes. It does not find a change by
somebody who writes the trace as well, or who makes another file with the same hash. For the modules of `TsLean` that have a committed SHA-256
(above) such a change is found.
Nor does it find what was built from a wrong file and stayed, once only that one file is
right again: Lake builds nothing anew then, and every file fits its trace. `scripts/check-lean-axioms.mjs`
makes the same comparison. `drt` and `analyze` make it for the program `tsl-oracle`, its object files, the C of
these and the compiled files of their modules, before they ask it, also with `--no-build` (T-P6-636): with a difference `drt` ends with 2, and `analyze`
has no result (exit 5). It takes about one second of processor time for the corpus, and half a second for a project.

Another build can write in these folders while `verify` reads them (T-P6-757). A file that is gone when it is read, or that is not yet the one of
its trace, makes `verify` look at the whole folder again, for 3 seconds. When the folder does not come to rest,
`verify` has no result: it names the folder and a file, and exits 5 without a report. The compiled modules of the repository that a build behind the wall saw
and those of the generated library are compared once more at the end; when one is another file by then, or was away when that build began, there is no
result either, whatever the steps found. `drt` ends in the same way, exit 5, when the files of its oracle change while it reads them.

Exit 1 of `verify` always comes with a report: the verdict is `fail`, or `--gate` refuses a claim that Node refutes. An error that nobody expected is never
exit 1. One of the system (a file that cannot be read, a full disk) is no result, exit 5; any other is an error of `ts-lean`, exit 4, and so
is a report that contradicts itself, which is not written. A run that was asked for a check and gives no verdict leaves no report and no digest of an earlier run at the
paths it was given, also when Lean is missing (exit 2): a file that can be written and not removed is emptied. When that fails too, there is no result,
and the message says that the old file is still there. Only a usage error leaves them.

Building a library runs its code. The wall of §1.2 keeps that code from everything
else that `verify` reads and writes, and says what stays open. The audit also looks
for the usual ways to run code (`#eval`, `run_cmd`, `elab`, `initialize`, a
`lakefile.lean`); it reads them after they have run, and it does not find all of
them: a macro can make a command without the word for it in the source. The entry
`b:proof-library-build` of the register says in each report with a theorem (§4) how
the library was built and what is trusted for it, or, for the repository's own, that its code had the rights
of the user and could change what the report says.

What a statement *means* is for its reader to judge: a constant or an instance
of the proof library that it uses has the meaning the library gives it.

**What a statement does not show (T-P6-469).** Lean's notation leaves out
instances, implicit arguments and types. With an `LE Nat` of the library that
always holds, `f n ≤ 5` is a true theorem and says nothing; `(1 : Fin 1) = 0`,
which is true, is printed as `1 = 0`. So `hides` of a theorem lists what its
statement uses and its text does not show, and so for each definition of a
library that the statement leads to (`in`: that definition, or `null` for the
statement).

The rule starts from the whole term, and a part is hidden unless it is known to
be shown:

1. Lean's printer says for each piece of its text which part of the term it
   stands for. No name is searched in the text.
2. Every part of the term without a piece of its own is unknown: an instance, an
   implicit argument, an argument left out because it has a default value, the
   type of a bound variable, of a number, of `{ a := x }` or of `⟨x, y⟩`.
3. What the text shows fixes some of them, as when Lean reads a text: in
   `xs.length = n` the type of `xs` fixes the type of its elements. One that
   nothing fixes, or that would be fixed to something else than the term has, is
   listed. So is a constant whose name is not in its piece, for example behind
   the notation of another one.

An entry names the part: `the instance X of C`, `n := 0, an argument of @f`,
`the type T of x`, `the type T of the number 1`, `e, of the type T`, the name of
a constant, or `e, which the text leaves out` for what stands behind a `⋯`. An
instance has those that it is made of behind it. Where one hidden part decides
others, the first is named. Whenever
`hides` is not empty, `full` has the statement with every argument, every type
of a variable or a number and no notation; else it is `null`.

Taken as known without a piece of the text, and nothing else:

- an instance that Lean itself finds for its class, or that `TsLean` or the
  generated library declares; the module that declares it decides, not its name.
  The search runs in an environment in which no other library has declared an
  instance, so one of the proof library is listed, whatever its priority and
  attribute, unless Lean unfolds it to the very instance that it finds itself;
- the type `Nat` of a number whose type nothing else says, which is how Lean
  reads such a number;
- the parameter `ε` of a function of `TsLean` or of the generated library, the
  type of what the function throws;
- a proof, and the procedure that decides a proposition (`Decidable`), since
  neither changes what is said;
- the type of the half `d._f` into which Lean splits a definition `d` by
  recursion: `d`, which is read too, fixes it.

In what the report prints of a statement, a character that is not seen or that
changes the direction of the text stands as its code, `\u{202e}` (T-P6-473): a
string literal can hold any. Letters that look like others are not marked in a
string literal.

Universe levels are not looked at. A term that is too deep for Lean to follow
has an entry that says so, and the constants in it are followed all the same.
Instances of `TsLean` and of the generated library are part of the model, and all
that is said of the model holds of them.

The printed report has a line for each theorem that hides something, in gate mode
too: `the printed statement of T does not show: the instance P.leAlways of LE Nat.
What it means depends on that; in full it is: …`.

**What "equal" means in a statement (T-P6-716).** Node tells some values apart
that the model holds as one (`MERGED_VALUES`, §3): two objects with the same
fields, or the same keys in another order. `ab () = ba ()` can be PROVEN although
`JSON.stringify` tells the two results apart. `equates` of a theorem is `true`
where its statement has an equality (`=`, `≠`, `==`, `!=`, `HEq`) whose values can hold
such a one, also one that is handed on without its sides (`P (Eq xs)`). The type of the two sides decides, with what the definitions of the proof
library that the statement uses hold:

- numbers, strings, truth values, `bigint`, `null`, `undefined` and the choice between
  texts are told apart as Node does, also inside an optional value or a result;
- every other type counts: an object, a list, a map, a set, a function, an `unknown`, a
  type that is not known here;
- against `pure v` or `none` only the type of `v` counts: a result that equals it has no
  error. The error of a function that throws nothing counts for nothing.

`true` for a type that holds none is allowed, and `false` for one of these equalities whose
values can hold such a one is not. A relation of the proof library that is no definition (an
inductive one) is read by its constructors. Lean and other libraries have relations and functions that compare values inside:
`xs ∈ [ys]`, `[ys].contains xs`, `l.Nodup`, `xs.Perm ys`, `Function.Injective f`, `Subsingleton α`. They count too (T-P6-848): a
constant that is not of the proof library, whose answer is a proposition or a truth value, counts where one of its type
arguments can hold such values, and any constant that is given a way to compare them (`[BEq α]`, `[DecidableEq α]`, `[Ord α]`; not `[Hashable α]`, since equal hashes do not say that the values are equal). Of a membership only the
type of the element counts. Those known to compare nothing are listed (`comparesNothing`: `Exists`, `List.isEmpty`, `Option.isSome` and others). The printed report names these theorems in one line, in gate mode too, and
the list of the values stands once below it.

**Kernel replay.** The built environment is not evidence on its own: a
declaration added with `set_option debug.skipKernelTC true` (or a raw
`addDecl` in a `run_cmd`) is in it without the kernel ever checking it, and
depends on no axiom. So the listed theorems and every constant they depend on
outside the Lean toolchain (the proof library, `TsLean`, the corpus; the
toolchain's modules are those whose `.olean` lies under the running `lean`'s
`lib/lean`) are replayed through the kernel
(`Lean.Kernel.Environment.replay`) into an environment holding only the
toolchain's modules. Each theorem records `kernelChecked`; if the replay
rejects anything, no theorem is kernel-checked.

**One replay.** `ts-lean verify` audits its libraries and reads the theorems in
one Lean run (`packages/cli/src/lean/verdict.ts`): one environment is loaded,
the audit gives the kernel every declaration of it outside the toolchain, and
then the theorems are read, from the same constants, without giving them to the
kernel again. The sources and the lakefiles are scanned as for a separate audit.
An axiom that a library declares, and a declaration that depends on it or on
`sorryAx`, say that something is not proved and nothing against the others: the
run goes on, and each library that imports the module has the finding, as when
it is audited alone; so with the words `axiom`, `sorry` and `admit` in a source.
After any other finding of the audit (another word in a source, or an axiom of the
toolchain such as `Lean.trustCompiler`, with which compiled code would run when a
statement is read, included), a finding in a lakefile, a crash, a time limit or a
report that was cut, nothing of that run is used: the introspection, with a
replay of its own, and the audit of each library run one by one, and they say
which library is to blame, and for what. So a verdict of `pass` never rests on
less than before; a `verify` that fails in this second way costs one run more.

The level of a theorem is not decided by `ts-lean verify`: the report
assembler and the theorems step pass each theorem's recorded evidence (its
`kernelChecked` and its `axioms`) to `judgeTheorem` (`packages/cli/src/claims.ts`),
the one rule (ADR-EL-015, ARCHITECTURE §6), and `validateReport` re-judges the
recorded evidence of every theorem (§6).

- **PROVEN**: the kernel replay passed and the axioms that the theorem reaches
  (what `#print axioms` prints) are within {`propext`, `Classical.choice`, `Quot.sound`}.
  It holds under the hypotheses and assumptions listed with it. No step of the
  run says anything against it (below).
- **CONDITIONAL**: as PROVEN, in a run where the build code of the proof library
  was trusted (`--trust-proof-build`, §1.2). It rests on `a:proof-build`, is never
  counted as proven, and `summary.conditional` counts it (the key is there only when
  there is one).
- **UNPROVEN**: anything else (`sorryAx`, a local `axiom`, the auxiliary
  axiom of `native_decide` / `decide +native`, a failed replay, or a step that
  failed or did not run and does not say for whom). Never a
  claim; the theorems step fails with `UNPROVEN: depends on <axioms>` (the
  judgement's reason) for each theorem resting on a disallowed axiom, and
  with the replay's own failure when the replay rejects anything.
- **BOUNDED(N)**, **TESTED(K, seed)**, **REFUTED**, **ASSUMED**: defined in
  `project.claimLevels` and judged by `claims.ts` from SMT, differential-testing
  and register evidence; the per-property report that combines them is §7 (T-CLAIM-05).
  This report states PROVEN and UNPROVEN for theorems and ASSUMED for the
  register (§4); it never prints PROVEN for a property resting on bounded or
  tested evidence.

**A step that failed or did not run (T-P6-635).** What is read of a theorem is only as
good as the run: when the compiled file of a function was changed, the kernel
accepts a theorem about another one. So such a step takes PROVEN and CONDITIONAL from
every theorem of the run, unless each of its failures belongs to a name. These do,
and nothing else; a kind of failure that is not in this list belongs to none:

| Step | Failure | Who loses the level |
| --- | --- | --- |
| extract | an annotation that was not read (`TSL-E260`, `TSL-E262`, `TSL-E263`) above an extracted function | each theorem whose statement or proof reaches that function, through anything (a caller, another name for it, a lemma): Lean follows the constants, and takes functions that call each other as one |
| audit | an axiom that the proof library declares; a declaration of it that depends on an axiom that is not allowed; the word `sorry`, `admit`, `axiom` or `native_decide` in the source of one of these, or after it and before the next declaration (a macro there): whoever uses that has the axiom itself | that declaration and what depends on it: these have the axiom among their own |
| theorems | a theorem that depends on an axiom that is not allowed, or that rests on a name of the program that belongs to no declaration | that theorem |

A contract in the words of a comment (`TSL-E264`, advisory) is no failure: the detail of the step counts them and names the first five places.

An annotation that is attached to no extracted function (`TSL-E261`), and one whose
function is not in Lean, belong to none. The step has the names in `only`: `{ "declarations": [ids] }` for extract, `{ "proofs": [Lean
names] }` for the other two. The key is there only when every failure of the step has one. A theorem of a run with such an annotation has in `unread` those of
the functions that it reaches; without the key nobody followed it, and it loses the level, as it does when a name there is none that the step failed for.

A Lean name is compared by its parts without quotation marks: the source map has `«end»`, and Lean prints `end`. So `about`, `deps` and
`stops` have a function whose name Lean keeps for itself. A name of the program that belongs to no declaration, in what the theorem is about or in
what such a declaration rests on, stands in `unknown` of the theorem: it is `UNPROVEN`, and the step `theorems` fails for it. What the
translator writes beside the declarations is known: `<Root>.Shapes`, `<Root>.External`, `<Root>.<M>.Codec`, and the types that a source map
lists under `made` (EL-COMP-004). What Lean makes of a declaration for itself is below its name, also where it is private to the module.

A theorem has its `reason` beside its `status` when it is not PROVEN, and also when it is and
a step failed for others: `the run as a whole failed: the step audit failed for P.a`. The text on the screen
and the digest (`reasons`) have it too. The verdict and the exit code do not depend on any of this: a step
failed, so they are `fail` and 1.

**The proof library's own declarations** are those declared in its modules
(by module, so private ones and ones outside its namespace count). They are
followed transitively through definitions (value and type), inductive types,
structures and classes (their constructors) and opaque constants' types,
never through theorems.

**About.** A theorem is about the corpus declarations its statement names,
through the proof library's own declarations, mapped to TSIR ids by the
source maps (a constructor or projection maps to its type). A theorem about
no corpus declaration is a lemma (`about: []`). A corpus declaration is a
constant the generated library declares, never one the proof library
declares under the generated namespace (a proof library's
`<Root>.M.f.fake` is followed through its definition, not taken for `f`).

Types of the program that are equal share one Lean declaration in
`<Root>.Shapes`, and a statement can name that one alone. The introspection
says of each type which shared declaration it is a name of. Lean sees no
difference between such types. In `deps`, those count that the source of the
definition refers to, itself or through what it refers to. A statement has no
source, so in *about* those count that a module declares which the other names
say. When this leaves none, all of them count: one too many costs an entry, one
too few hides an assumption. An alias that Lean writes as a plain text or number
is not named by a statement, so it has no theorem of its own.

**Hypotheses.** Every Prop binder of the statement (instance binders
included) is classified by what it reaches, never by its name. It is
**external** when it reaches an opaque constant declared outside the
toolchain, through any definition, type or constructor of the generated
library, the proof library or `TsLean`: an external
(`<Root>.External.…`), an `opaque` of the proof library, or one of `TsLean`
(`JsVoid.of`, the `==` of `Unknown`). The theorem then assumes a behaviour of
code the model does not define. A precondition on an input is no exception:
`clamp a = pure a` says what `a.toLocaleString()` answers, when `clamp`
calls it. The hypothesis enters the register as `h:<constant>` (the
proof library constant at its head, or its type when it has none) and lists
the opaque constants it reaches. A hypothesis that reaches none is a
**premise**, part of what the statement says, not an assumption: a
precondition on the inputs (`colonFree s`), or a proposition about defined
constants. A false one makes the theorem vacuous, never unsound.

Lean breaks a long proposition into lines. The id of its entry is one line: each
line break with the indentation behind it is one space there, and two
propositions whose texts are equal after that are told apart as above, by a number (T-P6-848).

**What a theorem is given (T-P6-848).** `inputs` of a theorem lists all that whoever uses it gives, in the order of the
statement: `{ binder, type, premise }` for each input, such as `i : Fin 0`, and each premise. The row of the theorem has them
all: `` for every `n m : Nat`, `i : Fin 3` ``, then `under 2 premises: …`. A type of more than 80 characters stands there by its
name, and the report has it. An assumption on code outside the model is in `inputs` too, but in the row it stands with what
the theorem rests on. A premise in a definition (`theorem t : Claim`) is not in the list.

**A theorem that says nothing (T-P6-848).** `three = pure 5 → three = pure 4` is true of any program where `three` gives 3, and so is
anything about each `i : Fin 0`. When the verdict stands, Lean is asked about each theorem that the kernel accepted whether nobody
can give all its inputs and premises (`packages/cli/src/lean/never.ts`). It looks for a proof of `False` from them alone: by what they
say at once (two different constructors are equal, or the same one with different arguments, a closed and decidable
proposition is false, a type has no value), by two
equalities with one side in common, by arithmetic on whole numbers, and by these again after a value was taken apart, up to twelve
times. What the search says does not count: the kernel has to accept the closed proof, in the environment as the libraries gave it,
on the axioms that a theorem may rest on. Then the theorem has `never`: the place in
`inputs` of the one that never is there, or `null` where it takes more than one. A line says it, in gate mode too:
`theorem T SAYS NOTHING: its premise … can never hold`, `there is no value for its input …`, `its premises can never hold together`, or `its inputs and premises can never be given together`.

The theorem stays PROVEN and the verdict does not change. The search is a process of its own, behind the same wall as what reads
the proof library, and it is bounded for each theorem and for all of them. It leaves out a theorem without a premise whose inputs
each have a type that surely has a value (`mayBeMissing`, `says-nothing.ts`, has the list), and no process starts when none is left. Where it finds nothing, or does not come to its end,
nothing is said: a theorem without `never` was not shown to have premises that can hold. **Not looked for:** a conclusion that holds
without the program (`… ∨ True`, `∃ f, …`). A proof of it says nothing of how much the theorem says, for that proof may be
the very one that was wanted, so there is no exact rule.

**Assumptions elsewhere in a statement (T-P6-454).** A statement can assume
without a Prop binder: in a definition it is stated by (`theorem t : Claim`),
in the type of an input (`(x : {n // Total})`, a structure with such a field),
or in its conclusion (`n = n ∧ (Total → …)`). Each is a row of `hypotheses`
with kind `external` and an entry of the register, like a hypothesis. One rule
decides, over the whole statement with every definition unfolded: an opaque
constant that the statement reaches is assumed, unless it is certainly only
mentioned in what the theorem proves.

It is only mentioned (`safe n = safe n`) where the way to it, from the
conclusion, goes through these alone: the body of a `∀`, of an `∃` or of a
`let`, the sides of `∧`, and the two values of `=`, `≠`, `≤` or `<`. Every
other place counts as one that assumes: the type of an input or of a bound
variable, the left of `→`, either side of `∨` (`¬ Total ∨ claim` is
`Total → claim`), whatever stands under `¬` or `↔`, a proposition inside a value
(`if Total then 1 else 2`), and a claim made by anything else, such as a
`match` or `if` on what the external answers. A variable that an `∃` binds over
a claim about the external stands for it: `∃ r, safe n = r ∧ (r = pure true → …)`
assumes. So an entry too many is possible, a missing one is not. What the walk
does not follow (an inductive predicate, a structure, a predicate of the
toolchain) is named by its entry: "it may be inside `C` (not followed)". The
same holds of a statement whose walk does not end. Where Lean cannot print the
proposition, its text names the theorem instead. Two assumptions share an entry
of the register only when they are the same proposition: Lean compares the
propositions, not their text, which leaves out implicit arguments and what is too
deep. Another one with the same definition or text gets an entry of its own, with
a number, that names the first theorem that assumes it.

A value is computed, not assumed. A condition written as data
(`(!a || b) = true`, `(bif a then m else n) = k`) is therefore no entry, and
a reader finds it only in `externals` and in the printed line below.

`externals` lists every opaque constant the statement reaches, assumed or only
mentioned. The printed report has a line for each theorem that reaches one, in
gate mode too: `theorem T assumes something of E, which the model does not
define`, and `theorem T mentions E, which the model does not define; no
assumption about it was found in the statement`.

JavaScript lists the keys of a plain object in one order, and the model lists
what `E` gives in the order that the assumption says. So where a declaration
that the theorem reaches can list them (`Object.keys`, `Object.values`,
`Object.entries`), the line and the `external-hypothesis` entry say which order is
right, array indexes first and rising, then the others as inserted, and the theorem
has `keyOrder: { externals, by }`, with the declarations that list (T-P6-793). The
object is followed through the program (`packages/cli/src/key-order.ts`); where
the way is not shown, the sentence is there.

**An external is a function of its operands (T-P6-89).** The Lean constant of
an external is applied to the call's operands (the receiver first), so two
calls with equal operands are equal without any hypothesis, and so are two
calls of a declaration that makes one such call. No assumption of the register
says this, so it must be true of every external that reaches Lean. The front
end refuses `TSL-E214`, located at the call, a declaration that calls any other
(`packages/front/src/external-reads.ts`; `externalFixity` of the built-in
catalogue):

| Class | Examples | Decision |
| --- | --- | --- |
| a listed ES member whose result (a throw included) ECMA-262 or the host's fixed locale data determines from its operands | `s.padStart(2, "0")`, `Math.sin(x)`, `a.localeCompare(b)` | an opaque external |
| a listed ES member two calls of which may differ on the same operands | `Math.random()`, the `Atomics` operations, `Symbol("a")`, `eval(s)`, `f.call(o)`, `re.test(s)` where no form models it | refused, by this rule or an older one |
| the host clock, `Date.now()` and `new Date()` | | no external: the clock reads of EL-COMP-007 §10 |
| what no catalogue row lists: a host global, an unlisted ES or `Intl` member | `performance.now()`, `crypto.randomUUID()`, `console.log(s)`, `Intl.DateTimeFormat("en").format()` | refused: unknown is never read as fixed |
| a package function or member | `next()` imported from a package | refused, unless its library registry entry declares it `deterministic`, a reviewed claim about the package's code; none does today |
| a declaration with no body in the program | `declare function next(): number` | refused before this rule (`TSL-E243`, `TSL-E213`) |

A contract (EL-COMP-007 §9) does not make an external deterministic: a function
that writes and keeps nothing can still read the clock. The rule is about
externals; a function the program is given is the paragraph after the next.

**An external is applied to encodings (T-P6-293).** Two operands with equal
encodings are one Lean term, so "equal operands" above must mean equal in all
the external reads. The encoding of a value drops details of it: an object
has no identity, no frozen state and no key order, and an absent key is one
that holds `undefined` (ADR-EL-012), the record of a variant of a tagged union
has no tag, neither the key nor its value, a function has no text, and all functions
that leave the model at an argument are one there. A `void` says nothing of its value
(`TsLean.JsVoid`, T-P6-262), so a member that does more with one than move it is refused.

What the TYPE of a value says and its encoding does not is in the constant's
name for every external, whatever its member reads: the tag of a variant, which
of `null` and `undefined` a field holds, a plain object where a `Map` has the
same encoding, an empty list type beside `undefined`, a rest parameter, the
class of a library value; at any depth, of each operand at the type it is
encoded at, and of the result (`typeSays`,
`packages/tsir/src/builtins/external-operands.ts`). A member that only moves its
operand needs this too: `Array.from<U>(xs)` with `xs` a list of the variant `X`,
and with a list of the variant `Y`, were one constant at one list, and the tag
is read of the result. An argument that lands converted at the type of its place
(`us.concat(xs)`) is encoded at that type, which has the tag. A type of which
nothing is known is refused.

A key that the type of a value does not declare is not in its encoding, and an
object may have one: `x` of `{ v: number }` may be `{ v: 1, k: "a" }`. It shows
where the type of the result declares the key, `Array.of<{ v: number; k?:
string }>(x)`. `TSL-E305` asks this where a value flows to a declared type; an
external moves its operand to a type its caller writes, which is no such place.
So each value a member may take from an operand (the operand, its elements, the
values of an object it reads by key) is compared with each place it may have in
the result, whatever the member: when a value may hold a key unseen that a place
declares, at any depth, the call is refused `TSL-E214` (`movedUnseen`, the same
file). A place that is `unknown`, `{}` or a plain object shows every key. Nothing
is unseen in an object written in the call, nor in one that `Object.assign`
merges, which is exact (`TSL-E305`), and an answer of a callback has its own
check. Assign the operand to the wider type first (`const ws: W[] = xs`), where
`TSL-E305` decides, or write the object in the call.

`Array.from(o, f)` reads each index below the `length` of an object `o`, also one
that its type does not declare. So `o` must be exact (`TSL-E305`, EL-COMP-007 §6):
written in the call, or made in the program and held by a name (T-P6-355). The
same holds for an `o` whose type is a union with such an object (`string | Keyed`).

Of what the type does not say, one table says, by member and with its ECMA-262
clause, what a member does not read (the same file); what the table does not
say is read. For a detail that is read, wherever in the operand it is held:

| The detail | Example | Decision |
| --- | --- | --- |
| the call itself fixes it | `(0.25).toFixed(2)`, `[0.5, x].join()`, `JSON.stringify({ b: 1, a: 1 }, null, 2)`, `Math.atan2(-0, y)`, `z.toLocaleString()` with `const z = -0` | part of the constant's name: two calls that differ in it are two constants. A number is fixed where the program writes it, at the call or as the value of a `const` or of a `let` that nothing writes again; the literal type of an operand fixes none, since a cast or a type predicate may claim it (`(200 / 7) as 0.5`): that operand is checked as any number is |
| the run has it, as a value with which the model does not compute | a fraction in `x.toFixed(2)` | the run leaves the model at the call (`nonIntegral`), as the interpreted operations do (`lean/TsLean/External.lean`) |
| a callback cannot be run in the model on some argument | `xs.findLastIndex((x) => x * 0.25 > 1)` | the callback is run on every call the member can make (the elements of the iterable or of a tuple, each index below the `length` of an object in `Array.from({ length: n }, f)`, the steps of a fold, the pairs of a sort, each match of a text in `s.replace(t, f)` with its position, the one value of `JSON.stringify(v, f)` when `f` answers a scalar) before the constant is applied, and the run ends as the callback does. Where the member reads the answer (the sign a comparator gives, the key of a group), a fraction there ends the run too: `Map.groupBy(xs, (x) => x / 2)` |
| nothing has it | the keys of an object with two declared keys (the tag of a variant is one), or an optional one, in `JSON.stringify(o, null, 2)`; `f.toString()`; `Object.isFrozen(o)`; a callback whose calls are not known (a replacer of a regular expression, a `JSON.stringify` replacer that answers an object) | refused `TSL-E214` at the call; the translator refuses the same call in a TSIR from elsewhere (`TSL-E500`) |

A callback takes a call as JavaScript passes it: `undefined` for a parameter
past what the member gives, all of it for a rest parameter, and each value
converted to the type the parameter declares.

A callback is run on more calls than a member that stops early makes, so such a
run can leave the model where JavaScript answers; it never answers otherwise.

**A function input answers equal calls equally (T-P6-91).** A function a
declaration is given is an input of the theorem, quantified over Lean
functions, and those answer equal calls equally: for
`viaFn = (f: () => number) => f() - f()`, any value `viaFn f` returns is 0 or
NaN, for every `f`. In JavaScript `viaFn(Math.random)` is neither. A verified
caller cannot pass such a function (its body is judged by the rule above), but
code outside the program can, and so can a Layer (EL-COMP-011 §5). One call is
modelled as it is, so the declaration is not refused: each call relies on the
function, and the register says so. The front end records one `external`
assumption, `a:function-input.<name>.<n>`, at each call in the declaration
`<name>` (`functionInputAssumptions`, `packages/front/src/external-reads.ts`).
Its text also names the values that Node tells apart and the model holds as one,
for a function that tells two of them apart breaks the claim: `f(ab()) === f(ba())`
is never `false` in Lean, and is `false` in Node for an `f` that reads the order of
the keys. `MERGED_VALUES` (`packages/tsir/src/merged-values.ts`) is the one list
(T-P6-694), and each entry is run in Node and in Lean. The list comes from a search
and is no proof that the model merges nothing else. The printed report names the
function in the row of each theorem that rests on such an entry, with what the entries assume of
it (`FUNCTION_INPUT_CLAUSES`, `packages/tsir/src/function-input.ts`): `` `f` of g must answer
equal calls equally and tell apart nothing that the model holds as one ``, `` write nothing it is
handed and keep none of it `` (T-P6-110), `` read no argument past those its type shows ``
(T-P6-303), `` end with a value, with one typed failure or with one defect `` (T-P6-804, of an
Effect that the program runs and does not build: EL-COMP-011 §5). An entry can state each of them alone. The list stands once, in gate mode too (T-P6-716).
The row of a declaration says the same of its own entries, and names two more assumptions in words
(T-P6-312): a `try` that can answer for a full stack (`a:realm.5.<name>.<n>`) and a call before its module
has loaded (`a:held-early.<name>.1`). A module whose loading always throws has no such row: it is refused
(T-P6-640). The entries:

| The call | Entry |
| --- | --- |
| `f()`, where a value `f` can be comes from a parameter, a field, an element or the answer of such a function, also when the body may assign `f` a function of its own (`f ??= () => 1`) | at the call |
| a library member that calls the function it is handed: `xs.sort(f)`, `s.replace("a", f)`, `Effect.map(e, f)` | at the member's call; none for an operand the member only stores (`xs.push(f)`, `Effect.succeed(f)`) |
| a port operation, `clock.now()` | at the call, whatever its arguments: the handler is what a Layer binds. It covers the Effect the handler returns, on each run |
| the run of an Effect the program does not build: `yield* e`, `yield* clock.tick`, `Effect.map(e, g)`, `Effect.flatMap(a, () => e)` | at the run: an Effect is a function of its services in the model (EL-COMP-011 §2), so its two runs are equal |
| a function every value of which is a lambda or a declaration of the program | none: the calls in its body have their own |

A caller that passes its own parameter on (`g => viaFn(g)`) calls nothing itself;
a theorem about it lists the entries of `viaFn`, which it reaches (`deps`,
below). A reliance does not say the theorem is about a varying function: it says
the theorem is not. Differential testing cannot test it (EL-COMP-009 §8.6).

**A function takes what its type shows (T-P6-303).** TypeScript lets a
function stand where a type with more parameters is asked for, and
JavaScript drops the arguments a function does not take. A type can hide that
the function does take them: `g: (a: number) => number` may be `(a, i = 0) =>
a + i`, and `xs.map(g)` gives it the index. The model applies `g` to what its
type shows. So:

| The function | What is done |
| --- | --- |
| of the program, named by a `const` (of a function or of a module) whose type shows fewer parameters than the function takes: `const f: (a: number) => number = (...a) => a.length` | the name has the parameters of the function, so `f(1)` and `xs.map(f)` give it what JavaScript does |
| with a rest parameter, at any other place whose type does not show it (an argument, a result, a field, an element, a `let`) | nothing while each call gives it what the type shows: `apply2((...xs) => xs.length)` with `apply2(f: (a: number, b: number) => number)`. Refused `TSL-E214` where that place gives it more, or where any place of the program gives more to a function that the program does not show and whose type shows no more parameters than that one, unless the two differ in an argument or in the answer as a number does from a text: where the function goes from there is not followed, but to a parameter that its function only calls. A function with an optional parameter is refused there by the translator (`TSL-E512`) |
| not shown by the program, called by a library member that gives it more than its type shows (`xs.map(g)`, `xs.sort(g)` with one parameter, `xs.reduce(g, 0)` with two) | the entry of the call ends "its type shows 1 parameter and the call gives 3: it is assumed to read none of the arguments past them" |
| not shown by the program, at a place whose type shows more parameters: `const h: (a: number, b: number) => number = g`, also inside a record, a list, an option, a `Map`, or the arguments or the result of a function | an entry `a:function-input.<name>.<n>` at the value, with the same words |
| not shown by the program, called by the instance of a generic body with more than its type shows: `f(1, 2)` in `app<F extends (a: number, b: number) => number>(f: F)` at `F = (a: number) => number` | an entry `a:function-input.<name>.<n>` at the call, with the same words. A constraint with a rest list, `F extends (...a: readonly number[]) => number`, counts each argument of the call (`givenArguments`, `packages/tsir/src/flows.ts`), and a spread there "may give more" |
| of the program, with no parameter past those its type shows (`xs.map((a) => a + 1)`) | nothing |

An arrow in between, `xs.map((a) => g(a))`, gives one argument and needs no
such words. Each function of a choice (`c ? g : h`, `g ?? h`) is judged by the
type it has by itself, which may show less than the type of the choice: the
entry of `xs.map(c ? g : h)` says it of each that the program does not show. A
call in the instance of a generic body is also a place that gives more, for the
functions of the program that take a rest parameter.

**A supplied function writes nothing it is handed (T-P6-110, D-30).** Where a
call hands the function a value it could write (a record, an array, a `Date`),
the model also holds only if the function does not write it, during the call or
later. EL-COMP-007 §9 admits such a call only for a function the caller of an
exported function supplies, and the entry of that call then ends "it is also
assumed to write nothing it is handed here and to keep none of it". There is one
entry for the call, not two. An admitted call that no entry would state is an
internal error of the front end.

**A value is as it was when it is read again (T-P6-302).** Code outside the
program can also write a value it was not handed: the caller holds `o` when it
passes `o` and `f`. The front end records one `external` assumption,
`a:unwritten.<name>.<n>`, for each value a declaration reads after such code can
have run, and one for each module constant such code can write; EL-COMP-007 §9
(*A value read after code outside*) has the rule. The note names the value, what
ran before the read, and what must not happen; that of a module constant names the functions of the program that are not verified and could
write it, apart from the code outside. A class that such code can reach
has one entry as well, `a:unwritten.<class>.1`, since a client can replace its members (T-P6-466): it is of every member
of the class but its construction, so a claim lists it when it reaches one. Differential testing cannot test
it: no case writes a value while the function runs.

**A function that runs too soon (T-P6-640).** A function that is called before a value it reads at module level is there finds `undefined`, or throws. The front end
records one `external` assumption, `a:held-early.<name>.1`, for each declaration where code of the program can do that; EL-COMP-007 §9 (*A function that
runs before a value it reads is there*) has the rule. The note names the value and the code. Differential testing cannot test it: the cases run after the module has loaded.

**What the prototype of a value decides (T-P6-421, T-P6-432).** `k in v` of a value typed `unknown` finds what the prototype
of `v` has, and the model knows one prototype, `Object.prototype`. `d[k]` of a dictionary finds what its prototype has as well, and the model reads its own keys. The front end records one `external`
assumption, `a:prototype.<name>.<n>`, for each value from outside that can get to such an `in` or such a read; EL-COMP-007 §10
(*The prototype of a value from outside*) has the rule. Differential testing cannot test it: every object the
generator makes has `Object.prototype`.

**Own keys that the model does not hold (T-P6-839).** A match has own keys beside its elements, and an object can have a hidden one. The front end records
one `external` assumption, `a:own-keys.<name>.<n>`, for each value from outside whose own keys can be asked; that no object has a hidden key which an
`in` or a read by key finds is in `a:prototype.<name>.<n>`. EL-COMP-007 §10 (*Own keys that the model does not hold*) has the rule. Differential testing gives such
values to each declaration that has no such entry (EL-COMP-009 §8.7), so a missing one shows.

**A hidden `then` (T-P6-844).** Node calls the member `then` of the object that an async function gives back, and takes what it hands on. The front end records
one `external` assumption, `a:then.<name>.<n>`, for each `return` of an async function that can give back an object which the function does not make itself and keep; EL-COMP-007 §10 (*A hidden `then`*)
has the rule. No case of differential testing has such a member (EL-COMP-009 §8.7).

**The kind of a value (T-P6-843).** `typeof`, `Array.isArray`, a truth test, `flat` and `concat` are answered by the type of the value, and so is every question about an `unknown` that a list or a dictionary
became. The front end records `a:realm.6.<name>.<n>` at each such place where the value comes from a caller; EL-COMP-007 §6 (*The kind of a value*) has the rule. Differential testing gives a function, a list or a text
to each declaration that has no such entry (EL-COMP-009 §8.7), so a missing one shows.

**Reads under a key nobody knows (T-P6-498).** Such a read can give the built-in Function. The front end records one `external` assumption,
`a:keyed-reads.<name>.1`, for each declaration that a text run by it could make false; EL-COMP-005 §2.1 (*A stated condition*) has the rule. What
rests on it is counted apart: `summary.provenUnderKeyedReads` counts the proven theorems that have it, the text report names both numbers, and the
line of TSL-C3 says how many declarations count only under it, and the rate without them.

**Rests on.** A theorem's `assumptions` are the union, over the declarations
it is about and every corpus declaration they reach (`deps`), of those
declarations' assumptions, plus its external hypotheses. `boundaries` holds
`model-fault` when any of them has `modelFault` other than `none`: the model
may stop there (§2.2), and an opaque external may return anything, so the theorem speaks about JavaScript behaviour on
such inputs only as far as its statement says.

`callers` lists those of these declarations that take values: the theorem holds
where each of their callers passes values of the declared types (§4, *The
caller*). `reads` lists those that are constants which hold an object: no wrong
value that comes in anywhere may have changed one (`state`, §4). The printed row
of the theorem names both.

`boundaries` holds `not-compared` (T-P6-411) when a function or constant the
theorem is about was compared with Node neither by itself nor through a compared
function that reaches it over `deps`. The theorem holds of the Lean model, and
nothing but the translator says that the model answers as the TypeScript does. It
stays PROVEN and the verdict does not change. The evidence is the committed PR
report of the DRT for the corpus (a module whose TSIR it did not test counts as
not compared, and so does a comparison of a function that reaches such a module:
it ran the old text of it); a project has none, so each of its theorems about a function has
the boundary. The text line of a declaration counts its theorems "about a function
never compared with Node" (a theorem about two functions stands at both),
the summary line counts such theorems (`summary.provenNotCompared`), and the
register entry `b:not-compared` gives the reason.

**What Node refutes (T-P6-607).** `boundaries` holds `fidelity-refuted` when a declaration that the theorem is about, or that
one of these reaches over `deps`, is `refuted` (§2.3). The theorem still holds of the Lean model, so its `status` does not
change, and the model is wrong about the program: the verdict of the report is `fail`, with every step passed. The printed row
is `PROVEN OF THE LEAN MODEL ONLY, REFUTED BY NODE in <functions>` (beside UNPROVEN only `, REFUTED BY NODE in <functions>`), and the last line says of how many theorems Node refutes
something. With `--gate` too, one line for each refuted declaration names the divergence and the theorems that rest on it. Where
none does, the report passes, and the command fails under `--gate` only.

**What a stop can hide (T-P6-593).** The model can stop where Node throws and goes on in a `catch`:

```ts
const size = (xs: readonly string[]): number => xs[0]!.length
export function caught(xs: readonly string[]): number { try { return size(xs) } catch { return 1 } }
```

`run (caught []) ≠ some (.ok 1)` is PROVEN, because the model stopped, and Node answers 1. `boundaries` holds `stop-unseen`,
beside `model-fault`, when the statement may be true of the model and false of Node for that reason. The statement as Lean has it
is read, its definitions unfolded, and only what cannot be false that way is left without the boundary:

- a claim that a call gave a value or an error that JavaScript throws, `run (f x) = some (.ok v)`, `f x = pure v` or
  `run (f x) = some (.error (.thrown e))`: the model did not stop there. The call may be a `do` block of calls and have functions
  as arguments, as long as nothing in it looks at whether another call stopped, or
  leaves its outcome aside as `run (g y) *> …` of `Option` does;
- a part in which nothing can stop;
- `∧`, `∨`, `∀`, `∃` and `↔` of such parts, where a variable that `∃` claims, or that an assumption is about, cannot hold a stop.

Behind `→`, `¬` and `≠` the sides change: an *assumption* that a call answered gives the boundary (`run (caught []) = some (.ok 1)
→ 1 = 2` is PROVEN, and in Node the assumption holds), and the assumption that it did not answer so gives none. Every other
statement has the boundary, so also one that says the model stopped, one that two calls are equal, and one that Lean could not
follow to its end. A theorem with the boundary may well hold in Node: it stays PROVEN and the verdict does not change.

**On the screen.** The row of a theorem says each of its boundaries in words, `model-fault` with the functions in which the
model may stop, and beside the ids of its assumptions the words of their kind. With and without `--gate`, one line for each
boundary counts the theorems that have it, and the ones for `stop-unseen` name them; `ts-lean report` prints these lines too.
`packages/cli/src/theorem-words.ts` holds the words, with a key for each kind that the report can hold.
Where the families of one kind assume different things, the family has words of its own (`ASSUMPTION_FAMILIES`): each of the three
located realms, and a type predicate beside an `as`.

## 4. The assumption register

| Kind | Id | Scope | Source |
| --- | --- | --- | --- |
| `realm` | `a:realm.1` … `a:realm.10` | every module | TSIR module `assumptions` (EL-COMP-007 §10) |
| `external` | `a:files.1` | every module, when the program has an import whose file for Node is not known from the files alone, or a file that only a bundler loads (EL-COMP-008) | TSIR module `assumptions` (T-P6-546) |
| `external` | `a:script-files.1` | each module that is a file without import and export, when the program has a second one, or when its source does not show that no code of it can reach the names of the file (EL-COMP-008) | TSIR module `assumptions` (T-P6-687) |
| `external` | `a:declared-types.1` | every module, when the program uses a type that a declaration file apart from TypeScript's own states (EL-COMP-007 §9) | TSIR module `assumptions`; its `files: [{ package, files }]` from the manifest's `declaredTypes` (T-P6-554): every such file, by package (`package: null`: the program itself), where the statement names five of a package |
| `external` | `a:installed-effect.1` | each module with a result that leads to Effect by its names (EL-COMP-011 §1) | TSIR module `assumptions`; its statement from the manifest's `installedEffect` (T-P6-804): each copy of `effect` with its version, and what is known of its files |
| `realm-reliance` | `a:realm.5.<name>.<n>`, `a:realm.6.<name>.<n>`, `a:realm.7.<name>.<n>`, `a:realm.8.<name>.<n>` | the relying declaration | manifest `realmReliances` (T-P3-11, T-P6-52, T-P6-54, T-P6-312) |
| `input-domain` | `s:<module>#<fn>.<param name>` | `<fn>` (scope `declaration`) | manifest `schemaDomains` (EL-COMP-005 §8.2, T-P5-12): a parameter declared with an Effect schema's decoded type, of an extracted declaration; carries a `discharge` (below) |
| `exact-boundary` | `a:exact.<fn>.<param>` | `<fn>` | a `//@ exact` boundary, an assumption of kind `exact` (a `cast` in a `tsir/0.3` document) |
| `cast`, `nonNull`, `any`, `tsIgnore`, `external`, `numberInput`, `compilerOption` | `a:…` | the declaration the id names (`a:function-input.<name>.<n>`, `a:unwritten.<name>.<n>`, `a:held-early.<name>.<n>`, `a:prototype.<name>.<n>`, `a:own-keys.<name>.<n>`, `a:keyed-reads.<name>.<n>`, `a:then.<name>.<n>`), else each whose TSIR holds its `assumeCast` node, else each with the smallest span that contains it; the module otherwise | TSIR module `assumptions` (`compilerOption` is retired, CCR-EL-266: no producer emits it since ADR-EL-006 clause (e); it is read only from a `tsir/0.x` document that carries it) |
| `fixture-deviation` | `d:fixture.<module>` | the module | a row of `fixtures/DEVIATIONS.md` saying the fixture **Deviates from** its origin, with its human gate (e.g. H-11); the row is cited by the module in the id, and `source` is the file (`line: 1, column: 1`), never a line of it (T-TRK-19); `check-plan` refuses such a row anywhere else under `fixtures/` (T-P6-439) |
| `caller-input` | `c:callers` | each declaration that takes values | *The caller*, below |
| `external-hypothesis` | `h:<constant>` | the theorems using it | §3 |
| `model-boundary` | `b:model-fault` | the functions that may stop, and the theorems that reach one | §2.2, §3 |
| `model-boundary` | `b:not-compared` | the theorems it bounds | §3 |
| `model-boundary` | `b:proof-library-build` | every theorem of the report | §3 *What a proof library can change* |
| `proof-build` | `a:proof-build` | every theorem of a report of `--trust-proof-build` without a wall, in the place of `b:proof-library-build` | §1.2 |

Each entry has `level`, `statement`, `modules`, `decls` and `source`
(repository location or `null`). Every entry's `level` is `ASSUMED`
(`judgeAssumption`): a register entry is a trust point the claims beside it
rest on, listed with the property and never a headline (§7, T-CLAIM-05, prints
it per property). A report whose entry says anything else is refused (§6).

**The caller (T-P6-469).** A theorem is about values of the declared types.
TypeScript checks a type where it compiles, never where it runs: plain
JavaScript, a cast or `JSON.parse` passes anything. With `blocked: boolean`, Node
answers `false` for `mayEnter({ name: "x", blocked: 0 })`, and the theorem
`mayEnter user = pure !user.blocked` says `true`. The register has one entry for
this, `c:callers`, with `inputs: [{ decl, takes }]`: each declaration that takes
values, exported or not, and what it takes. A private function is there
because it gets a wrong value through an exported one; who calls whom is not
asked, since that answer could be wrong too. `takes` has

- a parameter by its name, and `this` for the receiver of a method or an
  accessor. The manifest says which functions have a receiver (`receivers`,
  EL-COMP-005 §8.2); its name says nothing, since the first parameter of a static
  method or of a function can be called `self` too;
- `service <name>` for each service of an Effect that it gives back;
- `the arguments of the functions it gives back`, for a function in its result or,
  of a constant, in its value.

A list with an empty place is wrong too, although TypeScript takes one (T-P6-764):
`[3, , 2]` for a `readonly (number | undefined)[]`, `new Array<number>(3)` for a
`readonly number[]`. The model holds `undefined` in that place, and `every`, `some`,
`filter`, `map` and `reduce` pass over it in Node, so a PROVEN `false` of
`xs.every((v) => v !== undefined)` stands against `true`. The front end refuses each
form that makes such a list (EL-COMP-014 §1), so one comes from a caller only.

So is a list that is no ordinary one (T-P6-839, T-P6-846): TypeScript takes `Object.assign(["a"], { map: () => [] })` for a
`string[]`, and an object of a class that extends `Array`. Node calls that `map`, and the model the built-in one. The statement says what an ordinary list is: its
prototype is the `Array.prototype` of this realm, and it has no own member with the name of a built-in one, or with a well-known symbol as its
key. `constructor` is such a name, since `map` and `slice` ask the list for it, and `Symbol.isConcatSpreadable` such a symbol. It holds for each list
in the value and for one that a function in it gives back. No accepted program makes such a list (EL-COMP-007 §10). A `Map`, a `Set`, a `Date` and an `Effect` of a caller
have a located entry where they are asked (`a:realm.7.<name>.<n>`); for a list that would stand at nearly half of all theorems, so the one sentence holds for all.

A value that contains itself is wrong as well (T-P6-846). A type of the model is a finite tree. TypeScript takes `ring.next = ring` for
`interface Link { readonly v: number; readonly next: Link | null }`, and a function that walks `next` until `null` never returns in Node, where
"it ends for every `l`" is PROVEN. An equation between two values rests on it too. No program that the front end accepts makes a ring: a field or an element that is written
later (`TSL-E314`), a `push` into a list that something holds (`TSL-E313`), a getter (`TSL-E214`), a closure over the name itself (`TSL-E213`), a field of `this` and a
write at the top of a module (`TSL-E121`, `TSL-E244`) are refused. The same value held twice, `{ a: x, b: x }`, is no ring, and no answer depends on it, since `===` of two objects is refused (`TSL-E303`).

The entry has `state: { constants, through }` too (T-P6-560), for a wrong value can
change a constant that holds an object. With `f = (s: null) => JSON.stringify(K, s)`,
a call of `f` with a function hands `K` to it, and then `read = () => K.v` gives
another answer, although `read` takes nothing. The value can also wait: `put(s)`
keeps it, and `run()`, which takes nothing, uses it on `K`. Which declaration leads
to which constant is therefore not followed. `constants` has every constant that
holds an object, and `through` every declaration that a value can come in by:

- each of `inputs`, but not a function that takes only values that are no objects
  and reaches none of `constants`: its code is shown, keeps nothing and changes
  nothing;
- each exported one of `constants`, for whoever has the object can write into it;
- each refused declaration, since the report does not know what it takes. Code at
  the top of a module takes nothing.

A theorem has `reads`, those of `constants` that its statement reaches. Where there
is one, it lists `c:callers` and needs right values from all of `through`. The
printed report has one line with the number and the names. Both lists are empty where
one would be. The row of `read` does not list the entry.

A parameter of the type `unknown` can be wrong by a list, one with an empty place or a member of its own in the place of a built-in one, or by containing itself. The own keys of a value, which the
model does not hold either, are no matter of its type: they have an entry of their own where they are asked (§3, `a:own-keys.<name>.<n>`).
Its name in `takes` is followed by "(an `unknown`: only that no list in it has an
empty place or a member of its own, and that it does not contain itself)", and so are `the arguments of the functions it gives back` where one of
them is an `unknown`. For `state` such a value counts as right, since no program
writes through it. A declaration that takes nothing is not there and does not list the
entry.
Only an entry of this kind has `inputs`; its `decls` are the same declarations.

The other ways in which a wrong value can come, and what covers each:

| Way | Covered by |
| --- | --- |
| the `this` of a method | `c:callers` |
| a field that outside code wrote before the call | `c:callers`: the type has to hold for the whole value when the call is made |
| a field that outside code writes during the call, or of a module constant | `a:unwritten.<name>.<n>` (§3) |
| code that is not followed and gets the object that holds the exports of a CommonJS file, or that is built out of a text and can find it | `a:unwritten.<name>.<n>` at the export and at each declaration that reads it (EL-COMP-005 §2.1) |
| a function of the program under a type that does not show one, or an object in the place of a text, which writes the module state | `a:unwritten.<name>.<n>`, where the source does not rule it out (EL-COMP-005 §2.1) |
| the answer of a function that a caller hands in, or of a service | `c:callers` for its type; `a:function-input.<name>.<n>` says that equal calls answer equally |
| a property that is a getter | `a:realm.3` (no accessors) |
| the result of a built-in without a model | `a:realm.1` (built-ins unmodified). A call of any other external is refused (§3) |

A TSIR module assumption's `source` is `null` only for the module-wide
`a:realm.<n>`: an entry located at one declaration has its location, of kind
`realm` too (`a:realm.4.<name>`, `a:effect.sequential.<name>`; T-P6-79). These
two, `a:function-input.<name>.<n>`, `a:unwritten.<name>.<n>`, `a:held-early.<name>.<n>`, `a:prototype.<name>.<n>`, `a:own-keys.<name>.<n>`, `a:keyed-reads.<name>.<n>` and `a:then.<name>.<n>` are of the declaration `<name>`, whatever
their span: the instances of one generic share theirs (T-P6-91).

**What an entry says can be false (T-P6-311).** The text of an entry is false of each program that breaks a claim resting on it, or it protects
nobody. `ASSUMPTION_FAMILIES` (`packages/cli/src/assumption-families.ts`) is the one table of the entries that a report can hold. The report reads
from it to whom an entry belongs, and `validateReport` refuses an entry that no family has. For each family `assumption-texts.test.ts` has a
program that is accepted, a run in Node where the claim holds, one where it does not, and the words of the entry that are false there; a family
without one, and without a reason in the table why there is none, fails the test. An entry that no program makes false starts "no assumption, a
note": a value of type `any`, which is taken as `unknown`, so that a use that needs more of it is refused, and `as const`. So does the entry on
numbers (§2.2), since the model has a value for each number that a caller can give. An error of TypeScript that a `@ts-ignore` or a `@ts-expect-error` silences is judged by the tool
itself where it is one of types. What is assumed is that Node runs the file: `import { gone } from "./b.js"` under such a comment, where `b.js`
exports no `gone`, loads nothing.

**Declarations that share a span (T-P6-101).** The instances of one generic
share a span, and so do the names of one `const` statement, so a span does not
say in which of them an assumption was recorded. A cast or a non-null assertion
is of the declaration whose TSIR holds the `assumeCast` node with its id, in a
body, an initialiser or a `//@` line. An assumption no node names (`any`,
`tsIgnore`, `numberInput`, an `external` that names no declaration, or the cast
of a declaration that was refused) is of **every** declaration with the
smallest span that contains it. An instance can then list a trust point of its
sibling; none loses its own.

**A type predicate (T-P6-592).** TypeScript does not compare `s is Item`,
`asserts s is Item` or `asserts c` with the body behind it. Each that stands
in extracted code is an entry `a:predicate.<n>` of kind `cast`, with its text
and its place. It is of the declaration that it stands in, and a theorem lists
it by reaching that declaration. A predicate has no entry when its body proves
it: a `return` of, or an assertion whose one statement throws after, a
condition of `===`, `!==`, `&&`, `||`, `!` over the parameter, its `typeof`,
one member of it, `Array.isArray` of it and its `every` (below), by which every part of the declared type that the
condition lets through is one of the parts of the claimed type, the same type. Another object type that TypeScript lets stand for the
claimed one proves nothing: a `{ k }` can have a `t` that its type does not show,
and the claim `{ k; t?: number }` says that it is a number. A type whose members
may all be left out can be a text.

What a test finds in an `unknown` is asked further (CCR-EL-797): after
`typeof x === "string"`, `x === "a" || x === "b"` proves `x is "a" | "b"`, and so
do the values of a number and of a boolean. `Array.isArray(x)` proves
`x is unknown[]`, and with `x.every((y) => typeof y === "number")` behind it
`x is number[]`: the condition of `every` is read by these same rules, for a
function that is written there and takes the element alone. Both have to be the
library's own. `every` passes over an empty place, and `c:callers` says that no
list has one, and that no list from a caller has an `every` of its own. The value of an `enum` is written with its name, so a text proves
none.

`typeof x === "object" && x !== null` proves neither of the two claims that stand
behind it most often. `x is object` is `false` for a function, which is an
`object` in TypeScript; with `|| typeof x === "function"` it is proved.
`x is Record<string, unknown>` is `true` for an array, a `Date`, a `Map` and an
instance of a class. The model gives no wrong value there: it has the own keys of
an array, and stops where it needs what it does not hold of the others
(`packages/translate/test/unknown-inspection.test.ts`). The entry stays, for the claim is wrong, and it names what passes:
"the body may answer `true` for a value that is not of the type
`Record<string, unknown>` (an array, a `Date`, a `Map`, an instance of a class)".
An entry names such values where they have a name that says more than the type;
`!Array.isArray(x)` takes the array out. No test for the prototype is modelled, so
no body proves this claim today.

For an answer of
`true` or `false` the other side has to hold too: no value of the claimed type
makes the condition `false`. TypeScript takes the claimed type away from the
type that the caller has, which can be narrower than the declared one:
`(x: unknown): x is string | number => typeof x === "string"` leaves nothing of
a `string | number` in the `else`, where a number arrives. No body proves a
predicate of a function that has a default or a pattern among its parameters,
or whose condition does more than read and compare: it can ask another value
than the caller gave. The entry says which answer is not shown: "the body may
answer `false` for a value of the type `Item`". Whatever else the body does
proves nothing. A predicate that
TypeScript infers has no entry.

A function value can have a predicate by its type alone: a parameter, a `const`
of a written function type, a choice of two functions. TypeScript lets a function
whose predicate claims less stand there (`const isAB: (x: S) => x is A | B = isA`
answers `false` for a `B`), so its body proves nothing. Each such value that
extracted code calls, hands to a function that the program is given, or hands to
the library or to Effect, is an entry of the declaration that does so, one for
each value, with the claim of its type and the place where it is asked first. So
is a function that is handed over where one that claims more is wanted (`isA` of
`xs.every<A | B>(isA)`).

A value that goes to a function that the program is given (`g(o)`) is looked into
by its type: its members, its elements and what a function gives. Where a type
predicate stands in it, or a type parameter, from which the type of the answer
can be computed, the value has an entry, which names the way to it (`deep.is`). A
literal is looked into part by part. The library and Effect give such a function
what they have (`xs.map(g)`, `Effect.map(e, g)`), so what they are called on and
given is looked into there as well. Numbers, texts, records of them and functions
without a predicate have no entry.

Of Effect only the types that the adapter models are known by their type
arguments alone: `Effect`, `Layer`, `Option` and `Result` (CCR-EL-813). A class of the program
on `Data.TaggedError` and its like is known by its declared fields. Every other
type that the package `effect` declares is looked into, member by member, like a
type of any other package.

A value of the type `unknown`, `object` or `{}` has none either, because it
claims nothing. An entry names a claim of the program that nobody has shown. To
ask such a value, the code behind the call takes a step of its own that
TypeScript does not check, and then its type is wrong by its own fault. A theorem
does not rest on that unseen: it lists `a:function-input.<name>.<n>` for the call
and the callers, who say that the function gives what its type says.

Nothing is asked for a shape that the front end refuses: the call of a package,
`g.call(…)`, `Reflect.apply`, a tagged template, a member that a type hides. Each
has a row in `packages/front/test/type-predicates-named.test.ts` that shows its
refusal and says which rule it needs once a task lets it in.

**One id in several modules (T-P6-78, T-P6-79).** A TSIR assumption id that
names a declaration (`a:realm.<n>.<name>…`, `a:exact.<fn>.<param>`,
`a:effect.sequential.<name>`, `a:function-input.<name>.<n>`, `a:unwritten.<name>.<n>`, `a:held-early.<name>.<n>`, `a:prototype.<name>.<n>`, `a:own-keys.<name>.<n>`, `a:keyed-reads.<name>.<n>`, `a:then.<name>.<n>`, `a:spec.<fn>.…`) or is counted within its module
(`a:cast.<n>`, `a:nonNull.<n>`, `a:predicate.<n>`, …: a kind and a number, no name) does not name
its module, so two modules can carry the same id. Its register id is the
TSIR's when one verified module carries it, and `<id>@<module>`
(`a:realm.7.at.1@src/b.ts`, `a:cast.1@src/b.ts`) for each module when several
do: one entry per module, with that module's `statement`, `source`, `modules`
and `decls`, and the declaration's row and the theorems that reach it list
that entry. A reliance is resolved by its id and its module, never by the id
alone. Only the module-wide `a:realm.<n>`, `a:files.1`, `a:script-files.1`, `a:declared-types.1`, `a:installed-effect.1` and `a:unread-code.debugger` are one entry of every module that they are about.

**An assumption of the whole program (T-P6-490, T-P6-574).** The writes whose target the source does not show are one assumption,
`a:realm.1.unshown` (EL-COMP-007 §10). The register has it once, with every module and every declaration that rests on it. Its `uses`,
`[{ decl, what }]`, sorted by `decl`, say of each of those what it uses; only such an entry has the field. Each of those declarations, and each
theorem that reaches one, lists the id as it lists any other. `verify --check` refuses a report in which the declarations of `uses`, of `decls`
and those that list the id are not the same. `verify` prints one line, in gate mode too: the number of declarations, the keys where `Number(…)` would
show a number, and the five places that reach most declarations; the report has all of them.
`a:unread-code` (T-P6-521, EL-COMP-005 §2.1) is such an entry too, with the same `uses`. `a:unread-code.debugger` beside it is module-wide, as `a:realm.<n>` is, and
only in the report of a program that runs code that nobody read. `verify` prints a line for each, in gate mode too, with the first five of the packages and other code.

**Input-domain discharge (T-P5-12, EL-COMP-011 §6).** An `input-domain` entry,
and no other, carries `discharge: { before, after, reason, schema, evidence }`:
`before` is `ASSUMED`; `schema` is `<module>#<name>` of the schema const;
`evidence` is the DRT record `verify` read, or `null`; `after` (`validated` or
`ASSUMED`) and `reason` (`null` when validated, otherwise the first failing
condition) are `claims.judgeInputDomain(evidence)`. For the corpus the
evidence comes from the committed PR report `.reports/tsl/drt/pr.json` (the
report check-step 80 holds the gate's run to, EL-COMP-009 §8.6); `verify
--project` reads none, so its entries stay ASSUMED with the reason "no DRT
report to rest on". The record (`inputDomainEvidence`,
`packages/cli/src/commands/verify.ts`) is `{ report, profile, seed, verdict,
fresh, drawn, cases, outside, divergences, harness }`: the report path, its
profile, seed and gate verdict; `fresh`, whether the report's `modules` list
the declaration's module with the `tsirHash` of the verified TSIR; the
report's `inputDomains` record of the parameter (`drawn`: `schema`, `type`, or
`null` when it has none; `cases`, `outside`); and the declaration's divergence
and harness counts in that run (0 when it was not run). A document that is not
a `tsl-drt-report/2` report gives `null`. The judgement is `validated` only
when the evidence exists, is fresh, the run passed, the parameter was drawn
from the schema, at least one case was checked, none was outside the domain,
and the declaration had no divergence and no harness failure. `validated` is
not a claim level: the entry's `level` stays `ASSUMED` (D-08), and the text
summary prints `verify: input domain <id>: ASSUMED → <after> (<detail>)` for
each entry, in gate mode too.

**The score (T-P6-320, D-32).** The text summary prints, in gate mode too, `verify: TSL-C3 (D-32), <validity>: <t>/<r> functions,
constants and own class members at level L3 or above`, with the count of each level. The rows `<r>` are the values of the front end, refused or
not, and the members with code that each class writes itself, which the manifest lists (`classMembers`, EL-COMP-005 §8.2): a member of a
refused class is at `L0`, and an inherited one, a constructor that the class does not write, a re-export and a type are no rows. A generic function is one row, at the
lowest level of its instances (`generics`). A function that a field holds is at `L2` at most, since running the constructor does not call it. Where nothing was compared with Node
the line says that no row can be at `L3`. `<validity>` stands before the number and is `NOT VALID`, with the tasks and programs, while the
suites of false statements expect a program to fail; otherwise `NOT KNOWN TO BE VALID`, with the reason: an open task about a false
statement makes it not valid, and only the generality census reads the tasks. It never says that the score is valid. The older count of H-15 follows on
its own line. The count is `runningScore` (`packages/cli/src/tsl-c3.ts`), and none of it is a field of the report.

**Modules not built, in the older count (T-P6-317).** The TSL-C3 line of H-15 counts the
declarations of the built modules, whether or not the build step passed, and
ends with the TypeScript modules that have a translated declaration at
`not-built`. The generality census prints and records the same list.

**Realm-reliance count (T-P6-59, D-17).** After its TSL-C3 line the text
summary prints, in gate mode too, `verify: realm reliances: <r>/<e> (realm.5: <d>, realm.6:
<a>, realm.7: <b>, realm.8: <c>) extracted declarations rest on a located
realm.5, realm.6, realm.7 or realm.8 reliance, …`: `<e>` is the extracted values, `<r>`
those with at least one record in the manifest's `realmReliances`, and `<d>`, `<a>`,
`<b>`, `<c>` those with at least one on that realm. It counts declarations,
never reliances (each once per realm and once in `<r>`), and never the
module-wide `realm` entries. The count is `realmReliance`
(`packages/cli/src/tsl-c3.ts`); the generality census counts its own extraction
with it, prints it per library next to TSL-C3, and fails when `verify` prints
another figure. It is no part of TSL-C3 and no field of the report.

## 5. Locating failures

A Lean error in a corpus module is located by its source map: the
declaration whose Lean text holds the line, and its TypeScript span. A Lean
error or a forbidden token in a proof file is located through the enclosing
Lean declaration: the corpus declarations its text names, resolved in the
corpus modules the file imports. A disallowed axiom and an UNPROVEN theorem
are located through the theorem's `about`. The text summary prints each
failure as `<lean file>:<line>:<col>: <message> [in <theorem>] — at
<ts file>:<line>:<col> (<decl id>)`.

A proof that names a declaration which was refused fails with Lean's `Unknown
identifier`; the failure then says that the declaration was refused, with its
code and reason, and is located at it (T-P6-448).

## 6. Validation and regression

`validateReport` (`packages/cli/src/commands/verify.ts`) checks the shape
(every required key, no undeclared key, value domains; a register entry's
optional `discharge` has exactly the keys of §4), that the verdict is
`pass` exactly when every step passed, that every assumption id used is in the
register and every external hypothesis is registered, and then re-judges the
document through `claimInvariants` (`packages/cli/src/claims.ts`): each
theorem's status must be what `judgeTheorem` says of its recorded `kernelChecked`
and `axioms`, every register entry's level must be ASSUMED, every
`input-domain` entry must carry a `discharge` whose `before` is `ASSUMED`,
whose `evidence` is `null` or a well-formed record and whose `after` and
`reason` are what `judgeInputDomain` says of that evidence, no other entry may
carry a `discharge` (§4), the rows must agree about the build (a module has no
row at `not-built` beside one at `built` or `missing`; no row is `built` in a
module whose generated file holds a build failure; a failed or skipped build
has no theorem in any row), `project.claimLevels`
must be `CLAIM_LEVEL_DEFINITIONS`, and `project.modules` must be sorted, unique
and non-empty on a `pass`, with 64-hex hashes. It refuses any `format` other
than `tsl-report/1`: a `tsl-report/0` document is answered with `report.format:
"tsl-report/0" is not tsl-report/1: regenerate the report with ts-lean
verify`, and nothing else of it is read. `verify` validates the report
before writing it and fails without writing it otherwise.
The digest (`--digest`, format `tsl-report-digest/0`) of a report is its
sha256 and byte size, both without the line `project.auditProgram` and without a `project.ownLibrary` that is `built again` (equal
digests mean reports that are byte-identical but for these), and its
claim-level content in reviewable form: the verdict, the step statuses, the
summary, every theorem's status, its reason where it has one (`reasons`, §3), and the register's ids with their kinds.
`packages/cli/test/verify.test.ts` compares the digest of the corpus report
with the golden `packages/cli/test/golden/corpus.report.digest.json`
(regenerated explicitly with `pnpm ts-lean verify --gate --report
.reports/tsl/verify/report.json --digest
packages/cli/test/golden/corpus.report.digest.json`; the report itself,
~1.1 MB restating the corpus and the proofs, is not committed), checks two
runs are byte-identical, and checks on scratch proof libraries that a proof
that does not check fails with the TypeScript source line; that `sorry`, a
local `axiom`, `native_decide`, `decide +native`, `implemented_by` and a
`sorry`-backed `Decidable` instance are never PROVEN; that a declaration the
kernel never checked fails the kernel replay; and that hypotheses on opaque
constants (through a definition of any name, a private definition, a
structure, a class, a corpus function, a local `opaque`) are external while
attribution follows private definitions, structures and inductive types.
For a project other than the corpus (T-P2-43) the same file checks that a
well-typed project passes every step with no theorem claimed and a
byte-identical second report; that an ill-typed one exits 2 with `TSL-E001`
at its TypeScript line and nothing translated; that a kernel-checked theorem
of a `--proof-dir` library is PROVEN about the TypeScript declaration and a
proof that does not check fails the build at the TypeScript source line;
that `translate` reads `extract --out` under a root namespace of its own,
removes what it no longer generates and refuses to touch a file it does not
generate; and that modules the layout cannot hold are refused (`TSL-E510`).

## 7. The combined claims report (`tsl-claims/1`)

`ts-lean report --verify <tsl-report/1> --smt <smt-analyze/4> --drt <tsl-drt-report/2> [--divergences <file>] --out <file>`
(`packages/cli/src/commands/report.ts`; the pure combination is `combineClaims`,
`packages/cli/src/claims.ts`) is the one place where the levels of one property
meet (ADR-EL-015, D-08 Decisions 3, 6, 7, 8 and 9). It reads the three evidence
documents, judges every property of every declaration through `claims`, and
writes the canonical `tsl-claims/1` (sorted keys, no timestamp: identical
inputs give identical bytes).

**Inputs and freshness.** Each input is refused unless its format is the
expected one: a `tsl-report/0`, an `smt-analyze/2`, an `smt-analyze/3` or a `tsl-drt-report/0`
document is answered with `unsupported document: <format> (regenerate the
report: <command>)`, and a DRT report of any format other than
`tsl-drt-report/2` is answered with `unsupported document: tsl-drt-report/0
(regenerate the report: ts-lean drt --profile pr --out <dir>)` (spelled for
the format it was given): `report` exits 2 and the gate (below) exits 1. The
TSIR that was verified is `project.modules` of the verify report. The smt and
DRT reports record the hash of every module they read; evidence whose hash of
a module differs, or that is missing for a verified module, or that names a
module that is not in the verified program, is `stale` per module (`stale[]`
lists source, module and reason; the properties it feeds are `stale`, never a
claim, and the verdict fails). The DRT report records every `apps/` module
even when the run used `--only` (EL-COMP-009 §8.6: `--only` narrows the
declarations run, never the scope), so freshness is judged against all of
them.

**One DRT report per zone (T-P6-77, EL-COMP-007 §10).** The DRT report of a
program that reads local time has a `zone`, the IANA name of the one zone its
run was in; the report of any other program has no such key. `ts-lean drt
--zone <name>` writes the report of that zone where a run without the option
writes its own, `<out>/<profile>.json`. `ts-lean drt --zones matrix` writes one
report per zone of the pinned matrix, `<out>/<zone>/<profile>.json` (with its
`divergences.json`), and none over them: a zone's report is an ordinary
`tsl-drt-report/2`, so every reader takes one, and its verdict is about that
zone only. The command exits 0 only when every zone passes, and runs the
remaining zones after one fails. `--pin` holds a run to a report of the same
zone (another `zone`, or a pin with none, is a pin of another run: exit 2) and
is refused with `--zones matrix`; the replay command of a divergence names the
`--zone`.

**Clock paths are PROVEN-only (H-18, T-P6-60, EL-COMP-007 §10).** The run of a
declaration that reads the host clock on some inputs is compared on the others
only: the DRT report counts the excluded cases under the `outside` reason
`clock-read` and its `warnings` name the declaration, the count and that those
paths are PROVEN-only. A `TESTED(K, seed)` of such a declaration therefore says
nothing about them (K counts agreeing cases), and one whose every run reads the
clock is `untested` ("every one of … cases was outside the model"). A theorem
about it quantifies over every clock and is PROVEN as any other: a clock read is
an input, so it has no entry in the assumption register (§4) and appears in no
theorem's `assumptions`.

**The analyze bench stays outside the report.** `ts-lean analyze --bench` adds
`bench.entries[]` to the smt document (EL-COMP-010 section 7): one entry per
seeded bug, each naming its `module` (`bench.ts`), its `fn` and its `bug`.
The combined report does not list them, and that is decided here (CCR-EL-238),
not an omission: a seeded function is not a declaration of the verified
program (it has no verify row and no TSIR hash in `modules`), and an entry
that is REFUTED by `spec` is the seeded bug being found, which a verdict that
fails on any REFUTED spec could not carry. `declarations[]`, `summary` and the
verdict are therefore the same with or without a bench in the smt input. The
report does check it: `claimInvariants` re-judges the smt input (above), whose
bench entries must be exactly the functions of the bench catalogue
(`BENCH_CATALOGUE`, `packages/cli/src/claims.ts`), each once, in the module
`bench.ts`, with the replay record and `replayStatus` rules of a function row
and a `confirmedCount` equal to the entries REFUTED by `spec`. An entry that
names a ghost function, a swapped module, a swapped bug or a repeated or
missing function is a located violation (`bench.entries[i]
("v:bench.ts#<fn>"): ...`), the verdict is `fail` with the reason `smt input:
...`, and the gate exits 1.

**The modules are bound to the declarations.** `modules` must name exactly
the module paths the document's declarations, smt rows and DRT functions
refer to: a declaration of a module with no entry is a violation, and so is
an entry that nothing refers to (the assumption register's per-module realm
entries count as a reference: a supporting module that declares nothing is
still named there). With the gate's no-argument mode each hash is also
recomputed from a freshly extracted corpus (below).

**Per declaration.** `declarations[]` (sorted by TSIR id: verify's declaration
id, the smt row's `v:<module>#<fn>`, the DRT `key`) carries:

- `extraction`, `translation` and `build`: verify's recorded row statuses,
  bound to verify's recorded `steps` (a row claiming extracted or translated
  needs the module's hash entry and a passing `extract` or `translate` step;
  one claiming `built` or `missing` the hash entry and a `build` step that
  ran, `not-built` one that failed (§1.2); a theorem needs a passing `build`; a
  refused declaration is `not-reached` after it) and to
  the codes and Lean name of the row;
- `spec`: the judgement of the declaration's smt queries. The `spec` and
  `no-fail` queries of one source combine by the weakest (`judgeSpec`:
  BOUNDED(N) only when every query is bounded, REFUTED as soon as one replay
  confirmed); independent sources of the same property are headlined by the
  strongest sound level (REFUTED over PROVEN over BOUNDED(N) over
  TESTED(K, seed)), the weaker ones are `supporting`, and a REFUTED beside a
  BOUNDED or PROVEN is a contradiction (`contradictions[]`), never resolved
  silently;
- `fidelity`: TESTED(K, seed) or REFUTED (`judgeFidelity`) from the DRT
  counts and divergence records of the declaration and from the oracle
  replays of its smt rows (a replay where the Lean oracle disagreed with the
  real TypeScript refutes the fidelity), otherwise `untested` with its
  reason (not run, flaky, harness failure, every case outside the model, a module that still held a timer: §2.3).
  TESTED(K, seed) is defined by EL-COMP-009 §8.6: K is the declaration's
  agreeing cases (`ok + throw`), never its out-of-model ones (printed as a
  parameter), the seed is the run seed, and it requires K ≥ 1 and no
  confirmed or flaky divergence and no harness failure for that declaration;
- `theorems[]`: verify's theorems about the declaration (its `about`
  attribution, never a match by name) judged by `judgeTheorem` (PROVEN or
  UNPROVEN) with the register ids they rest on and their boundaries; a
  theorem about a declaration that reaches (through verify's `deps`) a
  declaration whose fidelity is REFUTED keeps PROVEN and gains the boundary
  `fidelity-refuted`, and the verdict fails (ARCHITECTURE §6); a theorem about
  a function that no comparison of the combined DRT report reached keeps PROVEN
  and gains `not-compared` (§3), and the verdict does not fail;
- `assumed[]`: the trust points the declaration rests on, each ASSUMED
  (`judgeAssumption`), never a headline.

**The trust lists are bound.** A theorem is copied into the row of every
declaration it is about and must be IDENTICAL in each of them; its `about`
(sorted, unique) names only declarations of the document and each such row
lists it. Its `boundaries` are `model-fault`, `stop-unseen` (only beside `model-fault`), `fidelity-refuted` and `not-compared` only:
`model-fault` is present iff a declaration it reaches (its `about` and their
direct `deps`, verify's rule) has a `modelFault` other than `none` (every
declaration row records verify's `modelFault` and `stops`, and the two agree: `possible` iff there is a place),
and the register holds the `model-boundary` entry `b:model-fault` iff a function may stop
or a theorem has the boundary; `fidelity-refuted` is re-derived from
the fidelity headlines of what it reaches, and `not-compared` from the fidelity
of the functions that reach what it is about (verify's own judgement of both is
replaced: it read another DRT report). Its `assumed` (sorted, unique, all
in the register) is exactly the union of the `assumed` register ids of the
declarations it reaches plus theorem-scoped `external-hypothesis` entries, and
`c:callers` where it reaches one of the `constants` of that entry (T-P6-560).
The document copies `constants` from the `state` of verify's entry, and leaves it
out where there are none; each is a declaration of the document. `combineClaims` applies the same checks to what verify recorded (an
inconsistent verify report fails the verdict) and `claimInvariants` applies
them to the document. What a document alone CANNOT bind, stated exactly: (1)
the `external-hypothesis` ids of a theorem, because the document does not embed
the theorem's Lean hypotheses (an id can be added or dropped without
detection by the path mode; the no-argument gate compares them with verify's
`assumptions`), and the same holds for the `constants` of `c:callers`: a document
that drops one of them, and `c:callers` from each theorem that reaches it, passes
the path mode, and the no-argument gate sees it by the theorem's `assumptions`; (2) verify's own record: `about`, `deps`, `modelFault`, `stops`,
`kernelChecked`, `axioms`, a row without any property and the verify report's
row list are as recorded; only the gate's no-argument mode compares them with
the freshly produced verify report (`rowViolations`: statuses, `modelFault`,
`stops`, `deps`, assumptions, and per theorem `status`, `about`, `assumptions`,
`boundaries` apart from the derived `fidelity-refuted` and `not-compared`, `kernelChecked` and
`axioms`); (3) the confirmation of an smt row's replay
for a `spec` query whose replay returned (T-PS-25, CCR-EL-286, INV-EL-011's
stated limit): an `smt-analyze/4` row records it only as its verdict word,
`REFUTED` versus `unconfirmed` (`recordedConfirmation`,
`packages/cli/src/claims.ts`), because it rests on the function's ensures
clauses, which no input document carries. Such a row relabelled
`unconfirmed` → `REFUTED` whose smt summary is re-summed therefore passes
`claimInvariants`; the combined report headlines the property REFUTED from
it (the witness is the row's own input and result) and fails its verdict.
Every other replayed row's confirmation is re-derived from its recorded
facts, the way the replay decided it, and a verdict word that disagrees is
a violation naming the row (`smt input: functions[i]: …`): a replay that
threw (`replayStatus` `thrown`) confirms, and a returned `no-fail` replay
confirms iff its recorded result is not a safe integer (`result.actual` is
neither an `{int}` within ±(2^53 − 1) nor `{negZero: true}`: `-0` is a safe
integer, as `Number.isSafeInteger` in the replay judges it). What is also bound around the word: a
REFUTED row has its replay record (input and result) and a `replayStatus`
that ran (`ok` or `thrown`), and every summary count is re-judged (a relabel
that leaves the summary as recorded fails, BDD-S51). Only the gate's
no-argument mode, which re-runs `analyze` on the corpus, rules a relabelled
`spec` row out.

**Structure first.** `claimInvariants` validates the shape of every record a
derivation reads (declarations, properties, judgements, theorems, assumed
entries, the levels as own keys of `claimLevels`, never a prototype member such
as `constructor`) before any derivation runs; a malformed document is a
located violation, never an exception (a defect of the checker itself would
still fail closed as one `claims: internal error` violation). `summary` may
hold only the claim levels, as own keys.

**Size limits.** The checker is total on the size of a document too: it never spreads
an array into a call (`push(...x)`, `Math.min(...x)` overflow the stack at about 120,000
elements, a 1.5 MB document), so an array of 300,000 elements at any position of the
five documents (claims, verify, smt, drt, divergences) is judged, not thrown on, and the
gate reports its violations. `recorded` (every value a message prints) is cut after 200
characters with a `...[truncated]` marker, so naming a 1,000,000-key object costs a
bounded walk. `ts-lean report` refuses an input document with an array longer than
`MAX_DOCUMENT_ARRAY` = 50,000 elements (the corpus has 327 declarations and 47 modules),
or nested deeper than 256 levels, with a located exit 2 naming the flag, the path and
the length, before combining anything.

**By design (D-08).** An `unconfirmed` headline (a counterexample the replay
did not confirm: an encoder bug, TSL-S8) is never a claim and is printed as
"not a confirmed bug"; it does not fail the combined verdict, and
`ts-lean analyze` exits 0 with it (it counts it in its summary and in the KPI
TSL-S8). Only a REFUTED, which carries its confirming replay record, fails.

**Exactness is not evidence (C08.12, T-CLAIM-07).** The solver says whether a
model avoided every havoc value (`exact`, EL-COMP-010 section 6), and the replay
spends that fact (EL-COMP-010 section 7: an exact counterexample is never
re-solved; one that execution does not confirm is an encoder bug, a havoc one
may be an over-approximation artifact; the reason records which). The evidence
`claims` judges therefore has no `exact` flag, and the level of a counterexample
rests on its replay alone: REFUTED iff the replay confirmed it (a havoc model
that real TypeScript confirms is a real counterexample), `unconfirmed`
otherwise, never BOUNDED, whatever the exactness. The embedded evidence record is
`{query, tier, replay}`; a `tsl-claims/1` written with an `exact` key in it is
accepted and the key is ignored.

Every property embeds the exact evidence it judged and a reference into its
source document (`smt:functions[3,4]`, `drt:functions[12]`,
`verify:theorems[7]`). `summary` counts the headlines per level (ASSUMED
counts entries), `findings[]` copies the D-06 replay findings
(`translation-divergence`, `harness`).

**Verdict and exit codes.** `verdict` is `pass` iff the verify and DRT
reports' own verdicts pass, no input violates `claimInvariants`, nothing is
stale, there is no contradiction, no REFUTED headline, no `fidelity-refuted`
boundary, no replay finding and every row's statuses agree with verify's
steps; `verdictReasons` lists each cause (empty iff `pass`). `ts-lean report`
exits 0 on pass, 1 on fail (the document is written) or when the combined
document violates its own invariants (an internal error: nothing is
written), and 2 on usage, an unreadable input or an input of the wrong
format.

**The gate (TSL-S8).** `node scripts/check-report-claims.mjs <tsl-claims.json>`
decodes the document, re-judges every level from the evidence it records
(`claimInvariants`: a PROVEN whose axioms include `sorryAx` or whose kernel
replay is missing, a REFUTED without a replay record (input and result) or
with a replay that did not confirm, a BOUNDED over a non-bounded query, a
TESTED with a divergence or K = 0, a forged contradiction, freshness, summary
or row status, a `pass` beside any cause of failure) and requires
`verdict` = `pass`; each violation is printed as `check-report-claims:
<located violation>` and the exit code is 1. With a path it cannot recompute
a TSIR hash from the document and says so (the hashes were not re-derived).
Without an argument it builds the corpus's combined report in a temporary
directory (`verify --gate`, `analyze`, `drt --profile pr`, `report`), extracts
the corpus afresh and requires every `modules[].tsirHash` to equal the hash of
the freshly extracted module and every row to equal verify's: a hash edited
in the document, or evidence produced for another TSIR, fails. It also requires
`analyze` to have compared with Lean: a counterexample whose oracle was
unavailable or died, one whose answer could not be judged, a translator that
threw, and a run that compared none at
all fail here, each with its functions, though `analyze` itself ends with 0
(EL-COMP-010 §7). A failing
sub-command fails the gate with its exit code and output; nothing is skipped.
Check step `90-report-claims.mjs` runs this mode.

**An intended refutation (T-CLAIM-10, C08.13).** The corpus carries one spec that
is false on purpose, `fixtures/apps/spec-claims.ts#grantIgnoringRevocation`
(its sibling `grantWhenAllowed` is BOUNDED(N)), so the combined report, analyze,
DRT and step 90 exercise a real REFUTED end to end. A refuted spec is a claim
about the program, not a tool failure, and the combined report records it as it
is: headline REFUTED with its confirming replay record, `summary.REFUTED` counts
it, and `verdict` is `fail` with the reason `<id>: spec is REFUTED` (`ts-lean
report` exits 1), with no format change (D-08). The gate's no-argument mode
judges that document with `checkCorpusClaims`: a `fail` whose every reason is
`<id>: spec is REFUTED` for an id of `CORPUS_INTENDED_REFUTATIONS` (declaration id
to why the spec is false) passes, and only when each listed declaration is
present, REFUTED, and has a counterexample whose TypeScript replay confirmed it
(`replay.confirmed`) with the Lean oracle agreeing (`replay.lean.k` = `agree`).
A listed declaration that is gone, no longer REFUTED or not agreed by Lean fails
the gate, so the exhibit cannot rot; any other REFUTED, and every other reason,
fails as before; a forged REFUTED without its replay record fails
`claimInvariants`. The path mode never applies the list: another project's
declaration of the same id is not the corpus's exhibit.
