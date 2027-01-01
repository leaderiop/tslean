# Landings that later commits changed, and why that is right

`scripts/gate.mjs` and `scripts/gate-together.mjs` ask before their first check whether each earlier landing of a task is still whole (PROTOCOL §9.2 rule 5, T-P6-727). A line here answers for one landing and one later commit on `main` that took something of it, and neither gate asks about these two again. Another commit, or another landing, is another question.

1. Look at the lines that the gate names before you write one. Was it lost by mistake? Then bring it back, and write nothing here.
2. A line is `- <landing> <later commit>: <why it is right>`, as the gate prints it, with the reason in place of `<why>`. The reason says which task replaced it and by what. A line without one is no answer.
3. The gate reads this file as it is on `main`, and writes nothing in it.

## Answers

- 750b7b498 0610dc863: T-P6-747 added `endingOf` to the import line of `scripts/lib/test-reuse.mjs`, rewrote its head and mended an indent. What T-P6-707 brought there is whole: the import of `clearRuns` from `temporary-room.mjs` and its one call, and the copy that it took out has not come back.
- 026ba0c3e acde7961e: T-P6-804 made the recording `63933a53…` again. It gained `installedEffect`, the assumption `a:installed-effect.1` and with them another `contentHash`; compared as JSON, everything else of it is as T-P6-802 left it.
- 155af6394 b413e636b: T-P6-780 moved exports of `@ts-lean/drt` to `without-runner.ts`. `leaveExitCodeIn` and `leftEnded` are exported there, `index.ts` passes them on, and `analyze.ts` imports `leftEnded` from there and still waits for it at its end.
- 155af6394 138cb46e5: T-P6-464 put `runDrtCommand` into `failingOnDefects`, so its last brace is `})` now. Its other changes add the exit code 4; the lines of T-P6-292 in `drt.ts` and `analyze.ts` are there.
- 155af6394 ea179fbdf: T-P6-532 judges a shard at `close` instead of `exit`, when its output has been read whole. `leftExitCode(out) ?? status`, which T-P6-292 brought, moved there with its comment.
- 155af6394 987b2fbe8: T-P6-486 makes the oracle of these rows executable with `chmodSync` instead of the program `chmod`. Nothing else of the rows changed.
- 155af6394 371b20452: T-P6-540 counts the processor time of the stopped thread instead of that of the whole process, and only where nobody says it that of the process, with 10 s. `stopBusy` takes the number of the thread for it; both rows of `left-threads.test.ts` are there, each also beside a thread that works, and the spec says the new rule.
- 155af6394 5018012f4: T-P6-559 no longer asks for or calls the exit listeners of others; `leave` goes behind them instead. That replaces the loop over the listeners and the sentence that forbade one of them to call `process.exit`.
- 155af6394 8f1fbabe5: T-P6-559 moved the lines that say an uncaught error into `endWith`, which is called from two places.
- 155af6394 cbf395b3d: T-P6-648 added the cause `unmade` to the list of causes of a runner's error; `unstoppable`, which T-P6-292 brought, is there.
