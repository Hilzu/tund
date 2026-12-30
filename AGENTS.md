# AGENTS.md

## Project

`tund` is a server-rendered time-tracking web application.

- Runtime: Node.js 26 (LTS)
- Package manager: pnpm 12
- Language: strict TypeScript using native type stripping
- HTTP framework: Hono
- Database: SQLite through `node:sqlite`
- Views: Hono JSX (`.tsx`), transformed at load time by `src/tsx-loader.ts` using `oxc-transform`; there is no build step. The app starts from `src/index.ts` (package `main`), which registers the loader before loading `src/main.ts`
- Tests: `node:test`; browser tests with Playwright

## Repository structure

- `src/app/`: Hono routes and request handling
- `src/db/`: SQLite access and schema
- `src/middleware/`: Hono middleware
- `src/service/`: application and domain services
- `src/cli/`: command-line entry points
- `src/views/`: Hono JSX page and partial components
- `public/`: static assets
- `e2e/`: Playwright browser tests (`*.spec.ts`) and their fixtures

Place new code in the layer that already owns the relevant behavior. Follow adjacent code before introducing a new abstraction.

## Commands

- `pnpm test`: Run tests, type checking, linting, and formatting checks.
- `pnpm test-node`: Run the Node.js test suite.
- `pnpm test-e2e`: Run the Playwright browser tests. Needs Chromium from `pnpm exec playwright install chromium`.
- `pnpm e2e-server`: Start the browser-test server on `http://localhost:8864` with a fresh seeded database.
- `pnpm test:types`: Run TypeScript checks.
- `pnpm test:lint`: Run ESLint.
- `pnpm test:format`: Check formatting.
- `pnpm fix`: Apply Prettier and ESLint fixes.
- `pnpm dev`: Start the development server and TypeScript watcher.

## Implementation conventions

- Use Node.js APIs; do not add support for Deno or other runtimes.
- Preserve strict TypeScript safety. Avoid `any`, unsafe assertions, and suppressions unless they are justified.
- Include `.ts` extensions in relative imports.
- Use `node:` prefixes for built-in modules.
- Use type-only imports and exports where applicable.
- Prefer native Node.js features over dependencies. Add a dependency only when it provides clear value that would be costly to implement locally.
- Use async/await for asynchronous work. Do not make synchronous SQLite operations artificially asynchronous.
- Use the shared logger instead of `console`.
- Keep route handlers small; move reusable domain logic into `src/service/` and persistence into `src/db/`.
- Use parameterized SQLite queries. Never interpolate untrusted input into SQL strings.
- Use SQLite syntax and preserve foreign-key and transaction behavior.
- Change the schema only by adding the next numbered file to `src/db/migrations/` (for example `0003_add_project.sql`); never edit a migration that has been deployed. Migrations run in order at startup, each in its own transaction with foreign keys off, and the applied number is kept in `PRAGMA user_version`. Rebuild tables when constraints change, following SQLite's table rebuild procedure.
- Keep view components presentational: prepare data in routes and services, and pass it to views as typed props. Reuse existing components such as `FormInput` and `FormSelect`.
- Use JSX only in `.tsx` files under `src/views/`. Routes call page components as functions, for example `c.html(LoginPage(props))`.
- Keep client-side scripts in `public/static/` rather than inline in views.
- Validate untrusted input at the application boundary.
- Represent calendar dates as `Temporal.PlainDate` and months as `Temporal.PlainYearMonth`. Convert them to `YYYY-MM-DD` and `YYYY-MM` strings only when reading or writing SQLite, logging, or passing them to views, and parse input with the schemas in `src/service/date.ts`. Client scripts in `public/static/` keep using `Date`, because not every browser supports Temporal.
- Add or update `node:test` coverage for behavior changes and bug fixes. For logic over dates and other wide input ranges, add property-based tests with `forAll` from `src/test/property.ts`; a failure prints a `PROPERTY_SEED` that reproduces it.
- `assert.deepEqual` treats any two Temporal objects as equal, so compare their `toString()` values or use `.equals()`.

## Browser testing

- Playwright starts `pnpm e2e-server`, which runs the app with `src/test/e2e.env` on a fresh `resources/database/e2e.sqlite` seeded from `src/test/e2e-data.ts`. Locally it reuses a server that is already running on that port.
- Import `test` and `expect` from `e2e/fixtures.ts`. The `user` fixture creates a new user for each test, and `loggedInUser` also logs that user in, so tests stay isolated when run in parallel. `loggedInAdmin` logs in a new administrator for tests of the management pages.
- Add browser tests for behavior that needs a real browser: client scripts in `public/static/`, navigation, forms and downloads. Keep request and validation details in `node:test`.
- Prefer role and label locators, which also check that the page is accessible.
- To inspect or try the app in a browser, start `pnpm e2e-server` in the background and use `pnpm exec playwright-cli` (see the `playwright-cli` skill). Log in as `demo` with password `demo-password`; this account is an administrator, so it can also open the management pages under `/admin`. `.playwright/cli.config.json` makes the CLI use Playwright's Chromium.

## Workflow

1. Read the relevant implementation, tests, and neighboring modules before editing.
2. Make the smallest coherent change that satisfies the request.
3. Preserve existing behavior unless the task explicitly changes it.
4. Run focused checks while developing when practical.
5. Run `pnpm test` before finishing, and `pnpm test-e2e` when the change affects views, routes or client scripts.
6. If checks report fixable formatting or lint problems, run `pnpm fix`, review the resulting diff, and rerun `pnpm test`.

Do not modify unrelated files or reformat unrelated code.

## Completion criteria

A change is complete when:

- The requested behavior is implemented.
- Relevant tests cover the change.
- `pnpm test` passes.
- No secrets, local database files, generated artifacts, or unrelated changes are included.
- The final report states what changed and which validation was run.
