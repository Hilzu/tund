# tund

A small, self-hosted web application for tracking working hours. You log hours
against hour codes on a monthly calendar and export a month to Excel.

- Log hours per day against an hour code, with an optional description
- Repeat an entry on every weekday until a chosen date
- See a monthly calendar and a per-code summary of hours
- Export a month's entries as an Excel file
- Several users, each with their own entries

The user interface is in Finnish.

tund is server-rendered with [Hono](https://hono.dev/) and stores its data in
SQLite through Node.js's built-in `node:sqlite`. There is no build step.

## Running with Docker Compose

[`compose.yaml`](compose.yaml) runs two containers that share a data volume:

- `web` serves the application on `127.0.0.1:8863`.
- `scheduler` runs a daily job that deletes old sessions, optimizes the
  database and writes a compressed backup to `HOST_BACKUP_DIR` (`./backups` by
  default).

1. Create a `.env` file next to `compose.yaml`:

   ```sh
   # The public URL users open in their browser
   ORIGIN=https://tund.example.com
   # A random secret that signs session cookies
   COOKIE_SECRET=<output of: openssl rand -base64 32>
   # Optional: where the scheduler writes backups on the host
   HOST_BACKUP_DIR=./backups
   ```

2. Start the containers:

   ```sh
   APP_REVISION="$(git rev-parse HEAD)" docker compose up -d --build
   ```

3. Put a reverse proxy that terminates TLS in front of port 8863. Session
   cookies are marked `Secure` when `ORIGIN` uses `https:`.

4. On a fresh install, create the first administrator inside the `web`
   container. Sign in with that account and open **Hallinta** to add users,
   projects, and billing codes:

   ```sh
   docker compose exec web node src/cli/create-user.ts --username admin --password 'change-me' --admin
   ```

## Health and deployed version

`GET /health` requires no authentication and returns uncached JSON:

```json
{
  "status": "ok",
  "version": "0.0.0",
  "revision": "<Git commit SHA supplied at build time>"
}
```

The endpoint runs a lightweight SQLite query. It returns HTTP 200 when the
query succeeds, or HTTP 503 with `"status": "error"` when it fails. Database
error details are logged on the server, not included in the response.

After updating the deployment checkout, rebuild with the `APP_REVISION`
command above, then verify the running version:

```sh
curl --fail-with-body https://tund.example.com/health
```

When upgrading from a build that used Hono 4, users must sign in again.
Hono 5 does not accept existing signed session cookies. Keep the same
`COOKIE_SECRET`; stored time entries are unaffected.

`version` comes from `package.json`; `revision` identifies the deployed source
commit. Builds without `APP_REVISION` report `"revision": "unknown"`. For
direct Docker builds, pass `--build-arg APP_REVISION="$(git rev-parse HEAD)"`;
outside Docker, set the `APP_REVISION` environment variable when starting Node.
The revision describes the commit only; deploy from a clean checkout.

Compose checks `/health` from inside the `web` container every 30 seconds, and
`docker compose ps` shows the container as `healthy` or `unhealthy`. Docker
does not restart a container just because it is unhealthy; the restart policy
only applies when the process exits.

## Local development

Requirements: Node.js 26 or newer and pnpm 12. The exact versions are in
[`.tool-versions`](.tool-versions).

```sh
pnpm install
cp example.env .env
# Set COOKIE_SECRET in .env, for example to the output of: openssl rand -base64 32
pnpm dev
```

The application is then at <http://localhost:8863>. The database is created at
`resources/database/db.sqlite` and migrated on startup.

## Managing users, projects, and billing codes

Start the application once to create or migrate the database. Accounts that
already exist when the admin migration runs become administrators. On a fresh
install, create the first administrator with the `--admin` flag:

```sh
pnpm cli:create-user --username admin --password 'change-me' --admin
```

Sign in as the administrator and open **Hallinta** (Management) from the home
page. Use the separate tabs to view existing users, projects, and billing
codes and add new ones. Users created here have standard access. The user's
start date sets the first month they can select. To create standard users
with the CLI, omit `--admin` and
optionally pass `--start-date YYYY-MM-DD` (defaults to today).

Each billing code belongs to one project and is available to all users for
time tracking. Projects use the existing `customer` table, so existing
customers and codes remain available without re-entering them.

`cli:run-sql --file <path>` runs the statements in a SQL file instead. In the
Docker containers, run the scripts with `node src/cli/run-sql.ts` instead of
`pnpm`.

## Configuration

Settings are read from environment variables.

| Variable           | Required | Default                          | Description                                              |
| ------------------ | -------- | -------------------------------- | -------------------------------------------------------- |
| `NODE_ENV`         | yes      |                                  | `development`, `production` or `test`                    |
| `PORT`             | yes      |                                  | Port the HTTP server listens on                          |
| `ORIGIN`           | yes      |                                  | Public URL of the application, used for cookies and CSRF |
| `COOKIE_SECRET`    | yes      |                                  | Base64-encoded secret used to sign session cookies       |
| `APP_ENV`          | no       | `development`                    | `local`, `development` or `production`                   |
| `DATABASE_FILE`    | no       | `./resources/database/db.sqlite` | Path to the SQLite database                              |
| `BACKUP_DIRECTORY` | no       | `./backups`                      | Where the daily cleanup writes database backups          |
| `LOG_TIMESTAMP`    | no       | `true`                           | Whether log lines include a timestamp                    |
| `APP_REVISION`     | no       | `unknown`                        | Git commit SHA reported by `/health`                     |

The Docker image sets `NODE_ENV`, `PORT` and `DATABASE_FILE`.

## Scripts

```sh
# Run the development server and the TypeScript watcher
pnpm dev
# Run tests, type checks, linting and formatting checks
pnpm test
# Run only the Node.js test suite
pnpm test-node
# Run the browser tests (install Chromium first with `pnpm exec playwright install chromium`)
pnpm test-e2e
# Fix formatting and lint problems
pnpm fix
# Run in production mode
pnpm start
```

`pnpm test:lint` runs ESLint, including the recommended JSX accessibility rules
for `src/views/`, and fails on warnings. `pnpm test:types` also checks browser
scripts in `public/` with DOM types and without Node globals.

Conventions for contributors and coding agents are in [`AGENTS.md`](AGENTS.md).

## License

Copyright (C) 2026 Santeri Hiltunen

tund is free software: you can redistribute it and/or modify it under the terms
of the GNU Affero General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later
version. See [`LICENSE`](LICENSE) for the full text.

If you run a modified version of tund as a network service, the AGPL requires
you to offer its source code to the users of that service. Every page links to
the source in its footer, so change `sourceCodeURL` in
[`src/views/layout.tsx`](src/views/layout.tsx) to point at your version's
source.
