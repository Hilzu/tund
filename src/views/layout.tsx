import { raw } from "hono/html";
import type { Child } from "hono/jsx";

// The AGPL requires offering the source code to users of the service. If you
// run a modified version, point this at the source of that version.
export const sourceCodeURL = "https://github.com/Hilzu/tund";

interface LayoutProps {
  errors?: readonly string[] | undefined;
  children?: Child;
}

export const Layout = ({ errors = [], children }: LayoutProps) => (
  <>
    {raw("<!DOCTYPE html>")}
    <html lang="fi">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="dark light" />
        <link rel="icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="stylesheet" href="/static/pico.min.css" />
        <link rel="stylesheet" href="/static/pico.colors.min.css" />
        <link rel="stylesheet" href="/static/styles.css" />
        <title>Tund tuntikirjaus</title>
      </head>
      <body>
        {errors.map((error) => (
          <section class="error-message container-fluid">{error}</section>
        ))}
        {children}
        <footer class="site-footer container-fluid">
          <small>
            <a href={sourceCodeURL}>Lähdekoodi</a> (AGPL-3.0)
          </small>
        </footer>
      </body>
    </html>
  </>
);
