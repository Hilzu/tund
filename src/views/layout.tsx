import { raw } from "hono/html";
import type { Child } from "hono/jsx";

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
      </body>
    </html>
  </>
);
