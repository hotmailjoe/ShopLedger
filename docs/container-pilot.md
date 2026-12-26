# ShopLedger: rootless Podman pilot (Fedora 45)

This is a local, disposable practice environment, **not a production deployment**. ShopLedger has no app-wide authentication and uses a writable JSON file, so never publish it on an external interface and never build an image with live/customer data. Use a fresh checkout of this branch with the committed sample `data/db.json` only.

## Prerequisites

- Fedora 45 with rootless Podman (verify `podman info --format '{{.Host.Security.Rootless}}'` prints `true`). No `sudo`, Docker daemon, local Node.js installation, GPU, database server or bind mount is required.
- Network access to Docker Hub and the npm registry during the first build. The image pins the official Node.js 24.24.0 Debian slim base by OCI image index digest; `npm ci` uses `package-lock.json` rather than re-resolving dependencies. Update the base tag/digest and lockfile through a reviewed change when needed.
- Run from the repository root. Confirm the bundled fixture is unchanged with `git diff HEAD -- data/db.json` (expected: no output). Do not use a checkout containing real data, even if that data has been committed locally.

## Build

```bash
podman build -f Containerfile -t localhost/shopledger:pilot .
podman image inspect localhost/shopledger:pilot --format '{{.Config.User}}'
```

Expected image user: `node`, not root. The application and tests are in the image. Only the `data` directory and sample JSON fixture are owned by the `node` user; application files and installed packages remain root-owned.

## Test in a disposable container

```bash
podman run --rm --cap-drop=ALL --security-opt=no-new-privileges \
  localhost/shopledger:pilot npm test
```

The existing `npm test` script uses one test file at a time (25 tests in the current baseline). Some integration tests modify then restore the sample JSON; do not run them against live data or the running demo. This separate disposable container cannot alter the host checkout or the demo container's fixture. Confirm the actual test summary; don't treat an expected count as a tested result.

## Run a separate local demo

```bash
podman run --rm -d --name shopledger-pilot \
  --cap-drop=ALL --security-opt=no-new-privileges \
  -p 127.0.0.1:3000:3000 localhost/shopledger:pilot

podman logs shopledger-pilot
podman port shopledger-pilot
curl --fail --show-error http://127.0.0.1:3000/api/products
curl --fail --show-error http://127.0.0.1:3000/orders/1002/invoice
```

The port listing must show `127.0.0.1:3000`. Open http://127.0.0.1:3000/ in your browser. The products API should return the sample products as JSON and the invoice should be HTML for order #1002 (₹963.90). If port 3000 is in use, use `-p 127.0.0.1:3001:3000` and update the test URLs accordingly. If the process is not ready, inspect `podman logs` and retry the smoke checks.

Stop the demo (the container and its writable sample copy are removed):

```bash
podman stop shopledger-pilot
```

Changing orders through the demo UI affects only the running container's sample data; a new container starts fresh. There is intentionally no persistent volume, no host mount and no package registry push. Do not expose the demo via a reverse proxy, tunnel or public address.

## Docker compatibility (optional)

The same OCI recipe and `.dockerignore` can be used with `docker build -f Containerfile ...` and equivalent `docker run` commands. Podman is the reference runtime for this pilot; Docker compatibility does not mean its runtime has been tested.

## Pilot verification record

The packaging was prepared against main commit `fd45f5c8bee77eb0dec777cf234992fe455c9658`. In an isolated Linux checkout with Node.js 24.24.0 and npm 11.21.3, the locked install succeeded and all 25 tests passed. A second locked production install of exactly the application files copied by the Containerfile also passed all 25 tests. Local HTTP smoke checks returned 200 for `/`, `/api/products` (12 products) and `/orders/1002/invoice` (HTML, ₹963.90), and the practice fixture was unchanged afterwards. The upstream image index digest and amd64 platform were verified against the registry.

The initial cloud validation machine did not have Podman or Docker, so those were application-level results only.

### Fedora 45 rootless Podman evidence (2026-12-26)

The repository owner then ran the documented pilot commands on Fedora 45 using rootless Podman 6.2.1 and supplied the terminal output. The following results were observed from that output:

| Check | Result |
| --- | --- |
| Pinned OCI image build | All 15 steps completed; tagged `localhost/shopledger:pilot` |
| Local image ID | `5bf903218b8b70637d4d5f0095cb63e45837bc2b440ed22b9a9aa5fd42a6830e` |
| Image configured user | `node` |
| Container test suite | 25 passed, 0 failed, 0 skipped; 302.514 ms |
| Runtime startup | ShopLedger listening on port 3000 |
| Published port | `3000/tcp -> 127.0.0.1:3000` |
| GET `/api/products` | HTTP 200 |
| GET `/orders/1002/invoice` | HTTP 200 |

**Pilot 01: passed.** The supported scope is the local disposable practice environment only. No Docker runtime, public deployment, persistent data, or production-readiness verification is implied. The test and demo containers are independent; stop the demo after use.
