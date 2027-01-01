#!/bin/sh
# The trial of .github/workflows/wall-trial.yml (T-P6-816): starts a program behind a wall, kills the call, and looks whether it goes on.
echo "== $1"; echo "$(uname -srm), $(bwrap --version), $(command -v bwrap), $(nsenter --version)"
echo "restriction: $(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo none)"
all=$(mktemp -d); number=157; [ "$(uname -m)" = aarch64 ] && number=167
# What the program behind the wall says of itself. 2 is PR_GET_PDEATHSIG, and entry 23 of the auxiliary vector is AT_SECURE.
says='print "open: ", join(" ", map { "$_=" . (readlink("/proc/self/fd/$_") // "") } grep { $_ > 2 } map { s{.*/}{}r } glob("/proc/self/fd/*")), "; processes: ", join(" ", map { s{.*/}{}r } glob("/proc/[0-9]*")), "\n";
  print "death signal ", do { my $s = pack("i", -1); syscall('$number', 2, $s, 0, 0, 0) == 0 ? unpack("i", $s) : "unknown" };
  open(my $a, "<:raw", "/proc/self/auxv"); read($a, my $v, 4096); my %v = unpack("Q*", $v); print ", secure start $v{23}";
  open(my $p, "<", "/proc/self/attr/current"); my $l = <$p> // "none"; $l =~ s/[\0\n]//g; print ", profile $l\n"; $| = 1;'
beats='for (1 .. 90) { open(my $f, ">>", "/tmp/b/beat"); print $f "x"; close $f; select(undef, undef, undef, 0.1) }
  open(my $f, ">", "/tmp/b/end"); print $f "home ", (-e "/home" ? "seen" : "not seen"), "\n";'
inner() { echo "--ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/lib /lib $([ -e /usr/lib64 ] && echo --symlink usr/lib64 /lib64) --proc /proc --dev /dev --tmpfs /tmp --bind $1 /tmp/b"; }
now() { exec bwrap --unshare-all --as-pid-1 --die-with-parent --new-session --clearenv $(inner "$1") -- /usr/bin/perl -e "$2"; }
# The program lives in a process namespace inside that of a second `bwrap`. The first process there is a shell of ours that waits for the end of a
# pipe. Only the call holds the other end, so the system closes it however the call dies; the shell then ends, and the system ends all in its
# namespace. It keeps the reading end of `up` itself: else `bwrap` ends by a broken pipe when the call dies, and its child waits for good. No signal and no number is used for it. The program is given no descriptor of it, and does not see the outer namespace.
held() {
  mkfifo "$1/up" "$1/life"
  exec 7<>"$1/life" 6<"$1/life" 5>"$1/life" 7>&-
  exec 7<>"$1/up" 4<"$1/up" 3>"$1/up" 7>&-
  bwrap --unshare-user --unshare-pid --as-pid-1 --ro-bind / / --proc /proc --info-fd 3 -- /bin/sh -c 'exec 5>&-; echo ready; exec >&- 4<&-; while read -r _; do :; done' <&6 >&3 6<&- &
  exec 3>&- 6<&-
  pid=; ready=
  while read -r line <&4; do case $line in *child-pid*) pid=${line##*: }; pid=${pid%,};; ready) ready=1; break;; esac; done
  [ -n "$ready" ] || { echo "no holder"; exit 1; }
  exec 4<&-
  exec nsenter --user="/proc/$pid/ns/user" --pid="/proc/$pid/ns/pid" --preserve-credentials sh -c 'exec 5>&-; exec "$@"' inside bwrap --unshare-all --as-pid-1 --new-session --clearenv $(inner "$1") -- /usr/bin/perl -e "$2"
}
for way in now held; do
  echo "-- $way"
  d=$(mktemp -d "$all/XXXXXX"); ( $way "$d" "$says exit 7" ); echo "normal end: exit code $? (7 is right)"
  for when in running starting; do
    went=0; begun=0; tries=1; [ $when = starting ] && tries=30
    i=0; while [ $i -lt $tries ]; do i=$((i + 1))
      d=$(mktemp -d "$all/XXXXXX")
      ( $way "$d" "$says $beats" ) >"$d/out" 2>&1 & p=$!
      if [ $when = running ]; then sleep 1.5; else sleep "0.0$(printf %02d $((i * 3)))"; fi
      kill -KILL $p; wait $p 2>/dev/null; sleep 0.3
      a=$(cat "$d/beat" 2>/dev/null | wc -c); sleep 0.5; b=$(cat "$d/beat" 2>/dev/null | wc -c)
      [ "$a" -gt 0 ] && begun=$((begun + 1)); [ "$b" -gt "$a" ] && went=$((went + 1))
      [ $when = running ] && cat "$d/out"
    done
    echo "killed while $when: of $tries the program had begun in $begun, and went on in $went"
  done
done
sleep 10; echo "what was left ended by itself: $(cat "$all"/*/end 2>/dev/null | sort | uniq -c | tr '\n' ' ')"
echo "left: $(ps -eo args | grep -E '^(/[^ ]*/)?(bwrap|nsenter) ' | grep -cF "$all")"
left=0; for p in /proc/[0-9]*; do ls -l "$p/fd" 2>/dev/null | grep -qF "$all" && left=$((left + 1)); done; echo "processes that still have a file of this trial open: $left"
