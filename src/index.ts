// Application entry point. The `.tsx` loader must be registered before any
// module that imports a view is loaded, so the server is imported dynamically.
import "./tsx-loader.ts";

await import("./main.ts");
