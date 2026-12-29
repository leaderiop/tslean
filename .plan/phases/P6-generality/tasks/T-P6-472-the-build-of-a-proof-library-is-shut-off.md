---
id: T-P6-472
title: "The build of a proof library is shut off where the system offers it, and what a build ran is known from what Lean elaborated: code of a library can stay behind and replace the report, and a macro runs code that the audit does not find"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2026-12-28T06:06Z
size: L
priority: critical-path
depends_on: [T-P6-465, T-P6-513, T-P6-515]
human_gate: null
touches:
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/lakefile.ts"
  - "packages/cli/src/lean/kept-library.ts"
  - "packages/cli/src/lean/package-copy.ts"
  - "packages/cli/src/lean/workspace.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/proof-build.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/drt/test/clock-reads.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "spec/process/definitions-of-done.md"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/**"
  - ".github/workflows/check.yml"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "scripts/check-lean-seam.mjs"
  - "scripts/check-report-claims.mjs"
  - "scripts/check-steps/89-generality-proofs.mjs"
  - "spec/changes/CCR-EL-498.md"
  - "spec/components/013-tsl-report.md"
  - "tests/generality-proofs-step.test.ts"
  - "vitest.config.ts"
  - ".reports/tsl/verify/report.json"
  - "scripts/check-gate-readers.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-readers.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-498
---

# T-P6-472 — The build of a proof library is shut off

> **Filed 2026-12-28T05:18Z under PROTOCOL §16** (O1) by obj-O2, on the coordinator's order, from the review of T-P6-465 by a23725fad9c9aea9e. It does not hold up T-P6-465, whose entry `b:proof-library-build` names both.

## Goal
Code of a proof library cannot change what `verify` reads or reports, where the system can prevent it; and the report says whether it did.

## Why
Both were run by the reviewer on T-P6-465, with every step passed and no finding:
1. A process that the build leaves behind waits for the introspection, reads the value of the run and the path of the report from `/proc/<pid>/environ`, and puts another file there: `P.fermat : False` is PROVEN.
2. `macro "go " x:doSeq : command => return ⟨.node .none \`Lean.runCmd #[.atom .none "", x]⟩` makes a `run_cmd` without its word in the source. A refused name is made with `mkIdent ("Lean.add" ++ "Decl").toName`. The audit looks for words, so it finds neither.

## Read first
- `spec/components/013-tsl-report.md` §3 *What a proof library can change*; `packages/cli/src/lean/{inspect,adapter,helper-watch,source-scan}.ts`; the rows with `GO` in `packages/cli/test/library-takes-no-part.test.ts`

## Instructions
Study first, and put the result here before anything is built.
1. **The build is shut off.** No process outlives it; it can write only its own build folder; it sees neither the value of the run nor the report. On Linux with user namespaces, for example; elsewhere at least its process group is ended (a process that calls `setsid` leaves that). The report says which of the two applied.
2. **What a build ran.** Find it from what Lean elaborated (the info trees, the kinds of the command syntax, the extensions of the compiled module) and not from words in the source, or say why that cannot be done. The library runs in the same process as the elaborator, so say what it can hide there.
3. The generated library and the programs of ours get the same look: what do they need to write and see?

## A wrong result that is possible on main: the library that is kept between runs
Shown on f12e8b120 with the real command and a copy of the repository as `--root` (2026-12-28, obj-O1). The compiled files of TsLean and of the generated corpus in `--root` stay from one run to the next, and the code of a proof library runs with the rights of the user while it is built.

1. The program of an innocent project is `return Number.isFinite(n)`, its theorem `known (JsNum.int 2) = pure false`. First run: Lean refuses it, verdict `fail`.
2. The proof library of another project replaces `TsLean/Num.olean` of the copy while it is built, by one of a source where `isFinite` is always false. This run ends with `fail` and says that the file was changed.
3. The innocent project again, nothing in it changed: `P.t` PROVEN, the audit clean, the verdict `pass`. In Node `Number.isFinite(2)` is true.

