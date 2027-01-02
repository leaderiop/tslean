/*
 * The files a command and every process it starts look at (T-P6-374). `trace <log> <command> [argument…]` runs the
 * command and writes one record per look to <log>, each field ended by a NUL byte:
 *
 *   operation, result (0 or the error number), path[, second path]
 *
 *   r  opened, content kept          w  opened and emptied, or created by this open
 *   s  asked about (stat, access, readlink, extended attributes, chdir), or its rights, owner, times or length changed in place
 *   l  listed (a directory)          i  watched              f  asked how full its file system is
 *   v  the view of the file system changed (mount, chroot) for this process too: paths no longer mean what they meant. With a second path
 *                                       it is another reason: `lost`, a program behind mounts looked at this path, and nobody can say which
 *                                       file that is; `format`, the kernel started this file by a program that it does not name
 *   x  started as a program          d  created as a directory                          m  put in place (rename, link: second path is the source)
 *   u  removed                       n  a socket of a network (path: `family:` and its number), or a connection to a local
 *                                       one (path: `unix:` and its address), or memory, a semaphore or a queue that is found by a
 *                                       key or a name and has no path (`shared:`)
 *
 * A hook in Node would miss what a child process reads: the TypeScript compiler is a static Go program, Lean and Lake are
 * C++. So the calls are caught in the kernel's own interface: a seccomp filter stops only the calls below, ptrace reads
 * their paths. A path is written as the kernel finds it, at the time of the call: absolute, and without a symbolic link or
 * `..` in its folders (a test removes its own folders, so later nobody could tell where a link in them went). When the path
 * itself is a link, or an opened file is somewhere else, the second path is where it leads. A link in its folders is a record of its own.
 *
 * A program can have mounts of its own (`bwrap`), and there a path means another file than here. So the file is found in its view and
 * written down by its place in ours (`walk`). That place counts only when the same file is there.
 *
 * Each record is written once, at its first time. A second one says nothing new: what was read stays read, and what the
 * command wrote itself stays its own.
 *
 * Each call stops its program twice, before it and after it, where its result is known. A call whose answer one look tells before it
 * is made (`answer_of`) stops it once (T-P6-855).
 *
 * `-o <folder>` names the folder that was made for this run, empty: a look at a path in it says nothing of the repository or the machine,
 * and is not written down (`is_own`).
 *
 * io_uring is refused (ENOSYS), as many kernels do, because its opens are not system calls, and so is every call newer than
 * those this file knows. A program of another architecture is killed: its calls have other numbers. Only its calls to the
 * keyrings are refused like io_uring. In all these cases nothing is missed in silence.
 *
 * A process that outlives the command would hold this one for ever (T-P6-452). `trace -g <ms> <log> <command>` gives what is left that much time
 * after the end of the command, then ends it, and writes a line for each to `<log>.left`: its number, its age in seconds, its command line. The exit
 * code is 124 then. Without `-g` it waits for all of them. The last line of that file is how many ms all of them took to end.
 *
 * Linux on x86-64 only. Elsewhere this file does not compile, nothing is measured, and every test file runs.
 */
#define _GNU_SOURCE
#include <dirent.h>
#include <elf.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/magic.h>
#include <linux/openat2.h>
#include <linux/seccomp.h>
#include <poll.h>
#include <sched.h>
#include <signal.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mount.h>
#include <sys/prctl.h>
#include <sys/ipc.h>
#include <sys/ptrace.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/time.h>
#include <sys/vfs.h>
#include <sys/uio.h>
#include <sys/un.h>
#include <sys/user.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#ifndef __x86_64__
#error "the numbers and registers below are those of x86-64"
#endif

/* Calls that the headers of an older system do not name. */
#ifndef SYS_fchmodat2
#define SYS_fchmodat2 452
#endif
#ifndef SYS_setxattrat
#define SYS_setxattrat 463
#define SYS_getxattrat 464
#define SYS_listxattrat 465
#define SYS_removexattrat 466
#endif
#ifndef SYS_open_tree_attr
#define SYS_open_tree_attr 467
#endif
#ifndef SYS_file_getattr
#define SYS_file_getattr 468
#define SYS_file_setattr 469
#endif
#define LAST_KNOWN_CALL 469

static FILE *out;

static void die(const char *what) {
  perror(what);
  exit(125);
}

/* How a call names its files: the argument that holds the directory (-1: none), and the one that holds the path. */
struct call {
  int number;
  char kind;
  signed char dir, path, dir2, path2;
};

static const struct call CALLS[] = {
    {SYS_open, 'O', -1, 0, -1, -1},         {SYS_openat, 'O', 0, 1, -1, -1},        {SYS_openat2, 'O', 0, 1, -1, -1},
    {SYS_creat, 'O', -1, 0, -1, -1},        {SYS_stat, 's', -1, 0, -1, -1},         {SYS_lstat, 's', -1, 0, -1, -1},
    {SYS_newfstatat, 's', 0, 1, -1, -1},    {SYS_statx, 's', 0, 1, -1, -1},         {SYS_access, 's', -1, 0, -1, -1},
    {SYS_faccessat, 's', 0, 1, -1, -1},     {SYS_faccessat2, 's', 0, 1, -1, -1},    {SYS_readlink, 's', -1, 0, -1, -1},
    {SYS_readlinkat, 's', 0, 1, -1, -1},    {SYS_getxattr, 's', -1, 0, -1, -1},     {SYS_lgetxattr, 's', -1, 0, -1, -1},
    {SYS_listxattr, 's', -1, 0, -1, -1},    {SYS_llistxattr, 's', -1, 0, -1, -1},   {SYS_chdir, 's', -1, 0, -1, -1},
    {SYS_getdents, 'l', 0, -1, -1, -1},     {SYS_getdents64, 'l', 0, -1, -1, -1},   {SYS_execve, 'x', -1, 0, -1, -1},
    {SYS_execveat, 'x', 0, 1, -1, -1},      {SYS_mkdir, 'd', -1, 0, -1, -1},        {SYS_mkdirat, 'd', 0, 1, -1, -1},
    {SYS_rename, 'm', -1, 1, -1, 0},        {SYS_renameat, 'm', 2, 3, 0, 1},        {SYS_renameat2, 'm', 2, 3, 0, 1},
    {SYS_link, 'm', -1, 1, -1, 0},          {SYS_linkat, 'm', 2, 3, 0, 1},          {SYS_symlink, 'm', -1, 1, -1, -1},
    {SYS_symlinkat, 'm', 1, 2, -1, -1},     {SYS_unlink, 'u', -1, 0, -1, -1},       {SYS_unlinkat, 'u', 0, 1, -1, -1},
    {SYS_rmdir, 'u', -1, 0, -1, -1},        {SYS_connect, 'n', -1, 1, -1, -1},      {SYS_sendto, 'n', -1, 4, -1, -1},
    {SYS_socket, 'n', -1, 0, -1, -1},       {SYS_chmod, 's', -1, 0, -1, -1},        {SYS_fchmodat, 's', 0, 1, -1, -1},
    {SYS_fchmodat2, 's', 0, 1, -1, -1},     {SYS_chown, 's', -1, 0, -1, -1},        {SYS_lchown, 's', -1, 0, -1, -1},
    {SYS_fchownat, 's', 0, 1, -1, -1},      {SYS_utime, 's', -1, 0, -1, -1},        {SYS_utimes, 's', -1, 0, -1, -1},
    {SYS_futimesat, 's', 0, 1, -1, -1},     {SYS_utimensat, 's', 0, 1, -1, -1},     {SYS_truncate, 's', -1, 0, -1, -1},
    {SYS_setxattr, 's', -1, 0, -1, -1},     {SYS_lsetxattr, 's', -1, 0, -1, -1},    {SYS_removexattr, 's', -1, 0, -1, -1},
    {SYS_lremovexattr, 's', -1, 0, -1, -1}, {SYS_setxattrat, 's', 0, 1, -1, -1},    {SYS_getxattrat, 's', 0, 1, -1, -1},
    {SYS_listxattrat, 's', 0, 1, -1, -1},   {SYS_removexattrat, 's', 0, 1, -1, -1}, {SYS_file_getattr, 's', 0, 1, -1, -1},
    {SYS_file_setattr, 's', 0, 1, -1, -1},  {SYS_name_to_handle_at, 's', 0, 1, -1, -1},
    {SYS_mknod, 'd', -1, 0, -1, -1},        {SYS_mknodat, 'd', 0, 1, -1, -1},       {SYS_inotify_add_watch, 'i', -1, 1, -1, -1},
    {SYS_fanotify_mark, 'i', 3, 4, -1, -1}, {SYS_statfs, 'f', -1, 0, -1, -1},       {SYS_fstatfs, 'f', 0, -1, -1, -1},
    {SYS_mount, 'v', -1, 1, -1, -1},        {SYS_umount2, 'v', -1, 0, -1, -1},      {SYS_move_mount, 'v', 2, 3, -1, -1},
    {SYS_open_tree, 'v', 0, 1, -1, -1},     {SYS_chroot, 'v', -1, 0, -1, -1},       {SYS_pivot_root, 'v', -1, 0, -1, -1},
    {SYS_shmget, 'n', -1, 0, -1, -1},       {SYS_semget, 'n', -1, 0, -1, -1},       {SYS_msgget, 'n', -1, 0, -1, -1},
    {SYS_mq_open, 'n', -1, 0, -1, -1},      {SYS_setns, 'v', 0, -1, -1, -1},        {SYS_fsmount, 'v', 0, -1, -1, -1},
    {SYS_open_tree_attr, 'v', 0, 1, -1, -1}, {SYS_mount_setattr, 's', 0, 1, -1, -1}, {SYS_fspick, 's', 0, 1, -1, -1},
};
#define COUNT ((int)(sizeof CALLS / sizeof *CALLS))

/* `add_key`, `request_key` and `keyctl` stand one after the other in each table: those are their numbers by the table of the 32-bit x86, and `X32` is
   added to the number of each x32 call. They name no file, and the trial of the wall of `verify` makes them (packages/cli/src/lean/wall.ts): so they are
   answered as by a kernel that does not have them, and the filter of the wall, which is the later one, can still refuse them. */
#define KEYRINGS_32 286
#define X32 0x40000000
_Static_assert(SYS_request_key == SYS_add_key + 1 && SYS_keyctl == SYS_add_key + 2, "the calls to the keyrings");

static void install_filter(void) {
  struct sock_filter code[2 * COUNT + 25];
  int n = 0;
  code[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch));
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AUDIT_ARCH_X86_64, 6, 0);
  /* A call by the table of the 32-bit x86, or of an architecture that no program here has. */
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AUDIT_ARCH_I386, 0, 4);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr));
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, KEYRINGS_32, 0, 2);
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGT | BPF_K, KEYRINGS_32 + 2, 1, 0);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | ENOSYS);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr));
  /* The x32 calls of the same architecture: other numbers for the same work. */
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, X32, 0, 4);
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, X32 + SYS_add_key, 0, 2);
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGT | BPF_K, X32 + SYS_keyctl, 1, 0);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | ENOSYS);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS);
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_io_uring_setup, 0, 1);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | ENOSYS);
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGT | BPF_K, LAST_KNOWN_CALL, 0, 1);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | ENOSYS);
  for (int i = 0; i < COUNT; i++) {
    code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, CALLS[i].number, 0, 1);
    code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_TRACE);
  }
  code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
  struct sock_fprog program = {.len = n, .filter = code};
  if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0) die("no_new_privs");
  if (prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, &program) != 0) die("seccomp");
}

