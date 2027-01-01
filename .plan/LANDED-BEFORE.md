# Landings that later commits changed, and why that is right

`scripts/gate.mjs` and `scripts/gate-together.mjs` ask before their first check whether each earlier landing of a task is still whole (PROTOCOL §9.2 rule 5, T-P6-727). A line here answers for one landing and one later commit on `main` that took something of it, and neither gate asks about these two again. Another commit, or another landing, is another question.

1. Look at the lines that the gate names before you write one. Was it lost by mistake? Then bring it back, and write nothing here.
2. A line is `- <landing> <later commit>: <why it is right>`, as the gate prints it, with the reason in place of `<why>`. The reason says which task replaced it and by what. A line without one is no answer.
3. The gate reads this file as it is on `main`, and writes nothing in it.

## Answers

- 750b7b498 0610dc863: T-P6-747 added `endingOf` to the import line of `scripts/lib/test-reuse.mjs`, rewrote its head and mended an indent. What T-P6-707 brought there is whole: the import of `clearRuns` from `temporary-room.mjs` and its one call, and the copy that it took out has not come back.
- 026ba0c3e acde7961e: T-P6-804 made the recording `63933a53…` again. It gained `installedEffect`, the assumption `a:installed-effect.1` and with them another `contentHash`; compared as JSON, everything else of it is as T-P6-802 left it.
