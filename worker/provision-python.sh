#!/usr/bin/env bash
# Install the pinned interpreter separately from Ubuntu's system Python.
set -euo pipefail
[[ $(uname -s) == Linux && $EUID == 0 ]]
. /etc/os-release
[[ $ID == ubuntu && $VERSION_ID == 24.04 ]]
case $(uname -m) in aarch64|x86_64) ;; *) exit 1 ;; esac
version=3.14.10
checksum=de414a57119abef52784d8993e341d53aed635fc2b05c2607d9f98a2c5b72032
prefix=/opt/devplaygrounds/python/$version
if [[ -x $prefix/bin/python3.14 ]] && [[ $($prefix/bin/python3.14 -I -S --version) == "Python $version" ]] && \
  "$prefix/bin/python3.14" -I -S -c 'import ssl, sqlite3, bz2, lzma, ctypes, decimal, hashlib'; then
  exit 0
fi
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends ca-certificates curl xz-utils make gcc-14 \
  libssl-dev zlib1g-dev libbz2-dev libreadline-dev libsqlite3-dev libffi-dev liblzma-dev libgdbm-dev libncurses-dev uuid-dev
build=$(mktemp -d)
trap 'rm -rf -- "$build"' EXIT
curl --fail --location --proto '=https' --tlsv1.2 "https://www.python.org/ftp/python/$version/Python-$version.tar.xz" -o "$build/python.tar.xz"
printf '%s  %s\n' "$checksum" "$build/python.tar.xz" | sha256sum --check --status
tar -xJf "$build/python.tar.xz" -C "$build"
cd "$build/Python-$version"
CC=gcc-14 ./configure --prefix="$prefix" --with-ensurepip=no --disable-test-modules
make -j2
make altinstall
[[ $($prefix/bin/python3.14 -I -S --version) == "Python $version" ]]
"$prefix/bin/python3.14" -I -S -c 'import ssl, sqlite3, bz2, lzma, ctypes, decimal, hashlib'