/* `known`: 0 when nobody has to ask. */
struct folder {
  int known;
  dev_t device;
  ino_t number;
};
/* What a stopped thread is in the middle of. */
struct thread {
  pid_t tid;
  const struct call *call;
  uint64_t flags;
  /* `elsewhere`: it has a view of its own. `ready`: `path` is its place in ours already. `format`: it starts a file that is no program by itself.
     `left`: its call is over. `writes`: the call can write a file that is not one of a file system of the run. */
  int elsewhere, ready, format, left, writes;
  /* `changes`: it is in a call that can make a sure answer wrong. `interrupted`: `let_them_finish` stopped it. */
  int changes, interrupted;
  /* The path of the call is whole in its text, so that no open folder has a part in it. */
  int whole;
  /* It is the only thread of its program. */
  int alone;
  /* Its last call looked in vain for `ONLINE`. */
  int counting;
  /* The folder that is the root of the path (`openat2` with RESOLVE_IN_ROOT), in the view of the thread; mostly empty. */
  char top[PATH_MAX];
  /* Where its paths start, when another thread can make that another folder during the call. */
  struct folder from[2];
  char path[PATH_MAX + 64], second[PATH_MAX + 64];
  struct thread *next;
};
static struct thread *threads[4096];

static struct thread *thread_of(pid_t tid) {
  struct thread **slot = &threads[tid % 4096];
  for (struct thread *t = *slot; t != NULL; t = t->next)
    if (t->tid == tid) return t;
  struct thread *t = calloc(1, sizeof *t);
  if (t == NULL) die("calloc");
  t->tid = tid;
  t->next = *slot;
  return *slot = t;
}

/* How many threads are in a call that `takes_away`. */
static int changing;
static void set_changes(struct thread *t, int changes) {
  changing += changes - t->changes;
  t->changes = changes;
}

static void forget(pid_t tid) {
  for (struct thread **slot = &threads[tid % 4096]; *slot != NULL; slot = &(*slot)->next)
    if ((*slot)->tid == tid) {
      struct thread *gone = *slot;
      set_changes(gone, 0);
      *slot = gone->next;
      free(gone);
      return;
    }
}

/* Copies at most `size` bytes, page by page: the text may end at the edge of the mapped memory. */
static ssize_t copy(pid_t tid, uint64_t from, void *to, size_t size) {
  size_t done = 0;
  while (done < size) {
    size_t part = 4096 - (from + done) % 4096;
    if (part > size - done) part = size - done;
    struct iovec local = {(char *)to + done, part}, remote = {(void *)(from + done), part};
    ssize_t got = process_vm_readv(tid, &local, 1, &remote, 1, 0);
    if (got <= 0) break;
    if (memchr((char *)to + done, 0, got) != NULL) return done + got;
    done += got;
  }
  return done;
}

static void link_target(char *to, size_t size, const char *format, pid_t tid, int fd) {
  char name[64];
  snprintf(name, sizeof name, format, tid, fd);
  ssize_t length = readlink(name, to, size - 1);
  to[length < 0 ? 0 : length] = 0;
}

/* The absolute path of an argument; empty when the call names no file by path (AT_EMPTY_PATH). */
static void absolute(pid_t tid, const uint64_t *args, int dir, int path, char *to, size_t size) {
  char text[PATH_MAX] = "";
  to[0] = 0;
  if (path >= 0) {
    if (args[path] == 0) return;
    ssize_t got = copy(tid, args[path], text, sizeof text);
    if (got <= 0 || text[0] == 0) return;
    text[sizeof text - 1] = 0;
    if (text[0] == '/') {
      snprintf(to, size, "%s", text);
      return;
    }
  }
  char base[PATH_MAX];
  if (dir < 0 || (int)args[dir] == AT_FDCWD) link_target(base, sizeof base, "/proc/%d/cwd", tid, 0);
  else link_target(base, sizeof base, "/proc/%d/fd/%d", tid, (int)args[dir]);
  if (path < 0) snprintf(to, size, "%s", base);
  else snprintf(to, size, "%s/%s", base, text);
}

/*
 * `path` with the links in its folders followed, into `to`; where the whole of it leads into `end`, empty when that is the
 * same place. The part that does not exist stays as it is written. Returns whether its folder is there.
 */
static int find(const char *path, char *to, size_t size, char *end) {
  char folder[PATH_MAX], real[PATH_MAX], name[PATH_MAX] = "";
  end[0] = 0;
  snprintf(folder, sizeof folder, "%s", path);
  size_t length = strlen(folder);
  while (length > 1 && folder[length - 1] == '/') folder[--length] = 0;
  char *cut = strrchr(folder, '/');
  const char *last = cut == NULL ? "" : cut + 1;
  if (strcmp(last, ".") == 0 || strcmp(last, "..") == 0 || length <= 1) {
    if (realpath(folder, real) == NULL) snprintf(to, size, "%s", folder);
    else snprintf(to, size, "%s", real);
    return 1;
  }
  for (int there = 1;; there = 0) {
    cut = strrchr(folder, '/');
    if (cut == NULL) break;
    char rest[PATH_MAX];
    snprintf(rest, sizeof rest, "/%.*s%.*s", PATH_MAX / 2, cut + 1, PATH_MAX / 2 - 2, name);
    snprintf(name, sizeof name, "%s", rest);
    cut[cut == folder ? 1 : 0] = 0;
    if (realpath(folder, real) != NULL) {
      snprintf(to, size, "%s%s", strcmp(real, "/") == 0 ? "" : real, name);
      if (realpath(to, real) != NULL && strcmp(real, to) != 0) snprintf(end, PATH_MAX, "%s", real);
      return there;
    }
    if (folder[1] == 0) break;
  }
  snprintf(to, size, "%s", path);
  return 0;
}

/* The records written so far, whole, in a table with open places. */
static struct { size_t length; char *text; } *seen;
static size_t places = 1 << 14, taken;

static size_t place_of(const char *text, size_t length) {
  uint64_t hash = 14695981039346656037u;
  for (size_t i = 0; i < length; i++) hash = (hash ^ (unsigned char)text[i]) * 1099511628211u;
  size_t at = (hash ^ hash >> 32) & (places - 1);
  while (seen[at].text != NULL && (seen[at].length != length || memcmp(seen[at].text, text, length) != 0)) at = (at + 1) & (places - 1);
  return at;
}

static int is_new(const char *text, size_t length) {
  if (seen == NULL && (seen = calloc(places, sizeof *seen)) == NULL) die("calloc");
  size_t at = place_of(text, length);
  if (seen[at].text != NULL) return 0;
  if ((seen[at].text = malloc(length)) == NULL) die("malloc");
  memcpy(seen[at].text, text, length);
  seen[at].length = length;
  if (++taken * 2 < places) return 1;
  __typeof__(seen) old = seen;
  size_t count = places;
  places *= 2;
  if ((seen = calloc(places, sizeof *seen)) == NULL) die("calloc");
  for (size_t i = 0; i < count; i++)
    if (old[i].text != NULL) seen[place_of(old[i].text, old[i].length)] = old[i];
  free(old);
  return 1;
}

static int within(const char *path, const char *folder, size_t length) { return strncmp(path, folder, length) == 0 && (path[length] == 0 || path[length] == '/'); }

/*
 * Is the record about the folder of the run alone, `own`? It was made for this run under a name that was free, for this user only, and nothing was in it
 * but what the recorder laid there: a link to the recorded answers of Lean, whose target is a path of its own here. So a program of the run put there
 * what is in it. One that is not traced has to be told that name by one that is, which takes a file that is in the record or a connection, and that one gives no key.
 * Both paths have to be in it: what a link there leads to, and what was moved or linked into it or out of it, is written down. So is a question about its disk, and a
 * change of the view.
 */
static const char *own = "";
static int is_own(char operation, const char *path, const char *second) {
  size_t length = strlen(own);
  return length > 0 && strchr("fvn", operation) == NULL && within(path, own, length) && (second[0] == 0 || within(second, own, length));
}

static void put(char operation, int error, const char *path, const char *second) {
  static char record[2 * PATH_MAX + 256];
  if (path[0] == 0 || is_own(operation, path, second)) return;
  int length = snprintf(record, sizeof record, "%c%c%d%c%s%c%s%c", operation, 0, error, 0, path, 0, second, 0);
  if (length < 0 || (size_t)length >= sizeof record) die("a record is too long");
  if (is_new(record, length) && fwrite(record, 1, length, out) != (size_t)length) die("the log");
}

static void peer(pid_t tid, const uint64_t *args, int at, char *to, size_t size) {
  struct sockaddr_un address;
  memset(&address, 0, sizeof address);
  to[0] = 0;
  if (args[at] == 0) return;
  size_t length = args[at + 1] < sizeof address ? args[at + 1] : sizeof address;
  struct iovec local = {&address, length}, remote = {(void *)args[at], length};
  if (process_vm_readv(tid, &local, 1, &remote, 1, 0) < (ssize_t)sizeof address.sun_family) return;
  if (address.sun_family == AF_UNIX) {
    int hidden = address.sun_path[0] == 0; /* A name of no file begins with a zero. The longest one has no end. */
    snprintf(to, size, "unix:%.*s", (int)sizeof address.sun_path - hidden, address.sun_path + hidden);
  }
  else if (address.sun_family != AF_UNSPEC && address.sun_family != AF_NETLINK) snprintf(to, size, "family:%d", address.sun_family);
}

/*
 * The links in the folders of a path are asked about too, each at its own place: turned elsewhere, the same path is another file. So is what a link leads to and is
 * not there, in the middle of the path or at its end: once it is, the same path finds it (T-P6-864).
 */
static void folder_links(const char *path, int depth) {
  char part[PATH_MAX + 64], place[PATH_MAX + 64], end[PATH_MAX];
  struct stat found;
  snprintf(part, sizeof part, "%s", path);
  for (char *cut = strchr(part + 1, '/'); cut != NULL; cut = strchr(cut + 1, '/')) {
    *cut = 0;
    if (lstat(part, &found) != 0) {
      int error = errno;
      if (depth == 0) return;
      find(part, place, sizeof place, end);
      if (strncmp(place, "/proc/", 6) != 0) put('s', error, place, "");
      return;
    }
    if (S_ISLNK(found.st_mode)) {
      find(part, place, sizeof place, end);
      /* `/proc/self` is this process here, and its open files are not those of the program. */
      if (strncmp(place, "/proc/", 6) == 0) return;
      put('s', 0, place, "");
      /* It can lead to another link, or through one. */
      char target[PATH_MAX], next[2 * PATH_MAX + 128];
      ssize_t length = readlink(part, target, sizeof target - 1);
      if (length <= 0 || depth > 40) continue;
      target[length] = 0;
      char *name = strrchr(place, '/');
      if (name != NULL) *name = 0;
      snprintf(next, sizeof next, "%s/%s/", target[0] == '/' ? "" : place, target);
      if (strlen(next) < PATH_MAX) folder_links(next, depth + 1);
    }
    *cut = '/';
  }
}

/*
 * Does the path lead through an open file, the current folder or the root of a process, by a link in `/proc`? By `/proc/self` that is this process here. The kernel says it
 * with the error that it also has for links in a circle, and those `realpath` does not get through either.
 */
static int leads_through_a_process(const char *path) {
  char real[PATH_MAX];
  struct open_how how = {.flags = O_PATH | O_CLOEXEC, .resolve = RESOLVE_NO_MAGICLINKS};
  int file = (int)syscall(SYS_openat2, AT_FDCWD, path, &how, sizeof how), error = errno;
  if (file >= 0) close(file);
  return file < 0 && error == ELOOP && (realpath(path, real) != NULL || errno != ELOOP);
}