A change that breaks a lemma of the library is found by the replay (tried with the multiplication). `isFinite` has no lemma.

The way is settled below, in the design of 2026-12-28.

## Acceptance criteria
- [x] The program above, against a copy of the library in a folder of the test, never the real one: behind the wall the copy is not changed; the same with the second run under `--trust-proof-build`, ended or killed. The third run refuses the theorem each time — `npx vitest run packages/cli/test/kept-library.test.ts`: exit 0, the row "is believed by no later run", three ways, on copies of the library
- [x] The study: for each way, what it stops, on which systems it is there, and its cost for a build — in the handoff log, 2026-12-28T06:23Z
- [x] Rows with a real `verify` for both programs of *Why*, red before the change — the same row, and "what a library does while it is built" in lean-wall.test.ts. Each does its harm in the leg without the wall; with v1, v2 and v3 below they are red
- [x] Three rows, each shown to do its harm without the wall first, with harmless marks in a folder of the test: a library that changes the toolchain, `node_modules` or our program; one that leaves a process behind; one that asks `systemd --user` to start something — `npx vitest run packages/cli/test/lean-wall.test.ts`: exit 0, the row "what a library does while it is built": the same library first behind the wall, then trusted, where it changes the three files, asks `systemd --user` and leaves the process
- [x] A package cannot change the compiled files of another one: a row with two packages — `npx vitest run packages/cli/test/lean-wall.test.ts`: exit 0, the row "the library of one package does not change that of another"
- [x] Without a wall `verify` refuses the proofs of others before it builds anything, and says why and what to do — `npx vitest run packages/cli/test/kept-library.test.ts`: exit 0 (a `bwrap` that fails: exit 1, "Nothing was built", no folder for the proofs)
- [x] With `--trust-proof-build` a theorem is proven under a named assumption with the packages listed, in the report, in the text and beside the verdict; it has another claim level than PROVEN, and no gate or release check of ours accepts such a report — `npx vitest run packages/cli/test/kept-library.test.ts`: exit 0 and `npx vitest run packages/cli/test/lean-wall.test.ts`: exit 0; `--gate` refuses the flag; `scripts/check-report-claims.mjs`, step 89 and the combined report ask for PROVEN
- [x] From T-P6-515: no run believes a compiled file of the repository that the code of a proof library changed, also after a killed run; and an honest run beside it neither fails nor loses the library for it — `npx vitest run packages/cli/test/kept-library.test.ts`: exit 0. An honest run beside one that trusts does not begin, or ends with exit 2 and claims nothing; beside an honest one nothing is compared, so neither fails
- [x] A combined report (`tsl-claims/1`) of a run that trusted the code does not pass, also when its theorems are about no declaration — `npx vitest run packages/cli/test/claims.test.ts`: exit 0, 180 tests
- [x] Our CI installs `bwrap` and checks that the wall holds there; if it cannot hold, the coordinator hears of it first — tried on GitHub, run 52370195031: on `ubuntu-24.04` there is no wall and `verify` refused; on Ubuntu 26.04.1 it holds, so the job names `ubuntu-26.04` and the step "the wall holds" is red with the reason where it does not
- [x] What the reviewer asked for at 6eee65411: no way out through a link, only the library's own modules, no Lake outside the wall in a folder that others could write, the keyrings of the kernel, a probe that also looks outside `/tmp` and tries to write into a folder that is only read — `npx vitest run packages/cli/test/lean-wall.test.ts`: exit 0; links, modules, settings that Lake reads otherwise, keyrings and the probe have a row each
- [x] The report, EL-COMP-013 and the docs say what applied in this run and what is still open — `b:proof-library-build` or `a:proof-build` in the report; EL-COMP-013 §1.2, §1.3, §3, §4; `docs/cli.md`; `docs/getting-started.md` with the three systems it was tried on
- [x] The time of `verify --project` and of a large library, with and without the wall — in the entry of 2026-12-28T21:48Z
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T06:06Z · obj-O1 · todo → claimed
- On the coordinator's order. The study comes first and goes to the coordinator before anything is built. No branch yet; `packages/cli/src/lean/**` belongs to T-P6-465 until it lands.

