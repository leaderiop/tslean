# ts-lean CLI

`pnpm ts-lean <command>` from the repository root, or
`node --experimental-strip-types packages/cli/src/main.ts <command>`.
`pnpm ts-lean <command> --help` prints the usage of each command.

| Command | Purpose |
| --- | --- |
| `verify` | Extract, translate, build, audit and report theorem status, for the repository corpus or for any project (`--project <tsconfig>`) |
| `drt` | Differential random testing: the same inputs in Node and in the Lean oracle, any divergence reported as a translator bug |
| `analyze` | SMT (Z3) counterexample search, every counterexample replayed in TypeScript and in Lean before it is reported |
| `report` | The combined per-property claims report, from the verify, analyze and drt reports |
| `extract` | One stage: a `tsconfig` project to TSIR |
| `translate` | One stage: TSIR to a Lean workspace |

[Getting started](./getting-started.md) walks through `verify` on a new
project. The sections below cover the Lean toolchain and the commands whose
behaviour needs more than `--help`.

## `ts-lean` and the Lean toolchain

`ts-lean verify` and `ts-lean drt` (and every check step that builds Lean)
run `lake`. It is found in this order, and the first hit wins:

1. `TSL_LAKE`, a path to a `lake` executable. If it is set and the file is
   missing, that is an error: it never falls through to another `lake`.
2. `$ELAN_HOME/bin/lake`
3. `~/.elan/bin/lake`
4. `lake` on `PATH`

