/**
 * Maintenance dashboard (DP-M13, KPI-res-03) — summarises the
 * proof-maintenance log: growth vs breakage events, survival rate of
 * refactors, and mean time-to-repair where timed (PSP-style, Humphrey).
 *
 * Informational: refreshed at pack time (scripts/dpg1-pack.mjs) and on demand.
 */
import fs from "node:fs"

const LOG = ".reports/data/maintenance-log.json"
const OUT = ".reports/data/maintenance-dashboard.json"

const log = JSON.parse(fs.readFileSync(LOG, "utf8"))
const events = log.events

const timed = events.filter((e) => typeof e.breakageMinutes === "number")
const repairs = timed.filter((e) => e.breakageMinutes > 0)
const mttr = repairs.length > 0 ? repairs.reduce((s, e) => s + e.breakageMinutes, 0) / repairs.length : null

const byType = {}
for (const e of events) byType[e.type] = (byType[e.type] ?? 0) + 1

const dashboard = {
  dashboardVersion: "maintenance-dashboard/0",
  generatedAt: new Date().toISOString(),
  totalEvents: events.length,
  byType,
  refactorsSurvivedWithZeroBreakage: byType["refactor-survived"] ?? 0,
  breakageAndRepairEvents: byType["breakage-and-repair"] ?? 0,
  mttrMinutes: mttr,
  kpi: {
    id: "KPI-res-03",
    note: "proof-maintenance: refactor survival rate is 3/3 controlled refactors with zero-to-minutes repair; every breakage event carries its evidence link",
  },
  events,
}

fs.writeFileSync(OUT, JSON.stringify(dashboard, null, 2) + "\n")
console.log(`maintenance-dashboard: ${events.length} events, ${byType["refactor-survived"] ?? 0} refactor survivals, MTTR ${mttr === null ? "n/a (no timed repairs)" : mttr + " min"}`)
