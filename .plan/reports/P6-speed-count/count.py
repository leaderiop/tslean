#!/usr/bin/env python3
"""Where the processor seconds of a span went, from existing records alone (T-P6-791). Nothing is run.

    python3 -I count.py "2026-12-31 00:00" "2026-12-31 20:30"

Sources, all of this machine:
- the user journal: systemd writes the processor time of each scope of heavy.mjs, low.mjs and limitHere (`tsl-run-`, `tsl-low-`, `tsl-check-`) at its end;
- the logs of the gates in .git/worktrees/<place>/tsl-gate/ and before/ (kept for 7 days): their last two lines are the `times` of the shell;
- the output of each round of a landing place, <place>/.tmp/*.log (PROTOCOL 9.2, "Two landing places"): only its lines RED and ENDED tell a check that was red from one that the gate ended,
  because another was red. The log of an ended check says FAILED too: the first count of this day took ten of them for red;
- the merges of main, `<ids>: regenerate both trackers (done)`.
A scope belongs to main's check when its command is `pnpm check`, to a place when a gate log names it or its command or description does, else to an author or reviewer.
"""
import collections, datetime, glob, json, os, re, statistics, subprocess, sys

REPO = subprocess.run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], capture_output=True, text=True, check=True).stdout.strip()
SINCE, UNTIL = (datetime.datetime.strptime(text, "%Y-%m-%d %H:%M").timestamp() for text in sys.argv[1:3])
PLACES = ("tsl-landing-1", "tsl-landing-1b", "tsl-landing-2")
UNIT = r"tsl-(?:run|low|check)-\d+-[0-9a-f]+"
SECONDS = {"w": 604800, "d": 86400, "h": 3600, "min": 60, "s": 1, "ms": 0.001}
git = lambda *args: subprocess.run(["git", "--git-dir", REPO, *args], capture_output=True, text=True, check=True).stdout
show = lambda title, counts: print(f"{title}: " + ", ".join(f"{name} {round(value)}" for name, value in counts.most_common()))

# --- the scopes
scopes = {}
journal = subprocess.run(["journalctl", "--user", "--since", f"@{SINCE - 86400:.0f}", "--until", f"@{UNTIL:.0f}", "-o", "short-unix", "--no-pager", "-g", "tsl-"], capture_output=True, text=True).stdout
for line in journal.splitlines():
    if found := re.match(rf"([\d.]+) \S+ systemd\[\d+\]: Started ({UNIT})\.scope - (.*)", line):
        scopes[found[2]] = {"start": float(found[1]), "what": found[3]}
    elif found := re.match(rf"([\d.]+) \S+ systemd\[\d+\]: ({UNIT})\.scope: Consumed (.*?) CPU time", line):
        cpu = sum(float(n) * SECONDS[u] for n, u in re.findall(r"([\d.]+)(w|d|h|min|ms|s)\b", found[3]))
        scopes.setdefault(found[2], {"start": None, "what": ""}).update(end=float(found[1]), cpu=cpu)

# --- the rounds of the places
rounds, said = [], collections.defaultdict(list)
for place in PLACES:
    for log in glob.glob(f"{os.path.dirname(os.path.dirname(REPO))}/{place}/.tmp/*.log"):
        end, text = os.path.getmtime(log), open(log, errors="replace").read()
        lines = re.findall(r"^gate: (green|RED)  ([\w-]+)(?:, asked early[^\n]*?)?  (\d+) s, (\d+) s of processor time", text, re.M)
        if not SINCE <= end <= UNTIL or (not lines and "\ngate: RED:" not in text): continue
        rounds.append({"log": os.path.basename(log), "end": end, "cpu": sum(int(cpu) for *_, cpu in lines), "red": [name for state, name, *_ in lines if state == "RED"], "isRed": "\ngate: RED" in text, "checks": []})
        for state, name, clock, cpu in lines: said[place, name].append((state, int(clock), int(cpu), rounds[-1]))

# --- the checks of the gates
checks, owner = [], {}
for log in glob.glob(f"{REPO}/worktrees/*/tsl-gate/*.log") + glob.glob(f"{REPO}/worktrees/*/tsl-gate/before/*.log"):
    end = os.path.getmtime(log)
    if not SINCE <= end <= UNTIL: continue
    text, place = open(log, errors="replace").read(), log.split("/worktrees/")[1].split("/")[0]
    units = set(re.findall(UNIT, text))
    owner.update((unit, place) for unit in units)
    times = re.search(r"\n(\d+)m([\d.]+)s (\d+)m([\d.]+)s\n(\d+)m([\d.]+)s (\d+)m([\d.]+)s\s*$", text)
    cpu = sum(int(m) * 60 + float(s) for m, s in zip(times.groups()[::2], times.groups()[1::2])) if times else sum(scopes.get(unit, {}).get("cpu", 0) for unit in units)
    start = float(subprocess.run(["stat", "-c", "%W", log], capture_output=True, text=True).stdout)
    name = os.path.basename(log).split(".")[0]
    mine = next((line for line in said[place, name] if abs(line[2] - cpu) <= 1 and abs(line[1] - (end - start)) <= 4 and end <= line[3]["end"] + 30), None)
    failed = times is None or re.search(r"\(exit 143\)|exited 143|run-check: FAILED|heavy: RED|\n Test Files .*failed", text)
    state = ("red" if mine[0] == "RED" else "green") if mine else "ended early" if failed else "green"
    if mine: mine[3]["checks"].append((start, end, cpu, text if state == "red" else ""))
    checks.append({"place": place, "name": name, "start": start, "end": end, "cpu": cpu, "state": state, "scoped": any("-run-" in unit for unit in units), "log": log})