/* A path of the traced program, in place; `end` as in `find`. */
static void resolve(char *path, char *end) {
  char found[PATH_MAX + 64], whole[PATH_MAX + 64];
  /* `/proc/self` is another process here. */
  if (path[0] == 0 || strncmp(path, "/proc/", 6) == 0) return;
  int there = find(path, found, sizeof found, end);
  struct stat last;
  /* `end` says where a link at the end of the path leads, and neither what is on that way nor that nothing is there. With the slash it is a folder like the others. */
  int leads = end[0] != 0 || (lstat(found, &last) == 0 && S_ISLNK(last.st_mode));
  if (leads || !there || strcmp(found, path) != 0) {
    snprintf(whole, sizeof whole, "%s%s", path, leads ? "/" : "");
    folder_links(whole, 0);
    if (leads_through_a_process(path)) {
      /* The program has named its open file before, or had it from its start. What is behind such a folder cannot be told. */
      end[0] = 0;
      snprintf(whole, sizeof whole, "%s", path);
      char *cut = strrchr(whole, '/');
      if (cut != NULL && cut != whole) *cut = 0;
      if (leads_through_a_process(whole)) put('v', 0, path, "lost");
      return;
    }
  }
  snprintf(path, PATH_MAX + 64, "%s", found);
}

/* ---- a program with a view of its own ---- */

/* Did any program of the run change a view? Until then nobody has another one. */
static int views;

/* A line of a `mountinfo`: the folder `root` of the file system on `device` is at the path `at`. */
struct mount {
  uint64_t id;
  char *device, *root, *at, *type;
};
struct table {
  struct mount *rows;
  size_t count, room;
};

static void unescape(char *text) {
  char *to = text;
  for (; *text != 0; text++) {
    if (text[0] == '\\' && text[1] >= '0' && text[1] <= '3' && text[2] >= '0' && text[2] <= '7' && text[3] >= '0' && text[3] <= '7') {
      *to++ = (char)((text[1] - '0') * 64 + (text[2] - '0') * 8 + text[3] - '0');
      text += 3;
    } else *to++ = *text;
  }
  *to = 0;
}

static void drop_table(struct table *table) {
  for (size_t i = 0; i < table->count; i++) {
    free(table->rows[i].device);
    free(table->rows[i].root);
    free(table->rows[i].at);
    free(table->rows[i].type);
  }
  free(table->rows);
  *table = (struct table){0};
}

static void read_table(int from, struct table *table) {
  drop_table(table);
  FILE *file = fdopen(dup(from), "re");
  if (file == NULL) die("a mountinfo");
  rewind(file);
  char *line = NULL;
  size_t size = 0;
  while (getline(&line, &size, file) > 0) {
    struct mount row = {0};
    char *rest = strstr(line, " - ");
    if (rest == NULL || sscanf(line, "%lu %*s %ms %ms %ms", &row.id, &row.device, &row.root, &row.at) != 4 || sscanf(rest, " - %ms", &row.type) != 1) die("a line of a mountinfo");
    unescape(row.root);
    unescape(row.at);
    if (table->count == table->room) {
      table->room = table->room * 2 + 32;
      table->rows = realloc(table->rows, table->room * sizeof *table->rows);
      if (table->rows == NULL) die("realloc");
    }
    table->rows[table->count++] = row;
  }
  free(line);
  fclose(file);
}

static const struct mount *mount_of(const struct table *table, uint64_t id) {
  for (size_t i = 0; i < table->count; i++)
    if (table->rows[i].id == id) return &table->rows[i];
  return NULL;
}

/* What `path` has below `folder`, with its first slash; NULL when it is not in it. */
static const char *below(const char *path, const char *folder) {
  size_t length = strcmp(folder, "/") == 0 ? 0 : strlen(folder);
  return strncmp(path, folder, length) == 0 && (path[length] == 0 || path[length] == '/') ? path + length : NULL;
}

static int look_at(const char *path, int flags, struct statx *found) {
  return statx(AT_FDCWD, path, flags | AT_NO_AUTOMOUNT, STATX_BASIC_STATS | STATX_MNT_ID, found);
}
static int same_file(const struct statx *a, const struct statx *b) {
  return a->stx_dev_major == b->stx_dev_major && a->stx_dev_minor == b->stx_dev_minor && a->stx_ino == b->stx_ino;
}
static int same_place(const struct statx *a, const struct statx *b) { return a->stx_mnt_id == b->stx_mnt_id && same_file(a, b); }

static int is_proc(const char *path) {
  struct statfs system;
  return statfs(path, &system) == 0 && system.f_type == PROC_SUPER_MAGIC;
}

/* Has the thread the mounts and the root of this process? What cannot be read is another view, where it cannot be read either. */
static int shares_view(pid_t tid) {
  if (!views) return 1;
  char name[64], here[128], there[128];
  struct statx ours, theirs;
  link_target(here, sizeof here, "/proc/%d/ns/mnt", getpid(), 0);
  link_target(there, sizeof there, "/proc/%d/ns/mnt", tid, 0);
  if (here[0] == 0 || strcmp(here, there) != 0) return 0;
  snprintf(name, sizeof name, "/proc/%d/root/", tid);
  return look_at("/", 0, &ours) == 0 && look_at(name, 0, &theirs) == 0 && same_place(&ours, &theirs);
}

/*
 * The mounts of each view are read again when they changed: the kernel says so on the open file (`poll`), at each stopped call. Few views
 * are kept, because one that is kept lives on after its programs.
 */
struct mounts {
  int file, used;
  uint64_t space, mount, root;
  struct table table;
};
static struct mounts kept[4];

/* The mounts that the thread sees, or this process (`self`); an empty table when nobody can say. */
static struct mounts *mounts_of(const char *who) {
  static struct mounts none = {.file = -1};
  static int now;
  char name[64];
  struct statx space, root;
  snprintf(name, sizeof name, "/proc/%s/ns/mnt", who);
  if (look_at(name, 0, &space) != 0) return &none;
  snprintf(name, sizeof name, "/proc/%s/root/", who);
  if (look_at(name, 0, &root) != 0) return &none;
  struct mounts *oldest = &kept[0];
  for (size_t i = 0; i < sizeof kept / sizeof *kept; i++) {
    struct mounts *each = &kept[i];
    if (each->used != 0 && each->space == space.stx_ino && each->mount == root.stx_mnt_id && each->root == root.stx_ino) {
      struct pollfd change = {.fd = each->file, .events = POLLPRI};
      if (poll(&change, 1, 0) != 0) read_table(each->file, &each->table);
      each->used = ++now;
      return each;
    }
    if (each->used < oldest->used) oldest = each;
  }
  snprintf(name, sizeof name, "/proc/%s/mountinfo", who);
  int file = open(name, O_RDONLY | O_CLOEXEC);
  if (file < 0) return &none;
  if (oldest->used != 0) close(oldest->file);
  oldest->file = file;
  oldest->space = space.stx_ino;
  oldest->mount = root.stx_mnt_id;
  oldest->root = root.stx_ino;
  oldest->used = ++now;
  read_table(file, &oldest->table);
  return oldest;
}

struct view {
  struct mounts *inner, *outer;
  char root[32];
};
static void open_view(struct view *view, pid_t tid) {
  char who[16];
  snprintf(view->root, sizeof view->root, "/proc/%d/root", tid);
  snprintf(who, sizeof who, "%d", tid);
  /* Ours first: it stays the newer one of the two, whatever has to go. */
  mounts_of("self");
  view->inner = mounts_of(who);
  view->outer = mounts_of("self");
}

/* An open file or folder (`/proc/<tid>/fd/<n>`) that lies in no mount of `who`, a thread: it can hold one all the same, and the name of the link says nothing. */
static int foreign(const char *who, const char *name) {
  struct statx open;
  struct statfs system;
  if (!views || look_at(name, 0, &open) != 0 || (!S_ISREG(open.stx_mode) && !S_ISDIR(open.stx_mode))) return 0;
  /* The name of a namespace is in no mount of anybody. */
  if (statfs(name, &system) == 0 && system.f_type == NSFS_MAGIC) return 0;
  return mount_of(&mounts_of(who)->table, open.stx_mnt_id) == NULL;
}

/* Is `path` one of the links in `/proc` that lead straight to a file or folder of a process? */
static int leads_through(const char *path) {
  if (strncmp(path, "/proc/", 6) != 0) return 0;
  const char *last = strrchr(path, '/') + 1;
  return strcmp(last, "cwd") == 0 || strcmp(last, "root") == 0 || strcmp(last, "exe") == 0 || strstr(path, "/fd/") != NULL || strstr(path, "/map_files/") != NULL;
}

/* Where this process finds the `path` of a thread whose root is `root`: `/proc/self` is another process here. */
static void seen_as(pid_t tid, const char *root, const char *path, char *to, size_t size) {
  static const char *const OWN[][2] = {{"/proc/self/", ""}, {"/proc/thread-self/", ""}, {"/dev/fd/", "fd/"}};
  for (size_t i = 0; i < sizeof OWN / sizeof *OWN; i++) {
    size_t length = strlen(OWN[i][0]);
    if (strncmp(path, OWN[i][0], length) != 0) continue;
    snprintf(to, size, "/proc/%d/%s%s", tid, OWN[i][1], path + length);
    return;
  }
  snprintf(to, size, "%s%s", root, path);
}

/* Are the folders around `inside` and `here`, two names of one file, the same? A file can have several names (hard links), and only one of them was used. */
static int same_folder(const struct view *view, const char *inside, const char *here) {
  char a[PATH_MAX + 64], b[2 * PATH_MAX];
  struct statx one, other;
  snprintf(a, sizeof a, "%s%s", view->root, inside);
  snprintf(b, sizeof b, "%s", here);
  strrchr(a, '/')[1] = 0;
  strrchr(b, '/')[1] = 0;
  return look_at(a, 0, &one) == 0 && look_at(b, 0, &other) == 0 && same_file(&one, &other);
}

/* RAW: it leads through a link of `/proc`, and is written down as it is. */
enum place { LOST = -1, NOWHERE, FOUND, RAW };

/*
 * Where the file `found` lies in our view, into `to`. `path` is its path in the other view, without links. NOWHERE: it is in a tmpfs or
 * among the terminals that a program of the run made for itself, so nothing in it is from here. A `/proc` says the same in each view.
 */
static enum place place_of_file(const struct view *view, const struct statx *found, const char *path, char *to, size_t size) {
  const struct mount *mount = mount_of(&view->inner->table, found->stx_mnt_id);
  const char *rest = mount == NULL ? NULL : below(path, mount->at);
  to[0] = 0;
  if (rest == NULL) return LOST;
  char whole[2 * PATH_MAX], place[2 * PATH_MAX];
  static char worktree[PATH_MAX];
  if (worktree[0] == 0 && getcwd(worktree, sizeof worktree) == NULL) snprintf(worktree, sizeof worktree, "?");
  snprintf(whole, sizeof whole, "%s%s", strcmp(mount->root, "/") == 0 ? "" : mount->root, rest);
  if (strcmp(mount->type, "proc") == 0) return (size_t)snprintf(to, size, "/proc%s", whole) < size ? FOUND : LOST;
  int known = 0, best = 0;
  for (size_t i = 0; i < view->outer->table.count; i++) {
    const struct mount *ours = &view->outer->table.rows[i];
    if (strcmp(ours->device, mount->device) != 0) continue;
    known = 1;
    const char *part = below(whole, ours->root);
    struct statx here;
    if (part == NULL || (size_t)snprintf(place, sizeof place, "%s%s", part[0] != 0 && strcmp(ours->at, "/") == 0 ? "" : ours->at, part) >= size) continue;
    if (look_at(place, AT_SYMLINK_NOFOLLOW, &here) != 0 || !same_file(&here, found)) continue;
    if (!S_ISDIR(found->stx_mode) && found->stx_nlink > 1 && rest[0] != 0 && !same_folder(view, path, place)) continue;
    /* Of several places the one in the worktree, else the first by name: the order of the mounts is no input. */
    int rank = below(place, worktree) != NULL ? 2 : 1;
    if (rank > best || (rank == best && strcmp(place, to) < 0)) {
      snprintf(to, size, "%.*s", (int)size - 1, place);
      best = rank;
    }
  }
  if (best > 0) return FOUND;
  return !known && (strcmp(mount->type, "tmpfs") == 0 || strcmp(mount->type, "devpts") == 0) ? NOWHERE : LOST;
}