### 2026-12-28T06:23Z · obj-O1 · the study (nothing is built yet)
Tried with a library of one module, Lean 4.34.0, Linux 7.2 (Fedora 44). Its build runs a probe that writes beside its folder, reads a variable of the run, opens a connection to this machine, asks `systemd --user` to start a program for it, and leaves a process behind with `setsid`.

| Way | writes elsewhere | reads files of the user | sees the variable of the run | network | `systemd` starts a program for it | the process stays behind |
|---|---|---|---|---|---|---|
| none (today) | yes | yes | yes | yes | yes | yes |
| `bwrap`, all namespaces, only the folders it needs | no | no | no (1) | no | no | no |
| `systemd-run --user --wait` with `ProtectSystem=strict`, `PrivatePIDs`, `PrivateNetwork`, without `/run/user` | no | yes | no | no | no | no |
| `unshare --user --pid --net` alone | yes | yes | yes | no | no | no |
| Landlock (`setpriv`), files only | no | yes | yes | yes | **yes** | yes |
| root in a container, build as another user (`setpriv --reuid`), then `kill -9 -1` as that user | no | no | no | (2) | (2) | no |

(1) Only when `bwrap` itself is started with a clean environment. With `--clearenv` alone the build reads the old one from `/proc/1/environ`. (2) That container had no network and no `systemd`; the way itself does not stop the network.

- **Where it is there.** User namespaces: here, yes. Ubuntu 24.04 switches them off for ordinary programs by AppArmor, and `ubuntu-latest`, on which our CI runs, is reported to do the same; `sudo sysctl kernel.apparmor_restrict_unprivileged_userns=0` in the workflow turns them on (from reports, not tried). Docker with its default settings: refused, tried. Rootless podman: a user namespace yes, a `/proc` of its own no, and Lean does not start without one ("failed to locate application"). There the second user is the way. macOS: `sandbox-exec` can limit files and network and is inherited by children, but Apple calls it deprecated and no interface, and nothing like a process namespace was found; not tried. Windows: job objects end all children, a wall for files was not found; WSL2 is Linux. Not tried.
- **A way without a wall** (build, end everything, copy the compiled files, read the copy) does not hold. The end is not certain: a process left its control group by writing its number into another one, without any right, and `systemd --user` starts one that never was in ours. And the build, as the same user, can change what we run afterwards: the toolchain in `~/.elan`, `node_modules`, our own program. On this machine `ptrace_scope` is 0, so a process that stays can also write into the memory of `verify`. The copy is right as the last step *behind* a wall.
- **What breaks in `lake`.** With a read-only workspace it stops when `lake-manifest.json` is missing, because it writes one. An overlay solves this and the rest: the build sees a workspace it can write, all writes land in a folder of ours, and the original stays as it was (tried with `bwrap --overlay`). Without the network Lake cannot fetch a package that is missing. Fetching runs a `lakefile.lean`, so it needs a wall too, with the network open. Not tried.
- **Cost.** None that could be measured: 1.8 to 3.4 s in a wall, 6.3 and 6.8 s without, on a loaded machine. No large library was measured.
- **What a build ran (instruction 2)** cannot be known from the elaborator: the code of the library runs in that same process and can change every table that we would read. The scan of words stays a help for honest authors, not a lock. With a wall it is not needed for PROVEN, since the kernel replays each proof from the compiled file.
- **What still gets through a wall.** (a) The compiled file itself. Lean maps an `.olean` into memory and trusts its pointers. With one word changed, the reading program gave the same answer 14 of 16 times and did not end within 12 s twice; it never refused the file. That a made one can run code in the reader is possible and was not shown. (b) A library that was built before, by an editor or by hand, has run its code already. (c) Errors of the system's kernel. (d) Memory, disk and time.
- **Others.** The Lean team's `comparator` walls in the build and the reading of the compiled files, exports the proofs as text and checks that text outside. Its README says that it is now `lake comparator`; Lean 4.34.0 does not have that command.

