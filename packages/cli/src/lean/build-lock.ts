import { realpathSync } from "node:fs"
import { resolve } from "node:path"
import { auditPackages, readLakefile } from "./lakefile.ts"

/** Lake has no lock, and two builds that write into one folder take each other's files away: one fails, or loses the oracle that it has
 * just built (T-P6-422). So a build holds a lock on each folder that it writes to: the workspace where it runs, and, while something of
 * them has to be made, the packages that it requires, of which two workspaces can share one (T-P6-701).
 *
 * `folders` are the real paths, in the reverse of the one order in which every build takes its locks, so that no two wait for each other.
 * `sources` are the folders of the workspace's own modules; none: it requires no package. */
export interface Locked {
  readonly folders: readonly string[]
  readonly sources: readonly string[]
}

/** The locks of a build in `workspace`. Packages that cannot be read are left to Lake, which says so. */
export function lockedBy(workspace: string): Locked {
  const own = realpathSync(workspace)
  const alone = { folders: [own], sources: [] }
  try {
    const folders = [...new Set(auditPackages(own).packages.map((dir) => realpathSync(resolve(own, dir))))].sort().reverse()
    if (folders.length < 2) return alone
    const sources = readLakefile(own).srcDirs.map((dir) => resolve(own, dir))
    // The shell reads them line by line.
    return [...folders, ...sources].some((path) => path.includes("\n")) ? alone : { folders, sources }
  } catch {
    return alone
  }
}

/** What the trial of a lock ends with when somebody holds it, and a step of {@link WAITING} that leaves the build to the next one: no
 * exit code of `flock` or of Lake. */
export const HELD = 75

/** `holds <locks> <folder>`, for the shell: who holds the lock on the folder by `<locks>`, which is `/proc/locks`, goes into `$holder`. It counts
 * only if it has the folder open, since two file systems can have one number for two folders.
 *
 * The file is read whole before its lines: a shell goes back to the end of each line that it takes, and the system counts that place in the list as it
 * is by then. So where a lock had come or gone, a line began in its middle, and one that waits (`1: -> FLOCK …`) looked like the one that holds. */
export const HOLDS = `holds() {
  inode=$(ls -di "$2" | { read -r number _; echo "$number"; })
  while read -r _ kind _ _ pid place _; do
    case "$kind $place" in
      "FLOCK "*":$inode") [ "$pid" = $$ ] || ! ls -ln "/proc/$pid/fd" | grep -qF -- "-> $2" || holder="$2: process $pid, $(tr '\\0' ' ' < "/proc/$pid/cmdline" | cut -c1-300)" ;;
    esac
  done <<LOCKS
$(cat "$1")
LOCKS
}`

/** A build that may have to wait. `$1` is this text, for the steps that hold a lock, `$2` the step, `$3` `flock`, `$4` lake, `$5` and `$6`
 * the {@link Locked}, `$7` the seconds waited so far, and then the targets.
 *
 * `one`: somebody holds the lock of the workspace, which requires no package (T-P6-499). When all of it is built, lake says so without the
 * lock, and that is the answer (`quick`). Otherwise it waits, and after 10 s says for whom, on descriptor 4: the error output of the caller,
 * now, since a caller with a time limit may never read what this call prints. What watches the time ends within a second of the wait.
 * `/proc/locks` names who took a lock ({@link HOLDS}).
 *
 * `all`: it requires packages. Their lock is held only by who makes something of them; a whole build of a workspace would keep all others
 * that share a package waiting. So under the lock of the workspace Lake is asked what is missing (`ready`): it names each module that has
 * to be made and whose imports are there. Are these all of the workspace, no other folder is written to. Else it takes all the locks, asks
 * again, since who held them may have made it, and builds under them what is still missing. A last round builds without asking.
 *
 * Lake takes the outputs of a module away before it makes them again, and writes the trace last: until then the old trace can stand beside
 * new outputs, and Lake would call them built if the source is again what it was. So nothing is believed while an output of the last minute is
 * newer than its trace (`rebuilt`), and `quick` asks Lake again after that: if the trace came in between, it is the new one.
 * That output may be of a module this build does not need, so it looks for up to 10 s. One without a trace is never built for Lake. An older output may be
 * newer than its trace in a copied folder.
 *
 * Descriptor 3 is closed at once: while anybody has it, the watchdog does not see that the caller is gone. A lock is a descriptor too, and
 * can have the number 3 or 4: what runs under one closes neither. The text is for any POSIX shell: `/bin/sh` is dash on Debian and Ubuntu. */
