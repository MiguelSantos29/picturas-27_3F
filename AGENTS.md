# AGENTS.md

Guidance for AI coding agents (and humans) working on this repository. `README.md` is the
user-facing documentation; this file is the short version an agent needs before changing code.

## What the app is

PictuRAS is a web editor for images and videos, built as Docker Compose microservices. Users
create **projects**, add media (images and videos), build an ordered **pipeline** of effects,
and apply it to every media item of the project in one batch. The pipeline belongs to the project, not to each item.

Profiles: **anonymous** (images only, limited), **free** (`FREE_DAILY_OP` = 5 operations per day)
and **premium** (unlimited). `subscriptions` means paid plans/billing, not event subscriptions.

## Architecture

All traffic enters through nginx at `https://localhost:8080`:

| Path            | Target                                                       |
| --------------- | ------------------------------------------------------------ |
| `/`             | `frontend/`: Next.js 15 + React 19 + TypeScript (bun)        |
| `/api-gateway/` | `apiGateway/`: Express; checks the JWT and forwards requests |
| `/socket.io`    | `wsGateway/`: Socket.IO; pushes `ws_queue` events to the UI  |
| `/s3/`          | SeaweedFS (S3-compatible object storage)                     |

Behind the gateway:

- `users/`: accounts, login (JWT), profiles and the daily operations quota (MongoDB).
- `projects/`: orchestrator. Owns projects, media, pipelines and processing (MongoDB).
- `subscriptions/`: plans and mock payments (MongoDB).
- `imageStorageService/`: S3 façade with the stages `src`, `out`, `preview`, `preview_cache`,
  `audio`.
- `Tools/<tool>/`: one Python microservice per effect, consuming `<tool>_queue` on the
  `picturas` direct exchange (RabbitMQ) and reading/writing the shared `image_data` volume.
  - Image tools (PIL): `binarization`, `border`, `brightness`, `contrast`, `cut`, `resize`,
    `rotate`, `saturation`; `watermark` runs from a pre-built public image.
  - AI tools: `bg_remove_ai`, `cut_ai`, `expand_ai` (uses `generative-mock/`), `obj_ai`,
    `people_ai`, `text_ai`, `upgrade_ai`.
  - `convert` (PNG, JPEG, WebP) is the only one that looks for the cancellation signal and has a health
    check; its image takes `heartbeat.py` and `cancellation.py` from `Tools/video/`.
  - `Tools/utils/`: shared RabbitMQ, image I/O and message helpers.
  - `Tools/video/` (`video_tool`): the single video worker, see below.
- `rabbitMQ/definitions.json`: queues, exchange and bindings.
- `docker-compose.yaml`: the single source of truth for services and configuration.

### Processing flow

- **Runs**: each "Apply" is one record in the `runs` collection of `projects`, with its files,
  tools, charge and state. `projects/utils/runManager.js` owns every state change (start, replies,
  cancel, expiry, saving, refund, restart, merge); `utils/runs.js` builds the record and its tasks. A
  project has at most one open run (`PROJECT_BUSY`). A run may end with some files failed: the
  others are published. Cancelled or failed runs keep the previous results. States and rules:
  `docs/F3-modelos.md` section 4 and `docs/F3-contratos.md`.
- **Quota**: `users` charges and refunds by `runId`, once each, on the day of the charge.
- **Images**: `projects` sends one message per (image, tool) step and advances the chain when
  the tool replies on `project_queue`. Progress goes to the browser through `ws_queue`.
- **Videos**: `projects` sends **one** message per video carrying the whole pipeline to
  `video_queue`. The worker probes with ffprobe, decodes once, applies the frame effects
  (`Tools/video/effects.py`, same PIL operations as the image tools), and encodes once to
  MP4/H.264 + AAC, keeping the audio. It reports progress as `video-progress` events on
  `ws_queue`, checks the output file, acks only at the end and leaves no partial output on
  failure. Preview mode renders only the first `VIDEO_PREVIEW_SECONDS` (3 s).
- **Folder of a run** (in `image_data`): `projects` leaves there the cancel signal, which the
  worker looks for twice a second, and the worker counts its attempts (at most 2). While it works
  it also sends an `activity` message to `project_queue`, at most once a minute, which renews the
  expiry of the run.
