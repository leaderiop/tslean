---
id: T-P6-560
title: "A cast, a type predicate or an `any` hands a kept constant to code that writes it, and the front end believes the type"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-28T21:30Z
size: M
priority: critical-path
depends_on: [T-P6-522]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-module-state/input.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "docs/cli.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-547.md"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "packages/front/test/shown-value.test.ts"
  - "packages/tsir/src/builtins/held.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/recorded/**"
  - ".plan/mutation-scope.json"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-547
---

# T-P6-560 — A type that lies hands a constant on

> **Filed 2026-12-28T21:30Z under PROTOCOL §16** by obj-O1 on the coordinator's order. A false result on main, found by a868d9042a7000864 while he judged the design of T-P6-521 B.

## Goal
Whether code can get a kept constant is never decided by a type that something in the program can have made up.

## Why
`const K = { v: 1 }`, `read = () => K.v`, `f = (g) => JSON.stringify(K, g as never)`. Another file calls `f` with a function that writes `v`. Node gives 2, the front end extracts `read` with 1. TypeScript lets a program state a type that is not true: a cast, an `any`, a type predicate, an assertion, an overload, a type parameter that only the result has, `!`, a declaration without a body. A name with such a type looks harmless one line later, so taking the casts off the argument is not enough.

Tried on ecdbdc714 (gate 2), 45 programs, 26 of them are false results:

- **What another argument is** (`inertCall`): the replacer of `JSON.stringify(K, …)` as `w as never`, a `const` with a cast, a parameter typed `null`, an `any` that flows into `null`, a type predicate, an assertion, an overload, a type parameter of the result, a `let h!: null`, a member typed `null`.
- **What is called** (`inertCall`): `(Object as unknown as { assign: null }).assign` handed on.
- **What a constant gives out** (`primitiveRead`, `functionRead`, `holdsPrimitives`, `takesPrimitives`, `readingCall`): `(T as unknown as { k: null }).k`, `.k` as a function, `(L as unknown as null[])[0]`, `.at(0)`, `for (const x of L as unknown as number[])`, a spread, a pattern in a declaration, `Object.values(T as …)`.
- **Which function a library member calls** (`readingCall`): `N.map(z as never)`, `N.some(g)` with a parameter that lies, `L.some(z as never)`.
- **What a text is** (`patternOf`): `s.replace(K, "")` with `s: string`, where a caller gives an object that has its own `replace`.

## Instructions
1. One function answers for every such place. The type of a kept constant can be believed as it is declared: a false result needs the constant extracted, and extracted code contains no lie. The type of anything else, and what a cast or a narrowing says about the constant, cannot.
2. List every place in `packages/front/src/lower/module-init.ts` that decides by a type and say of each one why it can, or let it go through that function.
3. Count what is lost: `scripts/tsl-census.mjs`, `scripts/compare-outputs.mjs`, qadi, our own packages. If real programs lose something, name them to the coordinator before anything gets weaker.

## Acceptance
- [x] The 45 programs are rows; each runs in Node, and none that changes the value is extracted.
- [x] Every place that decides by a type is listed in the handoff with its reason.
- [x] The price is counted before and after, by name.

## Handoff log
(append-only)

### 2026-12-29 obj-O1: ready for review (a868d9042a7000864)

**What holds now.** A type decides nothing about a value at its use. The front end asks every such question twice, once believing no type. What it refuses only then is kept under `a:unwritten.<name>.<n>`, which names the places. Where a function fits the type without a lie (`{ length: number }`), the constant is refused. A caller outside the program is `c:callers`, as before.

**One module answers what the source shows** (`packages/front/src/lower/shown-value.ts`). It asks no type of the program. It gives two answers, and a rule has to say which one it needs:

| Answer | What it says |
|---|---|
| `shown` | where a value comes from: a primitive, an object that a literal, `new` or the library makes, a function or an object of the library, or "not shown", with the place where the way ends |
| `isUntouched` | nobody has put a member on the object, or given it another prototype |

`Object.setPrototypeOf({}, X)` is an object that the program made, and is not untouched. A rule that takes `xs.map` for the member of the library needs both.

**Every place of `module-init.ts` that decides by a type**