Before the first Lean step the command asks the `lean` in the same folder as
`lake` for its version, in the repository, and compares it with
`lean-toolchain`. A `lean` of another version is refused: the kernel audit's trusted base is the running `lean`, so a `lake`
that ignores the pin (one not installed through [elan](https://github.com/leanprover/elan))
would audit against another toolchain. If there is no `lean` beside `lake`, that is an error. An elan
installation has both in one folder, and a link to its `lake` is followed; a script of your own that is named `lake`
is not, so set `TSL_LAKE` to the `lake` of the installation (`~/.elan/bin/lake`).

A missing or wrong-version toolchain exits **2**, names every place tried (or
the two versions), and writes no report. Install elan or set `TSL_LAKE`.

**Bounds and interrupts (`verify`, `drt`).** Every `lake` call has a bound,
1800 seconds by default (the same as `analyze`'s oracle build, below), so a
hung `lake` fails the run instead of hanging a CI gate. A call that outlives
it is killed: the `lake` the run started and its process group get SIGTERM,
then SIGKILL after two seconds. It is never a pattern kill. A bound above
2147483.647 seconds (2^31 - 1 ms, about 24.8 days, the longest delay Node's
timers honour) is accepted and clamped to that maximum, for every flag and
variable below and for `analyze`'s; a timeout then reports the clamped bound
(T-RUN-14).

- `ts-lean drt`: `--oracle-build-timeout <seconds>` or, when the flag is
  absent, `TSL_ORACLE_BUILD_TIMEOUT` (the names `analyze` uses) bounds the
  version check and `lake build tsl-oracle`. An expired bound exits **2** with
  `drt: oracle build timed out after <N>s` and writes no report.
- `ts-lean verify`: `--lake-timeout <seconds>` or, when the flag is absent,
  `TSL_LAKE_TIMEOUT` bounds every `lake` call: the version check, each
  `lake build`, the kernel audit and the theorem introspection. A version
  check that outlives it exits **2** (`verify: lean --version timed
  out after <N>s ...`) and writes no report. A `lake build` that outlives it
  fails the build step (`lake build <targets> timed out after <N>s (the lake
  it started was killed)`); the report is written and the exit is **1**.
- An invalid value of either flag or variable (not a positive number of
  seconds; fractions are allowed) is a usage error, exit **2**.
- SIGINT and SIGTERM are handled while `lake` builds, because the version
  check and the builds wait on it without blocking the process. The run kills
  the `lake` it started and the `drt --jobs` shard processes, and removes the
  directories it created: `drt`'s `tsl-drt-shards-*` in the temporary
  directory, and the generated `verify --project` workspace when this run
  created it (a reused `--workspace` is kept, but what Lake made in it in an
  earlier run is removed before the build). It writes no report and ends
  with the signal's own status (130 for SIGINT, 143 for SIGTERM in a shell).
  `verify`'s kernel audit and theorem introspection still
  block the process, and the `lake` they start runs in a process group of its
  own, so a Ctrl-C does not reach it. A signal that arrives during one is not
  lost: it is handled as soon as the call returns (when `lake` finishes, or at
  the latest when the bound kills it), and the run then ends the same way, by
  the signal, with no report and the directories it created removed. (With
  `--lake-root` that includes the copies of the packages, `tsl-lake-root-*` in
  the temporary directory; the copies that a build behind the wall reads are
  `tsl-build-*` there.) Lower
  `--lake-timeout` to shorten that wait. SIGKILL cannot be handled and leaves
  those directories behind; they are safe to delete.
- When a step of `verify` fails, the verdict is `fail` and the exit code 1, and the line of each
  theorem says what that means for it. A `sorry` or an axiom of yours takes `PROVEN` from the theorems
  that depend on it. A `//@` annotation that cannot be read takes it from the theorems whose statement or
  proof reaches that function. Any other failure takes it from every theorem: the line then says
  `UNPROVEN (nothing is established: …)`. A theorem that stays `PROVEN` in such a run says beside it
  that the run as a whole failed, and why.
- `verify` runs the code of a proof library behind a wall, made by `bwrap` (the
  package `bubblewrap`), on Linux with user namespaces and an x86-64 or AArch64 processor. It also needs
  `setpriv` and `nsenter` (the package `util-linux`) and the usual small programs of `coreutils`. A library that you give
  (`--proofs` with `--project`, or `--lake-root`) is built there, and its
  compiled files are opened there and nowhere else. What is behind it writes only the compiled files
  of the package that is built. It sees no file of yours but the sources, no
  variable, no network and no other process, and when a call ends every process of it ends.
- Until 2027-01-01 the wall let one thing through: a file or folder that the program which starts `verify` had left open for it,
  which happened only with some of the numbers above 15. The code of the library could read it and change it, and reach what lies in such a folder. Now the
  code gets nothing that is open but the two outputs that `verify` reads and an empty input, and it is not started where anything else is open.
- When `verify` is stopped, the code of the library ends with it: at Ctrl-C, SIGTERM and SIGKILL, and when
  `--lake-timeout` has expired. Until 2027-01-01 it could go on until it ended by itself: on Ubuntu 26.04 at any
  time, on Fedora 44 when that happened at the very start of a build (T-P6-816).
- What `verify` says of a proof library comes from no program that opened a compiled file of it (since T-P6-474). A
  compiled file is made by the code of the library, and can steer a program that opens it. So a small program opens
  these files behind the wall and writes the declarations as plain data. Another one, which never opens such a file, checks
  the form of that data strictly and hands it to Lean's kernel, which checks every proof. When one of the two
  ends with an error, the audit step fails and nothing is claimed. The library alone says where a declaration stands, in which
  module, what a module imports and how many entries an extension has. No theorem holds because of that, and an import that your sources
  do not lead to is refused. Of ts-lean itself a library can import `TsLean` and what that imports, and not its examples, its tests or
  the corpus: these have no committed hash, and the build step names the module. This does not protect from code that ran with your rights
  before `verify` began, in an editor for example: that code could have changed `verify` itself.
- What was built behind the wall stays in `~/.cache/ts-lean/builds` (1 GiB at most). A
  later run with the same sources, the same Lean and the same repository takes it from
  there instead of building it again. You can delete the folder at any time, and with
  `TSL_BUILD_STORE=off` nothing is taken from there or kept. When something else
  keeps a build from staying, `verify` says so with the reason in one line on standard error. Library code
  that asks for the time, a random number or something of the system while it is built
  is not asked again then.
- Two runs at the same time. Lake has no lock, so on Linux the builds of `ts-lean` wait for each other, by `flock`, while
  they write into the same folder: a workspace, or a library that two projects use and that is not built
  yet. When it is built, both runs go on beside each other. One that waits longer than 10 s says for whom on
  standard error. A plain `lake build` of yours does not take this lock, and where there is no `flock` nobody does:
  then a build can fail because a compiled file was gone, and `verify` says that this is no word about the project.
- Lean's compiled files. `lake` builds a module again when its source changes, and never
  looks at a compiled file that lies there already. So `verify` compares each one that
  Lean loaded, outside the Lean toolchain, with the hash that its build wrote beside it. A damaged file, or one that
  another source gave, fails the audit step, which names the folder to remove. **This finds
  damage and stray changes. It does not find a change by somebody, or by a program, that
  writes the hash beside the file as well.** For the compiled files of `TsLean` and of what it imports it does, since T-P6-474: their
  hashes are committed, and where one differs `verify` builds `TsLean` again in a folder of its own and compares. When you changed
  the sources of `TsLean` there is no hash, and `verify` says so after the verdict. It also does not find what was built from a
  wrong file and stayed, once somebody put only that one file right: so remove the whole
  folder that the message names. `drt` and `analyze` ask a compiled
  program, `tsl-oracle`, what Lean answers. They compare it in the same way, with the files
  that it was linked from, and with the same limits. Where one differs, `drt` ends with 2 and `analyze` with 5;
  nothing is compared and no report is written. A program that you name with `--oracle` is yours, and is not looked at. Whoever can write in `.lake/build` of the
  repository can so change what `verify` says. If you doubt what is there, remove
  that folder: the next run builds everything from the sources.
- Where the wall cannot be made, `verify` says why and builds nothing. This is so
  on macOS and Windows, on a system that does not let you make user
  namespaces, as many containers, and on Linux with another processor than x86-64 and AArch64. `docs/getting-started.md` says where it was
  tried, and what can be done on Ubuntu 24.04.
- `--trust-proof-build` builds the library there all the same. **The code of its packages
  then runs with your rights and can change everything that you can,** ts-lean and Lean
  themselves included.
  A theorem that passes is then `CONDITIONAL`, not `PROVEN`: it holds if the
  build code of the listed packages is honest (`a:proof-build`). `--gate` refuses
  the flag. Such a run removes the compiled files of the `--root` repository at
  its end, and the next command builds them again. It needs the right
  to write there, and is refused without it. While it runs, no other
  `verify` or oracle build begins; one that had begun before ends with an error and
  claims nothing. After a killed one the next command removes them first; after a restart
  of the system, or from another container, it cannot tell, and says what to remove. A process
  that the library leaves running can still write there afterwards. All this holds for
  `~/.cache/ts-lean/builds` too, whatever `TSL_BUILD_STORE` says: such a run leaves it empty.

**The level of each declaration.** `verify` says how far each function and constant got: `L0` seen (refused, or
rejected by Lean), `L1` partial (it uses a built-in that Lean knows nothing about, such as `toFixed`), `L2` modelled, `L3`
tested (Node gave the same answers), `L4` safe (the model cannot stop in it), `L5` proved (a theorem about it is PROVEN). Each level holds all
below it, and the row says what stops the next one. In a project the highest is `L2`, since `verify` runs nothing in Node there.

**The score.** `verify: TSL-C3 (D-32)` says how many of the functions, constants and own members of classes are at `L3` or above. A
member that a class only inherits, a type and a re-export are not counted, and each member of a refused class is counted as not
reached. A generic function counts once, at the lowest level of the types it is called with. Before the number the line says
`NOT VALID` while ts-lean itself is known to prove a false statement about some program: the score then says nothing. `NOT KNOWN
TO BE VALID` means that `verify` knows of none, and does not read the list of open tasks. The line `TSL-C3 (H-15)` is an older count: what Lean accepted, types included.

**A function that Node refutes.** For the repository's own corpus `verify` reads the DRT report
`.reports/tsl/drt/pr.json`. Where Node answered otherwise than the model, each theorem that is
about the function, or about one that calls it, stands as `PROVEN OF THE LEAN MODEL ONLY, REFUTED
BY NODE in <function>`, and the verdict is `fail` (exit 1) though every step passed. A refuted function that no
theorem rests on is listed, and fails under `--gate` only. A project has no DRT report, so none of its functions is
compared, and `verify` says so.

**An error of ts-lean itself (`translate`, `verify`, `drt`, `analyze`).** When
the translator meets an error of its own in a function, a constant or a type, it refuses
that declaration with `TSL-E599`, prints `ts-lean internal error: TSL-E599
<declaration>: <what happened>` on standard error, and goes on. The command then
exits **4**, also where a refusal would let it pass: `verify` fails its translation step and
writes its report, `drt` compares nothing. An error of the front end during `verify` ends the
same way. More than 20 such declarations, or an error
outside of any declaration, end the translation: the command prints `ts-lean internal
error: <where>: <what happened>`, where the place is a declaration, a module or a file,
and exits **4** too. This is a defect of ts-lean, so please report it. Where the message says that the stack ran out, a larger stack (`node
--stack-size=<KB>`) can help.

**An annotation that is not read (`verify`).** A `//@` line that `ts-lean` cannot read
or attach (`TSL-E260` to `TSL-E263`: it does not parse or type-check, it calls a
function, it stands above a declaration that was refused) says nothing about your
program. `verify` names each one in its output and in the report, fails its extraction step
and exits **1**, also when every theorem is PROVEN; the steps after it still run. A
function with one such line is taken without any of its annotations. A comment that does
not begin its line (`f() //@ ensures …`) and one in `/*@ ensures … */` are not read either, and
are named in the same way (`TSL-E261`). So is a contract above a class, a field, a member of
an object literal or of a type, a function with type parameters, and a signature of an
overloaded function: write it above the implementation. So is one in a declaration file
(`.d.ts`) of your project, of which nothing is extracted; those of packages are not looked at.

**A contract in the words of a comment.** `/** @requires n >= 1 */` and `// @requires n >= 1`
are no contracts for `ts-lean`: one begins with `//@`. `extract` and `analyze` name each with
its place (`TSL-E264`), and `verify` counts them and gives the first five places. No command
fails for it, since it can be a remark. `analyze` confirms no counterexample of a function
whose comment has a `@requires`, also in prose (`@requires a positive number`), because the input can be
one that you do not allow; the row quotes the comment. The name of a module and nothing else
(`@requires module:x`, the tag of JSDoc) is not taken for a contract. Once the function has a
`//@ requires`, a comment that says the same counts no more, and neither does prose without a
number, a sign or the name of a parameter.

**A run without a result (`extract`, `verify`, `analyze`).** The front end asks a
TypeScript process of its own. When that process is ended from outside, runs out of
memory, or crashes, no answer of the run counts: the command prints `error: no result:
the TypeScript process was ended from outside, ran out of memory, or crashed; run it
again. If it says so again, TypeScript itself fails on this project` on standard error
and exits **5**. It writes no TSIR and no report. One such run says nothing about your
project; when each run ends so, TypeScript fails on it. A Ctrl-C reaches
`ts-lean` too, which then ends with the signal's own status. `analyze` also ends so when
the Lean program that it would ask is not the one that its build made; the line then
names the folder to remove.

`verify` also ends so when another build changes the compiled files while it reads them: it looks again
for 3 seconds, then names the folder and a file and exits **5**. Start it again when that build has
ended. The same holds for any other error of the system, such as a full disk. An error in `ts-lean` itself
that nobody expected exits **4**, with the stack on standard error. So exit **1** of `verify` always comes with a
report whose verdict is `fail`, or with a refuted claim under `--gate`. A report
or digest of an earlier run at the paths you gave is removed, also when Lean is missing: when there is one at the end, it is
of this run. A file that can be written but not removed is emptied instead; when that fails too, the run exits **5**
and says that the old one is still there. `drt` exits **5** too when another build changes the files of its oracle. Only a usage error (exit **2**, such as an unknown flag) removes nothing.

## `ts-lean analyze`: replay on the real TypeScript and the Lean oracle

`ts-lean analyze [--bench] [--project <tsconfig>] [--out <file>] [--depth n]
[--timeout ms] [--oracle <exe>] [--lean-replay auto|off] [--root <dir>]
[--oracle-build-timeout <seconds>] [--keep-workspace]
[--value-limit <characters>]` solves each
function's queries and replays every counterexample before it is reported
(a replay is the only way to REFUTED). Every replay attempt asks **both
sides**, the real TypeScript and the Lean oracle; the Lean side adds
information and never changes a verdict.

A row is REFUTED only with values that a caller can pass: `1` or `2` for a parameter
of the type `1 | 2`, a text that begins with `x` for `` `x${string}` ``, also in a record, a
list or an argument of a constructor. Where `ts-lean` cannot tell which values a type has (a
branded text), the row is unconfirmed and names the value and the reason. The same
holds where a `//@ requires` was not read: such a function is not run, such a constructor
or static method is not called to make an object, and the row names it. When it is not
clear whose contract a line is (it stands above a type or a value, or at the end of the file),
this holds for each function of the file: move or repair the line. A constructor or static
method that can run a function with a `//@ requires` makes no object either.

`//@` lines are read above a function, a constructor, a method, a static method and an
accessor (comments can stand between). They name the parameters and `__result`; the object
of a method (`this`) and the fields of a result cannot be named. An object is made only by a
call that the `//@ requires` of the constructor or the static method allows.

- `--oracle <exe>` is the oracle every replay asks, in every mode: an
  executable, or a `.mjs`/`.js` script run under node (the test seam for a
  fake one; a fake that does not know the seeded functions answers them with
  a harness finding). A path that does not exist, or a file that cannot be
  executed, makes every Lean side `skipped: "oracle unavailable: oracle could
  not start: ..."` (the oracle never ran); an oracle that starts and dies is
  `outside: crash`.
- Without `--oracle`, the oracle is built from exactly the program being
  replayed, through the Lean toolchain above, **once per run and lazily** at
  the first replay that can reach it (so nothing is built when no
  counterexample reaches replay, and `--lean-replay off` builds nothing):
  - corpus mode (no `--project`): the repository's own `tsl-oracle`
    (`lake build tsl-oracle` in `--root`);
  - `--project <tsconfig>`: the translation of the analyzed program (every
    module, as one program), written with its generated oracle into a
    temporary Lake workspace (the generated workspace of `verify --project`,
    with a `tsl-oracle` executable stanza) that requires `--root` for
    `TsLean`; `lake build tsl-oracle` there. A function the translator
    refuses is skipped with the translator's reason;
  - `--bench`: the seeded bench functions, translated together and built in
    a workspace of their own. A run with both `--project` and `--bench`
    builds two oracles, each lazily.
- If an oracle cannot be built (no toolchain, the wrong Lean version, a
  program the translator refuses, a Lean error in the generated code), every
  Lean side that needed it is `skipped: "oracle unavailable: <first
  error>"` and the run goes on (exit 0, verdicts unchanged). So exit 0 does
  not say that Lean was compared; the terminal does, after the results:
  `analyze: Lean was compared on N counterexamples: A agreed, D did not`, or
  `analyze: LEAN WAS NOT COMPARED on M of N counterexamples` with one line per
  cause (how many, which functions, why, what to do), the same for the bench,
  and `analyze: NOT ANALYZED` with what the front end refused, and with the
  corpus's modules outside `apps/`. A translator that stops on the program is a
  fault of ts-lean: `analyze` says `INTERNAL ERROR OF TS-LEAN` with the
  functions it then read from the TSIR alone, and records it as
  `summary.translatorFailure`; `verify` and `drt` fail. `ts-lean report`
  prints the same lines from the `--smt` document, before its verdict, which
  does not depend on them. A scratch
  directory never appears in the report (it reads `<workspace>` or
  `<bench>`).
- **The build is bounded.** Each `lake` call of an oracle build (the version
  check and `lake build tsl-oracle`) has a bound: 1800 seconds by default
  (about thirty times a cold build on a loaded machine), set by
  `--oracle-build-timeout <seconds>` (a positive number, fractions allowed) or,
  when the flag is absent, by the environment variable
  `TSL_ORACLE_BUILD_TIMEOUT` (seconds; an invalid value is a usage error, exit
  2, as is an invalid flag; a value above 2147483.647 seconds is clamped to
  it, as above). A build that outlives it is killed (the `lake` the
  run started and its process group, SIGTERM and then SIGKILL after two
  seconds; never a pattern kill) and every Lean side that needed it is
  `skipped: "oracle unavailable: oracle build timed out after <N>s"`, with the
  exit status, verdicts and report of any other unavailable oracle (the
  report is deterministic: `<N>` is the bound as given).
- **Interrupts.** The build runs without blocking the process, so SIGINT and
  SIGTERM are handled while it runs: the run kills the `lake` it started,
  removes every `tslean-*` workspace and scratch directory it created
  (`--keep-workspace` keeps the generated oracle workspaces, as at a normal
  end), writes no report and ends with the signal's own status (130 for
  SIGINT, 143 for SIGTERM in a shell). SIGKILL cannot be handled and leaves its
  `tslean-*` directories in the temporary directory, which are safe to delete.
- `oracleBuildMs`: the one-time build is timed apart in
  `<out>.timings.json`, as `oracleBuildMs` (corpus and `--project`) and
  `bench.oracleBuildMs` (`--bench`). It is never in the report and never
  inside any function's or bench entry's `ms`, so the TSL-E5 median stays
  the replay time. That time now covers the Lean side as well as the
  TypeScript side of each replay (the bench median moved from about 86 ms,
  TypeScript only, to about 180 ms): compare it only with runs of this
  version.
- `--keep-workspace`: the generated workspaces (`--project`, `--bench`) are
  temporary directories removed when the run ends; with this flag they and
  their `.lake` are kept and stdout names each (`analyze: oracle workspace
  kept: <dir>`). A later run never reuses a kept workspace: it always
  generates a new one.
- `--root <dir>`: the repository providing `TsLean` and `tsl-oracle`. Default,
  here and for `verify` and `drt`: the repository that this `ts-lean` belongs to,
  whatever the working directory is. **Name only a repository that you trust:** its
  `lakefile` and its `lean-toolchain` are run with your rights, outside the wall.
  `drt` takes `--out`, `--tsir` and `--pin` from that repository too, not from the
  working directory.
  A directory without a `lakefile.toml` is not fatal: every Lean side is
  `skipped: "oracle unavailable: --root <dir> has no lakefile.toml (it must be
  this repository, which provides TsLean)"`. The corpus itself is read
  relative to the working directory (`fixtures/`), so a corpus run starts at the
  repository root; `--project <tsconfig>` runs from anywhere.
- When a Lean side is skipped for more than one reason, `analyze` names the
  argument with no `tsl-value/0` form (`argument <name> (<path>): <why>`) before
  the translator's refusal (`no oracle entry: <refusal>`): its report is per
  argument and the argument is the more specific reason for the attempt.
  `ts-lean drt` reports the refusal first (its report is per declaration; spec
  010 section 7).
- `--lean-replay auto|off` (default `auto`): `off` skips the Lean side of
  every row with the reason `disabled`; the TypeScript replay still runs. Any
  other value is a usage error (exit 2).
- `--value-limit <characters>` (default 20000, at least 100) is how much of one
  value stands in the report and on stdout. A large value has each equal part
  written once: `{"shared": {"slots": [...], "root": ...}}` in the report (the
  oracle reads it back whole, so a `request` line can be sent again), and
  `{a: part0, b: part0} where part0 = {v: 0}` on stdout. One that is still longer
  is cut, `{"cut": {"begins", "written", "of", "sha256"}}` in the report and
  `... (cut: 20000 of 81234 characters, sha256 1a2b...)` on stdout; a higher
  limit writes the rest. The hash is of the whole value, so two that begin alike
  do not look equal. A cut value cannot be sent to the oracle: it is refused. Every replay runs on the whole value.

A report over 100,000,000 characters leaves the large values of its last rows
out, and a line on stdout says for how many rows. A report that cannot be
written gives exit 1 and a line on stderr; the findings are printed all the same.

The report is `smt-analyze/4` (no timestamps; byte-identical across runs):

- `modules`: `[{path, tsirHash}]`, one per analyzed module, sorted by path.
- On a row whose input holds an object of a class, after `input` and
  `defaulted`: `made`, `[{at, call, from}]` or `[{at, literal}]`. `at` is the
  place of the object (`y`, `r.v`), `call` the JavaScript that makes it (`new
  V(3)`, `V.of(3)`) and `from` the module of each class in it. `literal` names
  a class with public properties only: no call was found, and the input holds
  an object literal, which TypeScript takes for that class. An object that no
  call gives is not run, and the row is unconfirmed.
- On every REFUTED or unconfirmed row, after the existing `result`:
  - `lean`: `{k: "agree"}`, `{k: "diverge", kind, ts, lean}`,
    `{k: "outside", reason}`, `{k: "harness", detail}` or
    `{k: "skipped", reason}`. `diverge` holds exactly when the row has a
    `translation-divergence` finding (a TypeScript timeout against a Lean
    value is `outside`, reason `timeout/ok: ...`); a stray answer line from
    the oracle is `harness`. A skip names why (`no oracle entry: <the
    translator's refusal>`, `argument <name> (...)` for an argument with no
    tsl-value form such as `u: bigint`, `oracle unavailable: <first
    error>` (or `... oracle could not start: <message>`), `disabled`);
  - `findings`: every attempt's `translation-divergence` (the TS and Lean
    sides disagree at an attempted input: a translator or model defect; it
    carries the tsl-value/0 `args`, the oracle `request` line and `replay:
    "pnpm ts-lean drt --only <declaration id>"`), `harness` and `fault`
    entries;
  - `replayStatus`: `ok | thrown | outside | failed | timeout`, the TS side
    of the replay, the only field to branch on (`reason` is prose);
  - `faults`: `[{message, afterCall}]`, present only when the replay left
    runner faults (an unhandled promise rejection or an uncaught timer
    exception of the module). A fault never changes the verdict or the exit
    code, and a fault the runner observes is printed with its replay. The
    runner observes a fault raised before the call's reply, or by a timer or
    I/O request the module still holds when the call returns and that
    completes within 100 ms of the start of the settle (a settle bound; a
    chain of timers whose total exceeds it is cut). The settle never changes
    the call's outcome: a timer that exits or blocks the worker leaves the TS
    side `returned` and is a fault. A timer or request that completes later,
    something other than a timer that the module `unref()`s (a socket, a child
    process), and anything raised after the replay ends are NOT observable: a
    module that leaves only such a fault carries none.
- `summary` gains `translationDivergences`, `leanSkipped` (rows per skip
  class), `leanOutcomes` (rows per Lean side, every key present) and
  `leanOutside` (`outside` rows per reason, so an oracle that crashes on every
  attempt shows), `replayOutside`, `replayFailed`, `replayTimeout` and
  `replayFaults`. They count the function rows only: the `--bench` entries'
  Lean skips are not in `leanSkipped`.
- On `--bench`, every `bench.entries[i]` names the seeded function it judges:
  `module` (`bench.ts`) and `fn` (the declaration id is `v:bench.ts#<fn>`),
  beside `bug`. A report with an entry that names a function the bench does
  not have, another module, a repeated or a missing function is refused by
  `ts-lean analyze` itself and by `ts-lean report` (a located violation).
  An `smt-analyze/3` report is not read: regenerate it with `ts-lean analyze`.

stdout prints one line per finding under its row: `  translation
divergence [kind]: TS ..., Lean ...  input {...}  request ...  replay: ...`,
`  harness finding: ...` and, for a fault, `  fault: <message>`.

How often your function runs: `ts-lean drt` calls the real TypeScript, so a
function that writes a file or asks a server does so. A case is one call, made
once. It is made again on purpose in three places, each on fresh processes: a
case that timed out or crashed runs once more with six times the budget (after
three cases with no end, the others are not, see below); a
divergence is confirmed on its first case (and once more when that times out);
and it is then shrunk, which calls the function with smaller inputs until none
diverges (EL-COMP-009 §8.5). An `async` case that timed out while a timer of an
earlier call was pending is made once more before that, with the same budget: an
answer there shows that the timer was the block, which is a runner fault. Two
limits: an `async` function that needs nearly the whole `--timeout` can be
reported so beside a harmless timer (a longer `--timeout` ends that), and a
block by something else that the module `unref()`s (a socket, a child process)
is not seen while an `async` case waits. A module
whose functions change its own state gets a fresh worker for each call.
Known limit: nobody looks inside a function that the program declares and does
not define (`declare function`, a package). When it keeps state between calls,
later cases of the module may see it, and each case is not judged alone.

`ts-lean drt` fails the gate for a module that leaves a runner fault: a
divergence of kind `fault` whose reason names the message (EL-COMP-009 §8.3),
under the same observability limit (a fault raised before a reply or within the
100 ms settle bound; a later timer is not observed). The fault is reported for
the function whose call left it, also when it comes while another one runs. A
fault that belongs to no call, for example of a timer that the module starts
while it loads, may be anybody's: the other functions of that module are then
not judged, and none of their cases counts as agreeing. A module that still
holds a pending timer or request at the bound gets a `drt: warning:` line
(`<module>: still holds N pending timer(s)/request(s) after the 100 ms settle
bound; a fault they raise later is not observable`; not for what Node does not
list, as above) and the `drt:` summary line
counts such modules; it changes no verdict. `totals.divergences`
counts cases, so the `drt:` summary line adds `(+ N runner fault(s) ...)` when
the gate failed through fault records.

A function that does not end is tried with the timeout (5 s) and then with six
times as much. After three cases of one function had no end, its other cases get
a tenth of the timeout, and those that still have no answer are counted as
having no end without a second try. A `drt: warning:` line says how many
(`cutShort` in the report). `--full-limits` gives every case the full time. With
`--pin` the run fails when a function has more such cases than the pinned report,
because a model failure could be hidden in one of them.

Node cannot stop every function: one that calls `JSON.parse` on a large text
again and again goes on when it is told to stop. `ts-lean drt` and
`ts-lean analyze` then run nothing more of that module beside it. In `drt` each
case left is a harness failure that names the call that goes on, so the gate
fails; in `analyze` such a replay confirms nothing. The process ends all the
same, with its usual exit code. Before Node 22.15, and on Windows, Node cannot
give that code while the function goes on, so the process ends itself: exit
**137** in a shell (**1** on Windows), also where 0 would have been right, as
for `analyze`. The report is complete: it was written before. A line on stderr
says why, and which exit code the run would have had
(`This process ends itself with SIGKILL: ... Its exit code would have been 0.`).
The same can happen, on these systems only, when nothing goes on for good: the
machine must then have kept a thread that was told to stop from running at all
while the rest of the process used 10 s of processor time.
With `drt --jobs N` the shard processes do this and the run itself ends with its
usual exit code; a shard that is ended by anything else fails the run, by its
number.

The timeout of the Lean side is processor time of the oracle and of every
process it starts, so `--oracle` may name a script. An oracle that has its work
done elsewhere (a container, a service) shows no processor time: a case without
an answer then ends the wait after 60 s, as a harness failure that says so.
The start of the oracle is not part of the timeout of a case: it has 60 s of its
own, and an oracle that needs more is a harness failure too ("the oracle did not
start in time").

The last line says how much was compared: `drt: PASS: compared 142 of 173
extracted exported functions`. A function is compared when at least one of its cases has an
answer in Node and in Lean. Each one that did not run is listed with its reason,
and so are the modules in which nothing was compared. When no exported function
was compared and nothing failed, the run prints `NOTHING COMPARED` and exits 3:
it says nothing about the translation. The same holds when `--only` names a
declaration that is not exported, or when the front end refused something and no
exported function is left. Only for whole modules that export nothing at all does
the run print `NOTHING TO COMPARE` and exit 0. What the front end refused is in no number; a line before the last says how many
functions and constants that is.

A parameter that is declared with an Effect schema gets its inputs from that schema, which is code of your
program. So a `PASS` with such a parameter holds for a module that does not work against ts-lean on purpose: one
that does can choose the inputs for which both sides agree. The run prints a line that starts with `drt: not shown:` then. A schema
that gives (nearly) one value again and again, for a type that has more, fails the run. So does one whose type is `string` and that really takes one
text only: declare it as a literal (`Schema.Literal("a")`), and its type says that there is no other.

## `ts-lean report`: the combined per-property claims report

```
ts-lean report --verify <tsl-report/1> --smt <smt-analyze/4> --drt <tsl-drt-report/2> [--divergences <file>] --out <file>
```

Reads the three evidence documents (`ts-lean verify --gate --report <file>`,
`ts-lean analyze --out <file>`, `ts-lean drt --profile pr --out <dir>` whose
report is `<dir>/pr.json` and whose `divergences.json` is the optional fourth)
and writes the canonical `tsl-claims/1` (EL-COMP-013 section 7). For every
declaration it prints the spec (BOUNDED(N) or REFUTED), the fidelity
(TESTED(K, seed) or REFUTED), the theorems (PROVEN) and the trust points
(ASSUMED), each with the evidence it was judged from. It refuses evidence
produced for another TSIR (stale, per module), lists contradictions and the
`fidelity-refuted` boundary, and fails its verdict on any of them. A theorem
about a function that was never compared with Node stays PROVEN and gets the
boundary `not-compared`: it holds of the Lean model, which nothing checked
against your TypeScript there. So does one about a function whose comparison
says nothing: a harness failure, a divergence that did not come again, or a timer
that its module still held at the end. One that may be true only because the model
stopped gets `stop-unseen`; the command names each of them. Two runs on
the same inputs write identical bytes. The `bench.entries` of an smt report made
with `--bench` are checked (a forged entry fails the verdict) but not listed: the
seeded functions are not declarations of the verified program (EL-COMP-013
section 7).

**What a theorem is given.** `` PROVEN · for every `n : Nat` · under 2 premises: `n < 5`, `0 ≤ n` `` says that the theorem speaks of each `n`
for which both hold, and of no other. A type or a premise of more than 80 characters stands there by its name; the report has it in `inputs`.
`theorem T SAYS NOTHING: its premise … can never hold` means that Lean proved that nobody can give all of these, so the
theorem is true of any program. Without that line the premises may still contradict each other: read them.

**What a theorem rests on.** Beside each theorem stand the trust points it needs. `a:unwritten.<name>.<n>` says that nothing the front end
could not follow writes the constant `<name>`: no code outside the program, and, in an entry of its own, no function that a value could
hide although its type shows none, by a cast for example, and no object in the place of a text (`s.replace(R, "")` with `s: string`). That
entry names the places where only a type says what a value is. Such a theorem is not void, but it holds only as long as the entry does;
look at the places it names. Where the source itself shows the value (`"a".replace(R, "")`), the entry is not made. Where a type itself admits a function (`any`, an object
with a member of that name), nothing is assumed and the constant is refused (`TSL-E244`).

| Exit | Meaning |
| --- | --- |
| 0 | the combined verdict is `pass` |
| 1 | the verdict is `fail` (the document is still written, each reason is printed), or the document violated its own invariants (an internal error, nothing written) |
| 2 | usage, an unreadable input, or an input of the wrong format (a `tsl-drt-report/0` is answered with `regenerate the report: ts-lean drt --profile pr --out <dir>`) |

**The gate.** `node scripts/check-report-claims.mjs <tsl-claims.json>` re-judges
every level of that document from the evidence it records and exits 1 on any
violation (a PROVEN depending on `sorryAx`, a REFUTED without a confirming
replay record, a stale module, a forged row status, ...); it says that the TSIR
hashes were not re-derived. A malformed document is a located violation, never an
exception (a value nested deeper than 256 levels is one violation, and `ts-lean report`
refuses an input document that deep with exit 2; likewise an input with an array of more than 50,000 elements, the corpus has 327 declarations; the gate itself judges any width and truncates a printed value after 200 characters), and a theorem's `about`, `boundaries` and `assumed` are bound to the
rows and the register (EL-COMP-013 §7). Without an argument it builds the corpus's report
in a temporary directory (`verify --gate`, `analyze`, `drt --profile pr`,
`report`), recomputes each module's hash from a fresh extraction, compares every
row and theorem (trust lists included) with verify's, requires that `analyze` compared its
counterexamples with a Lean oracle that was there, and checks the result; check step `90-report-claims.mjs` runs that mode in `pnpm check`
(it needs the Lean toolchain, like `verify` and `drt`, and takes about half a
minute on a warm build).

## Legacy effect-lean commands

The original effect-lean pipeline (`src/cli.ts`, ELIR, `lean/EffectLean`) is
still built and checked by `pnpm check` until the cut-over phase (P7)
removes it. Run it with
`node --experimental-strip-types src/cli.ts <command>`.

| Command | Purpose |
| --- | --- |
| `extract <fixture.ts>` | TypeScript → ELIR (`elir/0`) |
| `emit <elir.json>` | ELIR → core-Lean module (deterministic; no Mathlib) |
| `map <fixture.ts>` | source-span map (`el-map/0`) — definition ↔ source-line traceability |
| `check <fixture.ts> --proof <proof.lean> [--prelude <lean>]` | concatenate Generated + prelude + proof, compile with Lean, report `el-check/0` (theorem status + axiom base + proofSpan) |
| `report <fixture.ts> --proof <proof.lean> [--validate] [--out <dir>]` | verification report (`el-report/0`) with the §17 P4 fields: verified property, assumptions, external contracts, excluded behavior, model/toolchain/revision |

A check unit = generated model ++ optional prelude ++ hand-authored proof.
`--prelude` is repeatable (shared libraries such as `lean/EffectLean/Core.lean`).

The gates of `pnpm check` are listed in
[scripts/check-steps/README.md](../scripts/check-steps/README.md).