**Proposal**
1. The generated library is built first, as T-P6-465 does. The proofs are built in `bwrap` with a clean environment, no network, an overlay on the workspace, and only the toolchain and the workspace to read. When it has ended, only the compiled files of the proof library are copied out of the layer, as plain files (no link is followed), and `inspect` reads those.
2. Where that is refused and `verify` is root in a container: another user, ended as a whole. Otherwise: the process group is ended, as today.
3. The way is tested by a probe before each run, not guessed from the system. `b:proof-library-build` says which of the three applied, and what is open. An option makes `verify` fail without a wall; our own CI uses it.
4. The reading of the compiled files behind a wall, with an export as text, is a slice of its own.

### 2026-12-28T06:24Z · obj-O1 · the coordinator's decisions on the study
- The proposal 1 to 4 stands.
- A theorem stays PROVEN without a wall, but the reader must see it without the register: in the verdict line, in the summary and in a field of the report. A theorem that needs no library of the user stays plain PROVEN.
- No silent step down: when `bwrap` is there and the probe fails, the reason is printed. No setting of the system is changed for the user; the message names the command at most.
- Packages are fetched in a step of its own before the build, behind its own wall, with the network open. If that grows, it becomes a task.
- The reading of the compiled files is T-P6-474.
- It is built on the landed T-P6-465. T-P6-467 comes first.

### 2026-12-28T09:28Z · obj-O1 · two more decisions of the coordinator
- A second user for root in a container is not built: it is no real wall and would only look like one. The spec and the docs name the limit; `auto` says "built without isolation", `required` refuses with the reason and what to do.
- A `lakefile.lean` and the fetching of packages are T-P6-491. Until it lands, a run with such a package, or with one that is not there yet, claims no isolation, and `required` builds nothing.

### 2026-12-28T18:52Z · obj-O1 · the design that is built, and the coordinator's decisions
It takes the place of the overlay of 6eee65411. Tried by hand: Lake builds a library whose dependencies can only be read, with `--project` too, and a small build takes 0.98 s behind the wall and 0.95 s outside.

1. What is ours (the repository, the generated library) is built outside. The proofs of others are built in a workspace of their own that requires ours by path. Everything is read-only there but the `.lake` of the package that is built. Nothing is carried out.
2. **Who says the verdict.** A process that loads the libraries as data (`loadExts := false`), with the toolchain's own `lean` and syntax, behind the wall. None of their code runs in it. Open: a compiled file that is no valid Lean data (T-P6-474).
3. **Several packages.** Each is built with the others read-only. The libraries of one package trust each other. If that does not work, the coordinator hears of it before the trust is only named.
4. **In and out.** An empty environment, a HOME, a `/tmp` and a process space of its own, no network, no `/run`, no kernel keyrings.
5. **A package that is not there** is refused with its name and the command; nothing is fetched.
6. **No wall.** `verify` refuses the proofs of others before it builds. With `--trust-proof-build` it runs, and what passes is proven under the assumption that the build code of the listed packages is honest: never PROVEN, and refused by our gates. Such a run removes the kept library afterwards, whatever a comparison says. macOS: T-P6-550.

This replaces the decision of 06:24Z that a theorem stays PROVEN without a wall.

### 2026-12-28T19:37Z · obj-O1 · what comes over from T-P6-515
By the coordinator's decision of 2026-12-28T19:20Z the lists of the repository's compiled files leave T-P6-515: a list compared at the end takes the honest build of another run for a change, and then removed the library while that run used it. The three-run program and its rows are here now, with a mark in the place of the lists: only a run that trusts the code removes the library.
Files that the design needs and that were not named are added to `touches`.