/* The folder that a mount shows can get another name, and that is no change of the mounts. So they are read once more before a file is lost. */
static enum place outside(const struct view *view, const struct statx *found, const char *path, char *to, size_t size) {
  enum place place = place_of_file(view, found, path, to, size);
  if (place != LOST || view->inner->file < 0 || view->outer->file < 0) return place;
  read_table(view->inner->file, &view->inner->table);
  read_table(view->outer->file, &view->outer->table);
  return place_of_file(view, found, path, to, size);
}

/* Where the open file or the folder `name` (`/proc/<tid>/fd/<n>`, `/proc/<tid>/exe`) lies in our view; `path` is what its link says. */
static enum place opened(pid_t tid, const char *name, const char *path, char *to, size_t size) {
  struct statx found;
  struct view view;
  to[0] = 0;
  if (look_at(name, 0, &found) != 0) return LOST;
  open_view(&view, tid);
  enum place place = outside(&view, &found, path, to, size);
  if (place != LOST) return place;
  /* A `/proc` that is still open, and mounted nowhere any more. */
  if (is_proc(name)) return (size_t)snprintf(to, size, "%s%s", below(path, "/proc") == NULL ? "/proc" : "", path) < size ? FOUND : LOST;
  return LOST;
}

/* Does the kernel find the same as `walk`? It is asked with the root of the thread as the root of every link. */
static int agrees(const struct view *view, const char *top, const char *path, int there, const struct statx *found) {
  struct open_how how = {.flags = O_PATH | O_CLOEXEC, .resolve = RESOLVE_IN_ROOT};
  char name[PATH_MAX + 64];
  snprintf(name, sizeof name, "%s%s", view->root, top);
  int root = open(name, O_PATH | O_CLOEXEC);
  if (root < 0) return 0;
  int file, tries = 0;
  /* EAGAIN: something was renamed or mounted somewhere on the machine at that moment, so the kernel cannot tell where a `..` leads. */
  do file = (int)syscall(SYS_openat2, root, path, &how, sizeof how);
  while (file < 0 && errno == EAGAIN && ++tries < 1000);
  int error = errno;
  close(root);
  if (file < 0) return !there && (error == ENOENT || error == ENOTDIR);
  struct statx kernel;
  int same = there && statx(file, "", AT_EMPTY_PATH, STATX_BASIC_STATS | STATX_MNT_ID, &kernel) == 0 && same_place(&kernel, found);
  close(file);
  return same;
}

/*
 * `path` of a thread with another view, link by link, and never by the kernel: it would follow an absolute link from our root. `to` is
 * its place in our view with the links in its folders followed; `end` where the whole of it leads, empty when that is the same place;
 * `real` that end in its own view, empty when nothing is there. Each other link on the way is written down. What does not exist has
 * the place of the last folder that does, and the rest as it is written. `top` is the root of the path, empty for that of the thread.
 * `end_lost`: LOST for the place of a mount of this view, which is there because it is mounted, or for a folder that nobody here may look into;
 * each link up to there is written down.
 */
static int end_lost;
static enum place walk(pid_t tid, const char *top, const char *path, char *to, size_t size, char *end, char *real) {
  struct view view;
  size_t floor = strcmp(top, "/") == 0 ? 0 : strlen(top);
  char at[PATH_MAX] = "", rest[2 * PATH_MAX], next[2 * PATH_MAX] = "", full[PATH_MAX + 64], place[PATH_MAX + 64];
  struct statx found;
  enum place answer = LOST;
  int links = 0, over = 0, is_link = 0;
  to[0] = end[0] = real[0] = end_lost = 0;
  open_view(&view, tid);
  snprintf(at, sizeof at, "%.*s", (int)floor, top);
  snprintf(rest, sizeof rest, "%s", path);
  for (;;) {
    char *name = rest + strspn(rest, "/");
    size_t length = strcspn(name, "/"), before = strlen(at);
    if (length == 0) break;
    char *after = name + length;
    int last = after[strspn(after, "/")] == 0;
    if (strncmp(name, "..", length) == 0) {
      /* `.` stays, and `..` goes up, from the root to the root. */
      if (length == 2 && before > floor) *strrchr(at, '/') = 0;
      memmove(rest, after, strlen(after) + 1);
      continue;
    }
    if (before + length + 2 > sizeof at) goto done;
    snprintf(at + before, sizeof at - before, "/%.*s", (int)length, name);
    snprintf(full, sizeof full, "%s%s", view.root, at);
    if (look_at(full, AT_SYMLINK_NOFOLLOW, &found) != 0) {
      /* A folder that this user may not look into, and so neither may the thread. */
      end_lost = errno == EACCES;
      if (errno != ENOENT && errno != ENOTDIR) goto done;
      at[before] = 0;
      snprintf(next, sizeof next, "/%s", name);
      over = 1;
      break;
    }
    if (!S_ISLNK(found.stx_mode)) {
      memmove(rest, after, strlen(after) + 1);
      continue;
    }
    enum place here = outside(&view, &found, at, place, sizeof place);
    if (here == LOST) goto done;
    const struct mount *mount = mount_of(&view.inner->table, found.stx_mnt_id);
    if (strcmp(mount->type, "proc") == 0) {
      /* `/proc/self` is another process here, so what is behind the link stays as it is written. Then nothing may be mounted at a process. */
      for (size_t i = 0; i < view.inner->table.count; i++) {
        const char *part = below(view.inner->table.rows[i].at, mount->at);
        if (part != NULL && part[0] == '/' && part[1] >= '0' && part[1] <= '9') goto done;
      }
      char *result = is_link ? end : to;
      if ((size_t)snprintf(result, PATH_MAX, "%s%s", place, after) >= PATH_MAX) goto done;
      snprintf(real, PATH_MAX, "%s%s", at, after);
      answer = RAW;
      goto done;
    }
    /* The link that the path itself names has its place in `to`; one in a file system of the run has none. */
    if (last && !is_link) {
      is_link = 1;
      snprintf(to, size, "%s", place);
    } else if (here == FOUND) put('s', 0, place, "");
    char target[PATH_MAX];
    ssize_t got = readlink(full, target, sizeof target - 1);
    if (got <= 0) goto done;
    if (++links > 40) {
      /* The kernel gives up as well: nothing is there. */
      answer = to[0] == 0 ? NOWHERE : FOUND;
      goto done;
    }
    target[got] = 0;
    if ((size_t)snprintf(next, sizeof next, "%s%s", target, after) >= sizeof next) goto done;
    snprintf(rest, sizeof rest, "%s", next);
    at[target[0] == '/' ? floor : before] = 0;
  }
  snprintf(full, sizeof full, "%s%s", view.root, at[0] == 0 ? "/" : at);
  if (look_at(full, AT_SYMLINK_NOFOLLOW, &found) != 0) goto done;
  enum place here = outside(&view, &found, at[0] == 0 ? "/" : at, place, sizeof place);
  if (!agrees(&view, top, path, !over, &found)) goto done;
  for (size_t i = 0; i < view.inner->table.count && here == LOST && !over; i++) end_lost |= strcmp(view.inner->table.rows[i].at, at[0] == 0 ? "/" : at) == 0;
  if (here == LOST) goto done;
  if (!over) snprintf(real, PATH_MAX, "%s", at[0] == 0 ? "/" : at);
  if (here == FOUND && (size_t)snprintf(is_link ? end : to, PATH_MAX, "%s%s", over && strcmp(place, "/") == 0 ? "" : place, over ? next : "") >= PATH_MAX) goto done;
  answer = to[0] == 0 && end[0] == 0 ? NOWHERE : FOUND;
done:
  if (answer == LOST) to[0] = end[0] = real[0] = 0;
  return answer;
}

/*
 * A thread that was killed while it was stopped has no `/proc` any more, so nothing of it is found. Before a call that is no loss: the
 * call is never made. After it the thread never gets the answer, so only what it wrote still counts.
 */
static void lost(pid_t tid, const char *path) {
  const struct thread *t = thread_of(tid);
  struct user_regs_struct regs;
  if (!(t->left && t->writes) && ptrace(PTRACE_GETREGS, tid, 0, &regs) != 0 && errno == ESRCH) return;
  put('v', 0, path[0] == 0 ? "?" : path, "lost");
}

/*
 * As `absolute`, in the view of the thread. LOST when the folder that the path starts from is not at its name. NOWHERE: the thread has a
 * `/proc` open that is mounted nowhere any more, and `to` is ready to be written down.
 */
static enum place absolute_there(pid_t tid, const uint64_t *args, int dir, int path, char *to, size_t size) {
  absolute(tid, args, dir, path, to, size);
  if (path < 0 || to[0] == 0) return FOUND;
  char text[2] = "", name[64], full[PATH_MAX + 64], base[PATH_MAX];
  if (copy(tid, args[path], text, 1) == 1 && text[0] == '/') return FOUND;
  if (dir < 0 || (int)args[dir] == AT_FDCWD) snprintf(name, sizeof name, "/proc/%d/cwd", tid);
  else snprintf(name, sizeof name, "/proc/%d/fd/%d", tid, (int)args[dir]);
  ssize_t length = readlink(name, base, sizeof base - 1);
  /* No open folder: the call fails, whatever is there. */
  if (length <= 0) {
    to[0] = 0;
    return FOUND;
  }
  base[length] = 0;
  struct statx open, there;
  snprintf(full, sizeof full, "/proc/%d/root%s", tid, base);
  if (look_at(name, 0, &open) != 0) return LOST;
  if (look_at(full, AT_SYMLINK_NOFOLLOW, &there) == 0 && same_place(&open, &there)) return FOUND;
  if (!is_proc(name) || strstr(to, "/cwd/") != NULL || strstr(to, "/root/") != NULL || strstr(to, "/fd/") != NULL) return LOST;
  char whole[PATH_MAX + 64];
  snprintf(whole, sizeof whole, "%s%s", below(to, "/proc") == NULL ? "/proc" : "", to);
  snprintf(to, size, "%s", whole);
  return NOWHERE;
}

/* A path of a thread with another view, in place, as `resolve`. */
static enum place resolve_there(pid_t tid, const char *top, char *path, char *end, char *real) {
  char to[PATH_MAX + 64], leads[PATH_MAX];
  end[0] = real[0] = 0;
  if (path[0] == 0) return NOWHERE;
  enum place place = walk(tid, top, path, to, sizeof to, leads, real);
  if (place == LOST) {
    lost(tid, path);
    path[0] = 0;
    return LOST;
  }
  snprintf(path, PATH_MAX + 64, "%s", to);
  snprintf(end, PATH_MAX, "%s", leads);
  return place;
}

/* A record whose first place can be missing: a link in a file system of the run that leads out of it. */
static void put_there(char operation, int error, const char *path, const char *end) {
  if (path[0] == 0) put(operation, error, end, "");
  else put(operation, error, path, end);
}

/*
 * The kernel opens the interpreter of a script and the loader of a program itself, without a call. `file` is where this process can read
 * the program that starts. False when the kernel needs another program for it, which it does not name (`binfmt_misc`).
 */
