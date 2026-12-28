import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { NO_ROOM, noRoom } from "../scripts/lib/temporary-room.mjs"
import { world } from "./support/gate-world.ts"

/** T-P6-482: /tmp had no free file entries, and what ran at that moment looked red. Nothing starts then, and it says why. */

const GIB = 2 ** 30
/** A file system of `size` GiB with `free` of them, and `entries`, `[free, all]`. */
const disk = (size: number, free: number, [ffree, files]: readonly [number, number] = [900, 1000]) => ({ bsize: GIB, blocks: size, bavail: free, bfree: free, files, ffree })
const on = (disks: Record<string, ReturnType<typeof disk>>, env: Record<string, string> = {}) => noRoom({ folders: Object.keys(disks), statfs: (folder: string) => disks[folder]!, env })

describe("what is short (T-P6-482)", () => {
  it("nothing, with a twentieth of both free", () => {
    expect(on({ "/t": disk(40, 2, [50, 1000]) })).toBeNull()
  })

  it("the entries, whatever space is free", () => {
    expect(on({ "/t": disk(47, 32, [49, 1000]) })).toMatch(/^no room for temporary files, nothing was started: \/t has 49 of 1000 file entries left \(4\.9 %; 5 % are needed\)/)
    expect(on({ "/t": disk(47, 32, [0, 1000]) }, { TSL_MIN_FREE_GB: "0" })).toContain("0 of 1000 file entries")
  })

  it("the space, whatever entries are free; 5 GiB are enough on a large disk", () => {
    expect(on({ "/t": disk(40, 1.9) })).toContain("/t has 1.9 of 40.0 GiB free, and 2.0 GiB are needed")
    expect(on({ "/t": disk(2000, 5) })).toBeNull()
    expect(on({ "/t": disk(2000, 4.9) })).toContain("5.0 GiB are needed")
  })

  it("no entries where the file system has no fixed number of them", () => {
    expect(on({ "/t": disk(2000, 300, [0, 0]) })).toBeNull()
  })

  it("the second folder too, and it is named", () => {
    expect(on({ "/work": disk(2000, 300, [0, 0]), "/t": disk(47, 32, [1, 1000]) })).toContain("/t has 1 of 1000")
  })

  it("`TSL_MIN_FREE_GB` is another amount of space, 0 none; what is no amount is an error", () => {
    expect(on({ "/t": disk(40, 6) }, { TSL_MIN_FREE_GB: "7" })).toContain("7.0 GiB are needed")
    expect(on({ "/t": disk(40, 0) }, { TSL_MIN_FREE_GB: "0" })).toBeNull()
    expect(() => on({ "/t": disk(40, 6) }, { TSL_MIN_FREE_GB: "x" })).toThrow('got "x"')
  })

  it("a folder that is not there is not short; another failure is not hidden", () => {
    const failing = (code: string) => () => {
      throw Object.assign(new Error(code), { code })
    }
    expect(noRoom({ folders: ["/none"], statfs: failing("ENOENT"), env: {} })).toBeNull()
    expect(() => noRoom({ folders: ["/none"], statfs: failing("EACCES"), env: {} })).toThrow("EACCES")
  })

  it("asks the folder of this run and /tmp", () => {
    const asked: string[] = []
    noRoom({ statfs: (folder: string) => (asked.push(folder), disk(40, 40)), env: {} })
    expect(asked).toEqual([...new Set([os.tmpdir(), "/tmp"])])
  })
})

/** More than any disk has. */
const NONE_IS_ENOUGH = { TSL_MIN_FREE_GB: "1e12" }

describe("heavy.mjs and the gate start nothing then", { timeout: 60_000 }, () => {
  const dirs: string[] = []
  afterEach(() => {
    vi.unstubAllEnvs()
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  })

  it("heavy.mjs ends with 5, before it waits, and leaves nothing in the queue", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "room-"))
    dirs.push(dir)
    const env = { ...process.env, TSL_SLOT_DIR: path.join(dir, "slots"), TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", ...NONE_IS_ENOUGH }
    const { status, stderr } = spawnSync(process.execPath, ["scripts/heavy.mjs", "--kind", "suite", "--", "touch", path.join(dir, "started")], { encoding: "utf8", env })
    expect(stderr).toContain("heavy: no room for temporary files, nothing was started: ")
    expect({ status, started: existsSync(path.join(dir, "started")) }).toEqual({ status: NO_ROOM, started: false })
    expect(existsSync(env.TSL_SLOT_DIR) ? readdirSync(env.TSL_SLOT_DIR).filter((name) => name !== "gate") : []).toEqual([])
  })

  it("the gate refuses, and runs no check", () => {
    vi.stubEnv("TSL_MIN_FREE_GB", NONE_IS_ENOUGH.TSL_MIN_FREE_GB)
    const { gate, ran } = world()
    const { status, out } = gate()
    expect(out).toContain("gate: REFUSED: no room for temporary files, nothing was started: ")
    expect({ status, ran: ran() }).toEqual({ status: 3, ran: [] })
  })

  it("a check that finds the folder full is not red: the gate refuses and keeps no result of it; a check that is red beside it counts", () => {
    const { dir, gate, ran } = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(dir, "no-room-b"), "")
    const first = gate()
    expect(first.out).toContain("NO RESULT, the folder of temporary files is full  b")
    expect(first.out).toContain("run the gate again")
    expect(first.status).toBe(3)
    ran()
    rmSync(path.join(dir, "no-room-b"))
    expect(gate().status).toBe(0)
    expect(ran()).toEqual(["start b", "end b"])

    const both = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(both.dir, "no-room-b"), "")
    writeFileSync(path.join(both.dir, "red-a"), "")
    expect(both.gate().status).toBe(1)
  })
})
