#!/usr/bin/env bash
# Provision an Ubuntu 24.04 ARM64 or AMD64 execution VM.
set -euo pipefail
cd -- "$(dirname -- "$0")"
if [[ $(uname -s) != Linux || $EUID != 0 ]]; then
  echo 'Run as root inside the Ubuntu 24.04 execution VM.' >&2
  exit 1
fi

case $(uname -m) in
  aarch64|x86_64) ;;
  *)
    echo 'The execution VM must use ARM64 or AMD64.' >&2
    exit 1
    ;;
esac

. /etc/os-release
# Fail before installing packages if this is the wrong guest or lacks cgroup v2.
[[ $ID == ubuntu && $VERSION_ID == 24.04 ]]
test -f /sys/fs/cgroup/cgroup.controllers

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
# Pin the compiler used in measurements; upstream changes require re-verification.
apt-get install -y --no-install-recommends \
  g++-14=14.2.0-4ubuntu2~24.04.1 git make pkg-config \
  libprotobuf-dev protobuf-compiler libnl-route-3-dev flex bison golang-go
test "$(g++-14 -dumpfullversion)" = 14.2.0
bash ./provision-python.sh
bash ./provision-node.sh
build=$(mktemp -d)
# Building nsjail needs temporary sources, not a permanent checkout in the worker.
trap 'rm -rf -- "$build"' EXIT
git clone --quiet https://github.com/google/nsjail.git "$build/nsjail"
git -C "$build/nsjail" checkout --quiet d1d9af34c61daf834b843d58100a108c7cc2c574
# kafel supplies the seccomp policy compiler and must match the nsjail revision.
git -C "$build/nsjail" submodule update --init --recursive --quiet
make -C "$build/nsjail" -j2 CC=gcc-14 CXX=g++-14
install -m755 "$build/nsjail/nsjail" /usr/local/bin/nsjail
install -d -m755 /etc/devplaygrounds
# Keep sandbox policy outside per-run input; submitted source cannot alter it.
install -m644 compile.cfg /etc/devplaygrounds/compile.cfg
install -m644 run.cfg /etc/devplaygrounds/run.cfg
install -d -m755 /usr/local/libexec
gcc-14 -O2 -Wall -Wextra -Werror support/terminal.c -o /usr/local/libexec/playground-terminal
go build -o /usr/local/bin/playground-compile .
CC=gcc-14 SANDBOX_INTEGRATION=1 go test -count=1 -v ./...
