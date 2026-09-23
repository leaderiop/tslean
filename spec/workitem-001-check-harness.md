# WORKITEM-001 — make harness link-claims executable

## Purpose
The `.harness/` docs assert conventions (relative links, balanced code fences) that are
only checkable by hand today. Make those claims executable: a script validates them and
the README cites measured reality instead of a static authoring-time claim.

## Requirements
- **URS-001** — Every relative markdown link target under `.harness/` must resolve to an
  existing file. Scope: every `](...)` target in every `*.md` file under `.harness/` that
  does not start with a scheme (`http:`, `https:`, `mailto:`, …) and is not an anchor
  (`#…`); resolve each against the containing file's directory; a target is a violation if
  no file exists at the resolved path (directories and missing anchors are out of scope
  for this work item). Pointer: `.harness/**/*.md`
- **URS-002** — Every `.harness` markdown file must have balanced code fences, per
  CommonMark: a fence line is a line of ≥3 backticks or tildes (up to 3 leading spaces)
  that opens a block, and the block closes at the next line consisting of ≥3 of the same
  character with length ≥ the opening fence and no info string. A file is a violation iff
  it ends with ≥1 unclosed fence; fences inside list items and blockquotes are tracked by
  their line-relative indentation. Pointer: `.harness/**/*.md`
- **URS-003** — A script `scripts/check-harness.mjs` exits `0` when both URS-001 and
  URS-002 hold, and exits `1` with a violation list otherwise. Script contract:
  runnable as `node scripts/check-harness.mjs` from the repo root on Node ≥18 (ESM,
  built-in `node:` modules only, no dependencies); prints one violation per line in
  `file:line: description` form to stdout, then a summary line with total violations;
  exit `0` with no output when clean. Pointer: `scripts/check-harness.mjs` (new)
- **URS-004** — The `.harness/README.md` "Conventions" section must cite the script and
  the real measured counts instead of the static authoring-time claim. Exactly: in the
  existing bullet **"Machine checks for this tree"**, replace the stale counts
  ("30 active links, 0 broken; fence parity verified per CommonMark nesting") with the
  counts the script actually measures — number of relative link targets checked, number
  unresolved, number of markdown files scanned, number of files with unbalanced fences —
  and name `scripts/check-harness.mjs` as the executable check.
  Pointer: `.harness/README.md` line 60, bullet "Machine checks for this tree" only

## Verification
- `node scripts/check-harness.mjs` → exit `0` after fixes; exit `1` + violation list when a
  violation is introduced.

## Out of scope
- Modifying any other `.harness` content beyond the Conventions section of
  `.harness/README.md`.