### 2026-12-28T21:48Z · obj-O1 · claimed → review
- Did: `lean/wall.ts` (the wall and its probe), `lean/proof-build.ts` (package by package, in `<workspace>/tsl-proofs`), `lean/kept-library.ts` (the mark of a run that trusts), `pipeline/verify.ts`, `pipeline/drt-corpus.ts`, `commands/verify.ts`, `claims.ts` (level CONDITIONAL, `a:proof-build`), the CI job, spec and docs.
- Base: f3dce1400, which is T-P6-515 on a trial merge of the gates with T-P6-448 and T-P6-473. It does not land; the same change moves onto main after T-P6-515.
- The rule: code of others runs only where it can write nothing but the compiled files of its own package. Where that cannot be had nothing is built, or, with the flag, what follows is said to rest on it, and what it could have changed is removed.
- New since the design of 18:52Z: a run that had begun before one that trusts looks again when it has read the library, and claims nothing if one came between; two that trust do not go on together. The six cases that a868d9042a7000864 held against the lists of T-P6-515 were the reason: with a mark that is looked at only at the start, a run that had begun believed what the other changed.
- Acceptance: on this base 34 files, 1771 of 1773; the two reds are rows of T-P6-448 whose stand-in for Lean offered no wall. They offer one now; `kept-library` and `pipeline`: 89 of 89; the three rows that came after: 3 of 3. `tsc` and `check-lean-seam`: exit 0. The corpus report differs by the one line `CONDITIONAL`. With the check at the end of a run in place: 14 files (`lean-wall`, `verify*`, `oracle-build`, `lean-toolchain` and the files of §9.2), 1047 of 1047. After that two guards of the quick groups were red, for a list spread into a call and for a level spelled outside `claims.ts`; both are mended, and `source-readers`, `guards`, `source-rows`, `static-steps` exit 0 on the commit before this one, `check-gate-readers --any` too.
- `check-plan --touches-diff` names files of the other gates, because the base is a trial; my own change against the base lies in the claimed files.
- Probes: 43 mutants, all killed (w2 not decided in the first run, because the row before it waited for the process; killed alone on its own row, where the call did not end within its limit). Those that open the wall ran only beside rows that give it folders of the test; the row that writes to a fixed name in `/tmp` ran under none. `--new-session` got its place in the first row afterwards (the number of the session, which needs no terminal), and its mutant w17 is killed.
- Time, a first run each time on a new copy of the library, user and system time of all processes from the control group (`before` is T-P6-515). `TempoProofs` is the large library:

```
small before | wall 29.869 user+sys of all processes 23.0 + 7.4 | load 81.23 | verify: verdict pass
small walled | wall 30.292 user+sys of all processes 23.1 + 7.9 | load 89.69 | verify: verdict pass
small trusted | wall 24.627 user+sys of all processes 22.7 + 3.0 | load 83.43 | verify: verdict pass
small before | wall 23.138 user+sys of all processes 22.1 + 2.7 | load 74.53 | verify: verdict pass
small walled | wall 21.902 user+sys of all processes 21.1 + 2.8 | load 67.68 | verify: verdict pass
small trusted | wall 21.884 user+sys of all processes 21.3 + 2.7 | load 66.27 | verify: verdict pass
small before | wall 22.706 user+sys of all processes 22.2 + 2.7 | load 64.06 | verify: verdict pass
small walled | wall 23.216 user+sys of all processes 21.9 + 2.8 | load 65.24 | verify: verdict pass
small trusted | wall 23.120 user+sys of all processes 22.2 + 2.7 | load 69.58 | verify: verdict pass
tempo before | wall 61.242 user+sys of all processes 92.8 + 17.5 | load 73.66 | verify: verdict pass
tempo walled | wall 62.520 user+sys of all processes 93.1 + 17.0 | load 67.32 | verify: verdict pass
tempo trusted | wall 60.532 user+sys of all processes 90.4 + 22.6 | load 57.72 | verify: verdict pass
tempo before | wall 80.708 user+sys of all processes 96.1 + 74.1 | load 74.82 | verify: verdict pass
tempo walled | wall 57.319 user+sys of all processes 89.5 + 17.2 | load 63.87 | verify: verdict pass
tempo trusted | wall 55.002 user+sys of all processes 87.8 + 17.2 | load 61.70 | verify: verdict pass
tempo before | wall 55.278 user+sys of all processes 88.0 + 16.6 | load 61.17 | verify: verdict pass
tempo walled | wall 50.619 user+sys of all processes 84.3 + 16.8 | load 51.74 | verify: verdict pass
tempo trusted | wall 46.175 user+sys of all processes 80.4 + 15.7 | load 43.93 | verify: verdict pass
```

