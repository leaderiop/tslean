/*
 * The files a command and every process it starts look at (T-P6-374). `trace <log> <command> [argument…]` runs the
 * command and writes one record per look to <log>, each field ended by a NUL byte:
 *
 *   operation, result (0 or the error number), path[, second path]
 *
 *   r  opened, content kept          w  opened and emptied, or created by this open
 *   s  asked about (stat, access, readlink, extended attributes, chdir), or its rights, owner, times or length changed in place
 *   l  listed (a directory)          i  watched              f  asked how full its file system is
 *   v  the view of the file system changed (mount, chroot): paths no longer mean what they meant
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
 * Each record is written once, at its first time. A second one says nothing new: what was read stays read, and what the
 * command wrote itself stays its own.
 *
 * io_uring is refused (ENOSYS), as many kernels do, because its opens are not system calls, and so is every call newer than
 * those this file knows. A program of another architecture is killed: its calls have other numbers. In all these cases
 * nothing is missed in silence.
 *
 * Linux on x86-64 only. Elsewhere this file does not compile, nothing is measured, and every test file runs.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/openat2.h>
#include <linux/seccomp.h>
#include <signal.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/ipc.h>
#include <sys/ptrace.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/uio.h>
#include <sys/un.h>
#include <sys/user.h>
#include <sys/wait.h>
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
    {SYS_mq_open, 'n', -1, 0, -1, -1},
};
#define COUNT ((int)(sizeof CALLS / sizeof *CALLS))

static void install_filter(void) {
  struct sock_filter code[2 * COUNT + 18];
  int n = 0;
  code[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch));
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AUDIT_ARCH_X86_64, 1, 0);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS);
  code[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr));
  /* The x32 calls of the same architecture: other numbers for the same work. */
  code[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, 0x40000000, 0, 1);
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

