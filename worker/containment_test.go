package main_test

import (
	"bufio"
	"encoding/base64"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// Each scenario drives the real command and then checks independent cleanup.
func TestSessionContainment(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires provisioned Linux")
	}

	for _, tc := range []struct {
		name, source, input, want, outcome string
		rows                               uint16
	}{
		{"interrupt handler", `#include <cstdio>
#include <csignal>
#include <unistd.h>
void handler(int){write(1,"HANDLED\n",8);}
int main(){signal(SIGINT,handler); puts("READY"); fflush(stdout); char s[8]; fgets(s,8,stdin);}`, "\x03ok\n", "HANDLED", "SUCCESS", 0},
		{"terminal EOF", `#include <cstdio>
int main(){puts("READY"); fflush(stdout); char s[8]; if(!fgets(s,8,stdin)) puts("EOF");}`, "\x04", "EOF", "SUCCESS", 0},
		{"resize", `#include <cstdio>
#include <sys/ioctl.h>
#include <unistd.h>
int main(){puts("READY"); fflush(stdout); char s[8]; fgets(s,8,stdin); winsize w{}; ioctl(0,TIOCGWINSZ,&w); printf("ROWS=%d\n",w.ws_row);}`, "ok\n", "ROWS=40", "SUCCESS", 40},
		{"raw keystroke", `#include <cstdio>
#include <termios.h>
#include <unistd.h>
int main(){termios t{};tcgetattr(0,&t);cfmakeraw(&t);tcsetattr(0,TCSANOW,&t);write(1,"READY",5);char c;read(0,&c,1);write(1,&c,1);}`, "Z", "READYZ", "SUCCESS", 0},
		{"cpu loop", `#include <cstdio>
int main(){puts("READY");fflush(stdout);for(;;){}}`, "", "READY", "TIMEOUT", 0},
		{"closed terminal CPU loop", `#include <unistd.h>
int main(){close(0);close(1);close(2);for(;;){}}`, "", "", "TIMEOUT", 0},
		{"default interrupt", `#include <cstdio>
#include <unistd.h>
int main(){puts("READY");fflush(stdout);for(;;)pause();}`, "\x03", "READY", "RUNTIME_ERROR", 0},
		{"output flood", `#include <cstdio>
int main(){for(;;)puts("flood");}`, "", "flood", "OUTPUT_LIMIT", 0},
		{"blocked network", `#include <cstdio>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
int main(){int s=socket(AF_INET,SOCK_STREAM,0);sockaddr_in a{};a.sin_family=AF_INET;a.sin_port=htons(53);inet_pton(AF_INET,"1.1.1.1",&a.sin_addr);puts(connect(s,(sockaddr*)&a,sizeof(a))<0?"BLOCKED":"CONNECTED");}`, "", "BLOCKED", "SUCCESS", 0},
		{"process bound", `#include <cstdio>
#include <unistd.h>
int main(){int n=0;for(;n<100;n++){int p=fork();if(p<0)break;if(p==0){for(;;)pause();}}printf("%s\n",n<100?"BOUNDED":"ESCAPED");}`, "", "BOUNDED", "SUCCESS", 0},
		{"memory bound", `#include <cstdlib>
#include <cstring>
int main(){for(;;){void*p=malloc(1024*1024);if(!p)return 3;memset(p,42,1024*1024);}}`, "", "", "RESOURCE_LIMIT", 0},
		{"scratch bound", `#include <cstdio>
#include <fcntl.h>
#include <unistd.h>
#include <signal.h>
int main(){signal(SIGXFSZ,SIG_IGN);static char b[65536];long total=0;for(int i=0;i<8;i++){char p[64];snprintf(p,sizeof(p),"/work/file%d",i);int f=open(p,O_CREAT|O_WRONLY,0600);if(f<0)break;long n;while((n=write(f,b,sizeof(b)))>0)total+=n;close(f);}puts(total<=67108864?"BOUNDED":"ESCAPED");}`, "", "BOUNDED", "SUCCESS", 0},
		{"cursor bytes", `#include <cstdio>
int main(){printf("\033[2J\033[HREADY\n");}`, "", "\x1b[2J\x1b[HREADY", "SUCCESS", 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
			in, _ := cmd.StdinPipe()
			out, _ := cmd.StdoutPipe()
			cmd.Stderr = os.Stderr

			if err := cmd.Start(); err != nil {
				t.Fatal(err)
			}

			defer cmd.Process.Kill()
			encoder := json.NewEncoder(in)
			encoder.Encode(map[string]any{"source": tc.source})
			transcript := ""
			outcome := ""
			sent := false
			scanner := bufio.NewScanner(out)

			for scanner.Scan() {
				var event struct{ Type, Data, Outcome string }

				if err := json.Unmarshal(scanner.Bytes(), &event); err != nil {
					t.Fatal(err)
				}

				if event.Type == "output" || event.Type == "diagnostics" {
					data, _ := base64.StdEncoding.DecodeString(event.Data)
					transcript += string(data)
				}

				if !sent && strings.Contains(transcript, "READY") {
					sent = true

					if tc.rows > 0 {
						encoder.Encode(map[string]any{"type": "resize", "rows": tc.rows, "cols": 100})
					}

					encoder.Encode(map[string]any{"type": "input", "data": base64.StdEncoding.EncodeToString([]byte(tc.input))})
				}

				if event.Type == "result" {
					outcome = event.Outcome
				}
			}

			if err := cmd.Wait(); err != nil {
				t.Fatal(err)
			}

			if outcome != tc.outcome || !strings.Contains(transcript, tc.want) {
				t.Fatalf("outcome=%s output=%q", outcome, transcript)
			}

			if files, _ := filepath.Glob("/run/devplaygrounds/*"); len(files) != 0 {
				t.Fatalf("workspace leak: %v", files)
			}
		})
	}
}
