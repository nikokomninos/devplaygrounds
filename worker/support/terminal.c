/* Put the program, rather than nsjail's supervisor, in the terminal foreground. */
#include <signal.h>
#include <unistd.h>
#include <errno.h>
#include <sys/wait.h>

int main(int argc, char **argv) {
    (void)argc;
    int gate[2];

    if (pipe(gate)) return 125;

    signal(SIGTTOU, SIG_IGN);
    pid_t child = fork();

    if (child < 0) return 125;

    if (child == 0) {
        close(gate[1]);
        char ready;

        if (read(gate[0], &ready, 1) != 1) _exit(125);

        close(gate[0]);
        signal(SIGTTOU, SIG_DFL);
        argv[0] = "/session/program";
        execv(argv[0], argv);

        _exit(125);
    }

    /* PID 1 has special signal rules; the user program must be its child. */
    close(gate[0]);

    if (setpgid(child, child) || tcsetpgrp(0, child)) return 125;

    if (write(gate[1], "x", 1) != 1) return 125;

    close(gate[1]);

    int status;

    while (waitpid(child, &status, 0) < 0) {
        if (errno != EINTR) return 125;
    }

    return WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
}