| Place | Why it may |
|---|---|
| `believe` | the only place that takes the word of a type. It asks the module first, and notes the node when a type alone decides. Inside a constant that the model carries nothing is noted: it makes up no type |
| `mayBeCallable`, `isPlainKey`, `deniesFunction`, `patternOf`, `runsLibrary`, `givesNew`, `ownValue`, `flat`, `handsToPackage`, `inertTable`, `contents`, `readsState` | they go through `believe` |
| `isPlain`, `declaredType`, `memberTypes`, `holdsPrimitives`, `primitiveRead`, `functionRead`, `takesPrimitives`, `readingCall` | the type of a kept constant as its declaration has it, where no cast or narrowing stands between. The constant matters only where it is extracted, and extracted code makes up no type |
| `inertCall`, `isDeclaredResult` | the result that the library itself declares for its member, never under a cast or an overload of the program. The other arguments go through the module |
| `namesStranger` | a type that shows a function adds a reason to refuse. One that hides it is met where it is called or handed on |
| `declarationsOfMember` | it finds a declaration to read. None found means unknown code |


**New entries `a:unwritten.<name>.<n>`** (entries and qadi measured against 164f5b030; the column of theorems is from 43c62f548 and was not counted again)

| Where | Entries | Theorems that rest on one |
|---|---|---|
| 710 programs of our own | 110 in 20 programs (unsound-programs 50, regexp-constants 10, tempo 8, literal-node-text 7, fresh-container-targets 7, container-reads 6, std-semver 3, dictionary-prototype 3, ownership-exact 3, value-of-a-claimed-literal 3; the others 1 or 2) | library A: 0 of 27; library B (tempo): 20 of 82, on `fixedLength.2`, `genitiveTokens.2`, `iso8601Match.2`, `styles.1` |
| qadi | 0; 103 of 995 declarations extracted | none are proved there |

Luxon keeps three more constants out of the model, `numberingSystems`, `hanidecChars` and `obsOffsets`: its JavaScript uses them as `any`, and nothing in the source shows that they stay as they are.

**Recordings.** Eight changed. Seven hold only new `a:unwritten` entries and the new hash. In the eighth (`module-statements/codegen/dynkey`) the text of a refusal names another place: 5:2 in place of 5:3. The cast `as Record<string, …>` is not believed any more, so the scan stops at the access `(globalThis as …)[NAME]` and not at the name in it. Code, declaration and reason are the same. The recorded report has `reads` at each theorem and `state` at the entry of the callers, and two theorems with one entry more.

**On this base:** 16,954 related tests passed; `signaturePath` left the list of the panic sweep, because it asks the checker nothing. `verify`: 956 of 956 theorems.

**Mistakes made by hand in the rules** (34). 33 are killed by the rows.

- 7, 8, 9, 10 and 15 (a rule that takes a type without `believe`) are killed by the row of front-hygiene.test.ts "only `believe` lets a constant of a module …" and by no program: none of our own programs nor of about 160 aimed ones changes under them.
- 5 and 6 (`isDeclaredResult` believes an overload of a package; does not stop at a cast) lived at first. The reviewer found programs, and five of them are rows now. What a call gives is not judged again where it is used, so both conditions are needed.
- 20 (`isRead ||` in `inertCall`) lives: it only refuses more, and only pinned functions of Effect get there.

In shown-value.ts, conditions that no program could show were taken out, and the others have a row each.

**Found by the reviewer, and by the comparison of 87,454 programs with Node:** no false answer of shown-value.ts at e0fea9de4, the last change of that file.

### 2026-12-29T03:43Z · obj-O1-rev-430 · review → done (head df77f90f5)
- **Did**: judged the rebased head. `git range-diff` against 0625bce5e, which I had read and tried: 9 of 13 commits are "="; the other four (fff6c4e11, 72ba3e7c4, 617495a02, 71e6675a6) differ by what main brought (`signaturePath` is there since T-P6-544), in lists and in this file. Read since: 5978dae31 (the five rows I asked for), 54da880f0, the recordings, the report.
- **Acceptance**: all three met, as ticked by the author. The third with one limit: the theorems that rest on an entry were counted on 43c62f548 only; I corrected the heading of that table.
- **Tree**: 66b03b4fa0514178c28e360384f4b95644564d2f, before this entry; base 164f5b030.
- **Recordings**: all 800 compared by content, 54da880f0 with caa7793b1. Eight differ. Over their 2,328 declarations no status and no code changes. What differs: 67 new `a:unwritten` entries, eight content hashes, and one message (`dynkey/code.ts` 5:3 → 5:2, the same refusal).
- **Report**: `reads` at each of the 956 theorems, `state` at one entry, one longer statement, and `c:callers` at the two theorems about `ERROR_CODES`. Nothing else.
- **Probes**: on this head, 377 programs (13 calls under a lying type times 29 ways to use the result, each run in Node): the answers are those of my run before the rebase. None that writes inside the program is extracted. 18 hand the constant to code outside under a lying type; three such calls and a plain cast went through `verify` before the rebase, each with `a:unwritten.T.1`. Before the rebase: 87,454 generated programs over `shown-value.ts` at e0fea9de4, no false answer.
- **Mutants**: the author's 34. 33 are red. 20 (`isRead ||` in `inertCall`) lives: it only refuses more, and I found no program for it. 7 to 10 and 15 are held by the row of front-hygiene.test.ts alone, by no program.
- **Commands**: `npx tsc -p packages/tsconfig.json` 0; vitest of types-that-lie, shown-value, front-hygiene, function-input-register, proven-limits and tests/mutation-scope: 1469 of 1469.
- **Not run by me**: the panic sweep, `record-tsir --check`, `verify`, step 89, `compare-outputs`, the censuses, whole suites, `pnpm check` (deferred to the sentinel, §9.2). The author ran the panic sweep's list again after 54da880f0, not the whole set of tests.
- **Valid for**: this head, and one move of it if range-diff shows only "=".
- **Baseline-only**: no. **Regenerated artifacts**: none by me. **Flakes**: none.
- **Next**: T-P6-592 on this head.

