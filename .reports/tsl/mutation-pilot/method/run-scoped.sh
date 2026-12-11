#!/bin/bash
# Runs one pilot phase (run-phase.mjs) in its own systemd --user scope, so the CPU time of the whole process tree
# (Stryker, its test-runner processes, vitest, tsgo; orphans included) is read from the scope's cgroup cpu.stat.
# /usr/bin/time misses descendants whose parent exits without reaping them. Run from the repository root:
#
#   bash run-scoped.sh <phase id> <seed.json> <R.json> <ignore-static 0|1> <out dir>
#
# Writes <out dir>/<id>.json (run-phase.mjs), <id>.report.json.gz, <id>.cpu.start and <id>.cpu.stat (cgroup, at the
# start and the end), <id>.samples (every 30 s: epoch, cumulative CPU usage_usec, 1-minute load).
set -u
id=$1 seed=$2 targets=$3 ignore=$4 out=$5
unit="tsl-pilot-$id-$$"
systemd-run --user --scope --quiet --unit="$unit" -- bash -c '
  cg=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
  cat "$cg/cpu.stat" > "$6/$1.cpu.start"
  # every 30 s: epoch seconds, the scope'"'"'s cumulative CPU (usage_usec) and the 1-minute load
  (while :; do echo "$(date +%s) $(head -1 "$cg/cpu.stat" | cut -d" " -f2) $(cut -d" " -f1 /proc/loadavg)" >> "$6/$1.samples"; sleep 30; done) &
  sampler=$!
  (exec -a "exec stryker run T-P2-99 $1" node .reports/tsl/mutation-pilot/method/run-phase.mjs --id "$1" --seed "$2" --targets "$3" --ignore-static "$4" --out "$6/$1.json" --report "$6/$1.report.json.gz")
  status=$?
  kill $sampler
  cat "$cg/cpu.stat" > "$6/$1.cpu.stat"
  exit $status
' run-scoped "$id" "$seed" "$targets" "$ignore" "$unit" "$out"