- **End of a run**: a single `process-finished` event with the state, the refund and the failures
  as codes. The frontend reads `GET .../process/run` when the page opens and has the texts of all
  codes in `frontend/lib/error-messages.ts`. Never send a technical message to the browser.

### Media types

- Images are uploaded to `POST /:user/:project/img`, videos to `POST /:user/:project/video`;
  each endpoint rejects the other kind. Videos are stored with `media_type: "video"`.
- Video validation (container, codec, duration, size, resolution) and the orchestrator's video
  logic live in `projects/utils/video.js`. Limits are env vars of `projects`
  (`VIDEO_FREE_*`, `VIDEO_PREMIUM_*`): free 60 s / 100 MB, premium 600 s / 1 GB.
- `trim` (`start`/`end` in seconds) and `speed` (`factor` 0.25–5) are video-only and apply to
  one video (`params.imgId`); every other effect applies to all media. Images skip video-only
  tools. Each effect on a video counts as one operation.
- `subtitles` is video-only and project-wide (no `imgId`): Faster-Whisper CPU/int8
  detects the spoken language and burns captions into the MP4. No audio/speech is a no-op.
  It runs as an ordered stage inside the existing video worker; contiguous ordinary
  effects still share one decode/encode pass. Models persist in `whisper_models`.
- `extract_frames` is video-only and project-wide, terminal and unique. It reuses the
  video worker: count (1–100) or interval, PNG/JPEG, max100 images per video. Full output
  is a frame manifest; preview is a contact sheet across the edited timeline. The
  orchestrator saves each frame as a separate image Result with the source `img_id`
  and unique result ID/name. Register all batch Process records before dispatch.
- `merge` is video-only, project-wide and unique, after the effects; it cannot be used with `extract_frames`.
  Its rules (accepted values, limits, order, cost, permission, forbidden pairs, space) live only in
  `projects/utils/toolRules.js`; the frontend shows what `POST .../process/estimate` answers. The
  list (`params.order`) follows the videos added to and deleted from the project. A run with it has
  two phases: the effects of each video, then state `merging` with one task (`final` in the run)
  that `Tools/video/merge.py` does. Its result has `img_id: null`.
- `audio_remove`, `audio_replace` and `audio_extract` have a `target`: `each` video, `one` (`imgId`)
  or `final`, the merged one. A video has at most one of them. They come after the effects, the ones of
  each video before the merge and the one of the final video after it. `Tools/video/audio.py` has one
  piece per mode and copies the picture when only the sound changes. Extracting gives an M4A.
- The replacement file (MP3 or M4A) goes to `POST .../audio` and is checked by its content
  (`projects/utils/audio.js`). Once it was used, `audioFiles.js` deletes it when no tool uses it, but
  never while a starting run copies it; one never used goes with the project. A tool whose target is
  gone leaves the project, and comes in `removedTools`.
- `convert` has a `video` part (`format`, `quality`) and an `image` part (`format`); one per project, always
  last. `projects/utils/conversion.js` says beforehand if a video stays equal, is copied or compressed, which
  sets its cost; `Tools/video/conversion.py` decides it when it runs. Change both together:
  `Tools/video/tests/conversion_modes.json` has the cases that the tests of the two share. Each format is one
  entry of `Tools/video/formats.py`. `output.convert` in the message says that the user chose the format.
- A MOV result has a second file, `player_key`: only for the player, never in a download. Whoever deletes a
  result uses `projects/utils/resultFiles.js`.
- Presets (`users/routes/presets.js`) keep no reference to videos: `merge` loses its list, and `trim`
  and `speed` of one video stay out. `POST .../reorder` with `{source: "preset", tools}` applies one.
- In projects with videos the frontend hides image-only tools (AI, watermark) and PDF export.

## Running and testing

```bash
docker compose up -d --build                 # first build: 15-30 min, ~15 GB disk, 8+ GB RAM
docker compose up -d --build <service>       # rebuild one service after a change
docker compose restart nginx                 # after rebuilding the frontend (avoids 502)
docker compose logs -f <service>
docker compose down [-v]                     # stop (-v also wipes all data)
```

Replacing an older (e.g. Phase 1) checkout: it shares the Compose project name `picturas` and
its volumes, whose S3 layout (one bucket per user) is incompatible. Run
`docker compose down -v --remove-orphans` once before the first `up`.