### 2026-12-29 obj-O1: joined with T-P6-498, the join is to be read (a868d9042a7000864)

The head that was approved is the tag `obj-O1/560-done` (9890d8538). main gets T-P6-461, 497 and 498 before this task, and both changed `lower/module-init.ts`. So this is one commit on that stack, and the approval does not cover the join.

| Place | What was joined |
|---|---|
| `verdict` | T-P6-498 asks for the refusals without the keyed reads first, and then with them; the difference is what rests on its condition `a:keyed-reads`. That order stays. The loop "until nothing falls" of this task runs inside each of the two |
| `moduleInitRefusals` | the run that believes no type compares both parts: what only it refuses is `a:unwritten`, and so is what only it puts under the condition of the keyed reads |
| `keyedRead`, `memberByName` | `o[k]` with a key that nobody knows. This task asked `mayBeCallable`: believe a type that no function fits, and refuse the others. T-P6-498 judges each such read by where its value goes, whatever the type of `o` says, and names the condition. That is the wider answer, so it stands alone. `mayBeCallable` and `isPlainKey` are gone. `showsAFunction` only refuses more: a type that shows a function |

What changes for a program against the approved head: `K` beside `(o as any)[k]` with `o: object` was refused and is extracted under `a:keyed-reads.K.1`, as on main. The entry `a:unwritten` of a read by key alone is that of T-P6-498 now (three in dictionary-prototype). A script that calls what it read under an unknown key is refused.

Four rows of types-that-lie.test.ts say this now in place of the old answers, and the list of front-hygiene.test.ts names `showsAFunction`. Fourteen rows have a type that lies about the key: a cast, a key that a caller or a function gives, a predicate, a number, `Reflect.get`, a description. Each is under the condition, or refused where the value is called in sight.

**Why the condition alone decides `o[k]`.** `believe` says that the constant holds if the type of `o` is true. The condition says that no such read gives Function to a call, and names each read. It asks no type, neither of `o` nor of `k`, so it holds for a lying `o` as well; the first statement next to it would add nothing and refuse more.

**Looked for lines that the join lost**, with the changes of 164f5b030..9890d8538 and 7372544f6..this head, line by line: every line of the stack that is gone stands in `refusals`/`verdict`, in an import, or in the list of the panic sweep; every line of this task that is gone stands in the places of the table, or is in `syntax-shape.ts` by T-P6-461 already.

**Tests**, on the join before T-P6-458 left the stack: `packages/front/test`, mutation-scope and builtin-facts-guard, 17,338 of 17,343, with the whole panic sweep. The five red ones are red on the stack without this task too. One of them is a line of T-P6-455 that the stack lost (`h.Reflect.get(Array, k)`), which is repaired there. The recordings, the report and its digest are made on the repaired head.

### 2026-12-29 obj-O1: the joint head with T-P6-585, 592 and 543, on 4ff052348

- One real conflict, in `module-init.ts`: this task judges in rounds (`refusals`), and T-P6-585 changed the answer that was built around the old way. `verdict` now takes T-P6-585's rule: the reads refuse only where the source shows that the program makes the name (`textPlaces`), else the calls and the places that could make it are named (`calls`, `keys`). The rounds are unchanged.

### 2026-12-29 obj-O1: the joint head of T-P6-585, 560, 592 and 543 on 214a9c092, everything that is generated