static int started(pid_t tid, const char *file, int elsewhere, int depth) {
  char head[512] = "", next[PATH_MAX] = "";
  int input = open(file, O_RDONLY | O_CLOEXEC | O_NONBLOCK);
  if (input < 0) return 0;
  ssize_t got = pread(input, head, sizeof head - 1, 0);
  int known = 0;
  if (got > 2 && head[0] == '#' && head[1] == '!') {
    char *start = head + 2 + strspn(head + 2, " \t");
    snprintf(next, sizeof next, "%.*s", (int)strcspn(start, " \t\n"), start);
    known = 1;
  } else if (got >= (ssize_t)sizeof(Elf64_Ehdr) && memcmp(head, ELFMAG, SELFMAG) == 0 && head[EI_CLASS] == ELFCLASS64) {
    Elf64_Ehdr elf;
    memcpy(&elf, head, sizeof elf);
    known = elf.e_machine == EM_X86_64;
    for (int i = 0; i < elf.e_phnum; i++) {
      Elf64_Phdr part;
      if (pread(input, &part, sizeof part, elf.e_phoff + (uint64_t)i * elf.e_phentsize) != sizeof part) break;
      if (part.p_type != PT_INTERP) continue;
      if (part.p_filesz >= sizeof next || (got = pread(input, next, part.p_filesz, part.p_offset)) < 0) known = 0;
      else next[got] = 0;
    }
  }
  close(input);
  if (!known || next[0] == 0) return known;
  char whole[PATH_MAX + 64], end[PATH_MAX], real[PATH_MAX], base[PATH_MAX], there[2 * PATH_MAX], root[32];
  snprintf(root, sizeof root, "/proc/%d/root", tid);
  if (next[0] == '/') snprintf(whole, sizeof whole, "%s", next);
  else {
    link_target(base, sizeof base, "/proc/%d/cwd", tid, 0);
    if ((size_t)snprintf(whole, sizeof whole, "%s/%s", base, next) >= PATH_MAX) return 0;
  }
  if (elsewhere) {
    if (resolve_there(tid, "", whole, end, real) == LOST) return 1;
    if (real[0] == 0) there[0] = 0;
    else seen_as(tid, root, real, there, sizeof there);
  } else {
    struct statx found;
    seen_as(tid, "", whole, there, sizeof there);
    if (look_at(there, 0, &found) != 0) there[0] = 0;
    resolve(whole, end);
  }
  put_there('x', there[0] == 0 ? ENOENT : 0, whole, end);
  return there[0] == 0 || depth >= 5 || started(tid, there, elsewhere, depth + 1);
}

/* A local socket by its place in our view. One in a tmpfs of the run is the run's own. */
static void peer_there(pid_t tid, const uint64_t *args, int at, char *path, size_t size) {
  char place[PATH_MAX + 64], end[PATH_MAX], real[PATH_MAX], first = 0;
  struct iovec local = {&first, 1}, remote = {(void *)(args[at] + offsetof(struct sockaddr_un, sun_path)), 1};
  /* A name of no file begins with a zero. */
  if (strncmp(path, "unix:", 5) != 0 || process_vm_readv(tid, &local, 1, &remote, 1, 0) != 1 || first == 0) return;
  snprintf(place, sizeof place, "%s", path + 5);
  path[0] = 0;
  if (place[0] != '/') {
    lost(tid, place);
    return;
  }
  if (resolve_there(tid, "", place, end, real) == LOST) return;
  const char *found = end[0] != 0 ? end : place;
  if (found[0] != 0) snprintf(path, size, "unix:%s", found);
}

/* An `openat2` whose open folder is the root of its path. */
static void enter_in_root(pid_t tid, struct thread *t, const uint64_t *args) {
  char name[64], full[PATH_MAX + 64], text[PATH_MAX] = "";
  struct statx open, there;
  if ((int)args[0] == AT_FDCWD) snprintf(name, sizeof name, "/proc/%d/cwd", tid);
  else snprintf(name, sizeof name, "/proc/%d/fd/%d", tid, (int)args[0]);
  t->path[0] = 0;
  if (args[1] == 0 || copy(tid, args[1], text, sizeof text) <= 0 || look_at(name, 0, &open) != 0) return;
  text[sizeof text - 1] = 0;
  link_target(t->top, sizeof t->top, name[strlen(name) - 1] == 'd' ? "/proc/%d/cwd" : "/proc/%d/fd/%d", tid, (int)args[0]);
  snprintf(full, sizeof full, "/proc/%d/root%s", tid, t->top);
  if (look_at(full, AT_SYMLINK_NOFOLLOW, &there) == 0 && same_place(&open, &there)) snprintf(t->path, sizeof t->path, "/%s", text);
  else lost(tid, text);
}

/* The paths of a call of a thread with another view: found now when the call changes what is there, else after it (`leave`). */
static void enter_there(pid_t tid, struct thread *t, const uint64_t *args) {
  char end[PATH_MAX], real[PATH_MAX], text[PATH_MAX + 64], file[2 * PATH_MAX], root[32];
  char kind = t->call->kind;
  t->path[0] = 0;
  if (kind == 'v') {
    /* Its mounts are its own, and each look of it finds them. But a view that another program made is unknown. */
    if (t->call->number == SYS_setns && (args[1] == 0 || args[1] & CLONE_NEWNS)) lost(tid, "/");
    /* The links on each of its paths are inputs, also on that of the place where it mounts. */
    static const struct {
      int number;
      signed char dir, path;
      /* The call shows that something is there, and nothing else of it. */
      char only_place;
    } PATHS[] = {
        {SYS_mount, -1, 0, 0},     {SYS_mount, -1, 1, 1},    {SYS_umount2, -1, 0, 1},       {SYS_move_mount, 0, 1, 0},  {SYS_move_mount, 2, 3, 1},
        {SYS_open_tree, 0, 1, 0},  {SYS_chroot, -1, 0, 0},   {SYS_open_tree_attr, 0, 1, 0}, {SYS_pivot_root, -1, 0, 0}, {SYS_pivot_root, -1, 1, 1},
    };
    for (size_t i = 0; i < sizeof PATHS / sizeof *PATHS; i++) {
      if (PATHS[i].number != t->call->number) continue;
      if (t->call->number == SYS_mount && PATHS[i].path == 0 && !(args[3] & (MS_BIND | MS_MOVE))) continue;
      /* `.`, `..`, `/` and the empty path of an open folder name no link. `bwrap` takes away what lay below its new root with `.`, which has no name. */
      if (args[PATHS[i].path] == 0 || copy(tid, args[PATHS[i].path], text, PATH_MAX) <= 0 || text[strspn(text, "./")] == 0) continue;
      end_lost = 0;
      enum place start = absolute_there(tid, args, PATHS[i].dir, PATHS[i].path, text, sizeof text);
      char place[PATH_MAX + 64];
      if (start == FOUND) start = walk(tid, "", text, place, sizeof place, end, real);
      if (start == LOST && !(PATHS[i].only_place && end_lost)) lost(tid, text);
      if (start == FOUND) put_there('s', real[0] == 0 ? ENOENT : 0, place, end);
    }
    return;
  }
  snprintf(root, sizeof root, "/proc/%d/root", tid);
  for (int second = 0; second <= (t->call->path2 >= 0); second++) {
    char *path = second ? t->second : t->path;
    enum place start = absolute_there(tid, args, second ? t->call->dir2 : t->call->dir, second ? t->call->path2 : t->call->path, path, sizeof t->path);
    if (start == LOST) {
      lost(tid, path);
      path[0] = 0;
    }
    if (start == NOWHERE) t->ready = 1;
    if (start != FOUND || (!second && strchr("dmux", kind) == NULL)) continue;
    enum place found = resolve_there(tid, "", path, end, real);
    if (kind != 'x' || found == LOST) continue;
    if (path[0] == 0 && end[0] == 0 && real[0] == 0 && t->call->dir >= 0) snprintf(file, sizeof file, "/proc/%d/fd/%d", tid, (int)args[t->call->dir]);
    else seen_as(tid, root, real, file, sizeof file);
    put_there('x', real[0] == 0 ? ENOENT : 0, path, end);
    /* Asked only when it did start. */
    t->format = !started(tid, file, 1, 0);
  }
}

/* The same for a thread that sees what this process sees. */
static void enter_here(pid_t tid, struct thread *t, const uint64_t *args) {
  for (int second = 0; second <= (t->call->path2 >= 0); second++) {
    int dir = second ? t->call->dir2 : t->call->dir;
    char name[64];
    if (dir < 0 || (int)args[dir] == AT_FDCWD) snprintf(name, sizeof name, "/proc/%d/cwd", tid);
    else snprintf(name, sizeof name, "/proc/%d/fd/%d", tid, (int)args[dir]);
    if (foreign("self", name)) lost(tid, name);
  }
  absolute(tid, args, t->call->dir, t->call->path, t->path, sizeof t->path);
  char file[2 * PATH_MAX];
  seen_as(tid, "", t->path, file, sizeof file);
  /* Another process can have it from behind its own mounts. An open is looked at when it is done. */
  if (t->call->kind != 'O' && leads_through(file) && foreign("self", file)) lost(tid, t->path);
  /* These change what is at the path, so it is found before they run. */
  char end[PATH_MAX];
  if (strchr("dmux", t->call->kind) != NULL) resolve(t->path, end);
  if (t->call->path2 >= 0) {
    absolute(tid, args, t->call->dir2, t->call->path2, t->second, sizeof t->second);
    resolve(t->second, end);
  }
  /* A program that starts replaces its thread: the exit of the call may be reported for another one. */
  if (t->call->kind == 'x') {
    /* A search along PATH tries places where nothing is. */
    struct stat there;
    int none = lstat(file, &there) != 0 && errno == ENOENT;
    put('x', none ? ENOENT : 0, t->path, end);
    /* Without a path it is an open file (AT_EMPTY_PATH). */
    if (t->path[0] == 0 && t->call->dir >= 0) snprintf(file, sizeof file, "/proc/%d/fd/%d", tid, (int)args[t->call->dir]);
    /* Asked only when it did start, so it stands also for a program that starts where nothing was found. */
    t->format = !started(tid, file, 0, 0);
  }
}

/*
 * Does the call join nothing but the users or the processes of another program? Then each path still means what it meant: that is a matter of the
 * mounts alone, and a later call that mounts is seen by itself. Only the call can say so, and the kernel refuses one that says another kind than it
 * joins. One that says none (0) may join the mounts.
 */
static int joins_no_mounts(const struct call *call, const uint64_t *args) {
  uint32_t kinds = (uint32_t)args[1];
  return call->number == SYS_setns && kinds != 0 && (kinds & ~(uint32_t)(CLONE_NEWUSER | CLONE_NEWPID)) == 0;
}

/* The folder that a call starts from by its number, or the current one. Nothing open there is an answer too. */
static struct folder folder_of(pid_t tid, int dir, const uint64_t *args) {
  char name[64];
  struct stat found;
  if (dir < 0 || (int)args[dir] == AT_FDCWD) snprintf(name, sizeof name, "/proc/%d/cwd", tid);
  else snprintf(name, sizeof name, "/proc/%d/fd/%d", tid, (int)args[dir]);
  if (stat(name, &found) != 0) return (struct folder){1, 0, 0};
  return (struct folder){1, found.st_dev, found.st_ino};
}

