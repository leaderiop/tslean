---
id: T-P6-717
title: "The security notice on minimatch below Stryker is closed"
phase: P6
lane: process
status: review
owner: obj-O7-rev-421
claimed_at: 2026-12-30T17:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "pnpm-workspace.yaml"
  - "pnpm-lock.yaml"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-717 — The notice on minimatch

> **Filed 2026-12-30T17:37Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order.

## Goal
The lock file holds no minimatch that the notice names.

## Why
Dependabot alert 32 (GHSA-p9q2-3w37-w9wr, CVE-2026-162207, medium, development only): a crafted pattern takes too much processor time in minimatch from 11.0.0 to below 11.0.25. We have 11.0.10.

## What is known
- Only `@stryker-mutator/core` brings it in, so only mutation runs use it, with patterns from our own configuration. No user of ts-lean gets it.
- Stryker 10.3.0, the last one, still asks for `~10.2.4`. So the override that T-P6-591 put into `pnpm-workspace.yaml` stays, and only its version changes.
- minimatch 11.0.25 asks for newer versions of its own two packages: `brace-expansion` ^5.1.6 (we have 5.0.12) and `@isaacs/nonrecursive-glob-match` ^1.1.13 (we have 1.1.0). They have to come too.

| Package | New version | Published | Publisher | Install script |
|---|---|---|---|---|
| minimatch | 11.0.25 | 2026-12-25 | GitHub Actions, approved by isaacs | none |
| brace-expansion | 5.1.6 | 2026-12-17 | GitHub Actions, approved by juliangruber | none |
| @isaacs/nonrecursive-glob-match | 1.1.13 | 2026-12-25 | GitHub Actions, approved by isaacs | none |

## Scope
1. Raise the override to 11.0.25, with the smallest versions of the two packages that it accepts, not the ones of the last days.
2. Look at what changed in the published files of the three packages before they are installed. No install script is allowed to run.
3. Show that Stryker still loads, that its patches apply, and that its patterns choose the same files. No mutation run (D-21).

## What applies
- The lock file is in the key of every test record. It lands in the round that ends all records, with T-P6-714, and not before.

## Acceptance criteria
- [x] The lock file changes in these three packages and the override alone.
- [x] `pnpm audit` names minimatch no more.
- [x] Point 3 of the scope, with the numbers in the log.

### 2026-12-30T20:42Z · obj-O7-rev-421 · in-progress → review (code 3aa208e12)
- **Changed:** the override in `pnpm-workspace.yaml` and, in the lock file, minimatch 11.0.10 to 11.0.25, brace-expansion 5.0.12 to 5.1.6, `@isaacs/nonrecursive-glob-match` 1.1.0 to 1.1.13. Nothing else in either file.
- **Before the install:** `npm audit signatures` in an empty folder: 4 registry signatures and 3 attestations verified, with the hashes of the lock file. Installed with `pnpm install --frozen-lockfile --ignore-scripts`; the lock file stayed the same.
- **The same files are chosen:** 125 patterns (those of our configuration, of Stryker's defaults, and 60 single source files), 9,611 paths, in the forms and with the options with which Stryker asks: 25,228,875 questions, 4,204,208 yes, none answered otherwise. Three builds were compared: 11.0.25 as it is loaded (`index.min.js`), its readable build (`./raw`), and 11.0.10.
- **Stryker loads:** `@stryker-mutator/core`, the vitest runner and `typed-rest-client`. `stryker-lean-skip` and `stryker-coverage-copy`, which read the patched packages: 30 of 30.
- **`pnpm audit`:** "No known vulnerabilities found".
- **Not run:** a mutation run (D-21); whole suites. The gate parts run on this head next, and I send the result.
- **Lands** in a round that ends all kept records, since the lock file is in the key of each. Every worktree then needs `pnpm install --frozen-lockfile`. The alert on GitHub closes only with the push of main.

### 2026-12-30T20:46Z · obj-O7-rev-421 · review (after the reviewer's reading of 3aa208e12)
- **The changed published files, read before the install (17:37Z and 18:05Z; installed 20:06Z):** the code changes of brace-expansion and of minimatch's `index.js`, and a search of every script of the three packages for imports, processes, network and eval.
- **Read only after the install (20:46Z), which point 2 asks for before it:** the change of `@isaacs/nonrecursive-glob-match`'s `index.js` (a limit on the steps, "pattern is too complex to match"; the rest is layout and a faster comparison) and minimatch's `escape`, `unescape` and `assert-valid-pattern`. Its `numeric-range` and `parse-class` I have searched, not read. The reviewer read the published differences after the install too. Nothing found in any of them.
- **What Node loads is new:** from 11.0.25 the package's entry is `index.min.js`, one packed file with balanced-match, brace-expansion and nonrecursive-glob-match inside. I did not read that file as code; a search finds no import, network or eval in it, only `process.platform` and the test variable `__MINIMATCH_TESTING_PLATFORM__`. The comparison of 25,228,875 questions asked this file, the readable `index.js` and 11.0.10.
- **Control of the comparison:** `[\^a]` against `b` is true in 11.0.10 and false in 11.0.25, so the versions are really asked apart. No pattern of ours has such a class.