- The move onto T-P6-612: 46 commits, all equal; no byte of `packages/front`, `packages/tsir` and `packages/translate` changed. The whole front suite ran on 9b049df8f, the head before it: 18224 of 18224, with the whole panic sweep. The translator's tests there: 5445 of 5445.
- TSIR goldens: 5 files, 7 new entries `a:predicate` (T-P6-592). Recordings: 79 changed, only by new `a:predicate` and `a:unwritten` entries and the hash of the content; one is replaced, since its test program changed.
- `ts-lean drt --profile pr`: 227 of 227 functions agree, 44007 cases; five hashes of the TSIR change. `ts-lean verify --gate`: pass, 956 of 956 theorems PROVEN, 334 of 394 declarations end to end; the digest gets the 7 entries.
- qadi: 112 of 986 extracted, the file that T-P6-585 committed. Generality, `--corpus generality`: no file changes. TSL-C3 139 of 525 (26.48 %); extracted std-semver 29, tempo 67, zod 18.
- Step 89 is run by the gate (`generality-proofs`).

### 2026-12-29T10:32Z · obj-O1-rev-430 · review → done (head b021363c5)

- **Did**: read the join with T-P6-585 in `module-init.ts` (`verdict`): the first round is judged without the reads; they refuse only where the source shows that the program makes the name, else calls and places are named; the second judgement, which believes no type, still adds what it refuses more. Four rows about called reads expect the rule of T-P6-585 now: right, a cast of the key proves nothing, so the condition carries the read and names it.
- **Acceptance**: the 45 programs are rows; the places that decide by a type are in the table of the handoff; the price is counted by name.
- **Tree**: b021363c5 on 214a9c092. The code was read and run on 9b049df8f; from there 46 commits are "=" in range-diff, and no byte of `packages/front`, `packages/tsir`, `packages/translate` differs. Of main came T-P6-612 and T-P6-611, read.
- **Recordings**: compared with a script of mine, all 79 changed ones: only the content hash and new `a:predicate` / `a:unwritten` entries. One is replaced, its test program changed. In the TSIR goldens seven new `a:predicate`, nothing else. The digest has the hash and the size of the committed report, by my own count.
- **Probes**: my programs of the earlier rounds, 743 lines of answers, are the same as on the approved head. 22 new ones, for this task and T-P6-585 together, make "constructor" at run time, 21 of them behind a type that lies: all refused.
- **The report**: each theorem has the new field `reads`. It is empty for 954 of 956; `error_codes_injective` and `error_codes_safe_ints` read `ERROR_CODES`, a constant that holds an object, and so list `c:callers` now, as EL-COMP-013 §4 says.
- **Mutants**: none by me.
- **Commands**, on 9b049df8f: `npx tsc -p packages/tsconfig.json` 0; types-that-lie, import-cycles and text-makers 762 passed.
- **Not run by me**: the whole front suite with the panic sweep (obj-O1: 18224 of 18224) and the translator's (5445 of 5445), both on 9b049df8f; `verify` (956 of 956 PROVEN in the report) and `drt` (227 of 227); the censuses; step 89, which the gate runs; `pnpm check` (deferred to the sentinel, §9.2).
- **Limits**: as the entry `a:unwritten` and the condition of the keyed reads say.
- **Valid for**: this head, and one more move if range-diff shows only "=" and no recording, report or digest changes.
- **Baseline-only**: no
- **Regenerated artifacts**: recordings, TSIR goldens, DRT report, verify report and digest, by obj-O1
- **Flakes**: none

### 2026-12-29 obj-O1: the gate found a defect in the combined report (step 90)

- `verify` gives `c:callers` to a theorem that reads a constant which a wrong value could change (`reads`). `claims.ts` asked `assumed` of a theorem to be the assumptions of the declarations it reaches, so `ts-lean report` refused its own document for the two theorems about `ERROR_CODES` and wrote nothing. Red in `report-claims`, in no test: `claims.test.ts` had no register entry with a `state`.
- Now the entry of the document carries `constants`, and a theorem that reaches one of them has to list `c:callers`, any other one may not. EL-COMP-013 §7 says so. One test, 11 mutants by hand: 8 killed, two more by two new rows, and the last one was a condition that nothing needs, which is gone.
- The two recordings of `packages/cli` whose programs changed are made (`record-tsir --all` renews only what the lists name).
- a868d9042a7000864 read it: `done` holds, on the condition that §7 names what the path mode cannot see of the `constants`. It does now.