/* Keeps the folders that the call starts from, when another thread can put others in their place. */
static void keep_folders(pid_t tid, struct thread *t, const uint64_t *args) {
  const struct call *call = t->call;
  int starts[2] = {0, 0};
  t->from[0].known = t->from[1].known = 0;
  for (int second = 0; second <= (call->path2 >= 0); second++) {
    int dir = second ? call->dir2 : call->dir, path = second ? call->path2 : call->path;
    char first = 0;
    if (path >= 0 && copy(tid, args[path], &first, 1) != 1) first = 0;
    if (!second) t->whole = first == '/';
    /* Without a path the call is about the open file itself. */
    starts[second] = first == 0 ? dir >= 0 : first != '/';
  }
  if (t->whole && !starts[1]) return;
  /* A folder has a link for each folder in it, and here that is one for each thread. Programs that share a current folder or open files and are no threads of one another (`clone` with
     CLONE_FS or CLONE_FILES alone) are not seen; none is known here. */
  char tasks[64];
  struct stat found;
  snprintf(tasks, sizeof tasks, "/proc/%d/task", tid);
  t->alone = stat(tasks, &found) == 0 && found.st_nlink == 3;
  /* `chdir` changes the folder itself, so nobody sees when another thread changes it in the same moment. */
  if (t->alone || call->kind == 'v' || call->number == SYS_chdir) return;
  for (int second = 0; second < 2; second++)
    if (starts[second]) t->from[second] = folder_of(tid, second ? call->dir2 : call->dir, args);
  /* When a program has started, nobody can look at the folder of the old one. */
  if (call->kind == 'x' && starts[0]) put('v', 0, "?", "start");
}

static void enter(pid_t tid, const struct user_regs_struct *regs) {
  struct thread *t = thread_of(tid);
  t->call = NULL;
  for (int i = 0; i < COUNT; i++)
    if (CALLS[i].number == (int)regs->orig_rax) t->call = &CALLS[i];
  if (t->call == NULL) return;
  const uint64_t args[6] = {regs->rdi, regs->rsi, regs->rdx, regs->r10, regs->r8, regs->r9};
  t->second[0] = 0;
  if (t->call->number == SYS_socket) {
    /* Whatever is done with a socket of a network, it was made first. Netlink asks this kernel. */
    t->path[0] = 0;
    if ((int)args[0] != AF_UNIX && (int)args[0] != AF_NETLINK) snprintf(t->path, sizeof t->path, "family:%d", (int)args[0]);
    return;
  }
  if (t->call->number == SYS_shmget || t->call->number == SYS_semget || t->call->number == SYS_msgget || t->call->number == SYS_mq_open) {
    /* Without a key it is new, for this process and its children. */
    snprintf(t->path, sizeof t->path, "%s", t->call->number != SYS_mq_open && (int)args[0] == IPC_PRIVATE ? "" : "shared:");
    return;
  }
  if (joins_no_mounts(t->call, args) && shares_view(tid)) {
    t->call = NULL;
    return;
  }
  if (t->call->kind == 'v') views = 1;
  t->elsewhere = !shares_view(tid);
  if (t->call->kind == 'n') {
    peer(tid, args, t->call->path, t->path, sizeof t->path);
    if (t->elsewhere) peer_there(tid, args, t->call->path, t->path, sizeof t->path);
    return;
  }
  t->ready = t->format = t->left = t->writes = 0;
  t->top[0] = 0;
  keep_folders(tid, t, args);
  struct open_how how = {0};
  if (t->call->number == SYS_openat2) {
    struct iovec local = {&how, sizeof how}, remote = {(void *)args[2], sizeof how};
    /* Unread, it is a read: the kind that counts most. */
    if (process_vm_readv(tid, &local, 1, &remote, 1, 0) < (ssize_t)sizeof how) how = (struct open_how){.flags = O_RDONLY};
  }
  /* The kernel takes the open folder as the root of the path, as `walk` can. */
  if (how.resolve & RESOLVE_IN_ROOT) t->elsewhere = 1;
  if (how.resolve & RESOLVE_IN_ROOT) enter_in_root(tid, t, args);
  else if (t->elsewhere) enter_there(tid, t, args);
  else enter_here(tid, t, args);
  if (t->call->number == SYS_open) t->flags = args[1];
  if (t->call->number == SYS_openat) t->flags = args[2];
  if (t->call->number == SYS_creat) t->flags = O_CREAT | O_WRONLY | O_TRUNC;
  if (t->call->number == SYS_openat2) t->flags = how.flags;
  /* Where it writes is asked now: afterwards the thread can be gone. */
  if (t->elsewhere && t->call->kind == 'O' && t->path[0] != 0 && t->flags & (O_ACCMODE | O_CREAT | O_TRUNC)) {
    char to[PATH_MAX + 64], end[PATH_MAX], real[PATH_MAX];
    t->writes = t->ready || walk(tid, t->top, t->path, to, sizeof to, end, real) != NOWHERE;
  }
}

/*
 * fstatfs answers two questions at once: which kind of file system it is, and how full. Which of them a program reads cannot
 * be seen, so it counts as the second one. But not for these programs of coreutils: they walk a tree with fts, which asks for the
 * kind alone, to choose the order of its calls, and they print nothing of it. fts asks only when a folder has more than one link:
 * never on btrfs, often on tmpfs. The program is known by its file, which the run looked at when it started it; one of the same
 * name in another place is not one of these. Ubuntu 26.04 has them as gnurm, gnuchown and gnuchgrp; the programs of uutils it has
 * under the short names never ask, so they are not named: if one ever does, its run has no key.
 */
static int asks_only_the_kind(pid_t tid) {
  static const char *const WALKERS[] = {"/usr/bin/rm",    "/usr/bin/chown",    "/usr/bin/chgrp",
                                        "/usr/bin/gnurm", "/usr/bin/gnuchown", "/usr/bin/gnuchgrp"};
  char program[PATH_MAX];
  link_target(program, sizeof program, "/proc/%d/exe", tid, 0);
  if (!shares_view(tid)) {
    /* Another program can be mounted there. */
    char name[64], place[PATH_MAX];
    snprintf(name, sizeof name, "/proc/%d/exe", tid);
    if (opened(tid, name, program, place, sizeof place) != FOUND) return 0;
    snprintf(program, sizeof program, "%s", place);
  }
  for (size_t i = 0; i < sizeof WALKERS / sizeof *WALKERS; i++)
    if (strcmp(program, WALKERS[i]) == 0) return 1;
  return 0;
}

/* The kind of a successful open. */
static char kind_of(uint64_t flags) { return (flags & O_CREAT && flags & O_EXCL) || flags & O_TRUNC || (flags & O_TMPFILE) == O_TMPFILE ? 'w' : 'r'; }

/*
 * The C library counts the processors in the first of these files, and where there is no `/sys`, as behind most walls, in the second one, with its
 * next call. That reads how many there are, which every key names, and not how busy they are. Any other look at the second file is one at the load.
 */
static const char ONLINE[] = "/sys/devices/system/cpu/online", PROCESSORS[] = "/proc/stat";

/* Has the open folder `name`, a `/proc`, the processes of the run alone (`--unshare-pid`)? Its first one tells; that of the system says nothing. */
static int own_processes(const char *name) {
  char first[128];
  struct statx theirs, ours;
  snprintf(first, sizeof first, "%s/1/ns/pid", name);
  return look_at(first, 0, &theirs) == 0 && look_at("/proc/self/ns/pid", 0, &ours) == 0 && theirs.stx_ino != ours.stx_ino;
}

/* As `leave`, for a thread with another view. No name of its view may reach the log untranslated. */
static void leave_there(pid_t tid, struct thread *t, const struct user_regs_struct *regs, int error) {
  char inner[PATH_MAX + 64], real[PATH_MAX] = "", place[PATH_MAX], name[64], full[2 * PATH_MAX + 128], kind = t->call->kind;
  t->left = 1;
  snprintf(inner, sizeof inner, "%s", t->path);
  int counted = t->counting && kind == 'O' && strcmp(inner, PROCESSORS) == 0;
  t->counting = kind == 'O' && error == ENOENT && strcmp(inner, ONLINE) == 0;
  if (kind == 'O') kind = error == 0 ? kind_of(t->flags) : 'r';
  if (t->call->path < 0 && kind != 'v') {
    snprintf(name, sizeof name, "/proc/%d/fd/%d", tid, (int)regs->rdi);
    if (inner[0] == '/') {
      if (opened(tid, name, inner, place, sizeof place) == LOST) lost(tid, inner);
      snprintf(t->path, sizeof t->path, "%s", kind == 'l' && strcmp(place, "/proc") == 0 && own_processes(name) ? "" : place);
    }
  } else if (strchr("Osif", t->call->kind) != NULL && !t->ready && inner[0] != 0) {
    struct statx open, there;
    enum place found = resolve_there(tid, t->top, t->path, t->second, real);
    snprintf(full, sizeof full, "/proc/%d/root%s/%s", tid, t->top, inner);
    /* The call and the walk have to agree on whether something is there. A link that leads nowhere is there for some calls and not for others. */
    if ((found == FOUND || found == NOWHERE) && (error == ENOENT ? real[0] != 0 : error == 0 && real[0] == 0 && look_at(full, AT_SYMLINK_NOFOLLOW, &there) != 0)) lost(tid, inner);
    if (t->call->kind != 'O' && found == RAW) {
      char who[16], root[32];
      snprintf(who, sizeof who, "%d", tid);
      snprintf(root, sizeof root, "/proc/%d/root", tid);
      seen_as(tid, root, real, full, sizeof full);
      if (foreign(who, full)) lost(tid, inner);
    }
    if (t->call->kind == 'O' && error == 0 && found != LOST) {
      snprintf(name, sizeof name, "/proc/%d/fd/%d", tid, (int)regs->rax);
      snprintf(full, sizeof full, "/proc/%d/root%s", tid, real);
      if (look_at(name, 0, &open) != 0) lost(tid, inner);
      else if ((S_ISREG(open.stx_mode) && open.stx_nlink > 0) || S_ISDIR(open.stx_mode)) {
        if (found == RAW) {
          link_target(real, sizeof real, "/proc/%d/fd/%d", tid, (int)regs->rax);
          if (opened(tid, name, real, t->second, PATH_MAX) == LOST) lost(tid, real);
        } else if (real[0] == 0 || look_at(full, AT_SYMLINK_NOFOLLOW, &there) != 0 || !same_place(&open, &there)) lost(tid, inner);
      }
    }
  }
  if (counted && strcmp(t->path, PROCESSORS) == 0) {
    t->call = NULL;
    return;
  }
  if (t->call->number == SYS_fstatfs && asks_only_the_kind(tid)) kind = 's';
  /* How full a tmpfs of the run is depends on the memory of the machine. */
  if (kind == 'f' && t->path[0] == 0 && t->second[0] == 0) put(kind, error, inner, "");
  /* The new name is in a file system of the run, so the call fails, and the old one is only looked at. */
  else if (kind == 'm' && t->path[0] == 0) put('s', error, t->second, "");
  else put_there(kind, error, t->path, t->second);
  t->call = NULL;
}

static void leave(pid_t tid, const struct user_regs_struct *regs) {
  struct thread *t = thread_of(tid);
  if (t->call == NULL || t->call->kind == 'x') return;
  long result = (long)regs->rax;
  int error = result < 0 ? (int)-result : 0;
  char kind = t->call->kind;
  /* Another thread gave the program another current folder, or another one the number of the open one: which of them the call saw nobody knows. A file that was opened says it itself. */
  for (int second = 0; second < 2; second++) {
    struct folder *from = &t->from[second];
    if (!from->known || (kind == 'O' && error == 0)) continue;
    const uint64_t args[6] = {regs->rdi, regs->rsi, regs->rdx, regs->r10, regs->r8, regs->r9};
    struct folder now = folder_of(tid, second ? t->call->dir2 : t->call->dir, args);
    if (now.device != from->device || now.number != from->number) put('v', 0, t->path[0] == 0 ? "?" : t->path, "start");
    from->known = 0;
  }
  if (t->elsewhere) {
    leave_there(tid, t, regs, error);
    return;
  }
  if (strchr("Osif", kind) != NULL) resolve(t->path, t->second);
  if (t->call->number == SYS_fstatfs && asks_only_the_kind(tid)) kind = 's';
  if (kind == 'O') {
    if (error != 0) kind = 'r';
    else {
      char real[PATH_MAX];
      link_target(real, sizeof real, "/proc/%d/fd/%d", tid, (int)result);
      kind = kind_of(t->flags);
      char name[64];
      snprintf(name, sizeof name, "/proc/%d/fd/%ld", tid, result);
      if (foreign("self", name)) {
        /* Opened through the `/proc` of a process behind other mounts: the link names a path there. */
        lost(tid, t->path);
        real[0] = 0;
      }
      if (real[0] == '/') snprintf(t->second, sizeof t->second, "%s", strcmp(real, t->path) == 0 ? "" : real);
    }
  }
  /* A call that names nothing changes the view all the same. */
  if (kind == 'v' && t->path[0] == 0) snprintf(t->path, sizeof t->path, "/");
  put(kind, error, t->path, t->second);
  t->call = NULL;
}

