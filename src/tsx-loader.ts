/**
 * Registers a module loader hook that compiles `.tsx` files with Hono JSX.
 *
 * Node.js strips TypeScript types natively but cannot transform JSX, so this
 * hook transforms `.tsx` sources in memory when they are first imported. It
 * must be registered before any `.tsx` module is loaded: import it first and
 * load the rest of the application with a dynamic `import()`, or pass it to
 * Node.js with `--import`.
 */
import { readFileSync } from "node:fs";
import { registerHooks, setSourceMapsSupport } from "node:module";
import { fileURLToPath } from "node:url";
import { transformSync } from "oxc-transform";

export const transformTsx = (filename: string, source: string): string => {
  const result = transformSync(filename, source, {
    lang: "tsx",
    sourceType: "module",
    sourcemap: true,
    jsx: {
      runtime: "automatic",
      importSource: "hono/jsx",
      development: false,
    },
    // Match Node.js type stripping, which keeps every non-type import.
    typescript: { onlyRemoveTypeImports: true },
  });
  // `Severity` is a const enum, which cannot be imported with type stripping.
  const errors = result.errors.filter(
    (error) => (error.severity as string) === "Error",
  );
  if (errors.length > 0) {
    const messages = errors.map((error) => error.codeframe ?? error.message);
    throw new SyntaxError(
      `Failed to transform ${filename}:\n${messages.join("\n")}`,
    );
  }
  const sourceMap = Buffer.from(JSON.stringify(result.map)).toString("base64");
  return `${result.code}\n//# sourceMappingURL=data:application/json;base64,${sourceMap}\n`;
};

// Report `.tsx` line numbers in stack traces without a command-line flag.
setSourceMapsSupport(true);

registerHooks({
  load(url, context, nextLoad) {
    if (!url.startsWith("file:") || !url.endsWith(".tsx")) {
      return nextLoad(url, context);
    }
    const filename = fileURLToPath(url);
    return {
      format: "module",
      source: transformTsx(filename, readFileSync(filename, "utf8")),
      shortCircuit: true,
    };
  },
});
