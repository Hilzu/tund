/**
 * Registers a module loader hook that compiles `.tsx` files with Hono JSX.
 *
 * Node.js strips TypeScript types natively but cannot transform JSX, so this
 * hook transforms `.tsx` sources in memory when they are first imported. It
 * must be registered before any `.tsx` module is loaded, which is why the
 * application starts from `src/index.ts` and the tests load it with
 * `--import`.
 */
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
  if (!result.map) return result.code;
  const sourceMap = Buffer.from(JSON.stringify(result.map)).toString("base64");
  return `${result.code}\n//# sourceMappingURL=data:application/json;base64,${sourceMap}\n`;
};

const isTsxFileUrl = (url: string): boolean => {
  const { protocol, pathname } = new URL(url);
  return protocol === "file:" && pathname.endsWith(".tsx");
};

// Report `.tsx` line numbers in stack traces without a command-line flag.
setSourceMapsSupport(true);

registerHooks({
  load(url, context, nextLoad) {
    if (!isTsxFileUrl(url)) return nextLoad(url, context);
    // Read the source through the rest of the hook chain as an ES module, so
    // Node.js does not reject the unknown `.tsx` extension.
    const { source } = nextLoad(url, { ...context, format: "module" });
    if (source === undefined) {
      throw new Error(`No source loaded for ${url}`);
    }
    const text =
      typeof source === "string" ? source : new TextDecoder().decode(source);
    return {
      format: "module",
      source: transformTsx(fileURLToPath(url), text),
      shortCircuit: true,
    };
  },
});
