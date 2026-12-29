# PictuRAS

**Your personal, intuitive and powerful image and video editor.**

PictuRAS is a web-based image and video editing platform that combines traditional image processing with AI-powered tools. It is built as a **microservices architecture** orchestrated with Docker Compose, and it is the code base for the group project of the curricular unit _Requisitos e Arquitetura de Software_ (RAS), University of Minho.

> **This repository is a starting point, not a finished product.**
> It is the result of two previous academic years of student work (see [AUTHORS.md](AUTHORS.md)). It contains working features, known limitations and technical debt — finding, documenting and improving those is part of your job this semester.

---

## 📑 Table of Contents

- [Features](#-features)
- [Phase 3](#-phase-3)
- [Architecture](#-architecture)
- [Quick Start](#-quick-start)
- [Ports and Endpoints](#-ports-and-endpoints)
- [HTTPS and Certificates](#-https-and-certificates)
- [Configuration](#-configuration)
- [Project Structure](#-project-structure)
- [Video Tools](#-video-tools)
- [Development Workflow](#-development-workflow)
- [Troubleshooting](#-troubleshooting)
- [Authors](#-authors)
- [License](#-license)
- [Contributing](#-contributing)

---

## 🚀 Features

### Core Image Processing

- **Basic Editing**: brightness, contrast, saturation adjustments
- **Geometric Operations**: resize, rotate, crop
- **Filters and Effects**: binarization, borders, watermark
- **Bulk Processing**: apply a pipeline of tools to multiple images
- **Convert format**: turn every image into PNG, JPEG or WebP

### Video Editing

- **Upload and playback**: MP4, MOV and WebM videos, validated on upload (container, codec,
  duration, size, resolution) with per-plan limits — free 60 s / 100 MB, premium 600 s / 1 GB
- **Video-only tools**: `trim` (start/end in seconds) and `speed` (factor 0.25–5)
- **Automatic subtitles**: local speech recognition (Faster-Whisper), captions burned into the
  video in the spoken language — see [Video Tools](#-video-tools)
- **Extract frames**: turn every video into up to 100 PNG/JPEG stills, by count or interval,
  as the last pipeline step
- **Merge videos**: join the videos of a project into one, in the order you choose
- **Manage audio**: remove, replace (MP3 or M4A) or extract the sound, in one video, in all of them or
  in the merged one
- **Convert format**: MP4, MOV or WebM in three qualities, copying what does not need to be encoded again
- **Shared effects**: brightness, contrast, saturation, binarization, border, resize, rotate and
  crop also apply to every frame of a video
- **Fast preview**: previews render only the first 3 s (`VIDEO_PREVIEW_SECONDS`)
- **Export**: MP4 (H.264 + AAC) unless you convert it, keeping the original audio unless you change it; extracted
  sound is M4A
- AI tools, watermark and PDF export are image-only and hidden in projects that contain videos

### AI-Powered Tools

- **Background Removal** (`bg_remove_ai`): AI-powered background removal for clean cutouts
- **Smart Cropping** (`cut_ai`): saliency-based intelligent cropping
- **Object Detection** (`obj_ai`): object detection and classification with YOLO
- **People Detection** (`people_ai`): person detection and counting
- **Text Recognition** (`text_ai`): OCR for text extraction from images
- **Image Enhancement** (`upgrade_ai`): AI-driven quality improvement and upscaling
- **Generative Expand** (`expand_ai`): outpainting / canvas expansion, backed by a generative
  image API (a local **mock** of the Stable Diffusion WebUI API ships with the project, so no
  GPU or external API key is required)

### User Management and Platform

- **Authentication**: user registration and login with JWT
- **Field-level encryption**: sensitive user fields are encrypted at rest in MongoDB
- **Subscription Plans**: free and premium tiers with different daily usage limits
- **Project Management**: organise images and editing pipelines into projects
- **Real-time Processing**: WebSocket-based progress updates while tools run
- **Encrypted object storage**: SeaweedFS S3 with encryption at rest
- **Automated backups**: periodic `mongodump` of all three databases

---

## 🧩 Phase 3

This fork adds three video tools to the official repository: **merge videos**, **manage audio** and
**convert format**, on top of a common base for the runs (quota, cancellation, partial failures).
[Video Tools](#-video-tools) explains how to use them. The documents are in Portuguese:

| Document | Contents |
| --- | --- |
| [UC-F3-01](docs/UC-F3-01-juntar-videos.md), [UC-F3-02](docs/UC-F3-02-gerir-audio.md), [UC-F3-03](docs/UC-F3-03-converter-formato.md) | Use case and requirements of each tool |
| [REQ-F3-COM](docs/REQ-F3-COM-comuns.md) | Requirements common to the three |
| [F3-modelos](docs/F3-modelos.md) | Glossary, diagrams and states of a run |
| [F3-contratos](docs/F3-contratos.md) | Limits, inputs, outputs, errors and messages |
| [F3-arquitetura](docs/F3-arquitetura.md) | Risks, views, decisions and known limitations |
| [F3-testes](docs/F3-testes.md) | Test plan, measurements and result of each requirement |
| [docs/ia](docs/ia) | Record of the use of AI |

---

## 🏗️ Architecture

All traffic enters the system through a single **HTTPS reverse proxy (Nginx)**. Internal services
are **not** published to the host unless noted otherwise — they talk to each other over the
`elk` Docker bridge network.

```
                          https://localhost:8080
                                    │
                           ┌────────▼────────┐
                           │ Nginx (443/TLS) │
                           └────────┬────────┘
              ┌─────────────┬───────┴───────┬────────────────┐
              │             │               │                │
        / (frontend)  /api-gateway/     /socket.io            /s3/
              │             │               │                │
         ┌────▼────┐   ┌────▼────┐     ┌────▼────┐      ┌─────▼─────┐
         │ Next.js │   │   API   │     │   WS    │      │ SeaweedFS │
         │  :3000  │   │ Gateway │     │ Gateway │      │   :9000   │
         └─────────┘   │  :8000  │     │  :4000  │      └───────────┘
                       └────┬────┘     └────▲────┘
                            │               │ consumes ws_queue
        ┌───────────┬───────┴───────┐       │
        │           │               │       │
  ┌─────▼─────┐ ┌───▼───────┐ ┌─────▼─────┐ │
  │   users   │ │ projects  │ │ subscrip. │ │
  │  :10001   │ │   :9001   │ │  :11001   │ │
  └─────┬─────┘ └──┬─────┬──┘ └─────┬─────┘ │
        │          │     │          │       │
   ┌────▼───┐ ┌────▼───┐ │     ┌────▼───┐   │
   │MongoDB │ │MongoDB │ │     │MongoDB │   │
   │ :27019 │ │ :27018 │ │     │ :27017 │   │
   └────────┘ └────────┘ │     └────────┘   │
                         │                  │
                    ┌────▼──────────────────┴────┐
                    │      RabbitMQ  :5672       │◄─── 17 image tools + video_tool
                    │    exchange "picturas"     │     (one queue per tool)
                    └────────────────────────────┘
```

The **WS Gateway talks only to RabbitMQ**: it consumes `ws_queue` and pushes progress events to
the browser over Socket.IO, authenticating the connection with the shared `JWT_SECRET_KEY`. It
has no link to any other microservice. Note that **`subscriptions` means paid memberships**
(plans, cards, billing status) — it is unrelated to WebSocket/event subscriptions.

### Frontend

- **Technology**: Next.js 15 with React 19, TypeScript and Tailwind CSS
- **Container port**: 3000 — **not published**, reachable only through Nginx
- Talks to the backend through the relative base URL `/api-gateway/`

### Backend Services

| Service                   | Container port | Responsibility                                  |
| ------------------------- | -------------- | ----------------------------------------------- |
| **API Gateway**           | 8000           | Single entry point for the REST API, JWT checks |
| **User Service**          | 10001          | Registration, authentication, user profile      |
| **Project Service**       | 9001           | Projects, media pipelines, tool orchestration   |
| **Subscription Service**  | 11001          | Plans, payments (mock), usage limits            |
| **Image Storage Service** | 11000          | Upload/download façade in front of SeaweedFS    |
| **WebSocket Gateway**     | 4000           | Real-time progress events to the browser        |

### Processing Tools

Each tool is an independent Python microservice that consumes a RabbitMQ queue, processes the
image from the shared `image_data` volume, and publishes the result back to the `picturas`
exchange:

`binarization` · `border` · `brightness` · `contrast` · `cut` · `resize` · `rotate` ·
`saturation` · `convert` · `watermark` · `bg_remove_ai` · `cut_ai` · `expand_ai` · `obj_ai` · `people_ai` ·
`text_ai` · `upgrade_ai`

> The `watermark` tool runs from a pre-built public image
> (`prcsousa/picturas-watermark-tool-ms`) instead of being built from this repository — it is a
> deliberate example of integrating a third-party service.

**Videos** are handled by one kind of worker, `video_tool` (`Tools/video/`), instead of the image
tools. For each video, `projects` sends **one** message with the whole pipeline to
`video_queue`; the worker probes the file with `ffprobe`, decodes it once, applies the frame
effects (`Tools/video/effects.py`, the same PIL operations as the image tools), encodes once to
MP4/H.264 + AAC and reports progress as `video-progress` events on `ws_queue`. It acknowledges
the message only at the end and leaves no partial output on failure. `ffmpeg` is installed only
inside this container. Automatic subtitles and frame extraction run as ordered stages of the
same worker (`Tools/video/subtitles.py`, `Tools/video/frame_extraction.py`). To merge videos,
`projects` first sends one message per video with effects, which gives an almost lossless file, and
then one message with all of them (`Tools/video/merge.py`), so that only the last encoding loses
quality. The audio tools (`Tools/video/audio.py`) come after the effects of each video, or after the
merge. Converting (`Tools/video/conversion.py`, with one entry per format in `Tools/video/formats.py`)
is the last step: a video is only compressed once, and not at all when a copy is enough. Each MOV
result also gets an MP4 copy, which only the player uses.

### Infrastructure

- **Message Queue**: RabbitMQ (asynchronous tool invocation)
- **Databases**: three independent MongoDB 4.4 instances (users, projects, subscriptions)
- **Object Storage**: SeaweedFS (S3-compatible) with encryption at rest

> **Why SeaweedFS?** The project originally used MinIO, whose container images were withdrawn
> from Docker Hub and quay.io in 2026, breaking every fresh build. SeaweedFS is S3-compatible,
> so only the endpoint and credentials changed — the application code still speaks plain S3 via
> `aws-sdk`. Encryption at rest is preserved through `-s3.encryptVolumeData`, which replaces
> MinIO's `MINIO_KMS_AUTO_ENCRYPTION`.

- **Reverse Proxy / TLS termination**: Nginx
- **Backups**: `mongo-backup` sidecar running `mongodump` every 24h into `./backups/mongo`
- **Monitoring**: ELK stack (Elasticsearch, Logstash, Kibana) — present but **commented out**
  in `docker-compose.yaml` and `nginx/nginx.conf`

---

## 🛠️ Quick Start

### Prerequisites

| Requirement        | Minimum                   | Notes                                                        |
| ------------------ | ------------------------- | ------------------------------------------------------------ |
| **Docker Engine**  | 24+                       | Docker Desktop on Windows/macOS                              |
| **Docker Compose** | v2 (`docker compose`)     | The old `docker-compose` (v1) hyphenated command is not used |
| **RAM**            | 8 GB free (16 GB advised) | 33 containers, several with AI models loaded                 |
| **Disk**           | ~15 GB free               | AI base images (PyTorch, OpenCV) are large                   |
| **Browser**        | Any modern browser        | Must accept a self-signed certificate                        |

On Docker Desktop, raise the memory limit in **Settings → Resources** if the AI tools get
OOM-killed.

> ⚠️ **Replacing your own Phase 1 version with this one?** Wipe your old Docker data first.
> Both versions use the same Compose project name (`picturas`), so this stack would reuse your
> old volumes — and the object storage layout changed (all files now live in one shared bucket,
> `users/<id>/…`, instead of one bucket per user). Old data is **not migrated**: with stale
> volumes, uploads and existing projects break in confusing ways.
>
> In the directory of your **old** checkout, before starting this one:
>
> ```bash
> docker compose down -v --remove-orphans   # deletes your old accounts, projects and files
> ```
>
> Then follow the installation below. This is needed only once. If you want to keep anything
> from your old instance, export it before running the command.

### Installation

1. **Clone the repository**

   ```bash
   git clone https://github.com/MiguelSantos29/picturas-27_3F
   cd picturas-27_3F
   ```

   This is an individual fork of the official repository,
   <https://github.com/picturas-um/picturas-27>, started from its commit `0523102`.

2. **Build and start the whole stack**

   ```bash
   docker compose up --build
   ```

   The **first** build downloads several GB of images and installs the Python AI dependencies —
   expect **15–30 minutes** depending on your connection. Later starts take seconds:

   ```bash
   docker compose up -d      # detached
   docker compose logs -f    # follow the logs
   ```

3. **Open the application**

   👉 **<https://localhost:8080>** — note the **`https`** and the port **`8080`**.

   Your browser will warn you about the self-signed certificate. Accept it
   (Chrome: _Advanced → Proceed to localhost (unsafe)_; Firefox: _Advanced → Accept the Risk_).
   See [HTTPS and Certificates](#-https-and-certificates) if the site does not load at all.

4. **Stop the stack**

   ```bash
   docker compose down          # stop and remove containers
   docker compose down -v       # ...and wipe all data (databases, images, objects)
   ```

### First Steps

1. Open <https://localhost:8080> and accept the certificate.
2. Register an account, or use the anonymous mode.
3. Create a project and upload an image or a video (samples in `samples/video/`).
4. Build a pipeline with the toolbar (filters, geometry, AI tools) and run it.
5. Watch the progress arrive live over the WebSocket, then download the results.

---

## 🔌 Ports and Endpoints

Everything a user needs is behind **one** address: `https://localhost:8080`. The remaining
ports are published only for **development and debugging**, and only on `127.0.0.1`: they do not
answer other machines, because those services do not check who is asking.

### Through the reverse proxy (HTTPS)

| URL                                   | Target                  |
| ------------------------------------- | ----------------------- |
| `https://localhost:8080/`             | Frontend (Next.js)      |
| `https://localhost:8080/api-gateway/` | REST API (API Gateway)  |
| `https://localhost:8080/socket.io`    | WebSocket Gateway       |
| `https://localhost:8080/s3/`          | Object storage (S3 API) |

Requests to `/api-gateway/` may take up to 11 minutes (`proxy_read_timeout` in `nginx/nginx.conf`),
because the answer to a run only arrives when its tasks are queued. Keep it above
`RUN_START_TIMEOUT_MIN` (10): change both together.

### Published directly on the host (this computer only)

| Port    | Service              | URL / Credentials                               |
| ------- | -------------------- | ----------------------------------------------- |
| `8080`  | Nginx (HTTPS)        | <https://localhost:8080>                        |
| `9000`  | SeaweedFS S3 API     | <http://localhost:9000> — `admin` / `admin123`  |
| `9090`  | SeaweedFS filer UI   | <http://localhost:9090>                         |
| `11000` | Image Storage        | <http://localhost:11000>                        |
| `15672` | RabbitMQ Management  | <http://localhost:15672> — `user` / `password`  |
| `5672`  | RabbitMQ AMQP        | broker endpoint used by the tools               |
| `10001` | User Service         | <http://localhost:10001>                        |
| `11001` | Subscription Service | <http://localhost:11001>                        |
| `9002`  | Project Service      | <http://localhost:9002> (container port `9001`) |
| `4000`  | WebSocket Gateway    | <http://localhost:4000>                         |
| `7860`  | Generative mock API  | <http://localhost:7860> (used by `expand_ai`)   |
| `27018` | MongoDB (projects)   | `mongodb://localhost:27018`                     |
| `27019` | MongoDB (users)      | `mongodb://localhost:27019`                     |

Make sure the ports above are free before starting; see [Troubleshooting](#-troubleshooting).

---

## 🔐 HTTPS and Certificates

Nginx terminates TLS on container port `443`, published on host port `8080`. A **self-signed**
certificate pair is committed to the repository so the stack works out of the box:

```
certs/selfsigned.crt      # used by Nginx — the only certificate the browser sees
certs/selfsigned.key
```

Five further self-signed pairs are committed under `apiGateway/`, `users/`, `projects/`,
`subscriptions/` and `frontend/`. The internal services use them to speak HTTPS to each other
(`https://users:10001`, `https://projects:9001`, ...).

The bundled certificate is issued to `CN=localhost` and is valid until **14 September 2027**, so
it covers the whole academic year. To regenerate it (for a different hostname, or after it
expires):

```bash
openssl req -x509 -nodes -days 365 \
  -newkey rsa:2048 \
  -keyout certs/selfsigned.key \
  -out certs/selfsigned.crt \
  -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

docker compose restart nginx
```

> ⚠️ **The internal certificates are expired, and that is why nothing breaks.**
> All five service-to-service pairs expired in **January 2026**. The stack keeps working
> because every client is built as `https.Agent({ rejectUnauthorized: false })`, so expiry —
> and in fact the whole certificate chain — is never checked. Internal traffic is encrypted
> but **not authenticated**, and the client certificates passed to those agents are never
> requested by any server. Treat this as a finding to analyse, not a pattern to copy: fixing
> it (proper validation, or dropping internal TLS in favour of a trusted network boundary) is
> a legitimate architectural improvement. Only `certs/`, used by Nginx, is still valid.

**Why HTTPS matters here:** the browser refuses to open a secure WebSocket (`wss://`) from a
page served over plain HTTP, and several browser APIs used by the editor require a secure
context. Always use `https://localhost:8080` — **not** `http://`, and **not** `localhost:3000`.

**Overriding with a `.env` file.** The keys (`JWT_SECRET_KEY`, `FIELD_ENCRYPTION_KEY`,
`CARD_SECRET_KEY`) and the object-storage variables are read from the environment, with defaults
applied when unset, so the stack runs with no setup. To use your own values, copy `.env.example`
to `.env` and edit it — `.env` is git-ignored, and a single entry there updates every service
that uses it:

```bash
cp .env.example .env     # then edit, and: docker compose up -d
```

> ⚠️ **Change the keys in production.** The defaults are public. Changing `JWT_SECRET_KEY` only
> ends every session, but changing `FIELD_ENCRYPTION_KEY` or `CARD_SECRET_KEY` makes the data
> already stored (accounts and cards) unreadable: choose them before the first start.

> 🔎 **Some committed secrets remain.** The RabbitMQ password and the private keys of the
> certificates are still in this repository, as in the original application. That is acceptable for
> a local setup but _unacceptable in production_.

---

## 🔧 Configuration

All configuration lives as `environment:` entries in `docker-compose.yaml`. The variables in
`.env.example` can be changed in a `.env` file.

| Variable                                      | Default                       | Service(s)             | Purpose                                      |
| --------------------------------------------- | ----------------------------- | ---------------------- | -------------------------------------------- |
| `JWT_SECRET_KEY`                              | `lisan_al_gaib`               | `.env`, users, gateway, ws | JWT signing key, one value for the three services |
| `FIELD_ENCRYPTION_KEY`                        | `uma-frase-secreta-...`       | `.env`, users          | Key for field-level encryption in MongoDB    |
| `FREE_DAILY_OP`                               | `5`                           | users                  | Daily operation limit for free accounts      |
| `CARD_SECRET_KEY`                             | `card_secret_key`             | `.env`, subscriptions  | Payment-data encryption key (`SECRET_KEY` inside the service) |
| `S3_ENDPOINT`                                 | `seaweedfs:9000`              | img_storage            | Object storage endpoint                      |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY`             | `admin` / `admin123`          | seaweedfs, img_storage | Object storage credentials                   |
| `S3_BUCKET`                                   | `picturas`                    | img_storage            | Shared bucket for all files (`users/<id>/…`) |
| `S3_KEK_PASSPHRASE`                           | `picturas-kek-...`            | seaweedfs              | Protects the key used for encryption at rest |
| `RABBITMQ_DEFAULT_USER` / `_PASS`             | `user` / `password`           | rabbitmq               | Broker credentials                           |
| `RABBITMQ_HOST` / `_PORT` / `_USER` / `_PASS` | `rabbitmq` / `5672` / ...     | tools, projects, ws    | Broker connection                            |
| `FRONTEND_URL`                                | `https://localhost:8080`      | img_storage            | CORS / redirect origin                       |
| `NEXT_PUBLIC_API_BASE_URL`                    | `/api-gateway/`               | frontend               | Relative API base (keep it relative!)        |
| `GEN_EXPAND_URL`                              | `http://generative-mock:7860` | expand_ai              | Generative image API endpoint                |
| `VIDEO_FREE_MAX_DURATION_S` / `_MAX_SIZE_MB`  | `60` / `100`                  | projects               | Video upload limits for free accounts        |
| `VIDEO_PREMIUM_MAX_DURATION_S` / `_MAX_SIZE_MB` | `600` / `1024`              | projects               | Video upload limits for premium accounts     |
| `AUDIO_FREE_MAX_SIZE_MB` / `AUDIO_PREMIUM_MAX_SIZE_MB` | `50` / `50`     | `.env`, projects       | Upload limits for the replacement audio      |
| `RUN_START_TIMEOUT_MIN`                       | `10`                          | projects               | Minutes to start a run. nginx waits 11: raise `proxy_read_timeout` with it |
| `RUN_VIDEO_TIMEOUT_MIN` / `RUN_IMAGE_TIMEOUT_MIN` | `360` / `30`              | projects               | Minutes without activity until a run expires, with videos / only images |
| `RUN_SAVE_ATTEMPTS` / `RUN_SAVE_TIMEOUT_MIN`  | `3` / `10`                    | projects               | Attempts to save the results, and minutes for each |
| `VIDEO_PREVIEW_SECONDS`                       | `3`                           | video_tool             | Length of a video preview render             |
| `MERGE_DISK_BITS_PER_PIXEL` / `MERGE_DISK_MARGIN_MB` | `1` / `100`            | `.env`, projects       | Space a merge needs: bits for each pixel of its videos, and a margin |
| `VIDEO_WORKERS`                               | `1`                           | `.env`, video_tool     | Number of video workers                      |
| `VIDEO_MEM_LIMIT`                             | `3g`                          | `.env`, video_tool     | Memory limit of each video worker            |
| `VIDEO_MAX_ATTEMPTS`                          | `2`                           | video_tool             | Times a video may start when the worker dies midway |
| `WHISPER_MODEL`                               | `small`                       | video_tool             | Faster-Whisper model for automatic subtitles |
| `WHISPER_CACHE_DIR`                           | `/models/whisper`             | video_tool             | Model cache (the `whisper_models` volume)    |
| `WHISPER_CPU_THREADS`                         | `2`                           | video_tool             | CPU threads for speech recognition           |

⚠️ After changing `JWT_SECRET_KEY`, recreate **all three** services (`users`, `api_gateway`,
`ws_gateway`) with `docker compose up -d`, or authentication silently breaks.

### Persistent data

Named Docker volumes: `user_data`, `project_data`, `subscription_data`, `image_data`,
`seaweedfs_data`, `rabbitmq_data`, `whisper_models` (speech model weights). Database dumps are
written to the host at `./backups/mongo` (git-ignored). `docker compose down -v` deletes every volume — the dumps survive.

### Scaling

- Run more instances of a busy tool: `docker compose up -d --scale brightness_tool=3`
- Run more video workers: set `VIDEO_WORKERS=2` in `.env`. Each one has its own memory limit
  (`VIDEO_MEM_LIMIT`) and loads its own speech model for captions
- Watch queue depth in the RabbitMQ management UI (<http://localhost:15672>)
- Tune per-container CPU/memory limits in `docker-compose.yaml` to match your machine

Containers are named `picturas-<service>-<n>` (from `name: picturas` in `docker-compose.yaml`),
independently of the directory you cloned into. Use `docker compose -p <other-name>` to run a
second, separate stack.

### Enabling the ELK stack (optional)

The Elasticsearch / Logstash / Kibana services are commented out at the top of
`docker-compose.yaml`, together with the matching `location` blocks in `nginx/nginx.conf`.
Uncomment both to enable centralised logging — budget an extra ~4 GB of RAM.

---

## 📁 Project Structure

```
picturas-27_3F/
├── frontend/                 # Next.js 15 + React 19 frontend
├── apiGateway/               # REST API gateway (Express)
├── users/                    # User management service (Express + MongoDB)
├── projects/                 # Project & pipeline orchestration service
├── subscriptions/            # Subscription / payment service
├── imageStorageService/      # Image storage service: S3 façade in front of SeaweedFS
├── wsGateway/                # WebSocket gateway (Socket.IO)
├── generative-mock/          # Mock of the Stable Diffusion WebUI API (for expand_ai)
├── Tools/                    # Image and video processing microservices
│   ├── utils/                #   shared helpers (RabbitMQ, image I/O, messages)
│   ├── models/               #   pre-downloaded ML weights (e.g. yolov5su.pt)
│   ├── bg_remove_ai/  cut_ai/  expand_ai/  obj_ai/  people_ai/  text_ai/  upgrade_ai/
│   ├── binarization/  border/  brightness/  contrast/  convert/  cut/  resize/  rotate/  saturation/
│   └── video/                #   video_tool: ffmpeg worker for whole video pipelines
├── e2e/                      # Browser tests of the whole application (Playwright)
├── docs/                     # Requirements, contracts, architecture and tests of phase 3
├── samples/video/            # Sample videos for manual tests (valid, MOV, too long, corrupted)
├── rabbitMQ/                 # Broker image with queue/exchange definitions
├── nginx/nginx.conf          # Reverse proxy, TLS, CORS, WebSocket routing
├── certs/                    # Self-signed TLS certificate for Nginx
├── backups/mongo/            # Generated database dumps (git-ignored)
├── logstash.conf, kibana.yml # ELK configuration (stack currently disabled)
├── docker-compose.yaml       # Service orchestration — the single source of truth
└── LICENSE                   # CC BY-NC-SA 4.0
```

---

## 🎬 Video Tools

Besides `trim` and `speed`, projects with videos have five project-wide tools. They run inside the
existing `video_tool` worker, and images in the same project skip them, except **Converter formato**:
it also converts images, with the `convert_tool` service.

### Automatic subtitles

Choose **Automatic subtitles** in the toolbar and **Save**. **Apply** burns captions into every
video of the project, in the detected spoken language (no translation). Videos without audio or
without detected speech are left unchanged by this step, and original uploads are never
overwritten.

- Recognition runs locally with [Faster-Whisper](https://github.com/SYSTRAN/faster-whisper)
  `small` on CPU/int8 — no external API or key. The first use downloads the model weights into
  the `whisper_models` volume; later runs reuse them.
- Order matters: tools placed after subtitles also change the captioned video, so put subtitles
  after `trim`/`speed` and other edits.
- Preview shows the first 3 s of the final timeline. Subtitle previews may take up to ten
  minutes on first use (model download, queued CPU work).
- Transcription can contain errors. Captions are not editable and there is no SRT export.
- Configured with `WHISPER_MODEL`, `WHISPER_CACHE_DIR` and `WHISPER_CPU_THREADS` (see
  [Configuration](#-configuration)). The worker image ships Noto fonts for multilingual captions.

Adapted from the Phase 1 submission of group **PL2-G5** (see [AUTHORS.md](AUTHORS.md)), which
exported text tracks instead of burning captions into the video.

### Extract frames

Choose **Extract frames**, pick either a number of evenly spaced frames (1–100) or one frame
every _N_ seconds, choose PNG or JPEG, and **Save**. **Apply** turns every video of the project
into still images.

- Extraction is always the **last** step and appears at most once; new effects are inserted
  before it and invalid reorderings are rejected. Trim, speed, subtitles and other preceding
  edits are reflected in the frames.
- Sampling starts at 0 s on the edited timeline and excludes its end. At most 100 frames per
  video: an interval that would produce more is rejected rather than silently truncated.
- **Preview** shows a contact sheet of up to six samples across the whole edited video (which
  can be slow when there are preceding effects). **Results** lists each frame as a separate
  image with a unique name, for individual download or in the project ZIP.
- With no preceding effects, frames are read directly from the original, without re-encoding.

Adapted from the Phase 1 submissions of groups **PL2-G5** (interval sampling, bounded output)
and **PL5-G6** (count-based PNG/JPEG extraction, frame manifest with timestamps) — see
[AUTHORS.md](AUTHORS.md).

### Merge videos

Choose **Juntar vídeos** in the toolbar, with a video open or in the grid of the project. The list
starts with every video of the project: take videos out, change the order with the buttons or the
keyboard, and **Guardar**. **Apply** says how many operations the run costs and, after confirming,
gives one final video, `<project>-final.mp4`.

- The first video of the list sets the resolution and the frame rate. The others get black bars
  when their shape is different, and silence when they have no sound; the list shows it beforehand.
- The effects of each video come first, then the merge, whatever the order of the clicks. Cuts are
  straight, and the final sound is stereo at 48 kHz.
- It counts one operation, plus the ones of the effects. Videos out of the list and images keep
  their own results.
- The total duration and size have the limits of the plan. A video that fails stops the merge: its
  name is shown and the operations are refunded.
- A merge cannot be used with **Extract frames**, and the preview shows one video without it.
- Before charging, `projects` checks that the shared volume has room for the merge
  (`MERGE_DISK_BITS_PER_PIXEL`, `MERGE_DISK_MARGIN_MB`).
- A set of tools (**Conjuntos**) keeps the merge without its list, which becomes every video of the project it is applied
  to. It leaves out the trims and speeds of one video, and says so.

### Manage audio

Choose **Gerir áudio** in the toolbar and one of the three modes, for every video, for one video or,
when the project has a merge, for the final video:

- **Remove** the sound. **Replace** it with an MP3 or M4A of up to 50 MB: a shorter file is followed by
  silence and a longer one is cut. **Extract** it to an M4A, with the trims and speeds of the video,
  which can be played and downloaded in the results.
- When only the sound changes, the picture of an H.264 video is copied without encoding it again.
- Each video has at most one audio tool. One video and the final video may have different sounds.
- It counts one operation per video, or one for the final video. Removing the sound of a video that
  has none is free, and extracting it fails for that video only.
- The file belongs to the project. Once a tool used it, it is deleted when no tool
  uses it any more. A file that was never used is deleted with the project.
- A tool whose video was deleted leaves the project, with a notice. A set of tools keeps **Remove**
  or **Extract**, for every video, and leaves out **Replace**.

### Convert format

Choose **Converter formato** in the toolbar, with a file open or in the grid of the project. Videos and
images have separate choices, and a project may use only one of them:

- **Videos** to MP4 or MOV (H.264 + AAC) or WebM (VP9 + Opus), in high, medium or low quality. **Web**
  is MP4 in medium quality and **Mobile** is MP4 in low quality. The screen says what happens to each
  video and how large it should be.
- In high quality, the picture and the sound that already have the right codec are copied, each one
  for itself. A video that already has the format stays the same file.
- **Images** to PNG, JPEG or WebP. In a JPEG, what was transparent becomes white.
- It counts one operation per resulting video, except when the result is the original file. Images
  are free, and the only ones that an anonymous user can convert.
- Converting is the last step, after the merge. It cannot be used with **Extract frames** nor with
  extracting the sound, and the preview does not show it.
- The player shows an MP4 copy of each MOV, because some browsers cannot play it. Downloads always have
  the MOV.

The estimated sizes come from `PICTURE_FACTORS` in `projects/utils/conversion.js`.
`Tools/video/tests/calibrate_estimate.py` measures them with videos of your own.

### Downloading one result

A result downloaded by itself is called `<name>_edited` with the extension of its format, e.g.
`beach_edited.mov`. This corrects the original application, which left the extension out: the browser
chose one, and a MOV was saved as `.txt`. The names inside the ZIP are the same as before.

### Playback

Videos never autoplay or loop: they play only when started, and pause when you leave their
carousel slide or close the preview.

---

## 💻 Development Workflow

### Rebuilding a single service

```bash
docker compose up -d --build users        # rebuild + restart one service
docker compose restart nginx              # config-only change, no rebuild needed
docker compose logs -f projects           # follow one service's logs
docker compose ps                         # what is running, and is it healthy?
```

### Live code reloading

`users`, `subscriptions` and `apiGateway` bind-mount their source directory into the container and
run under `nodemon`, so edits on the host reload automatically.

The **frontend image is built for production** (`bun run build` / `bun start`), so a source edit
will **not** hot-reload. Rebuild it:

```bash
docker compose up -d --build frontend
```

Python tools have no bind mount — rebuild them after every change:

```bash
docker compose up -d --build border_tool
```

### Testing the frontend

The progress of a run and the texts of the errors have unit tests, which run in the built image:

```bash
docker compose run --rm --no-deps frontend bun test tests
```

### Testing the video worker

The tests run on the host, with no image to build. They only need Python 3.11+ and
`ffmpeg`/`ffprobe` on the `PATH` (`brew install ffmpeg`, `apt install ffmpeg`, ...):

```bash
cd Tools/video
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt   # once
.venv/bin/python -m pytest -q tests
```

The ffmpeg of Homebrew has no `subtitles` filter: with it, the 6 caption tests fail. They pass in the
container. To use it, or without ffmpeg on the host, run the tests in the already-built worker image instead:
`docker compose run --rm video_tool sh -c "pip install -q pytest && python -m pytest -q tests"`.

The tests of the image converter and of the shared helpers run from `Tools/`, with Pillow, NumPy, pika,
pytz and pytest installed: `python -m pytest -q convert utils`.

The media tests use real FFmpeg; speech recognition is simulated, so no model is downloaded.
The orchestration tests for the video pipeline and frame extraction run inside `projects`:

```bash
docker compose run --rm --no-deps projects sh -c "node --test tests/*.test.js"
```

### Testing the Node services

`npm test` runs the tests of `users`, `projects` and `apiGateway`. The quota and the runs need a
real MongoDB, taken from `TEST_MONGO_URL`; without it those tests are skipped. Use a throwaway
one, never the database of the application. Some tests of `projects` also need `ffprobe` on the
`PATH`:

```bash
docker run --rm -d --name picturas-test-mongo -p 127.0.0.1:27099:27017 --tmpfs /data/db mongo:4.4
export TEST_MONGO_URL=mongodb://127.0.0.1:27099
(cd projects && npm install && npm test)      # the same in users and apiGateway
docker stop picturas-test-mongo
```

### Testing in the browser

`e2e/` has browser tests of the whole application, with its own `package.json` so that Playwright
stays out of the services. They need Node 20+, `ffmpeg`/`ffprobe` on the `PATH` and the application
running. The error codes that are hard to cause are simulated in `errors.test.js`. They create accounts (`e2e-...@example.test`) and projects and do not delete them, so
use an instance without real data; `BASE_URL` has no default for that reason:

```bash
cd e2e && npm install && npx playwright-core install chromium   # once
BASE_URL=https://localhost:8080 npm test
```

To use a browser that is already installed, give its path in `CHROME`.

`e2e/measurements/` has the scripts of the measurements (times, limits, a full disk, a worker
that dies). They change the test instance: read its `README.md` first.

For manual tests, `samples/video/` has a valid 10 s 720p MP4, a MOV, a 90 s video that the free
plan must reject and a corrupted file — see its `README.md` for the expected result of each.

### Adding a new tool

1. Create `Tools/<your_tool>/` with `<your_tool>.py`, `requirements.txt` and a `Dockerfile`
   (copy an existing simple tool such as `border` as a template).
2. Reuse `Tools/utils/` for RabbitMQ connection, image handling and message schemas.
3. Register the queue in `rabbitMQ/`.
4. Add the service to `docker-compose.yaml` with `depends_on: rabbitmq (service_healthy)` and
   the `image_data` volume.
5. Expose it in the project service and in the frontend toolbar.

### Inspecting data

```bash
docker compose exec users_mongoDB mongo --port 27019
docker compose exec projects_mongoDB mongo --port 27018
```

Stored objects: <http://localhost:9090> (SeaweedFS filer UI).
Queues and message rates: <http://localhost:15672> (`user` / `password`).

---

## 🩹 Troubleshooting

**The page does not load / `ERR_CONNECTION_REFUSED`**
You are probably using `http://` instead of `https://`, or port `3000` instead of `8080`. The
only correct address is <https://localhost:8080>.

**"Your connection is not private" / `NET::ERR_CERT_AUTHORITY_INVALID`**
Expected — the certificate is self-signed. Accept the warning once per browser profile. If
Chrome refuses outright, type `thisisunsafe` with the warning page focused.

**Uploads or live updates fail although the page loads**
The browser blocks mixed content and insecure WebSockets. Make sure every request goes through
`https://localhost:8080` and that `NEXT_PUBLIC_API_BASE_URL` stays the **relative** value
`/api-gateway/`.

**`Bind for 0.0.0.0:8080 failed: port is already allocated`**
Another process holds the port. Find it with `lsof -i :8080` (macOS/Linux) or
`netstat -ano | findstr :8080` (Windows) and stop it. Do not remap Nginx to another host
port: `FRONTEND_URL` assumes `8080`, so the page would load while the signed addresses of the
images kept pointing at the old port.

**A tool container keeps restarting**
Check `docker compose logs <tool>_tool`. The usual causes are RabbitMQ not being healthy yet
(it recovers on its own) or the container being OOM-killed — increase Docker's memory limit.

**AI tools are very slow the first time**
Some models are downloaded or warmed up on first use. `Tools/models/yolov5su.pt` is committed,
but other weights are fetched at runtime — the first request needs network access.

**A video upload is rejected**
The response gives the reason: check the plan limits (free 60 s / 100 MB) and that the file
is a valid MP4, MOV or WebM. Videos must go to `POST /:user/:project/video`; the image
endpoint rejects them.

**A video stays at 0% or never finishes**
Each `video_tool` processes one video at a time and there is one by default (`VIDEO_WORKERS`). Check
`docker compose logs -f video_tool` and the depth of `video_queue` in RabbitMQ.

**`expand_ai` fails**
It depends on `generative-mock` being healthy. Check <http://localhost:7860> and
`docker compose logs generative-mock`.

**Login works, then every request returns 401**
`JWT_SECRET_KEY` differs between `users`, `api_gateway` and `ws_gateway`: one of them was not
recreated after a change in `.env`. Run `docker compose up -d` and `docker compose restart nginx`.

**Everything is broken after pulling new code**
Rebuild from a clean slate:

```bash
docker compose down -v
docker compose build --no-cache
docker compose up
```

**Out of disk space**
`docker system prune -a --volumes` reclaims unused images and volumes — it also **deletes your
local data**, so use it deliberately.

---

## 👥 Authors

PictuRAS is a cumulative effort of several generations of students of _Requisitos e Arquitetura
de Software_ at the **University of Minho**, from the original 2024/2025 implementation to the
current year. The full history — who contributed what, and when — is in
[AUTHORS.md](AUTHORS.md). Add your group there as you start working on the project.

The latest contributions, from 2026/2027 (Phase 1), are:

### Video support — Group PL1-G4, 2026/2027

Contributed video support as an MVP: video upload with validation and per-plan limits, the
`video_tool` ffmpeg worker, the video-only `trim` and `speed` tools, and the frontend for video
upload, playback and editing:

- **PG61468** — José Nuno Fernandes do Vale Taveira Campelo
- **PG62409** — Martim Pereira Ribeiro
- **PG63966** — Gonçalo José Vieira de Castro
- **PG64019** — Pedro Miguel Cardoso Ribeiro

### Phase 1 ideas — Groups PL2-G5 and PL5-G6, 2026/2027

Automatic subtitles and frame extraction were adapted by the lecturers from these groups'
Phase 1 submissions (see [Video Tools](#-video-tools)); they are not wholesale imports.

**PL2-G5** — automatic subtitles with local Faster-Whisper, speech/no-audio handling, and
interval-based frame sampling with bounded output:

- **PG63933** — Cláudio Rafael Oliveira Ferreira
- **PG63948** — Diogo Linhares Campos
- **PG64003** — Marco António Ferreira Abreu
- **PG64010** — Nelson Daniel Araújo Sousa

**PL5-G6** — count-based PNG/JPEG frame extraction, frame manifests with timestamps and atomic
output:

- **PG64011** — Nuno Daniel Abreu da Silva
- **PG64042** — Vicente Alexandre Fernandes da Silva
- **PG64044** — Vítor Hugo Inácio Mina
- **PG65418** — João Pedro Belece Bernardo

---

## 📄 License

This project is licensed under the **Creative Commons
Attribution-NonCommercial-ShareAlike 4.0 International License** (CC BY-NC-SA 4.0).
See [LICENSE](LICENSE).

### What this means

- ✅ **Share** — copy and redistribute the material in any medium or format
- ✅ **Adapt** — remix, transform and build upon the material
- ✅ **Attribution** — you must give appropriate credit to the original authors
- ❌ **Commercial Use** — not permitted without explicit consent from all authors
- ✅ **Share Alike** — derivative works must be distributed under the same license

### For contributors

- New students and contributors are welcome.
- All contributions must maintain the same license terms.
- Commercial use requires explicit consent from all original authors.
- Any derivative work must be shared under the same license.

---

## 🤝 Contributing

1. Fork or branch from `main`.
2. Create a feature branch: `git checkout -b feature/<short-description>`.
3. Make your changes and keep the commits small and descriptive.
4. Test locally with `docker compose up --build` before pushing.
5. Open a pull request describing **what** changed and **why**.

Please do **not** commit `node_modules/`, generated images, database dumps or new secrets —
`.gitignore` already covers most of these.

---

## 📞 Support

- Open an issue in this repository for bugs and questions about the code base.
- Use the official university channels for anything related to the curricular unit.
- Follow the academic guidelines for collaborative work and attribution.

---

**PictuRAS** — Empowering creativity through intelligent image editing.