Tests of `apiGateway`, `users`, `projects` and `frontend`: see "Testing" in `README.md`.
Video worker tests run on the host (needs ffmpeg/ffprobe on the PATH, no Docker):

```bash
cd Tools/video && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q tests
```

Browser tests of the whole application: `e2e/`, see "Testing in the browser" in `README.md`. They
leave accounts and projects behind, so never point them at an instance with real data. The scripts of the
measurements are in `e2e/measurements/`, with their own README.

- Open `https://localhost:8080` (https, port 8080) and accept the self-signed certificate.
- `users`, `subscriptions` and `apiGateway` bind-mount their source and reload with nodemon.
  The frontend is a production build and Python tools have no bind mount: rebuild them.
- RabbitMQ management: `http://localhost:15672` (`user` / `password`).
- Sample videos for manual tests: `samples/video/` (see its README).

## Conventions

- Code, comments and identifiers in English. New user-facing messages in European Portuguese.
- Extend the existing design instead of rewriting it; change base behaviour only when needed.
- Small commits with descriptive subjects (under 72 characters).
- Keep each file's existing line endings: some files are stored with CRLF. Do not reformat
  unrelated code.
- Never commit secrets, `.env`, `node_modules/`, generated media or `backups/`.
- To add a tool: create `Tools/<tool>/` from a simple tool (e.g. `border`), register its queue in
  `rabbitMQ/definitions.json`, add the service to `docker-compose.yaml`
  (`depends_on: rabbitmq: service_healthy`, `image_data` volume), then expose it in `projects`
  and in the frontend toolbar.

## Known pitfalls

- `JWT_SECRET_KEY`, `FIELD_ENCRYPTION_KEY` and `CARD_SECRET_KEY` (`SECRET_KEY` in `subscriptions`) come
  from `.env`, with development defaults. The first is one value for `users`, `api_gateway` and
  `ws_gateway`: recreate the three after a change. Changing the other two makes stored data unreadable.
- Keep `NEXT_PUBLIC_API_BASE_URL` relative (`/api-gateway/`) and do not remap port 8080.
- Internal service-to-service TLS certificates are expired and not validated
  (`rejectUnauthorized: false`); the RabbitMQ password and the private keys of the certificates are
  committed. Known issues, not patterns.
- RabbitMQ consumers must survive broker restarts.
- The image tools auto-acknowledge messages: if one dies midway, the run only ends when it
  expires (`RUN_IMAGE_TIMEOUT_MIN`). A request it cannot read, e.g. without a parameter, is answered
  with an error by `Tools/utils/tool_msg.py`.
- The users service answers some errors with non-standard 701/702 statuses. A refused charge is a
  403 with `QUOTA_EXCEEDED`.
- Routes of `projects` come from `utils/asyncRouter.js`, which gives a rejected promise to
  `middleware/errorHandler.js`. With the router of Express it would end the process. Identifiers of the
  address are checked by `middleware/checkIds.js`.
- A tool screen of the frontend that changes the project passes its errors to `useProjectConflict` first:
  it tells a version conflict and reads the project again.
- Every step of `runManager.js` may be repeated: `maintain()` takes up what a passing failure left
  halfway, and `utils/passingErrors.js` says which errors make an answer stay in the queue.
- `proxy_read_timeout` of `/api-gateway/` must stay above `RUN_START_TIMEOUT_MIN`.
- Image/video handling is branched in the orchestrator and PIL effects are duplicated in
  `Tools/video/effects.py`. `video_tool` handles one video at a time; `VIDEO_WORKERS` sets how
  many run. It needs `init: true`: as process 1 it would ignore signals sent from inside.
- The ffmpeg of Homebrew has no `subtitles` filter: the 6 caption tests only pass in the container.
- In 4K each ffmpeg thread holds whole images: keep the `-threads` limits of `video_processor.py`,
  `merge.py` and `subtitles.py`, the release of the speech model before ffmpeg starts, and `-shortest` only where it is. Without them the worker went over its 3 GB.
- The picture sets the length of a video result: audio that is encoded again gets silence or is cut, with or
  without a conversion. Only copied audio keeps its own length.
  Picture and sound may start apart: times count from the start of the file, the picture is filled
  from 0 and it ends at its start plus its length. `projects/utils/video.js` counts the same way.
  An input `-t` of ffmpeg counts from the first image instead: cut with a filter.
