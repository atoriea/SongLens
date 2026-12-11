#include <errno.h>
#include <removefile.h>
#include <spawn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/event.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

extern char **environ;

static int wait_for_exit(pid_t pid) {
  int fd = kqueue();
  if (fd < 0) return 0;
  struct kevent event;
  EV_SET(&event, pid, EVFILT_PROC, EV_ADD | EV_ONESHOT, NOTE_EXIT, 0, NULL);
  int result = kevent(fd, &event, 1, NULL, 0, NULL);
  if (result < 0 && errno == ESRCH) result = 1;
  else if (result == 0) result = kevent(fd, NULL, 0, &event, 1, &(struct timespec){60, 0});
  close(fd);
  return result == 1;
}

static int open_application(char *target) {
  pid_t pid;
  int status;
  char *arguments[] = {"/usr/bin/open", "-n", target, NULL};
  if (posix_spawn(&pid, arguments[0], NULL, NULL, arguments, environ) != 0) return 0;
  return waitpid(pid, &status, 0) == pid && WIFEXITED(status) && WEXITSTATUS(status) == 0;
}

int main(int argc, char **argv) {
  if (argc != 7) return 1;
  pid_t pid = (pid_t)strtol(argv[1], NULL, 10);
  char *target = argv[2], *next = argv[3], *stage = argv[4], *result = argv[5];
  int restart = strcmp(argv[6], "1") == 0;
  const char *base = strrchr(stage, '/'), *target_base = strrchr(target, '/');
  size_t stage_length = strlen(stage);
  if (pid <= 0 || !base || !target_base || base - stage != target_base - target
      || strncmp(stage, target, (size_t)(base - stage)) != 0
      || strncmp(base + 1, ".songlens-update-", 17) != 0
      || strncmp(next, stage, stage_length) != 0
      || strcmp(next + stage_length, "/extract/SongLens.app") != 0) return 1;

  int exited = wait_for_exit(pid);
  int swapped = exited && renamex_np(next, target, RENAME_SWAP) == 0;
  if (swapped && (!restart || open_application(target))) {
    removefile(stage, NULL, REMOVEFILE_RECURSIVE);
    return 0;
  }

  FILE *report = fopen(result, "w");
  if (report) {
    fputs("failed", report);
    fclose(report);
  }
  if (!swapped || renamex_np(next, target, RENAME_SWAP) == 0) {
    removefile(stage, NULL, REMOVEFILE_RECURSIVE);
    if (restart && exited) open_application(target);
  }
  return 1;
}