who = collections.Counter()
for unit, scope in scopes.items():
    if not SINCE <= scope.get("end", 0) <= UNTIL: continue
    named = re.search(r"/(tsl-[\w.-]+)/scripts/|^in (\S+): ", scope["what"])
    place = owner.get(unit) or (named and (named[1] or named[2])) or ""
    if "pnpm check" in scope["what"]: who["main's check"] += scope["cpu"]
    elif place == "tsl-sentinel-net": who["net"] += scope["cpu"]
    elif place in PLACES: who["landing"] += scope["cpu"]
    elif unit.startswith("tsl-check-"): who["quick checks of all gates"] += scope["cpu"]
    else: who["authors and reviewers"] += scope["cpu"]
# The quick checks move into a scope of their own that no log names: those of the places are known from their times.
quick = sum(each["cpu"] for each in checks if each["place"] in PLACES and not each["scoped"])
who["landing"] += quick
who["authors and reviewers"] += who.pop("quick checks of all gates", 0) - quick
merges = []
for line in git("log", "main", f"--since=@{SINCE:.0f}", f"--until=@{UNTIL:.0f}", "--format=%H %ct %s").splitlines():
    commit, at, subject = line.split(" ", 2)
    if "regenerate both trackers (done)" in subject: merges.append({"commit": commit[:9], "at": int(at), "tasks": re.findall(r"T-P\d+-\d+", subject)})
merges.sort(key=lambda merge: merge["at"])
tasks = {task for merge in merges for task in merge["tasks"]}
print(f"{len(merges)} landings, {len(tasks)} tasks")
show("processor seconds", who)
show("per task", collections.Counter({name: value / len(tasks) for name, value in who.items()}))

# --- what ran again before a merge, and why
again, state = collections.Counter(), collections.Counter()
before = dict.fromkeys(PLACES, 0)
for merge in merges:
    near = lambda place: sum(1 for each in checks if each["place"] == place and merge["at"] - 240 <= each["end"] <= merge["at"] + 30)
    merge["place"] = place = max(PLACES, key=near)
    mine = [each for each in checks if each["place"] == place and before[place] < each["start"] <= merge["at"]]
    before[place] = merge["at"]
    for name in {each["name"] for each in mine}:
        runs = sorted((each for each in mine if each["name"] == name), key=lambda each: each["start"])
        for one, following in zip(runs, runs[1:]):
            if one["state"] != "green":
                state[one["state"]] += one["cpu"]
                continue
            moved = any(one["start"] < other["at"] <= following["start"] and other.get("place") not in (None, place) for other in merges)
            red = any(each["state"] == "red" and one["start"] - 120 <= each["start"] <= following["start"] for each in mine)
            again["after a red check and main moved" if red and moved else "after a red check" if red else "main moved" if moved else "other"] += following["cpu"]
show("runs that were lost", state)
show("second runs of what was green", again)
print("check: runs, red, processor seconds in all")
for name in sorted({each["name"] for each in checks}, key=lambda name: -sum(each["cpu"] for each in checks if each["name"] == name and each["place"] in PLACES))[:16]:
    mine = [each for each in checks if each["name"] == name and each["place"] in PLACES]
    print(f"  {name}: {len(mine)}, {sum(each['state'] == 'red' for each in mine)}, {round(sum(each['cpu'] for each in mine))}")

# --- the red rounds: how much ran after the first test file that was red alone
red = [each for each in rounds if each["isRed"]]
print(f"{len(rounds)} rounds, {len(red)} red with {sum(each['cpu'] for each in red)} s of processor time")
after, waited, known = 0, 0, 0
for each in sorted(red, key=lambda each: each["end"]):
    firsts = []
    for *_, text in each["checks"]:
        failing = set(re.findall(r"FAIL\s+(?:\|\w+\|\s+)?(\S+\.test\.ts)", re.sub(r"\x1b\[[\d;]*m", "", text)))
        for ms, name, began in re.findall(r"red alone after (\d+)ms[^\n]*?red-outputs/(\S+?\.test\.ts)\.[0-9a-f]+\.(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d)", text):
            if name.replace("__", "/") in failing: firsts.append(datetime.datetime.strptime(began + "+0000", "%Y-%m-%dT%H-%M-%S%z").timestamp() + int(ms) / 1000)
    rest = sum(cpu * (end - max(start, min(firsts))) / max(1, end - start) for start, end, cpu, _ in each["checks"] if firsts and end > min(firsts))
    if firsts: after, waited, known = after + rest, waited + each["end"] - min(firsts), known + 1
    print(f"  {each['log']}: {each['cpu']} s, red: {', '.join(each['red']) or 'one that was asked first'}" + (f"; {round(rest)} s after the first red file" if firsts else ""))
print(f"after the first red test file, in {known} rounds: {round(after)} s of processor time, {round(waited / 60)} min")
