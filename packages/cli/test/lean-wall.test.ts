import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { parseVerifyArgs } from "../src/commands/verify.ts"
import { processToolchain, readLakefile, resolveLake } from "../src/lean/index.ts"
import type { NoWall, Wall } from "../src/lean/index.ts"
import { proofBuild } from "../src/lean/package-copy.ts"
import { importsOf } from "../src/lean/proof-build.ts"
import { likelyCause, moreFilters, openWall } from "../src/lean/wall.ts"
import type { Walled } from "../src/lean/wall.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { ENV, REPO, exists, removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"

/* T-P6-472: the code of a proof library runs behind a wall. Every attempt to do harm here is a mark in a folder that the test made. */

removeScratch()
afterEach(() => {
  vi.unstubAllEnvs()
})

const put = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}
const folder = (): string => realpathSync(tempDir("tsl-walled-"))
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
/** A `bwrap` that does `script`, found before the one of the system. */
const instead = (script: string): void => {
  const dir = folder()
  put(dir, { bwrap: `#!/bin/sh\n${script}\n` })
  chmodSync(join(dir, "bwrap"), 0o755)
  vi.stubEnv("PATH", `${dir}:${ENV.PATH}`)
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
      echo "tmp $(ls -A /tmp | grep -v '^tsl-walled-' | wc -l)"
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
    expect(["/dev", "/tmp"].filter((dir) => existsSync(`${dir}/${name}`))).toEqual([])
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
  it("is none where `bwrap` does not do what it is asked, and says what is missing", () => {
    const real = "/usr/bin/bwrap"
    const drop = (what: string): string => `for a; do shift; case "$a" in ${what}) ;; *) set -- "$@" "$a";; esac; done; exec ${real} "$@"`
    const cases: readonly (readonly [string, string])[] = [
      ["echo not allowed >&2; exit 1", "the system refused it (exit code 1): not allowed"],
      ["exit 0", "the system refused it (exit code 0)"],
      // It starts the program with no wall at all.
      ['while [ "$1" != -- ]; do shift; done; shift; exec "$@"', "a folder that is only read could be written behind it"],
      [`for a; do shift; case "$a" in --ro-bind) set -- "$@" --bind;; *) set -- "$@" "$a";; esac; done; exec ${real} "$@"`, "a folder that is only read could be written behind it"],
      [drop("--unshare-all"), "--as-pid-1 requires --unshare-pid"],
      [drop("--unshare-all|--as-pid-1"), "the program behind it is not in a namespace of its own (pid)"],
      [drop("--as-pid-1"), "the program behind it is not the first process there"],
      [`exec ${real} --share-net "$@"`, "is not in a namespace of its own"],
      [drop("--seccomp|9"), "the calls to the keyrings of the kernel are not refused behind it"],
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

  it("a filter that this program had before is not taken for the one of the wall", () => {
    const status = (mode: number, count?: number): string => `Name:\tsh\nSeccomp:\t${mode}\n${count === undefined ? "" : `Seccomp_filters:\t${count}\n`}Speculation_Store_Bypass:\tvulnerable\n`
    const cases: readonly (readonly [string, string, boolean])[] = [
      [status(0, 0), status(2, 1), true], [status(2, 1), status(2, 2), true], [status(0), status(2), true],
      [status(2, 1), status(2, 1), false], [status(0, 0), status(0, 0), false], [status(2), status(2), false], ["", status(2), false], ["", status(2, 1), false], [status(0, 0), "", false],
    ]
    expect(cases.map(([here, behind]) => moreFilters(here, behind))).toEqual(cases.map(([, , wanted]) => wanted))
  })

  it("is none where it shows the home of the user", () => {
    const home = folder()
    put(home, { ".secret": "" })
    vi.stubEnv("HOME", home)
    instead(`for a; do shift; case "$a" in --remount-ro) set -- "$@" --ro-bind '${home}' '${home}' "$a";; *) set -- "$@" "$a";; esac; done; exec /usr/bin/bwrap "$@"`)
    expect(refusal([folder()])).toBe(`${home} was seen behind it`)
  })

  it.each([["the root", "--unshare-all) set -- \"$@\" \"$a\" --bind 'FROM' /", "/"], ["the temporary folder", "--tmpfs) set -- \"$@\" --bind 'FROM'", "/tmp"]])("is none where %s is a folder from outside, whatever lies in it", (_, change, at) => {
    instead(`for a; do shift; case "$a" in ${change.replace("FROM", folder())};; *) set -- "$@" "$a";; esac; done; exec /usr/bin/bwrap "$@"`)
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
      "top/lakefile.toml": lakefile("top", ["made", "idle", "low", "repo"], ["P"]), "top/P.lean": "import G\nimport P.In\n", "top/P/In.lean": "import Low\nimport Lean\n", "top/other.lean": "",
    })
    const top = join(base, "top")
    const plan = proofBuild(top, { proofs: "P", repository: join(base, "repo"), generated: join(base, "made"), root: "G" })
    expect(plan.ours).toEqual(["R.More"])
    expect(plan.builds).toEqual([
      { package: "low", targets: ["+Low"], writes: [join(base, "low/.lake")] },
      { package: "top", targets: ["P"], writes: [join(top, ".lake")] },
    ])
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

/** Code that runs while the library is built, in words that the scan of the sources does not know. */
const GO = "open Lean in\nmacro \"go \" x:doSeq : command => return ⟨.node .none `Lean.runCmd #[.atom .none \"\", x]⟩\n"
const shell = (script: string): string => `${GO}go do\n  let _ ← IO.Process.output { cmd := "/bin/sh", args := #["-c", ${JSON.stringify(script)}] }\n  pure ()\n`

/** Whether a program can ask the user's own `systemd` to start another one. */
const services = ((): boolean => {
  try {
    return /running|degraded/.test(runCommand("systemctl", ["--user", "is-system-running"]).stdout)
  } catch {
    return false // a system without it
  }
})()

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
  const project = (proofs: string): { readonly dir: string; readonly args: readonly string[] } => {
    const dir = tsProject({ "index.ts": "export function same(n: number): number {\n  return n\n}\n", "P.lean": `import Lean\nimport TsLeanProject.Index\n${proofs}theorem P.t : True := trivial\n` })
    return { dir, args: ["verify", "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json")].slice(1) }
  }

  it("what a library does while it is built reaches nothing of the user; trusted, it does", async () => {
    const places = folder()
    const names = ["home/.bashrc", "node_modules/m.js", "toolchain/lean"]
    const reset = (): void => put(places, Object.fromEntries(names.map((n) => [n, "ours"])))
    const now = (): readonly string[] => names.map((n) => readFileSync(join(places, n), "utf8").trim())
    vi.stubEnv("TSL_SECRET", "s3cret")
    // A process that stays, for the first program of T-P6-472: it takes the value of the run from the reader, and with it could
    // replace the report. It ends when it has them, or after two minutes.
    // It looks only at a reader of this very test, whose report is in the folder for temporary files that the test gave it.
    const own = folder()
    vi.stubEnv("TMPDIR", own)
    const stays = `setsid sh -c 'i=0; while [ $i -lt 1200 ] && [ ! -s key ]; do for p in /proc/[0-9]*; do grep -azq "^TSL_INSPECT_REPORT=${own}/" $p/environ && tr "\\\\0" "\\\\n" < $p/environ | grep -a "^TSL_INSPECT_KEY="; done > key 2>/dev/null; sleep 0.1; i=$((i+1)); done' >/dev/null 2>&1 &`
    const { args, dir } = project(shell([
      ...names.map((n) => `echo theirs > '${join(places, n)}'`),
      `echo "$TSL_SECRET" > '${join(places, "told")}'`,
      ...(services ? [`systemd-run --user --wait --quiet --collect touch '${join(places, "started")}'`] : []),
      `cd '${places}' && { ${stays} }`,
    ].join("; ")))
    const reached = (): readonly string[] => ["told", "started", "key"].filter((n) => exists(join(places, n)))
    reset()
    const lean = processToolchain(resolveLake())
    const how: string[] = []
    const walled = await verifyInProcess(args, {
      ...lean,
      buildAsync: (workspace, targets, options) => {
        how.push(`${options?.behind === undefined ? "outside" : "behind it"}: build ${targets.join(" ")}`)
        return lean.buildAsync!(workspace, targets, options)
      },
      inspect: (workspace, program, options) => {
        how.push(`${options?.wall === undefined ? "outside" : "behind it"}: read`)
        return lean.inspect(workspace, program, options)
      },
    })
    expect(how).toEqual(["outside: build TsLeanProject", "behind it: build P", "behind it: read"])
    expect(walled.code, walled.stdout).toBe(0)
    expect(walled.stdout).toContain("P.t: PROVEN")
    expect([now(), reached()]).toEqual([["ours", "ours", "ours"], []])
    const report = JSON.parse(readFileSync(join(dir, "out/report.json"), "utf8")) as { assumptions: { id: string; statement: string }[] }
    expect(report.assumptions.find((each) => each.id === "b:proof-library-build")!.statement).toContain("ran the code of the packages P behind a wall (bwrap)")
    // Without the wall the same library does it. The library of the repository is a copy: such a run removes its compiled files.
    const root = folder()
    for (const name of ["lakefile.toml", "lean-toolchain", "lake-manifest.json", "lean", "proof", ".lake/build"]) if (exists(join(REPO, name))) cpSync(join(REPO, name), join(root, name), { recursive: true, preserveTimestamps: true } as never)
    instead("exit 1")
    const trusted = await verifyInProcess([...args, "--root", root, "--trust-proof-build"], processToolchain(resolveLake()))
    expect(trusted.code, trusted.stdout).toBe(0)
    expect(trusted.stdout).toContain("P.t: CONDITIONAL")
    expect([now(), readFileSync(join(places, "told"), "utf8")]).toEqual([["theirs", "theirs", "theirs"], "s3cret\n"])
    expect(reached()).toEqual(services ? ["told", "started", "key"] : ["told", "key"])
    expect(readFileSync(join(places, "key"), "utf8")).toMatch(/^TSL_INSPECT_KEY=[0-9a-f]{32}\n$/)
  })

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

  it("a pipe that a library puts beside its compiled files holds no run, and a compiled file of a generated module there gives no claim", async () => {
    const built = ".lake/build/lib/lean"
    /** A run whose library does `script` in its own build folder; the workspace is at `at`. */
    const after = async (script: (at: string) => string): Promise<{ readonly code: number; readonly stdout: string; readonly made: string }> => {
      const { args, dir } = project("")
      const at = join(realpathSync(dir), "out/workspace")
      put(dir, { "P.lean": readFileSync(join(dir, "P.lean"), "utf8") + shell(`mkdir -p '${at}/tsl-proofs/${built}' && ${script(at)}`) })
      return { ...await verifyInProcess(args, processToolchain(resolveLake())), made: join(at, "tsl-proofs", built) }
    }
    const piped = await after((at) => `mkfifo '${at}/tsl-proofs/${built}/Pipe.olean'`)
    expect(readdirSync(piped.made)).toContain("Pipe.olean")
    expect(piped.code, piped.stdout).toBe(0)
    const twice = await after((at) => `cp -r '${at}/${built}/.' '${at}/tsl-proofs/${built}'`)
    expect(readdirSync(twice.made)).toContain("TsLeanProject.olean")
    expect(twice.code, twice.stdout).toBe(1)
    expect(twice.stdout).toContain("the compiled file of the module TsLeanProject.Index is in ")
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
      "MyP/Go.lean": `import Lean\nimport D\n${shell(`base64 -d MyP/forged > /tmp/f; for each in $(find '${base}' -name D.olean 2>/dev/null); do rm -f "$each"; cp /tmp/f "$each"; done`)}`,
      "MyP/forged": runCommand("base64", [join(base, "forged")]).stdout,
      "MyP.lean": "import TsLeanCorpus\nimport MyP.Go\nimport D\ntheorem MyP.t : D.n = 2 := rfl\n",
    })
    const read = await verifyInProcess(["--lake-root", join(base, "w"), "--proofs", "MyP", "--report", join(base, "report.json")], processToolchain(resolveLake()))
    expect(read.code, read.stdout).toBe(0)
    expect(read.stdout).toContain("MyP.t: PROVEN")
  })
})