- Programs lost, with `--project`: a proof that reads a file beside `P.lean` and `P/`, and one whose folder has links. Without a wall (macOS, Windows, many containers, Ubuntu 24.04 as it comes): every proof library of others, unless `--trust-proof-build` is given.
- Open: the libraries of one package can change each other; a compiled file that is no valid Lean data (T-P6-474); after a trusted run, a process that the code left running; a second run builds everything again (T-P6-517); macOS (T-P6-550).
- Regenerated artifacts: `.reports/tsl/verify/report.json` and the digest of the corpus report, again after the move onto main
- Flakes: none
- Deviations: none
- Next: a23725fad9c9aea9e reviews it as a whole.

### 2026-12-28T22:12Z · obj-O1 · two points of the review by a23725fad9c9aea9e, and the move onto main
- **No mark, no build.** Where the mark of a trusted run could not be written, the run went on, removed nothing at its end, and the next run believed what the code had changed: `.lake` can be read-only and `.lake/build` not, and the owner can change a mode. Now such a run is refused with the reason. Row "is refused where it cannot be written", red before. Lost: `--trust-proof-build` with a `--root` where the user cannot write.
- **A pipe held `verify`.** A pipe named `X.olean` in the library's own build folder was read outside the wall, for ever. Only regular files are read now; a generated module without one is a finding, as before. Row "a pipe that a library puts beside its compiled files", which did not end within 90 s before.
- The same row has the case that he missed: a library that copies the generated library into its own folder behind the wall gets no claim (`misplacedModules`).
- Base: T-P6-515 at e144343c8 (its `done` entry) on main 4739af8a8; the range-diff of all commits says "=". The report of the corpus, made again there, is the committed one.
- Acceptance on this base: 18 files (`lean-wall`, `kept-library`, `lean-audit`, `pipeline`, `verify*`, `package-copy`, `claims`, `lean-toolchain`, `generality-proofs-step` and the files of §9.2), 1366 of 1366, load 39 to 55. Mutant k9 (go on without the mark): killed. The one that reads the pipe is not run, because its test does not end.

### 2026-12-28T22:29Z · obj-O1-a091 (a23725fad9c9aea9e) · review → done
- **Approved** at 2833c8bc4, on T-P6-515 (e144343c8). It lands after T-P6-515 or together with it.
- **How**: by reading the sources, the spec, the docs, `lean-wall.test.ts` and `kept-library.test.ts`; the range-diff from the head that I read shows "=" for each commit. **Not run by the reviewer**: every test, every mutant and the wall itself. Those figures are the author's. The regenerated reports were not read line by line.
- **What I asked for at 6eee65411** is there, each with a row: no way out through a link, only the library's own modules, no Lake where the settings name another source, the keyrings, and a probe that takes one answer only.
- **Two findings at 43dc644f7, both repaired** with a row that was red first: a run that trusted went on where its mark could not be written, though the code could still write below; a pipe named `X.olean` held `verify` for ever.
- **Accepted as limits**, all in EL-COMP-013 §1.2: the libraries of one package among themselves, a compiled file that is no Lean data (T-P6-474), a process that outlives a trusted run, errors in the kernel or in `bwrap`. A process number is looked up in the reader's own process space, so two runs in different containers over one folder do not see each other as alive; the text does not say this yet.

