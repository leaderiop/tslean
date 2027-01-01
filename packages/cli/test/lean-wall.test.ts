import { chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { arch, homedir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { parseVerifyArgs } from "../src/commands/verify.ts"
import { processToolchain, readLakefile, resolveLake } from "../src/lean/index.ts"
import type { NoWall, Wall } from "../src/lean/index.ts"
import { workspaceMarks } from "../src/lean/judge.ts"
import { proofBuild } from "../src/lean/package-copy.ts"
import { importsOf } from "../src/lean/proof-build.ts"
import { FORBIDDEN, likelyCause, openWall } from "../src/lean/wall.ts"
import type { Walled } from "../src/lean/wall.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { ENV, REPO, exists, removeScratch, verifyInProcess } from "./support/verify-run.ts"
import { folder, instead, project, put, shell } from "./support/walled-library.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-472: the code of a proof library runs behind a wall. Every attempt to do harm here is a mark in a folder that the test made. */

removeScratch()
afterEach(() => {
  vi.unstubAllEnvs()
})

const run = ({ path, args, env }: Walled): { readonly exit: number; readonly output: string } => {
  const { code, stdout, stderr } = runCommand(path, args, { env })
  return { exit: code, output: stdout + stderr }
}
const open = (reads: readonly string[] = []): Wall => {
  const wall = openWall({ reads, run })
  if (!("start" in wall)) throw new Error(wall.reason)
  return wall
}
/** Runs `script` behind a wall; its output. */
const behind = (script: string, { reads = [], writes = [folder()], env = {} }: { readonly reads?: readonly string[]; readonly writes?: readonly string[]; readonly env?: Readonly<Record<string, string>> } = {}): string => {
  const wall = open()
  try {
    const { path, args, env: around } = wall.start("/bin/sh", ["-c", script], { cwd: writes[0]!, reads, writes, env })
    return runCommand(path, args, { env: around }).stdout.trim()
  } finally {
    wall.close()
  }
}
describe("the wall", () => {
  it("shows only what it is given: no variable, no home, no temporary file of others, no service, no network, no process, no terminal", () => {
    const [shown, hidden] = [folder(), folder()]
    put(shown, { a: "A" })
    put(hidden, { b: "B" })
    vi.stubEnv("TSL_SECRET", "s3cret")
    const name = `tsl-row-${shown.split("-").at(-1)!}`
    const seen = behind(`
      echo "env $(env | cut -d= -f1 | sort | tr '\\n' ' ')"
      echo "home $HOME $(ls -A "$HOME" | wc -l)"
      echo "tmp $(find /tmp -mindepth 1 -maxdepth 3 | grep -v -e '/tsl-walled-' -e '^/tmp/tr[0-9][^/]*$' -e '^/tmp/tr[0-9][^/]*/t$' | wc -l)"
      echo "run $(ls -A /run /var /root /srv /mnt /opt /sys 2>/dev/null | wc -l)"
      echo "net $(tail -n +3 /proc/net/dev | cut -d: -f1 | tr -d ' ' | tr '\\n' ' ')"
      echo "keys $(cat /proc/keys | wc -c)"
      echo "pids $(ls /proc | grep -c '^[0-9]')"
      read -r pid name state parent group session rest < /proc/self/stat; echo "session $session"
      echo "secret $(cat /proc/[0-9]*/environ 2>/dev/null | tr '\\0' '\\n' | grep -c s3cret)"
      echo "a $(cat '${shown}/a') b $(cat '${hidden}/b' 2>/dev/null)"
      cd /; for each in *; do [ -d "$each" ] && (: > "$each/${name}"); done 2>/dev/null; ls -d /*/${name}`, { reads: [shown], env: { GIVEN: "1" } }).split("\n")
    expect(seen[0]).toMatch(/^env GIVEN HOME LANG (?:OLDPWD )?PATH PWD (?:SHLVL )?TMPDIR (?:_ )?$/)
    expect(seen.slice(1, 6)).toEqual(["home /home/build 0", "tmp 0", "run 0", "net lo ", "keys 0"])
    expect(Number(seen[6]!.split(" ")[1])).toBeLessThan(10)
    // 0 is a session from outside: with it a program behind the wall could type into the terminal of the one who called.
    expect(seen[7]).toMatch(/^session [1-9]/)
    // `/dev` and `/tmp` are of the wall alone, and gone with it.
    expect(seen.slice(8)).toEqual(["secret 0", "a A b ", `/dev/${name}`, `/tmp/${name}`])
    expect(["/dev", "/tmp"].filter((dir) => runCommand("test", ["-e", `${dir}/${name}`]).code === 0)).toEqual([])
  })

  it("lets a call write into its own folders only; one of them can lie in a folder that is only read", () => {
    const outer = folder()
    put(outer, { "ours/a": "ours", "theirs/.lake/b": "" })
    const said = behind("cd ../..; echo x > ours/a; rm -f ours/a; echo x > new; mv theirs gone; ln -s ../../ours/a theirs/.lake/link; echo x > theirs/.lake/link; echo x > theirs/.lake/c; echo end", { reads: [outer], writes: [join(outer, "theirs/.lake")] })
    expect(said).toBe("end")
    expect([readFileSync(join(outer, "ours/a"), "utf8"), readdirSync(outer).sort(), readFileSync(join(outer, "theirs/.lake/c"), "utf8")]).toEqual(["ours", ["ours", "theirs"], "x\n"])
  })

  it.each(["a b", "a:b", "a,b", "a\\b", "a=b", "$(touch x)", "ä'\"", "-a"])("a folder whose name is %s", (name) => {
    const dir = join(folder(), name)
    mkdirSync(dir)
    behind("echo x > here", { writes: [dir] })
    expect(readdirSync(dir)).toEqual(["here"])
  })

  it("leaves no process behind, not one with a session of its own", async () => {
    const dir = folder()
    // It ends by itself after a minute, whatever happens.
    const said = behind("setsid sh -c 'i=0; while [ $i -lt 600 ]; do echo x >> beat; sleep 0.1; i=$((i+1)); done' >/dev/null 2>&1 &\nwhile [ ! -e beat ]; do sleep 0.05; done; echo begun", { writes: [dir] })
    expect(said).toBe("begun")
    const size = (): number => readFileSync(join(dir, "beat"), "utf8").length
    const before = size()
    await new Promise((done) => setTimeout(done, 1000))
    expect(size()).toBe(before)
  })

  it("the program is the first process of its own, with no environment but the given one, and nothing writes once its end is told", () => {
    const dir = folder()
    expect(behind("tr '\\0' '\\n' < /proc/1/environ | grep -v '^PWD=/' | cut -d= -f1 | sort | tr '\\n' ' '; tr '\\0' ' ' < /proc/1/cmdline | cut -d' ' -f1; grep '^PWD=' /proc/1/environ -c", { writes: [dir] }).split("\n")[0]).toBe("HOME LANG PATH TMPDIR /bin/sh")
    const size = (): number => readdirSync(dir).reduce((sum, name) => sum + readFileSync(join(dir, name), "utf8").length, 0)
    for (let i = 0; i < 10; i += 1) {
      behind("for k in 1 2 3 4 5 6 7 8; do setsid sh -c 'while :; do echo x; done' > w$k 2>/dev/null & done; sleep 0.1; echo end", { writes: [dir] })
      const before = size()
      runCommand("sleep", ["0.05"])
      expect(size()).toBe(before)
    }
  })

  it("ends with the one who called it, also when that one is killed", async () => {
    const dir = folder()
    const wall = open()
    const { path, args, env } = wall.start("/bin/sh", ["-c", "setsid sh -c 'i=0; while [ $i -lt 600 ]; do echo x >> beat; sleep 0.1; i=$((i+1)); done' >/dev/null 2>&1 & sleep 60"], { cwd: dir, writes: [dir] })
    // `timeout` kills the first process alone, as nothing else outside the wall can be asked to end those behind it.
    runCommand("timeout", ["--foreground", "--signal=KILL", "2", path, ...args], { env, limitMs: 30_000 })
    wall.close()
    const size = (): number => readFileSync(join(dir, "beat"), "utf8").length
    await new Promise((done) => setTimeout(done, 300))
    const before = size()
    expect(before).toBeGreaterThan(0)
    await new Promise((done) => setTimeout(done, 1000))
    expect(size()).toBe(before)
  })

  const perl = ["/usr/bin/perl", "/bin/perl"].find((path) => exists(path))
  const machine = runCommand("uname", ["-m"]).stdout.trim()
  it.skipIf(perl === undefined || !/^(?:x86_64|aarch64)$/.test(machine))("refuses the calls to the keyrings of the kernel, and no other", () => {
    const calls = machine === "x86_64" ? [248, 249, 250, 39] : [217, 218, 219, 172]
    // The last one asks for the number of the process.
    expect(behind(`exec ${perl} -e 'for my $n (${calls.join(",")}) { my $r = syscall($n, 0, 0, 0, 0, 0); print $r > 0 ? "yes " : 0 + $!, " " }'`)).toBe("1 1 1 yes")
  })

  const refusal = (reads: readonly string[] = []): string => (openWall({ reads, run }) as NoWall).reason
  /** A `bwrap` whose arguments, one on a line, `sed` changed before. When that changed nothing, the arguments are somewhere else now, and
   * the row would try the wall as it is: then the refusal says so. */
  const edited = (script: string): string => {
    const [given, list] = ["given", "list"].map((name) => join(folder(), name))
    return `cat <&8 > '${given}'; tr '\\0' '\\n' < '${given}' | sed '${script}' | tr '\\n' '\\0' > '${list}'; if cmp -s '${given}' '${list}'; then echo 'this row changed no argument' >&2; exit 1; fi; exec 8<'${list}'; exec /usr/bin/bwrap "$@"`
  }
  it("is none where `bwrap` does not do what it is asked, and says what is missing", () => {
    const real = "/usr/bin/bwrap"
    const cases: readonly (readonly [string, string])[] = [
      ["echo not allowed >&2; exit 1", "the system refused it (exit code 1): not allowed"],
      ["exit 0", "the system refused it (exit code 0)"],
      // It starts the program with no wall at all.
      ['while [ "$1" != -- ]; do shift; done; shift; exec "$@"', "a folder that is only read could be written behind it"],
      [edited("s/^--ro-bind$/--bind/"), "a folder that is only read could be written behind it"],
      [edited("/^--unshare-all$/d"), "--as-pid-1 requires --unshare-pid"],
      [edited("/^--unshare-all$/d; /^--as-pid-1$/d"), "the program behind it is not in a namespace of its own (pid)"],
      [edited("/^--as-pid-1$/d"), "the program behind it is not the first process there"],
      [`exec ${real} --share-net "$@"`, "is not in a namespace of its own"],
      [edited("/^--seccomp$/,/^9$/d"), "the calls to the keyrings of the kernel are not refused behind it"],
    ]
    const reads = folder()
    for (const [script, reason] of cases) {
      instead(script)
      const said = refusal([reads])
      if (script.includes("--share-net")) {
        // The later option wins: all namespaces are unshared again, and the wall is a whole one.
        expect(openWall({ reads: [reads], run })).toHaveProperty("start")
      } else expect(said, script).toContain(reason)
    }
    expect(readdirSync(reads)).toEqual([])
  })

  /** Filters of calls for the kernel, as a file for `bwrap`: `[code, jump if true, jump if false, value]`. */
  const filterFile = (rules: readonly (readonly [number, number, number, number])[]): string => {
    const file = join(folder(), "filter")
    writeFileSync(file, Uint8Array.from(rules.flatMap(([code, yes, no, value]) => [code, 0, yes, no, value & 255, (value >>> 8) & 255, (value >>> 16) & 255, value >>> 24])))
    return file
  }
  const ALLOW = [0x06, 0, 0, 0x7fff0000] as const
  /** A `bwrap` that puts this filter in the place of ours. */
  const withFilter = (file: string): string => `exec 9<'${file}'; exec /usr/bin/bwrap "$@"`
  /** Runs what is asked under a filter of its own, as a container does. */
  const under = (filter: string) => (each: Walled): ReturnType<typeof run> =>
    run({ path: "/bin/sh", args: ["-c", 'exec 7<"$1"; shift; exec /usr/bin/bwrap --bind / / --dev-bind /dev /dev --seccomp 7 -- "$@"', "outer", filter, each.path, ...each.args], env: each.env })
  /** The filter of the wall itself. */
  const ours = (): string => {
    const file = join(folder(), "filter")
    instead(`cat <&9 > '${file}'; exit 1`)
    refusal()
    vi.unstubAllEnvs()
    return file
  }

  it("is none where `bwrap` sets another filter than ours, which allows the calls", () => {
    instead(withFilter(filterFile([ALLOW])))
    expect(refusal()).toBe("the calls to the keyrings of the kernel are not refused behind it (add_key)")
  })

  it("under a filter from outside, which refuses the calls or allows them, it is one; and when that one refuses them, ours is not missed", () => {
    const wallUnder = (filter: string): string => {
      const wall = openWall({ reads: [folder()], run: under(filter) })
      if (!("start" in wall)) return wall.reason
      wall.close()
      return "a wall"
    }
    const [refuses, allows] = [ours(), filterFile([ALLOW])]
    expect([refuses, allows].map(wallUnder)).toEqual(["a wall", "a wall"])
    instead(edited("/^--seccomp$/,/^9$/d"))
    expect([refuses, allows].map(wallUnder)).toEqual(["a wall", "the calls to the keyrings of the kernel are not refused behind it (add_key)"])
  })

  /** Each call, by the machine type that the kernel tells a filter, and its number. */
  const NUMBERS: Readonly<Record<string, readonly (readonly [string, number, number])[]>> = {
    x64: [["add_key", 248], ["request_key", 249], ["keyctl", 250]].flatMap(([name, number]) => [
      [`${name}`, 0xc000003e, Number(number)], [`${name} of x32`, 0xc000003e, 0x40000000 + Number(number)], [`${name} of the 32-bit x86`, 0x40000003, Number(number) + 38],
    ] as const),
    arm64: [["add_key", 0xc00000b7, 217], ["request_key", 0xc00000b7, 218], ["keyctl", 0xc00000b7, 219]],
  }
  it("each of the calls is tried", () => {
    for (const [machine, calls] of Object.entries(NUMBERS)) expect(FORBIDDEN[machine]!.map((each) => each.name).sort()).toEqual(calls.map(([name]) => name).sort())
  })
  it.each(NUMBERS[arch()] ?? [])("is none where the filter lets %s through, and only that", (name, machineType, number) => {
    const more = filterFile([[0x20, 0, 0, 4], [0x15, 0, 3, machineType], [0x20, 0, 0, 0], [0x15, 0, 1, number], ALLOW])
    const joined = join(folder(), "joined")
    writeFileSync(joined, Uint8Array.from([...readFileSync(more), ...readFileSync(ours())]))
    instead(withFilter(joined))
    const alone = join(folder(), "call")
    const { old, program } = FORBIDDEN[arch()]!.find((each) => each.name === name)!
    writeFileSync(alone, program, { mode: 0o755 })
    // A kernel without the calls of the 32-bit x86 has nothing that a filter could let through.
    if (old && runCommand("/bin/sh", ["-c", `'${alone}'; exit $?`]).code === 139) expect(openWall({ reads: [], run })).toHaveProperty("start")
    else expect(refusal()).toBe(`the calls to the keyrings of the kernel are not refused behind it (${name})`)
  })

  /** What the trial says when the answer of a call is changed: `null` leaves it out. */
  const answered = (call: number, code: number | null): string => {
    const wall = openWall({ reads: [], run: (each) => {
      const { exit, output } = run(each)
      const line = new RegExp(`^call ${call} 42\\n`, "m")
      expect(output).toMatch(line)
      return { exit, output: output.replace(line, code === null ? "" : `call ${call} ${code}\n`) }
    } })
    if (!("start" in wall)) return wall.reason
    wall.close()
    return "a wall"
  }
  it("only \"not permitted\" counts: a program that did not start, was stopped or said nothing is no answer", () => {
    const untried = (code: number | string): string => `it could not be tried whether the calls to the keyrings of the kernel are refused behind it (add_key: exit code ${code})`
    expect([42, 43, 0, 1, 126, 127, 139, 159, null].map((code) => answered(0, code))).toEqual([
      "a wall", "the calls to the keyrings of the kernel are not refused behind it (add_key)", ...[0, 1, 126, 127, 139, 159, "unknown"].map(untried),
    ])
  })
  it.skipIf(arch() !== "x64")("a kernel without the calls of the 32-bit x86 stops the program that makes one, and that is as good", () => {
    const old = FORBIDDEN["x64"]!.findIndex((each) => each.old)
    const { name, program } = FORBIDDEN["x64"]![old]!
    /** The trial with an instruction that stops the program (`hlt`) in the place of the two bytes at `at` in the program of this call. */
    const stoppedAt = (at: number): string => {
      const wall = openWall({ reads: [], run: (each) => {
        writeFileSync(join(dirname(each.args[3]!), `call-${old}`), Uint8Array.from([...program.slice(0, at), 0xf4, 0x90, ...program.slice(at + 2)]))
        const { exit, output } = run(each)
        expect(output).toContain(`\ncall ${old} 139\n`)
        return { exit, output }
      } })
      if (!("start" in wall)) return wall.reason
      wall.close()
      return "a wall"
    }
    const call = program.findIndex((byte, i) => byte === 0xcd && program[i + 1] === 0x80)
    expect(call).toBeGreaterThan(120)
    // One that is stopped before it speaks, at its first instruction or at the write, was stopped for another reason than its call.
    const other = `it could not be tried whether the calls to the keyrings of the kernel are refused behind it (${name}: exit code 139)`
    expect([call, 120, 120 + 5 + 5 + 7 + 5].map(stoppedAt)).toEqual(["a wall", other, other])
    expect(answered(old, 126)).toContain("exit code 126")
  })

  /** Runs what is asked where no program of `dir` may be started. */
  const noexec = (dir: string) => (each: Walled): ReturnType<typeof run> =>
    run({ path: "/usr/bin/unshare", args: ["-rm", "/bin/sh", "-c", 'mount --bind "$1" "$1" && mount -o remount,bind,noexec "$1" || exit 9; shift; exec "$@"', "noexec", dir, each.path, ...each.args], env: each.env })
  const still = folder()
  const canMount = exists("/usr/bin/unshare") && noexec(still)({ path: "/bin/true", args: [], env: { PATH: "/usr/bin:/bin" } }).exit === 0
  it.skipIf(!canMount)("is one where programs of the folder for temporary files may not be started", () => {
    const dir = folder()
    put(dir, { it: "#!/bin/sh\n" })
    chmodSync(join(dir, "it"), 0o755)
    expect(noexec(dir)({ path: "/bin/sh", args: ["-c", `'${dir}/it'; echo $?`], env: { PATH: "/usr/bin:/bin" } }).output).toMatch(/^126\n/)
    vi.stubEnv("TMPDIR", dir)
    const wall = openWall({ reads: [], run: noexec(dir) })
    expect(wall).toHaveProperty("start")
    ;(wall as Wall).close()
  })

  it.each([
    ["whose calls the filter does not know", "riscv64", "its filter of calls knows x86-64 and AArch64, and this is riscv64"],
    ["where the programs of the trial were never run", "arm64", "the programs that try its filter of calls were never run on a machine like this one (arm64), so nothing shows that it holds here"],
  ])("is none on a machine %s", (_, machine, reason) => {
    const real = Object.getOwnPropertyDescriptor(process, "arch")!
    Object.defineProperty(process, "arch", { ...real, value: machine })
    try {
      expect(openWall({ reads: [], run: () => expect.unreachable() })).toEqual({ reason })
    } finally {
      Object.defineProperty(process, "arch", real)
    }
  })

  // The machine code of both machines, as a disassembler reads it; only that of this machine is run here.
  it("the program for AArch64 is the one that was read with a disassembler", () => {
    const code = (i: number): readonly string[] => [...FORBIDDEN["arm64"]![i]!.program.slice(120)].map((byte) => byte.toString(16).padStart(2, "0")).join("").match(/.{8}/g)!
    const rest = ["010000d4", "1f040031", "e0079f1a", "00a80011", "a80b80d2", "010000d4"]
    expect([0, 1, 2].map(code)).toEqual(["281b80d2", "481b80d2", "681b80d2"].map((number) => ["000080d2", "010080d2", "020080d2", "030080d2", "040080d2", number, ...rest]))
  })

  it("is none where it shows the home of the user", () => {
    const home = folder()
    put(home, { ".secret": "" })
    vi.stubEnv("HOME", home)
    instead(edited(`s|^--remount-ro$|--ro-bind\\n${home}\\n${home}\\n--remount-ro|`))
    expect(refusal([folder()])).toBe(`${home} was seen behind it`)
  })

  it.each([["the root", "s|^--unshare-all$|&\\n--bind\\nFROM\\n/|", "/"], ["the temporary folder", "s|^--tmpfs$|--bind\\nFROM|", "/tmp"]])("is none where %s is a folder from outside, whatever lies in it", (_, change, at) => {
    instead(edited(change.replace("FROM", folder())))
    expect(refusal([folder()])).toBe(`${at} was seen behind it`)
  })

  it("is none where the trial cannot say what is mounted", () => {
    const silent = (each: Walled): ReturnType<typeof run> => {
      const { exit, output } = run(each)
      return { exit, output: output.split("\n").filter((line) => !line.startsWith("mount ")).join("\n") }
    }
    expect(openWall({ reads: [folder()], run: silent })).toEqual({ reason: "it cannot be told what is mounted behind it" })
  })

  it("the trial names no folder but those of the wall: what lies beside them is no input of a test that starts one", () => {
    const reads = folder()
    const words: string[] = []
    const wall = openWall({ reads: [reads], run: (each) => {
      words.push(...each.args)
      return run(each)
    } })
    if ("start" in wall) wall.close()
    expect(words).toContain(reads)
    expect(words.filter((word) => word === dirname(reads) || word === homedir())).toEqual([])
  })

  it("leaves nothing in the folder for temporary files, whether it held or not", () => {
    const own = folder()
    const bad = folder()
    put(bad, { bwrap: "#!/bin/sh\nexit 1\n" })
    chmodSync(join(bad, "bwrap"), 0o755)
    vi.stubEnv("TMPDIR", own)
    open().close()
    vi.stubEnv("PATH", `${bad}:${ENV.PATH}`)
    refusal()
    expect(readdirSync(own)).toEqual([])
  })
})

describe("what is built, and in which order", () => {
  it("the imports of a source are read from its header", () => {
    expect(importsOf("import A\nimport B.C -- D\n/- import E /- F -/ -/ import G\nopen A\nimport H\n")).toEqual(["A", "B.C", "G"])
    expect(importsOf("/-! doc -/\nmodule\nprelude\npublic import A\nmeta import B\npublic meta import all C\nimport all D\n\ndef x := 1")).toEqual(["A", "B", "C", "D"])
    expect(importsOf("")).toEqual([])
    expect(importsOf("import A\n-- the end")).toEqual(["A"])
    expect(importsOf(`import A\n/-${"x".repeat(9000)}-/\nimport B`)).toEqual(["A", "B"])
  })

  it("each package of others alone, after those that it requires, and the modules of ours that only they need before all", () => {
    const base = folder()
    const lakefile = (name: string, requires: readonly string[], libraries: readonly string[]): string =>
      [`name = "${name}"`, ...requires.map((each) => `\n[[require]]\nname = "${each}"\npath = "../${each}"`), ...libraries.map((each) => `\n[[lean_lib]]\nname = "${each}"`), ""].join("\n")
    put(base, {
      "repo/lakefile.toml": lakefile("repo", [], ["R"]), "repo/R/Used.lean": "", "repo/R/More.lean": "", "repo/R/Never.lean": "",
      "made/lakefile.toml": lakefile("made", ["repo"], ["G"]), "made/G.lean": "import R.Used\n",
      "low/lakefile.toml": lakefile("low", ["repo"], ["Low"]), "low/Low.lean": "import R.More\n", "low/Low/Not.lean": "", "low/note.txt": "",
      "idle/lakefile.toml": lakefile("idle", [], ["Idle"]), "idle/Idle.lean": "",
      "top/lakefile.toml": lakefile("top", ["made", "idle", "low", "repo"], ["P"]), "top/P.lean": "import G\nimport P.In\n", "top/P/In.lean": "import Low\nimport Lean.Elab.Command\n", "top/other.lean": "",
    })
    const top = join(base, "top")
    const plan = proofBuild(top, { proofs: "P", repository: join(base, "repo"), generated: join(base, "made"), root: "G" })
    expect(plan.ours).toEqual(["R.More"])
    expect(plan.builds).toEqual([
      { package: "low", dir: join(base, "low"), targets: ["+Low"], sees: [], ours: ["R.More"] },
      { package: "top", dir: top, targets: ["P"], sees: ["made", "idle", "low"].map((each) => join(base, each)), ours: ["R.More", "R.Used"] },
    ])
    // The generated library itself: no package of others, and all that it needs is still to build.
    const made = proofBuild(join(base, "made"), { proofs: "G", repository: join(base, "repo"), generated: join(base, "repo"), root: null })
    expect([made.ours, made.builds]).toEqual([["R.Used"], [{ package: "made", dir: join(base, "made"), targets: ["G"], sees: [], ours: ["R.Used"] }]])
    expect(plan.reads).toEqual(expect.arrayContaining(["top/P.lean", "top/P", "top/.lake", "low/Low", "low/Low.lean", "repo/R", "idle/Idle.lean"].map((each) => join(base, each))))
    expect(plan.reads.filter((each) => /note|other/.test(each) || [top, join(base, "low")].includes(each))).toEqual([])
    expect([...plan.folders].sort()).toEqual(["idle", "low", "made", "repo", "top"].map((each) => join(base, each, ".lake/build/lib/lean")))
  })

  it("what a link in the library of others leads to is not opened", () => {
    const base = folder()
    put(base, { "secret/key": "", "secret/In.lean": "", "repo/lakefile.toml": 'name = "repo"\n', "top/lakefile.toml": 'name = "top"\n\n[[lean_lib]]\nname = "P"\n\n[[lean_lib]]\nname = "Q"\n' })
    symlinkSync(join(base, "secret"), join(base, "top/P"))
    symlinkSync(join(base, "secret/key"), join(base, "top/P.lean"))
    symlinkSync(join(base, "secret"), join(base, "top/Q"))
    const { reads } = proofBuild(join(base, "top"), { proofs: "P", repository: join(base, "repo"), generated: join(base, "repo"), root: "G" })
    expect(reads.map((each) => realpathSync(each)).filter((each) => each.includes("secret"))).toEqual([])
  })
})

describe("what is said when the system refuses it", () => {
  const said = "bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted"
  it("names AppArmor's restriction only when the setting is on and bwrap failed so, and does not advise to switch it off", () => {
    const hint = likelyCause(said, "1\n")
    expect(hint).toMatch(/likely cause: AppArmor restricts user namespaces .* https:\/\/documentation\.ubuntu\.com\/release-notes\/24\.04\/ and docs\/getting-started\.md$/)
    expect(hint).not.toMatch(/sysctl|switch|disable|=\s*0/)
    for (const setting of ["0\n", "", "2"]) expect(likelyCause(said, setting)).toBe("")
    for (const other of ["", "bwrap: Can't mkdir /x: Operation not permitted", "bwrap: execvp x: No such file or directory", `echo ${said}`]) expect(likelyCause(other, "1\n")).toBe("")
  })
})

describe("a real verify", { timeout: 900_000 }, () => {
  it("`--gate` takes no result that rests on trust", () => {
    expect(parseVerifyArgs(["--gate", "--trust-proof-build"])).toBe("--gate accepts no result that rests on --trust-proof-build")
    expect(parseVerifyArgs(["--trust-proof-build"])).toMatchObject({ gate: false, trustProofBuild: true })
    expect(parseVerifyArgs(["--gate"])).toMatchObject({ gate: true, trustProofBuild: false })
  })

  it("where the settings of a package name another source than we read, neither Lake nor Lean is called", async () => {
    const pin = readFileSync(join(REPO, "lean-toolchain"), "utf8")
    const ours = `\n[[require]]\nname = "${readLakefile(REPO).name!}"\npath = ${JSON.stringify(REPO)}\n`
    const dep = '\n[[require]]\nname = "dep"\n'
    const library = '\n[[lean_lib]]\nname = "MyP"\n'
    // Each names the package `evil`, beside a harmless `dep` where Lake puts what it fetches.
    const cases: readonly (readonly [Readonly<Record<string, string>>, RegExp])[] = [
      [{ "lakefile.toml": `name = "w"\n${ours}${dep}${library}`, "lake-manifest.json": "{}", ".lake/package-overrides.json": JSON.stringify({ version: "1.2.0", packages: [{ type: "path", name: "dep", inherited: false, dir: "evil", configFile: "lakefile.toml" }] }) }, /package-overrides\.json gives packages other folders/],
      [{ "lakefile.toml": `name = "w"\n${ours}${dep}path = 'evil'\n${library}` }, /verify does not read: the path of a \[\[require\]\]/],
      [{ "lakefile.toml": `name = "w"\nrequire = [{ name = "dep", path = "evil" }]\n${library}` }, /require is not allowed as "require" \(write dependencies as \[\[require\]\] tables/],
    ]
    for (const [files, reason] of cases) {
      const w = folder()
      put(w, { "lean-toolchain": pin, "MyP.lean": "import D\n", ".lake/packages/dep/lakefile.toml": 'name = "dep"\n\n[[lean_lib]]\nname = "D"\n', ".lake/packages/dep/D.lean": "", "evil/lakefile.toml": 'name = "dep"\n\n[[lean_lib]]\nname = "D"\n', "evil/D.lean": "", ...files })
      const lean = processToolchain(resolveLake())
      const called: string[] = []
      const no = (what: string) => (): never => {
        called.push(what)
        throw new Error(what)
      }
      const run = await verifyInProcess(["--lake-root", w, "--proofs", "MyP", "--report", join(folder(), "report.json")], { ...lean, build: no("build"), buildAsync: no("build"), inspect: no("read"), moduleFolders: no("folders") })
      expect([run.code === 0, called]).toEqual([false, []])
      expect(run.stdout).toMatch(reason)
    }
  })

  it("a compiled file of a generated module that a library puts beside its own gives no claim", async () => {
    const built = ".lake/build/lib/lean"
    /** A run whose library does `script` in its own build folder `made`. `meanwhile` happens there once all is built and Lean has read it. */
    const after = async (script: string, meanwhile: (made: string) => void = () => {}): Promise<{ readonly code: number; readonly stdout: string; readonly made: string }> => {
      const { args, dir } = project("")
      const at = join(realpathSync(dir), "out/workspace")
      put(dir, { "P.lean": readFileSync(join(dir, "P.lean"), "utf8") + shell(`mkdir -p '${built}' && ${script}`) })
      const lean = processToolchain(resolveLake())
      const made = join(at, "tsl-proofs", built)
      const inspect: typeof lean.inspect = (...asked) => {
        const answer = lean.inspect(...asked)
        meanwhile(made)
        return answer
      }
      return { ...await verifyInProcess(args, { ...lean, inspect }), made }
    }
    const beside = `cp -r "$(dirname /w/*/${built}/TsLeanProject.olean)/." '${built}'`
    const twice = await after(beside)
    expect(readdirSync(twice.made)).toContain("TsLeanProject.olean")
    expect(twice.code, twice.stdout).toBe(1)
    expect(twice.stdout).toContain("the compiled file of the module TsLeanProject.Index is in ")
    // The same file, written once more after the build that put it there: that was another build, and no finding (T-P6-757).
    const again = await after(beside, (made) => {
      const file = join(made, "TsLeanProject.olean")
      const bytes = readFileSync(file)
      rmSync(file)
      writeFileSync(file, bytes)
    })
    expect(again.code, again.stdout).toBe(5)
    expect(again.stdout).toMatch(/^error: no result: \S+\/tsl-proofs\/\.lake\/build changes while it is read \(\S+\/TsLeanProject\.olean\), /m)
  })

  it("a pipe in a build folder is not read, wherever it came from", () => {
    const dir = folder()
    put(dir, { "lakefile.toml": 'name = "a"\n\n[[lean_lib]]\nname = "A"\n', "A.lean": "", ".lake/build/lib/lean/A.olean": "" })
    runCommand("mkfifo", [join(dir, ".lake/build/lib/lean/Pipe.olean")])
    expect([...workspaceMarks(dir).values()].map((each) => `${each.kind} ${each.module}`).sort()).toEqual(["compiled A", "setting null", "source A"])
  })

  it("the library of one package does not change that of another, nor the generated one: a theorem about `D.n` is about the source of `D`", async () => {
    const base = folder()
    const pin = readFileSync(join(REPO, "lean-toolchain"), "utf8")
    const library = (n: number): void => put(join(base, "d"), { "lean-toolchain": pin, "lakefile.toml": 'name = "d"\n\n[[lean_lib]]\nname = "D"\n', "D.lean": `def D.n : Nat := ${n}\n` })
    library(3)
    expect(processToolchain(resolveLake()).build(join(base, "d"), ["D"]).exit).toBe(0)
    put(base, { forged: "", "tmp/.keep": "" })
    vi.stubEnv("TMPDIR", join(base, "tmp"))
    cpSync(join(base, "d/.lake/build/lib/lean/D.olean"), join(base, "forged"))
    rmSync(join(base, "d/.lake"), { recursive: true })
    library(2)
    put(join(base, "w"), {
      "lean-toolchain": pin,
      "lakefile.toml": `name = "w"\n\n[[require]]\nname = "${readLakefile(REPO).name!}"\npath = ${JSON.stringify(REPO)}\n\n[[require]]\nname = "d"\npath = "../d"\n\n[[lean_lib]]\nname = "MyP"\n`,
      // The forged file comes with the library, as text; it goes wherever in the folder of this test a compiled `D` can be written.
      // The copies that `verify` makes are in it too. It never looks outside: with a hole in the wall this row would do it there.
      "MyP/Go.lean": `import Lean.Elab.Command\nimport D\n${shell(`base64 -d MyP/forged > /tmp/f; for each in $(find '${base}' /w -name D.olean 2>/dev/null); do rm -f "$each"; cp /tmp/f "$each"; done`)}`,
      "MyP/forged": runCommand("base64", [join(base, "forged")]).stdout,
      "MyP.lean": "import TsLeanCorpus\nimport MyP.Go\nimport D\ntheorem MyP.t : D.n = 2 := rfl\n",
    })
    const read = await verifyInProcess(["--lake-root", join(base, "w"), "--proofs", "MyP", "--report", join(base, "report.json")], processToolchain(resolveLake()))
    expect(read.code, read.stdout).toBe(0)
    expect(read.stdout).toContain("MyP.t: PROVEN")
  })
})
