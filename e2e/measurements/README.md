# Measurements

Scripts of the measurements in `docs/F3-testes.md`, section 6. They need Node.js, ffmpeg and Docker, and an
instance only for tests, on this machine: they create accounts and use its containers.

```bash
cd e2e && npm ci
export BASE_URL=https://localhost:8080 COMPOSE_PROJECT_NAME=picturas
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" # only for the ones with a browser
node measurements/series.js merge-24   # TST-MERGE-24, 20 runs after one that does not count
```

| Command | Test | Before it |
| --- | --- | --- |
| `series.js merge-24`, `audio-24` or `com-24` (browser) | TST-MERGE-24, TST-AUDIO-24, TST-COM-24 | `FREE_DAILY_OP=1000` in `users` |
| `series.js convert-22` or `convert-23` | TST-CONVERT-22, TST-CONVERT-23 | |
| `progress.js 60` or `600` (browser) | TST-COM-25 | |
| `workers.js` | TST-COM-48 | once with `VIDEO_WORKERS=1` and once with `2` |
| `docker exec -i <video_tool> python - < measurements/long-task.py` | TST-COM-46, 45 min | |
| `limits.js` (browser) | TST-COM-29, with the limits that `projects` has | `limits.yaml` |
| `failures.js killed` (browser) | TST-COM-28, worker killed twice | |
| `failures.js storage` (browser) | TST-COM-28, no space | `small-disk.yaml` |
| `failures.js output` (browser) | TST-COM-28, wrong result | `broken-output.yaml` |

The three files `.yaml` change the test instance: `docker compose -f docker-compose.yaml -f
e2e/measurements/<file> up -d --no-deps projects video_tool`. Afterwards run the same command without the
second file. `RUNS=2` makes a series shorter, to try the script. The test files go to a temporary folder; set
`DATA` to keep them.