/* Reads /proc/<pid>/<name>, at most `size` - 1 bytes. */
static ssize_t read_proc(pid_t pid, const char *name, char *text, size_t size) {
  char path[64];
  snprintf(path, sizeof path, "/proc/%d/%s", pid, name);
  int fd = open(path, O_RDONLY | O_CLOEXEC);
  ssize_t length = fd < 0 ? -1 : read(fd, text, size - 1);
  if (fd >= 0) close(fd);
  text[length < 0 ? 0 : length] = 0;
  return length;
}

static long now_ms(void) {
  struct timespec t;
  clock_gettime(CLOCK_BOOTTIME, &t);
  return t.tv_sec * 1000 + t.tv_nsec / 1000000;
}

/* ---- calls whose answer one look tells before they are made (T-P6-855) ---- */

/* An absolute path with nothing in it that only the kernel can read: no `.`, no `..`, no empty part. */
static int is_plain(const char *path) {
  if (path[0] != '/' || path[1] == 0) return 0;
  for (const char *at = path; *at != 0; at++) {
    if (*at != '/') continue;
    const char *part = at + 1;
    size_t length = strcspn(part, "/");
    if (length == 0 || (length == 1 && part[0] == '.') || (length == 2 && part[0] == '.' && part[1] == '.')) return 0;
  }
  return 1;
}

/* How a call that has begun goes on. It knows nothing of how the program is stopped. */
enum answer {
  UNSURE, /* Its result has to be seen: a second stop. */
  SURE,   /* It finds the file that is at `t->path`, where no link is on the way: that is its record. */
  NAMELESS, /* It asks about an open file and names none: it has no record. */
};

/*
 * Only a look at something, or an open to read, of a program that sees what this process sees. What is not there, a link, a file that may not be read, and every call
 * that makes, writes, lists or removes something is unsure. So is an open that can wait for another program, of a pipe or a terminal, and one whose path begins at an open folder:
 * another thread can change that folder, or its number, by calls that do not stop here, and only the open file says then where it is. Another look from such a folder, or from the current
 * one, is sure only in a program with one thread; in the others `leave` sees whether the folder is still the same. One that was changed and changed back in one call is not seen.
 *
 * Between this look and the call the path can change. No program of the run does that: one that takes something away or puts something in place waits until every
 * call with a sure answer that it can make wrong is over (`let_them_finish`), and until it is done itself no answer is sure (`changing`). A new name is no change of an old one: what was not there is unsure.
 * A program that is not of the run can, and is not held: then the record names the path, and not what was there for that moment. That is no worse than two stops, because such a move
 * leaves its time on what was moved, a file or a folder, and the run has no key (`changedDuring` in test-record.mjs); but for a folder that was moved away and back and then got a new name in it.
 * Another thread can also write another path into the text of the call after this look. Then the list has the first path alone; no program is known here that does that.
 * A call can also fail for want of memory or of a free number. That it found the file is then one input more, and none less.
 */
static enum answer answer_of(const struct thread *t, const uint64_t *args) {
  const struct call *call = t->call;
  if (call == NULL || t->elsewhere || views || changing > 0) return UNSURE;
  int opens = 0, mode = F_OK;
  uint64_t flags = 0;
  switch (call->number) {
    case SYS_stat: case SYS_lstat: case SYS_newfstatat: case SYS_statx: break;
    case SYS_access: mode = (int)args[1]; break;
    case SYS_faccessat: mode = (int)args[2]; break;
    case SYS_open: opens = 1, flags = args[1]; break;
    case SYS_openat: opens = 1, flags = args[2]; break;
    default: return UNSURE;
  }
  if (t->path[0] == 0) return opens ? UNSURE : NAMELESS;
  /* O_LARGEFILE is 0 in the headers of a system of 64 bits, and a static program can give it. */
  if (flags & ~(uint64_t)(O_CLOEXEC | O_NONBLOCK | O_DIRECTORY | O_NOCTTY | O_NOFOLLOW | O_PATH | 0100000)) return UNSURE;
  if (!t->whole && (opens || !t->alone)) return UNSURE;
  if (opens) mode = flags & O_PATH ? F_OK : R_OK;
  if (!is_plain(t->path) || strncmp(t->path, "/proc/", 6) == 0 || strncmp(t->path, "/dev/", 5) == 0 || strncmp(t->path, "/sys/", 5) == 0) return UNSURE;
  struct open_how how = {.flags = O_PATH | O_CLOEXEC | O_NOFOLLOW, .resolve = RESOLVE_NO_SYMLINKS};
  int file = (int)syscall(SYS_openat2, AT_FDCWD, t->path, &how, sizeof how);
  if (file < 0) return UNSURE;
  struct stat found;
  int sure = fstat(file, &found) == 0 && !S_ISLNK(found.st_mode);
  if (sure && opens) sure = S_ISDIR(found.st_mode) || (S_ISREG(found.st_mode) && !(flags & O_DIRECTORY));
  if (sure && mode != F_OK) sure = syscall(SYS_faccessat2, file, "", mode, AT_EMPTY_PATH) == 0;
  close(file);
  return sure ? SURE : UNSURE;
}

/* Writes down a call with a sure answer, as `leave` would after it. */
static void answer(struct thread *t) {
  put(t->call->kind == 'O' ? kind_of(0) : 's', 0, t->path, "");
}

/*
 * Can the call make a sure answer of another one wrong: remove, move, exchange or cover what is at a path, put a link there, or give a program another root? After the first one
 * that changes a view no answer is sure any more.
 */
static int takes_away(const struct thread *t) { return t->call != NULL && strchr("muv", t->call->kind) != NULL; }

/* ---- the way a program is stopped: ptrace ---- */

/*
 * The threads that run on after a sure answer and have not stopped since, so that the call may still be under way. Its path is the `path` of the thread until then. `names`
 * has a bit for each part of it, so that most threads need no look at the path itself.
 */
struct under_way {
  pid_t tid;
  uint64_t names;
};
static struct under_way *under_way;
static size_t many_under_way, room_under_way;

/*
 * Some folders take two names for one: that differ in capital letters alone, or in how a letter with an accent is written; on a disk of Windows also a short name such as `PROGRA~1`,
 * and one with a dot or a space more at its end. So capitals make no other name here, and a name of the other kinds is any name.
 */
static int is_any(const char *name, size_t length) {
  for (size_t i = 0; i < length; i++)
    if (name[i] & 0x80 || name[i] == '~') return 1;
  return length == 0 || name[length - 1] == '.' || name[length - 1] == ' ';
}
static uint64_t bit_of(const char *name, size_t length) {
  uint32_t hash = 2166136261u;
  for (size_t i = 0; i < length; i++) hash = (hash ^ (unsigned char)(name[i] >= 'A' && name[i] <= 'Z' ? name[i] + 32 : name[i])) * 16777619u;
  return (uint64_t)1 << (hash >> 26);
}
static uint64_t names_in(const char *path) {
  uint64_t names = 0;
  while (*(path += strspn(path, "/")) != 0) {
    size_t length = strcspn(path, "/");
    names |= is_any(path, length) ? ~(uint64_t)0 : bit_of(path, length);
    path += length;
  }
  return names;
}
static int has_part(const char *path, const char *name, size_t length) {
  while (*(path += strspn(path, "/")) != 0) {
    size_t part = strcspn(path, "/");
    if (is_any(path, part) || (part == length && strncasecmp(path, name, length) == 0)) return 1;
    path += part;
  }
  return 0;
}

static void runs_on(pid_t tid) {
  if (many_under_way == room_under_way) {
    room_under_way = room_under_way * 2 + 64;
    under_way = realloc(under_way, room_under_way * sizeof *under_way);
    if (under_way == NULL) die("realloc");
  }
  under_way[many_under_way++] = (struct under_way){tid, names_in(thread_of(tid)->path)};
}
static void has_stopped(pid_t tid) {
  for (size_t i = 0; i < many_under_way; i++)
    if (under_way[i].tid == tid) {
      under_way[i] = under_way[--many_under_way];
      return;
    }
}

/* What `waitpid` said of threads that `let_them_finish` waited for, for the loop of `main`. */
struct stop {
  pid_t tid;
  int status;
};
static struct stop *stops;
static size_t first_stop, many_stops, room_stops;

/* Is the thread seen to be past its call: dead, or asleep in another one? One that runs can be anywhere. */
static int is_past(pid_t tid) {
  char text[512];
  if (read_proc(tid, "stat", text, sizeof text) <= 0) return 1;
  const char *name_end = strrchr(text, ')');
  if (name_end != NULL && (name_end[2] == 'Z' || name_end[2] == 'X')) return 1;
  if (read_proc(tid, "syscall", text, sizeof text) <= 0 || text[0] < '0' || text[0] > '9') return 0;
  long number = strtol(text, NULL, 10);
  return number != SYS_stat && number != SYS_lstat && number != SYS_newfstatat && number != SYS_statx && number != SYS_access && number != SYS_faccessat && number != SYS_open && number != SYS_openat;
}

/* The names that a call takes away, moves or covers. */
struct taken {
  int many; /* -1: nobody knows them */
  size_t length[2];
  char name[2][PATH_MAX];
};
/*
 * The last name of each path that the call gives, as the program wrote it. Only a `rename` takes its second path away too; a link leaves that as it is. A call that changes the view
 * can take away anything, and so can a path that ends with no name, in `.` or in `..`.
 */
static void names_taken(pid_t tid, const struct call *call, const uint64_t *args, struct taken *taken) {
  int renames = call->number == SYS_rename || call->number == SYS_renameat || call->number == SYS_renameat2;
  taken->many = -1;
  if (call->kind == 'v') return;
  for (int i = 0; i <= renames; i++) {
    static char text[PATH_MAX + 1];
    ssize_t got = copy(tid, args[i ? call->path2 : call->path], text, PATH_MAX);
    if (got <= 0 || memchr(text, 0, (size_t)got) == NULL) return;
    size_t end = strlen(text), start;
    while (end > 0 && text[end - 1] == '/') end--;
    for (start = end; start > 0 && text[start - 1] != '/';) start--;
    if (is_any(text + start, end - start)) return;
    taken->length[i] = end - start;
    memcpy(taken->name[i], text + start, end - start);
  }
  taken->many = renames + 1;
}
static int can_go_wrong(const struct under_way *one, const struct taken *taken) {
  if (taken->many < 0) return 1;
  const char *path = thread_of(one->tid)->path;
  for (int i = 0; i < taken->many; i++)
    if (path[0] == 0 || ((one->names & bit_of(taken->name[i], taken->length[i])) != 0 && has_part(path, taken->name[i], taken->length[i]))) return 1;
  return 0;
}