### 2026-12-28T22:31Z · obj-O1 · done → review
- **Two containers over one repository gave a false result**, not only a run that fails: a23725fad9c9aea9e saw in his review that the number of a process means nothing in another process space. The second run took the mark for that of an ended one, removed it and built the library again; the code of the first changed it afterwards, and the last look of the second said nothing. Tried with two real process spaces on a throwaway folder: the old code goes on with "disturbed: null", the new one is refused.
- The name of a mark now says where it was made (a hash of the start of the system and of the process space). A mark from elsewhere is never taken for that of an ended run: the command is refused and names what to remove.
- Lost: after a restart of the system in the middle of a trusted run, the next command does not clear up by itself.
- Acceptance: `npx vitest run packages/cli/test/kept-library.test.ts`: exit 0, 10 of 10, the new row red before. Mutants k10 to k12 killed. `tsc`, `check-lean-seam`: exit 0.
- Next: a23725fad9c9aea9e reads this one commit.

### 2026-12-28T22:39Z · obj-O1-a091 · review → done
- **Read `39b31fe35`** by reading only, whole `kept-library.ts`: it holds. My note of the entry before, "do not see each other as alive", was a false result and not a limit; now a mark of another place is never "ended", in `settleKeptLibrary` and in `giveUpKeptLibrary`.
- Looked at: a name of the older form (the number decides, as before); a place that one of two runs cannot read (`""` against a hash: refused, the safe side); a number of a process space given out again after its container ended (the mark is then truly that of an ended run); the folder that a removal moves beside the marks (it carries the same name, so a removal cut off elsewhere is also refused).
- Not run by me: the tests and mutants k10 to k12; the counts are the author's.
- Accepted as a limit: without `/proc` the number alone decides. The wall is Linux only, so two containers over one folder on such a system stay open.

### 2026-12-28T23:35Z · obj-O1 · done → review
- The gate found one row red: "is none where `bwrap` does not do what it is asked". **The cause is the probe, not the load and not the join.** It took "the program behind the wall has a filter of calls" for "our filter is there". The gate's tracer (`scripts/lib/test-record-trace.c`) puts a filter of its own on every process, and so do many containers. Without `--seccomp` the probe then said that the wall holds: the wrong side.
- No run was without the filter by this: a `bwrap` that does what it is asked sets it. The probe is there for the one that does not.
- Repair: the probe counts. Behind the wall there must be more filters than this program has itself (`Seccomp_filters`, Linux 5.9); where the kernel gives no number, there must have been none before, otherwise there is no wall.
- Lost: a run under a filter of another on a kernel before 5.9 has no wall, and is refused with the reason.
- Acceptance: the rows of the wall under an outer filter (`bwrap --dev-bind / / --seccomp 9 -- npx vitest run packages/cli/test/lean-wall.test.ts -t "^the wall|refuses it"`): 1 red of 17 before, with the message of the gate; 18 of 18 after, and 18 of 18 without the outer filter. Two mutants killed. `tsc`: exit 0.

### 2026-12-28T23:36Z · obj-O1-a091 · review → done
- **Read 85b81a346 and bccf3a571; the commits before them are equal to what I had read** (range-diff from `3f270da0d`). The repair is right: behind the wall there must be more filters than here, and every answer that cannot be read is a refusal.
- **The author's question, whether something between `verify` and the wall adds a filter of its own:** no. Tried through `openWall` of the real toolchain, thus with its own way to run a program: with `bwrap` as it is there is a wall; with one that drops `--seccomp` it is refused for the keyrings. The same two answers under an outer filter that allows everything. An added filter would have made the second a wall. No code of `packages/` sets one either.
- The probe is run by `run`, the build by `runAsync`: the watchdog of the second is outside of what the probe says, and it can only add a filter, never take ours away.
- **Not run by me:** the test files and the mutants. The way for a kernel before 5.9 has its row on texts only; no such kernel was tried.

