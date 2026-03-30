# Agents

## Commands

- `pnpm test`: Run tests, check formatting and linting.
- `pnpm fix`: Fix formatting and linting issues.

## Code conventions

- Node.js is the runtime environment for this project. Other runtimes like Deno are NOT supported.
- The database used in the project is SQLite. Use its dialect in queries.
- The HTTP framework used is Hono.
- The project uses TypeScript. Ensure type safety in your code.
- The app is a server rendered web application.
- Use modern JavaScript and Node.js features.
- Prefer using async/await for asynchronous operations.
- Prefer native Node.js modules and features over third-party libraries when possible.
- The templates are written with Handlebars. Prefer using Mustache syntax instead of Handlebars extensions.

## Workflow

- Run `pnpm test` to verify code
- Run `pnpm fix` to fix formatting and linting issues
