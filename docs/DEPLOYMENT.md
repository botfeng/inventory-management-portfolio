# Deployment

The original engineering checkout contains Docker Compose and Nginx configuration for a cloud VM, plus a Tencent COS storage adapter. Production-specific files were excluded. The Compose example in this snapshot defines a local PostgreSQL deployment.

```mermaid
flowchart LR
  Browser --> Proxy[Nginx reverse proxy on cloud VM]
  Proxy --> App[Next.js standalone container]
  Scheduler[Container scheduler] --> App
  App --> Database[(PostgreSQL and persistent volume)]
  App --> Files[Upload and export volumes]
  App -. optional adapter .-> COS[Object storage]
```

## Isolated container example

With Docker Compose available, create an ignored `.env.container` in the repository root. The values below are configuration shapes. Replace both password occurrences with the same fresh URL-safe password and choose separate demo login credentials.

```dotenv
POSTGRES_USER=portfolio
POSTGRES_DB=portfolio
POSTGRES_PASSWORD=<replace>
DATABASE_URL=postgresql://portfolio:<replace>@db:5432/portfolio
RUN_SEED=true
SEED_ADMIN_USERNAME=<choose>
SEED_ADMIN_PASSWORD=<choose-at-least-12-characters>
STORAGE_DRIVER=local
SESSION_COOKIE_SECURE=false
```

Run `docker compose -f deploy/compose.example.yml up -d --build`. Set `RUN_SEED=false` immediately after the first successful initialization and reapply Compose. The entrypoint runs PostgreSQL migrations before serving. Check the local `/api/health` endpoint on port 3100. This Compose example is documented from the source and has a separate verification status in the [release review](RELEASE_REVIEW.md).

For an externally hosted environment, configure TLS and secure cookies, keep PostgreSQL private, provision storage and backups, disable seeding and keep AI and job credentials outside the image. The local example binds only to loopback.
