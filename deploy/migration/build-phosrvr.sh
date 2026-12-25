#!/usr/bin/env bash
# Manual release: build, verify and scan the four ARM64 images on this host, with
# the same steps as the build-and-push job in .github/workflows/deploy.yml.
# Running containers are never touched. Activate the result afterwards with
#   deploy-phosrvr.sh REVISION ACTOR local
set -euo pipefail
umask 077
revision=${1:?Git revision required}
[[ "$revision" =~ ^[a-f0-9]{40}$ ]]
test "$(uname -m)" = aarch64
# Heavy builds on this shared host take turns.
if [ "${NIGHTLY_BUILD_LOCKED:-}" != 1 ]; then
  exec sudo -n flock -n -E 75 /run/lock/nightly-phosrvr-build.lock \
    sudo -n -u "$(id -un)" -H env NIGHTLY_BUILD_LOCKED=1 bash "$0" "$@"
fi
candidate="/opt/battleship/incoming/$revision"
source="/opt/battleship/build/$revision"
builder=battleship-migration
test -f "$candidate/source.tar.gz"
test "$(df --output=avail -k /var/lib/docker | tail -1)" -gt 12582912
rm -f -- "$candidate/verified-images.txt"
if ! test -d "$source"; then
  # The images keep these permissions and their applications do not run as root:
  # with 077 the site could not open its own configuration.
  (umask 022; mkdir "$source"; tar -xzf "$candidate/source.tar.gz" -C "$source")
fi
# The dedicated builder is capped at 4 GiB and 1.5 CPU; never fall back to another.
docker buildx inspect "$builder" | grep -q 'memory="4g"'
trap 'docker buildx stop "$builder"' EXIT

image() { printf 'ghcr.io/jair0305/battleship-%s:%s-arm64' "$1" "$revision"; }
build() { # name, context, Dockerfile, extra build arguments
  nice -n 10 docker buildx build --builder "$builder" --platform linux/arm64 --load --provenance=false \
    --label org.opencontainers.image.source=https://github.com/Jair0305/battleship \
    --label "org.opencontainers.image.revision=$revision" \
    --progress plain --tag "$(image "$1")" --file "$3" "${@:4}" "$2"
}
build backend "$source/battleship-backend" "$source/battleship-backend/Dockerfile" --build-arg MAVEN_SKIP_TESTS=false
build frontend "$source/battleship-frontend" "$source/battleship-frontend/Dockerfile" --build-arg NEXT_PUBLIC_API_BASE=
build postgres "$source" "$source/deploy/security/Dockerfile.postgres"
build nginx "$source" "$source/deploy/security/Dockerfile.nginx"

docker run --rm --entrypoint node "$(image frontend)" -p 'JSON.stringify(process.versions)'
docker run --rm --entrypoint java "$(image backend)" -version
docker run --rm --entrypoint sh "$(image backend)" -ec 'test "$(id -u)" = 10001; test -f /etc/alpine-release; test -z "$(find /lib /usr/lib /opt/java/openjdk -iname "*expat*" -o -iname "*fontconfig*" -o -name "libiberty*")"'
docker run --rm --entrypoint sh "$(image postgres)" -ec 'postgres --version; gosu nobody id; gosu postgres id'
docker run --rm --entrypoint nginx "$(image nginx)" -v
bash "$source/deploy/security/verify-site-starts.sh" "$(image frontend)"
nice -n 10 bash "$source/deploy/security/scan-images.sh" "$source/security-scan" \
  "$(image backend)" "$(image frontend)" "$(image postgres)" "$(image nginx)"
python3 "$source/deploy/security/verify-next-vendor.py" "$(image frontend)" "$source/battleship-frontend/package-lock.json"
# This host has no JDK: compile the trust check with the one the backend is built with.
jdk="battleship-verification-jdk:$revision"
docker buildx build --builder "$builder" --platform linux/arm64 --load --provenance=false \
  --target java-download --progress plain --tag "$jdk" \
  --file "$source/battleship-backend/Dockerfile" "$source/battleship-backend"
python3 "$source/deploy/security/verify-java-trust.py" --compiler-image "$jdk" "$(image backend)"
docker image rm "$jdk"

for name in backend frontend postgres nginx; do
  printf '%s %s\n' "$(image "$name")" "$(docker image inspect "$(image "$name")" --format '{{.Id}}')"
done > "$candidate/verified-images.next"
mv "$candidate/verified-images.next" "$candidate/verified-images.txt"
echo "Four ARM64 images verified for $revision"
