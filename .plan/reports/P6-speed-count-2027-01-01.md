# Where the processor time of 2027-01-01 went

Counted from existing records of this machine, 00:00 to 20:30 local time. Nothing was run for it. The form is that of [the day before](P6-speed-count-2026-12-31.md), and its section "Method" says what the script reads.

    python3 -I .plan/reports/P6-speed-count/count.py "2027-01-01 00:00" "2027-01-01 20:30"

All seconds are processor seconds unless a line says "clock".

## Result

| | 2026-12-31 | 2027-01-01 |
|---|---|---|
| Landings | 32 | 29 |
| Tasks landed | 85 | 64 |
| The landing places | 922,000 | 1,157,000 |
| for each task | 10,800 | 18,100 |
| Authors and reviewers | 678,000 | 484,000 |
| The checks of `main` | 144,000 | 171,000 |
| Rounds, red ones | 106, 28 | 114, 25 |
| Seconds in the red rounds | 273,000 | 351,000 |

**A task cost more in the landing places than the day before.** The repairs of the last days do not show in this count. Most of them landed in the afternoon or evening, and fewer tasks went through with more rounds. What the count names:

| Checks of the places that did not count or ran again | Seconds |
|---|---|
| Red | 65,000 |
| Ended early, most of them because another one was red | 27,000 |
| Green before, again because `main` had moved | 76,000 |
| Green before, again after a red check, and `main` had moved too | 70,000 |
| Green before, again after a red check | 25,000 |
| Green before, again for another reason | 28,000 |

The dearest checks were `cli-suite` with 254,000 s in 53 runs, `front-suite` with 184,000 s in 54, `script-tests` with 130,000 s in 70 and `translate-suite` with 83,000 s in 45.

**Red in all rounds:** `front-suite` 7 times, `translate-suite` 5, `throw-free` 2, `outcomes` 2, `qadi-e2e` 2. In 13 rounds the output says when the first test file was red; after that moment the rounds went on for 226 minutes by the clock and 125,000 s.

## The two stages of a round (T-P6-832)

Place 2 works in two stages since 17:41, place 1 since 19:05. Seven such rounds ended before 20:30.

| Round | Clock | Seconds | What came out |
|---|---|---|---|
| Place 2, 17:41 | 16 min | 8,800 | red in `plan-state`, a quick check |
| Place 2, 18:05 | 29 min | 20,000 | red in `translate-suite`, by a file of the second stage |
| Place 2, 18:34 | 16 min | 9,500 | green |
| Place 2, 19:04 | 19 min | 2,500 | red in three quick checks within 76 s, ended by hand |
| Place 1, 19:05 | 29 min | 8,300 | red in `front-first` |
| Place 1, 19:43 | 9 min | 1,200 | ended by hand |
| Place 1, 19:51 | 5 min | 1,100 | red in `gate-readers` at 53 s, ended by hand |

**Lost in the first of these rounds:** 7 min 9 s by the clock. `plan-state` was red only because the round stood on the head of place 1, and place 2 had to wait until that head had landed. T-P6-841 repairs it. The second round took 29 minutes for a red file that the first stage had left to the second.

**Beside the old order, as a calculation and not a measurement.** Ten rounds of this day under the old order were red in a dear suite: on average 25,900 s and 43 minutes. The two with two stages took 20,000 and 8,300 s, 29 minutes each. That would be about 23,000 s and 28 minutes less for the two together. They are two rounds with other changes in them, so this is a direction and no result.

**The green round** took 16 minutes, and its second stage began before the first one had ended. Nothing says that it became longer.

**Quick checks that were red late for the place:** in two of the seven rounds a red quick check cost more than five minutes, and the rule is one in five. In the round of 19:04 three quick checks were red after 76 s, and the longer checks of the first stage went on for 17 minutes. Under the old order a red quick check ended them. In the round of 17:41 it was 7 min 9 s, for the reason above.

## The recorder

What it saves and costs in 24 hours, counted in the afternoon. A range, since a run that did not happen has no length.

| Suite | Saved | Cost |
|---|---|---|
| cli | 274,000 to 340,000 | 79,000 to 159,000 |
| front | 195,000 to 242,000 | 69,000 to 122,000 |
| translate | 100,000 to 125,000 | 47,000 to 73,000 |
| script tests | 119,000 to 147,000 | 57,000 to 110,000 |
| drt | 40,000 to 50,000 | 7,000 to 12,000 |
| features | 15,000 to 18,000 | 5,000 to 9,000 |
| smt | 4,000 to 5,000 | 1,200 to 1,700 |
| tsir | 3,800 to 4,800 | 2,700 to 3,300 |

It pays in every suite. T-P6-855 makes it cheaper.

## Other numbers of the day

- **The rule about the time limit for `test-reuse.mjs` is dropped.** In three days 4 of 159 red files were red by a time limit alone, and the list of load flakes does the same for them.
- **Memory**, the highest use in GiB, and in brackets what was held of it. Main's checks with reuse 18.4, without it 25.6 and 25.8, half of all below 9; they ask for 26. cli 13.3 (11.3), translate 10.3 (6.3), front 8.5 (7.4), drt 7.1 (3.3); each is counted with 13. features 10.1 (8.3), counted with 4.2.
- **Two gaps in that count:** script-tests with 13.3 (8.7) and lean-scenarios with 13.2 (10.8) are counted with nothing. No run ended for lack of memory, so nothing is built for it.
- **Lean libraries that were not built before a run** cost 25,000 s on 29 December, 67,000 on the 30th, 54,200 on the 31st, and 2,200 on this day until 15:00. The cause is repaired (T-P6-713).
- **T-P6-838** asks for more: over the 505 tasks of five days `throw-free` is asked for 278 times in place of 247, `drt-mutation` 223 in place of 220, and `outcomes`, `emission` and `legacy-determinism` once more each.

## What the count does not show

- The limits that the last report names hold here too.
- The repairs of today that landed after 16:30, or wait for their landing (T-P6-823, 832, 833, 849, 850, 853), are for the count of the next day.
