/**
 * The files that the checks of the plan answer for (`scripts/plan-checks.mjs`): the protocol (T-P6-724), the task files, the trackers, the list of objectives and the reports (T-P6-856). A change of these alone
 * needs no full check. Not all of .plan/: tools and check-steps read other files there, such as the JSON files, and a script beside a report is code. `scripts/check-gate-readers.mjs` is red when a test that is not in
 * `PLAN_READERS` reads one of them.
 * It stands alone so that the net can ask it (T-P6-749): the table of the gate changes often, and what loads it is tested again each time.
 */
export const PLAN_PATHS = [".plan/PROTOCOL.md", ".plan/phases/", ".plan/TRACKER.md", ".plan/OBJECTIVES.md", ".plan/reports/", ".tasks/epics/", ".tasks/TRACKER.md"]
export const isPlanDocument = (file) => PLAN_PATHS.some((known) => (known.endsWith("/") ? file.startsWith(known) && file.endsWith(".md") : file === known))
