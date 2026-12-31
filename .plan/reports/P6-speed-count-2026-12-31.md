# Where the processor time of 2026-12-31 went

Counted from existing records of this machine, 00:00 to 20:30 local time, `main` at 9b9ba4107. Nothing was run for it.

## Method

    python3 -I .plan/reports/P6-speed-count/count.py "2026-12-31 00:00" "2026-12-31 20:30"

The script says at its top what it reads: the processor time that systemd writes to the user journal at the end of each run, the logs of the gates, the output of the rounds in both landing places, and the merges of `main`. The logs of the gates are kept for 7 days, so a count of an older day is no longer possible. All seconds are processor seconds unless a line says otherwise.

## Result

32 landings with 85 tasks.

| Who | Seconds | For each task |
|---|---|---|
| The two landing places | 922,000 | 10,800 |
| Authors and reviewers; the records do not tell them apart | 678,000 | 8,000 |
| The checks of `main` that ended in the span | 144,000 | 1,700 |

What the landing places spent on checks that did not count or ran again:

| Kind | Seconds |
|---|---|
| Red checks that ran again | 47,000 |
| Checks that ended early, most of them because another one was red | 43,000 |
| Green before, again after a red check | 56,000 |
| Green before, again after a red check, and `main` had moved too | 67,000 |
| Green before, again because `main` had moved | 72,000 |
| Green before, again for another reason | 15,000 |

The first four lines are 213,000 s. The third to the fifth line count the second run, not the first.

## The red rounds

28 of 106 rounds were red, with 273,000 s in them.

- 14 were red in a dear check: 248,000 s. Red in all rounds: `translate-suite` 6 times, `front-suite` 5, `cli-suite` 4, `throw-free` 3, `library` 2, `generality-census` 2.
- 14 were red only in a cheap check: 25,000 s. In three of them it was `gate-readers`, which is asked late: 21,800 s. The other eleven cost 3,000 s together, because the quick checks run first and end the others.
- In ten rounds with a red test file, the output says when the first one was red alone. After that moment the rounds went on for 139 minutes and 62,000 s.
- One round was red only because of a time limit on a full machine: 02:42 in place 2, `tests/affected-tests.test.ts`, 120 s.

## Compared with other counts

- [P6-speed-measure](P6-speed-measure.md) counted 27 to 29 December: about 3,800 s for each task in the gates, "rather too low", and 1,930 s in the checks of `main`. It counted the gates in another way, so the first number is not to be compared with the 10,800 here.
- A first count of this day, sent to the coordinator on the evening and not kept, called `outcomes` red ten times, `generality-proofs` five times and `report-claims` four times. That was wrong: the gate had ended them because another check was red, and the log of an ended check says FAILED too. This script takes only the gate's own lines `RED`.

## What the count does not show

- Which landing place a merge came from is taken from the logs around its time; for a few landings this is uncertain. It moves seconds between the lines "after a red check" and "`main` had moved", not the sum.
- The quick checks run in a scope that no log names. Their time in the places comes from the gate logs and is taken off the authors and reviewers.