/*
 * Waits until no call is under way whose sure answer the call of `taken` can make wrong, so that it may change what is at their paths. Those are the calls with one of its names in their
 * path: who removes or moves `<folder>/<name>` changes what is at paths that go through this name, and at no other. That is so by whatever way the folder is reached, by a link, an open folder
 * or another mount, so nobody has to find it here. A look by another name of the same file, a hard link, stays right. The others need no wait, and that matters: a thread that computes
 * stops when it gets a processor, and on a busy machine that takes long.
 *
 * An interrupted thread stops when it comes back from the kernel, so after its call; one that has stopped by itself says that first. It stays stopped until the loop of `main` comes to it.
 * One that sleeps in another call is left alone: an interrupt can end that call. A call that waits and can be interrupted is made again by the kernel, and stops here again as a new one.
 *
 * So only a call that hangs in the kernel can hold this up, as on a disk that does not answer. After FINISH_MS the run goes on, and has no key.
 */
#define FINISH_MS 10000
/* How often a call was held for that, and how long in all and at most, in microseconds: for the record. */
static long waited, waited_us, waited_longest_us;
static long now_us(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return t.tv_sec * 1000000 + t.tv_nsec / 1000;
}
static void let_them_finish(const struct taken *taken) {
  long begin = 0;
  for (size_t i = many_under_way; i-- > 0;) {
    if (!can_go_wrong(&under_way[i], taken)) continue;
    if (begin == 0) begin = now_us();
    pid_t tid = under_way[i].tid, got;
    under_way[i] = under_way[--many_under_way];
    int status, asked = 0;
    long since = now_ms();
    while ((got = waitpid(tid, &status, __WALL | WNOHANG)) == 0 && !is_past(tid)) {
      if (!asked && ptrace(PTRACE_INTERRUPT, tid, 0, 0) == 0) {
        thread_of(tid)->interrupted = 1;
#ifdef SAY_INTERRUPTS
        fputs("interrupted\n", stderr); /* for the row of the tests that counts them */
#endif
      }
      if (asked++) usleep(20);
      if (asked % 1000 == 0 && now_ms() - since > FINISH_MS) {
        put('v', 0, "/", "late");
        break;
      }
    }
    if (got <= 0) continue;
    if (many_stops == room_stops) {
      room_stops = room_stops * 2 + 64;
      stops = realloc(stops, room_stops * sizeof *stops);
      if (stops == NULL) die("realloc");
    }
    stops[many_stops++] = (struct stop){got, status};
  }
  if (begin == 0) return;
  long took = now_us() - begin;
  waited++;
  waited_us += took;
  if (took > waited_longest_us) waited_longest_us = took;
}

/*
 * A call that only the interrupt above has ended is made again: the kernel does that itself for most calls, and not for `epoll_wait`. This asks the kernel to, by the answer that it
 * knows from itself: it makes the call again when no handler of a signal runs, and says EINTR when one does. A signal can come while the thread stands here, and who waits for it
 * with `epoll_pwait` would wait for ever were the call made again after it.
 */
static void make_again(pid_t tid) {
  struct thread *t = thread_of(tid);
  struct user_regs_struct regs;
  if (!t->interrupted) return;
  t->interrupted = 0;
  if (ptrace(PTRACE_GETREGS, tid, 0, &regs) != 0 || (long)regs.orig_rax < 0 || (long)regs.rax != -EINTR) return;
#ifdef HOLD_US
  usleep(HOLD_US); /* for the row of the tests in which the signal comes now */
#endif
  regs.rax = (unsigned long)-514; /* ERESTARTNOHAND */
  ptrace(PTRACE_SETREGS, tid, 0, &regs);
}

/* The next stop or end of a thread, as `waitpid(-1)`: first those that were waited for. */
static pid_t next_stop(int *status) {
  if (first_stop < many_stops) {
    struct stop next = stops[first_stop++];
    if (first_stop == many_stops) first_stop = many_stops = 0;
    *status = next.status;
    return next.tid;
  }
  pid_t tid = waitpid(-1, status, __WALL);
  if (tid > 0 && many_under_way > 0) has_stopped(tid);
  return tid;
}

static long field_of(const char *status, const char *name) {
  const char *at = strstr(status, name);
  return at == NULL ? -1 : strtol(at + strlen(name), NULL, 10);
}

/* Ends every process that is still traced, and writes each to `left` the first time. How many there were. */
static int end_all(FILE *left) {
  static pid_t seen[4096];
  static size_t many = 0;
  int found = 0;
  DIR *proc = opendir("/proc");
  if (proc == NULL) return 0;
  for (struct dirent *entry; (entry = readdir(proc)) != NULL;) {
    pid_t pid = (pid_t)strtol(entry->d_name, NULL, 10);
    static char text[8192];
    if (pid <= 0 || read_proc(pid, "status", text, sizeof text) <= 0 || field_of(text, "TracerPid:") != getpid() || (strstr(text, "State:\tZ") != NULL && field_of(text, "Threads:") <= 1)) continue; /* a dead one; with threads left only its first thread is */
    found++;
    size_t at = 0;
    while (at < many && seen[at] != pid) at++;
    if (at == many && many < sizeof seen / sizeof *seen) {
      seen[many++] = pid;
      long long started = 0;
      if (read_proc(pid, "stat", text, sizeof text) > 0 && strrchr(text, ')') != NULL) sscanf(strrchr(text, ')') + 2, "%*c %*d %*d %*d %*d %*d %*u %*u %*u %*u %*u %*u %*u %*d %*d %*d %*d %*d %*d %lld", &started);
      long age = now_ms() / 1000 - (long)(started / sysconf(_SC_CLK_TCK));
      ssize_t length = read_proc(pid, "cmdline", text, sizeof text);
      for (ssize_t i = 0; i < length - 1; i++)
        if (text[i] == 0 || text[i] == '\n') text[i] = ' ';
      fprintf(left, "%d %ld %s\n", pid, age, text);
    }
    kill(pid, SIGKILL);
  }
  closedir(proc);
  return found;
}

static void tick(int signal_number) { (void)signal_number; }

int main(int argc, char **argv) {
  long grace = -1;
  while (argc > 2 && (strcmp(argv[1], "-g") == 0 || strcmp(argv[1], "-o") == 0)) {
    if (argv[1][1] == 'g') grace = strtol(argv[2], NULL, 10);
    else own = argv[2];
    argv[2] = argv[0];
    argv += 2;
    argc -= 2;
  }
  if (argc < 3) {
    fprintf(stderr, "usage: %s [-g <ms>] [-o <folder>] <log> <command> [argument...]\n", argv[0]);
    return 125;
  }
  out = fopen(argv[1], "we");
  if (out == NULL) die(argv[1]);
  setvbuf(out, NULL, _IOFBF, 1 << 20);
  FILE *left = NULL;
  if (grace >= 0) {
    char name[PATH_MAX];
    snprintf(name, sizeof name, "%s.left", argv[1]);
    left = fopen(name, "we");
    if (left == NULL) die(name);
  }
  int ready[2];
  if (pipe2(ready, O_CLOEXEC) != 0) die("pipe");
  pid_t child = fork();
  if (child < 0) die("fork");
  if (child == 0) {
    char go;
    close(ready[1]);
    if (read(ready[0], &go, 1) != 1) _exit(125);
    install_filter();
    execvp(argv[2], argv + 2);
    die(argv[2]);
  }
  long options = PTRACE_O_TRACESECCOMP | PTRACE_O_TRACECLONE | PTRACE_O_TRACEFORK | PTRACE_O_TRACEVFORK | PTRACE_O_TRACEEXEC | PTRACE_O_TRACESYSGOOD | PTRACE_O_EXITKILL;
  if (ptrace(PTRACE_SEIZE, child, 0, options) != 0) {
    kill(child, SIGKILL);
    die("ptrace");
  }
  if (write(ready[1], "g", 1) != 1) die("pipe");
  /* The signals that end a run go to the command; this process stays to the end of its log. */
  signal(SIGINT, SIG_IGN);
  int code = 125, over = 0;
  long ended = 0;
  for (;;) {
    int status;
    pid_t tid = next_stop(&status);
    int why = errno; /* of waitpid: `end_all` changes it */
    /* Also while the others keep this loop busy: one that computes and starts processes is no reason to wait. */
    if (grace >= 0 && ended != 0 && now_ms() - ended >= grace) over += end_all(left);
    if (tid < 0) {
      if (why == EINTR) continue;
      break;
    }
    if (WIFEXITED(status) || WIFSIGNALED(status)) {
      forget(tid);
      if (tid == child) {
        code = WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
        ended = now_ms();
        if (grace >= 0) {
          struct sigaction wake = {.sa_handler = tick}; /* waitpid comes back with EINTR */
          struct itimerval every = {{0, 100000}, {0, 100000}};
          sigaction(SIGALRM, &wake, NULL);
          setitimer(ITIMER_REAL, &every, NULL);
        }
      }
      continue;
    }
    int signal_number = WSTOPSIG(status), event = status >> 16;
    struct user_regs_struct regs;
    if (event == PTRACE_EVENT_SECCOMP) {
      enum answer known = UNSURE;
      if (ptrace(PTRACE_GETREGS, tid, 0, &regs) == 0) {
        enter(tid, &regs);
        struct thread *t = thread_of(tid);
        known = answer_of(t, (const uint64_t[6]){regs.rdi, regs.rsi, regs.rdx, regs.r10, regs.r8, regs.r9});
        if (known == SURE) answer(t);
        if (known != UNSURE) t->call = NULL;
        if (takes_away(t)) {
          static struct taken taken;
          names_taken(tid, t->call, (const uint64_t[6]){regs.rdi, regs.rsi, regs.rdx, regs.r10, regs.r8, regs.r9}, &taken);
          let_them_finish(&taken);
          set_changes(t, 1);
        }
      }
      if (known == SURE) runs_on(tid);
      /* To the exit of this call, where its result is known. */
      ptrace(known == UNSURE ? PTRACE_SYSCALL : PTRACE_CONT, tid, 0, 0);
    } else if (signal_number == (SIGTRAP | 0x80)) {
      if (ptrace(PTRACE_GETREGS, tid, 0, &regs) == 0) leave(tid, &regs);
      set_changes(thread_of(tid), 0);
      ptrace(PTRACE_CONT, tid, 0, 0);
    } else if (event == PTRACE_EVENT_STOP) {
      int stopped = signal_number == SIGSTOP || signal_number == SIGTSTP || signal_number == SIGTTIN || signal_number == SIGTTOU;
      if (!stopped) make_again(tid);
      ptrace(stopped ? PTRACE_LISTEN : PTRACE_CONT, tid, 0, 0);
    } else if (event != 0) {
      unsigned long before = 0;
      if (event == PTRACE_EVENT_EXEC && ptrace(PTRACE_GETEVENTMSG, tid, 0, &before) == 0) {
        struct thread *t = thread_of((pid_t)before);
        if (t->format) put('v', 0, t->path[0] == 0 ? "?" : t->path, "format");
        t->format = 0;
      }
      ptrace(PTRACE_CONT, tid, 0, 0);
    } else {
      /* A signal can stop a thread between the entry and the exit of a call: the exit is still wanted. */
      ptrace(thread_of(tid)->call != NULL ? PTRACE_SYSCALL : PTRACE_CONT, tid, 0, signal_number);
    }
  }
  if (ferror(out) || fclose(out) != 0) die(argv[1]);
  if (left != NULL) {
    fprintf(left, "waited %ld %ld %ld\n", waited, waited_us, waited_longest_us);
    fprintf(left, "settled %ld\n", ended == 0 ? 0 : now_ms() - ended);
    if (ferror(left) || fclose(left) != 0) die("the list of what was left");
  }
  return over > 0 ? 124 : code;
}
