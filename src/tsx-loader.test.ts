import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { transformTsx } from "./tsx-loader.ts";

await describe("transformTsx", async () => {
  await it("compiles JSX with the Hono JSX runtime", () => {
    const code = transformTsx(
      "/views/example.tsx",
      "export const Example = ({ name }: { name: string }) => <p>{name}</p>;",
    );

    assert.match(code, /from "hono\/jsx\/jsx-runtime"/);
    assert.doesNotMatch(code, /: string/);
    assert.match(code, /sourceMappingURL=data:application\/json;base64,/);
  });

  await it("keeps value imports that are not used as values", () => {
    const code = transformTsx(
      "/views/example.tsx",
      [
        'import type { Child } from "hono/jsx";',
        'import { sideEffect } from "./side-effect.ts";',
        "export const Example = (props: { children: Child }) => <div />;",
      ].join("\n"),
    );

    assert.doesNotMatch(code, /from "hono\/jsx";/);
    assert.match(code, /from "\.\/side-effect\.ts"/);
  });

  await it("loads .tsx modules imported with a query string and hash", async () => {
    const url = new URL("./views/layout.tsx?reload=1#layout", import.meta.url);
    const module: unknown = await import(url.href);

    assert.ok(
      typeof module === "object" &&
        module !== null &&
        "Layout" in module &&
        typeof module.Layout === "function",
    );
  });

  await it("reports syntax errors with the file name", () => {
    assert.throws(
      () =>
        transformTsx(
          "/views/broken.tsx",
          "export const Broken = () => <main><section></main>;",
        ),
      (error: unknown) =>
        error instanceof SyntaxError &&
        error.message.includes("/views/broken.tsx") &&
        error.message.includes("section"),
    );
  });
});