export const WAITING = `self=$1 step=$2 flock=$3 lake=$4 folders=$5 sources=$6 second=$7
shift 7
here=$(pwd -P)
built() { "$lake" build --no-build "$@" 2>&1; }
rebuilt() {
  printf '%s\\n' "$1" | while IFS= read -r folder; do
    cd "$folder" && [ -d .lake/build ] || continue
    find .lake -type f -mmin -1 -path '*/build/*' | while IFS= read -r file; do
      of=\${file%.*}
      case "$file" in
        *.trace | *.nobuild | *.hash | *.rsp | *.json) continue ;;
        */build/ir/*.c) trace=\${of%%/build/ir/*}/build/lib/lean/\${of#*/build/ir/}.trace ;;
        */build/lib/lean/*) trace=$of.trace ;;
        *) trace=$file.trace ;;
      esac
      [ ! -e "$trace" ] || [ "$trace" -nt "$file" ] || echo "$file"
    done
  done 2>&1
}
quick() {
  while [ $second -lt 10 ]; do
    built "$@" > /dev/null && [ -d .lake/build ] || break
    if [ -z "$(rebuilt "$folders")" ] && said=$(built "$@"); then
      [ -z "$said" ] || printf '%s\\n' "$said"
      exit 0
    fi
    sleep 1
    second=$((second + 1))
  done
}
ready() {
  [ -e lake-manifest.json ] && manifest=1 || manifest=
  said=$(built "$@")
  code=$?
  # Lake says that it makes one: the build has to say it, not this question.
  [ -n "$manifest" ] || rm -f lake-manifest.json
  [ $code != 0 ] || return 0
  missing=$(printf '%s\\n' "$said" | sed -n '/^Some required targets logged failures:$/,$ { s/^- //; t name
    d
    : name
    s/:.*//; y|.|/|; p; }')
  [ -n "$missing" ] || return 1
  while IFS= read -r module; do
    found=
    while IFS= read -r source; do [ ! -f "$source/$module.lean" ] || found=1; done <<END
$sources
END
    [ -n "$found" ] || return 1
  done <<END
$missing
END
}
${HOLDS}
# locked <folders> <command...>
locked() {
  wanted=$1
  shift
  (
    while sleep 1; do
      read -r name < /proc/$$/comm && [ "$name" = flock ] || exit
      second=$((second + 1))
      [ $second -lt 10 ] || break
    done
    holder="$here: a process that /proc/locks does not name"
    while IFS= read -r folder; do
      holds /proc/locks "$folder"
    done <<END
$wanted
END
    echo "ts-lean: lake build $targets has waited 10 s for another build in $holder. A time limit of this build runs on meanwhile." >&4
  ) < /dev/null > /dev/null 2>&1 3>&- &
  while IFS= read -r folder; do set -- "$flock" --no-fork "$folder" "$@"; done <<END
$wanted
END
  exec "$@" 3>&- 4>&-
}
step() { /bin/sh -c "$self" tsl-lean-waits "$self" "$@"; }
targets=$*
case $step in
  one)
    exec 3>&-
    quick "$@"
    locked "$here" "$lake" build "$@" ;;
  all)
    exec 3>&-
    for round in 1 2 3; do
      "$flock" --nonblock --no-fork . true || quick "$@"
      for next in own shared; do
        step $next "$flock" "$lake" "$folders" "$sources" $second "$@"
        code=$?
        [ $code = ${HELD} ] || exit $code
      done
    done
    locked "$folders" "$lake" build "$@" ;;
  own) locked "$here" /bin/sh -c "$self" tsl-lean-waits "$self" own-held "$flock" "$lake" "$folders" "$sources" $second "$@" ;;
  shared) locked "$folders" /bin/sh -c "$self" tsl-lean-waits "$self" shared-held "$flock" "$lake" "$folders" "$sources" $second "$@" ;;
  own-held)
    ready "$@" && [ -z "$(rebuilt "$(printf '%s\\n' "$folders" | grep -vxF -- "$here")")" ] || exit ${HELD}
    exec "$lake" build "$@" ;;
  shared-held)
    ! ready "$@" || exit ${HELD}
    exec "$lake" build "$@" ;;
esac`