### 2026-12-28T23:51Z · obj-O1-rev-262 · done → review
- The joint gate found four more files red in `packages/cli/test`: reliance-id-collision, counted-assumption-owner, function-input-register and cast-assumption-report, each with "Cannot read properties of undefined (reading 'packages')".
- Cause: `assembleReport` reads the new field `proofBuild`. These tests build its context by hand behind `as unknown as`, so `tsc` did not say that the field is missing. Product code always fills it: the one caller gets it from `evidenceContext`, which takes it from the pipeline, and there it starts as `null`.
- Repair, tests only: the four contexts give `proofBase` and `proofBuild: null`. Before: cast-assumption-report red with this message. After: the four files, 50 of 50.

### 2026-12-28T23:52Z · obj-O1-a091 · review → done
- **Read 43622a6af:** tests only, and right. The one caller in the product gets both fields from `evidenceContext`.
- **Three more files build the context by hand and do not name the fields:** `string-or-date-union` and `tests/id-grammar-callers` leave both out, `module-isolation` takes them from `evidenceContext`. The first two have no theorem, so `assembleReport` never reads `proofBuild.packages` there. Run on this head: `module-isolation`, `string-or-date-union`, `schema-domain-report` 48 of 48, `id-grammar-callers` 6 of 6.
- The 50 rows of the four files are the author's run.

### 2026-12-29T02:10Z · obj-O1 · done → review
- **Two findings of the joint gate (`gate-readers`), both repaired**, on the coordinator's order. The branch now holds T-P6-472, 588 and 491 on main with T-P6-515.
- **The trial of the wall reads no name of a folder.** It asked for the names around the folders it shows, so the names beside the worktree were an input of each test that starts the wall. Now it reads the list of mounts: anything mounted that was not asked for means no wall, and the root, `/tmp`, `/proc` and `/dev` must be on devices that are not mounted outside.
- **`gate-readers` judges a test that can have no key by a record of the same code.** The record of such a test fits no tree, because its inputs are never the same twice. The rule names no test, and the check names each one with its reason. A test that could have a key and has none stays red.
- **A record of another worktree no longer hides the one that speaks for this tree.** Found while I ran the check: the joint gate had measured verify-shipped-build a few minutes later with other code, and the check then said that the test left no record.
- `lean-wall` and `oracle-build` stand in the rows of the data files that they read.
- **Cost:** five tests run in every check until T-P6-594.
- **Acceptance**, on 83c196271, which has the same code as this branch before the rebase: `node scripts/check-gate-readers.mjs --any <the changed tests>`: exit 0. `lean-wall` and module-isolation whole: 53 of 53. Ten test files about the gate: 861 of 861 before the last two commits, gate-readers and gate-table 66 of 66 after them. Mutants: eleven, all killed; one of them only after a row was added. `tsc`: exit 0, also after the rebase.
- **Seen once and not explained:** `statement-assumptions` was red alone in one run at a load of 40 to 50, and green in vitest in the same run. The log kept no name of a row. It was green alone in four other runs of the same text.
- Next: a23725fad9c9aea9e, who read 4ba55e807, reads the last two commits and this entry.

### 2026-12-29T02:22Z · a091-successor (review) · approved, review → done
- **Read:** 4ba55e807 before, now 4b3a2fe01, 3f8c5e542 and the entry. `recordFor` takes the newest record of the same test text that speaks for this tree, else the newest as before, so no test is judged that was not judged before by code of this tree. The range-diff over the rebase differs only in the task files of T-P6-588 and T-P6-491.
- **Run by me on 2ce499804,** two workers, beside a gate: `gate-readers`, `gate-table`, `lean-wall`, `oracle-build`, `statement-assumptions`, `verify-shipped-build`: 216 of 217.
- **The one red is not of the wall.** A row of T-P6-515 compared the standard error of two runs, and the server of TypeScript wrote `context canceled` in the second (known from T-P6-446). The row now asks for exit code 0 and leaves out that one line; the rest of the standard error is still compared, on the word of a596cfcbf3abba6f2. That row alone: green.
- `statement-assumptions` was green here. Its one red run stays unexplained; the check names the test as not judged until it has a new record.
- **Not run by me:** a whole suite, step 89, `check-gate-readers --any` after the rebase. They belong to the gate that carries the branch.
