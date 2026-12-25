#!/usr/bin/env bash
# Start the packaged site the way production does, without a network, and read what a visitor reads first.
# Neither a scan nor `node --version` notices a file that the application user cannot open.
set -euo pipefail
image=${1:?Frontend image required}
container=$(docker run -d --network none "$image")
trap 'docker rm -f "$container" >/dev/null' EXIT
for attempt in $(seq 1 30); do
  if docker exec "$container" node -e '
    const read = (path) => fetch("http://127.0.0.1:3000" + path, { signal: AbortSignal.timeout(5000) })
      .then((answer) => { if (!answer.ok) throw new Error(`${path} ${answer.status}`); });
    Promise.all(["/", "/login", "/brand/logo.svg"].map(read)).then(() => process.exit(0), () => process.exit(1));
  '; then
    echo "The site starts: $image"
    exit 0
  fi
  test "$(docker inspect "$container" --format '{{.State.Running}}')" = true || break
  sleep 1
done
docker logs "$container" >&2
echo "The site does not start: $image" >&2
exit 1
