#!/usr/bin/env bash
# Install only the pinned Node.js runtime, separately from system tools.
set -euo pipefail
[[ $(uname -s) == Linux && $EUID == 0 ]]
. /etc/os-release
[[ $ID == ubuntu && $VERSION_ID == 24.04 ]]

unset NODE_OPTIONS NODE_PATH

version=26.14.0
case $(uname -m) in
  aarch64)
    architecture=arm64
    checksum=99064162db575e6a4cf77a6c34ea278b41d535808078766ec6ebd833915e872b
    ;;
  x86_64)
    architecture=x64
    checksum=9d71dc178e15eb59247e7acfc863b1ad501d0c8feffbec81ff775d43cfb0e8f1
    ;;
  *) exit 1 ;;
esac

prefix=/opt/devplaygrounds/node/$version
if [[ -x $prefix/bin/node && -r $prefix/LICENSE ]] && [[ $($prefix/bin/node --version) == "v$version" ]] && \
  "$prefix/bin/node" --no-global-search-paths --input-type=module -e "await import('node:crypto'); await import('node:readline/promises');"; then
  exit 0
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends ca-certificates curl xz-utils libstdc++6 libatomic1
build=$(mktemp -d)
trap 'rm -rf -- "$build"' EXIT
archive=node-v$version-linux-$architecture
curl --fail --location --proto '=https' --tlsv1.2 "https://nodejs.org/dist/v$version/$archive.tar.xz" -o "$build/node.tar.xz"
printf '%s  %s\n' "$checksum" "$build/node.tar.xz" | sha256sum --check --status
tar -xJf "$build/node.tar.xz" -C "$build" "$archive/bin/node" "$archive/LICENSE"
install -d -m755 "$prefix/bin"
install -m755 "$build/$archive/bin/node" "$prefix/bin/node"
install -m644 "$build/$archive/LICENSE" "$prefix/LICENSE"
[[ $($prefix/bin/node --version) == "v$version" ]]
"$prefix/bin/node" --no-global-search-paths --input-type=module -e "await import('node:crypto'); await import('node:readline/promises');"