/* What a stopped thread is in the middle of. */
struct thread {
  pid_t tid;
  const struct call *call;
  uint64_t flags;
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

static void forget(pid_t tid) {
  for (struct thread **slot = &threads[tid % 4096]; *slot != NULL; slot = &(*slot)->next)
    if ((*slot)->tid == tid) {
      struct thread *gone = *slot;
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
 * same place. The part that does not exist stays as it is written.
 */
static void find(const char *path, char *to, size_t size, char *end) {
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
    return;
  }
  for (;;) {
    cut = strrchr(folder, '/');
    if (cut == NULL) break;
    char rest[PATH_MAX];
    snprintf(rest, sizeof rest, "/%.*s%.*s", PATH_MAX / 2, cut + 1, PATH_MAX / 2 - 2, name);
    snprintf(name, sizeof name, "%s", rest);
    cut[cut == folder ? 1 : 0] = 0;
    if (realpath(folder, real) != NULL) {
      snprintf(to, size, "%s%s", strcmp(real, "/") == 0 ? "" : real, name);
      if (realpath(to, real) != NULL && strcmp(real, to) != 0) snprintf(end, PATH_MAX, "%s", real);
      return;
    }
    if (folder[1] == 0) break;
  }
  snprintf(to, size, "%s", path);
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

static void put(char operation, int error, const char *path, const char *second) {
  static char record[2 * PATH_MAX + 256];
  if (path[0] == 0) return;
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

/* The links in the folders of a path are asked about too, each at its own place: turned elsewhere, the same path is another file. */
static void folder_links(const char *path, int depth) {
  char part[PATH_MAX + 64], place[PATH_MAX + 64], end[PATH_MAX];
  struct stat found;
  snprintf(part, sizeof part, "%s", path);
  for (char *cut = strchr(part + 1, '/'); cut != NULL; cut = strchr(cut + 1, '/')) {
    *cut = 0;
    if (lstat(part, &found) != 0) return;
    if (S_ISLNK(found.st_mode)) {
      find(part, place, sizeof place, end);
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

/* A path of the traced program, in place; `end` as in `find`. */
static void resolve(char *path, char *end) {
  char found[PATH_MAX + 64];
  /* `/proc/self` is another process here. */
  if (path[0] == 0 || strncmp(path, "/proc/", 6) == 0) return;
  find(path, found, sizeof found, end);
  if (strcmp(found, path) != 0) folder_links(path, 0);
  snprintf(path, PATH_MAX + 64, "%s", found);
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
  if (t->call->kind == 'n') {
    peer(tid, args, t->call->path, t->path, sizeof t->path);
    return;
  }
  absolute(tid, args, t->call->dir, t->call->path, t->path, sizeof t->path);
  /* These change what is at the path, so it is found before they run. */
  char end[PATH_MAX];
  if (strchr("dmux", t->call->kind) != NULL) resolve(t->path, end);
  if (t->call->path2 >= 0) {
    absolute(tid, args, t->call->dir2, t->call->path2, t->second, sizeof t->second);
    resolve(t->second, end);
  }
  if (t->call->number == SYS_open) t->flags = args[1];
  if (t->call->number == SYS_openat) t->flags = args[2];
  if (t->call->number == SYS_creat) t->flags = O_CREAT | O_WRONLY | O_TRUNC;
  if (t->call->number == SYS_openat2) {
    struct open_how how = {0};
    struct iovec local = {&how, sizeof how}, remote = {(void *)args[2], sizeof how};
    /* Unread, it is a read: the kind that counts most. */
    if (process_vm_readv(tid, &local, 1, &remote, 1, 0) < (ssize_t)sizeof how.flags) how.flags = O_RDONLY;
    t->flags = how.flags;
  }
  /* A program that starts replaces its thread: the exit of the call may be reported for another one. */
  if (t->call->kind == 'x') {
    /* A search along PATH tries places where nothing is. */
    struct stat there;
    put('x', lstat(t->path, &there) != 0 && errno == ENOENT ? ENOENT : 0, t->path, end);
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
  for (size_t i = 0; i < sizeof WALKERS / sizeof *WALKERS; i++)
    if (strcmp(program, WALKERS[i]) == 0) return 1;
  return 0;
}

static void leave(pid_t tid, const struct user_regs_struct *regs) {
  struct thread *t = thread_of(tid);
  if (t->call == NULL || t->call->kind == 'x') return;
  long result = (long)regs->rax;
  int error = result < 0 ? (int)-result : 0;
  char kind = t->call->kind;
  if (strchr("Osif", kind) != NULL) resolve(t->path, t->second);
  if (t->call->number == SYS_fstatfs && asks_only_the_kind(tid)) kind = 's';
  if (kind == 'O') {
    if (error != 0) kind = 'r';
    else {
      char real[PATH_MAX];
      link_target(real, sizeof real, "/proc/%d/fd/%d", tid, (int)result);
      if ((t->flags & O_CREAT && t->flags & O_EXCL) || t->flags & O_TRUNC || (t->flags & O_TMPFILE) == O_TMPFILE) kind = 'w';
      else kind = 'r';
      if (real[0] == '/') snprintf(t->second, sizeof t->second, "%s", strcmp(real, t->path) == 0 ? "" : real);
    }
  }
  put(kind, error, t->path, t->second);
  t->call = NULL;
}

int main(int argc, char **argv) {
  if (argc < 3) {
    fprintf(stderr, "usage: %s <log> <command> [argument...]\n", argv[0]);
    return 125;
  }
  out = fopen(argv[1], "we");
  if (out == NULL) die(argv[1]);
  setvbuf(out, NULL, _IOFBF, 1 << 20);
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
  int code = 125;
  for (;;) {
    int status;
    pid_t tid = waitpid(-1, &status, __WALL);
    if (tid < 0) {
      if (errno == EINTR) continue;
      break;
    }
    if (WIFEXITED(status) || WIFSIGNALED(status)) {
      forget(tid);
      if (tid == child) code = WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
      continue;
    }
    int signal_number = WSTOPSIG(status), event = status >> 16;
    struct user_regs_struct regs;
    if (event == PTRACE_EVENT_SECCOMP) {
      if (ptrace(PTRACE_GETREGS, tid, 0, &regs) == 0) enter(tid, &regs);
      /* To the exit of this call, where its result is known. */
      ptrace(PTRACE_SYSCALL, tid, 0, 0);
    } else if (signal_number == (SIGTRAP | 0x80)) {
      if (ptrace(PTRACE_GETREGS, tid, 0, &regs) == 0) leave(tid, &regs);
      ptrace(PTRACE_CONT, tid, 0, 0);
    } else if (event == PTRACE_EVENT_STOP) {
      int stopped = signal_number == SIGSTOP || signal_number == SIGTSTP || signal_number == SIGTTIN || signal_number == SIGTTOU;
      ptrace(stopped ? PTRACE_LISTEN : PTRACE_CONT, tid, 0, 0);
    } else if (event != 0) {
      ptrace(PTRACE_CONT, tid, 0, 0);
    } else {
      /* A signal can stop a thread between the entry and the exit of a call: the exit is still wanted. */
      ptrace(thread_of(tid)->call != NULL ? PTRACE_SYSCALL : PTRACE_CONT, tid, 0, signal_number);
    }
  }
  if (ferror(out) || fclose(out) != 0) die(argv[1]);
  return code;
}
