import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FormInput, FormSelect } from "./form.tsx";
import { Layout, sourceCodeURL } from "./layout.tsx";
import { LoginPage } from "./login.tsx";

await describe("form views", async () => {
  await it("escapes input values and omits error attributes when valid", async () => {
    const html = String(
      await FormInput({
        id: "description",
        name: "description",
        label: "Kuvaus",
        type: "text",
        value: '"><script>alert(1)</script>',
      }),
    );

    assert.match(html, /value="&quot;&gt;&lt;script&gt;alert\(1\)/);
    assert.doesNotMatch(html, /<script>/);
    assert.doesNotMatch(html, /aria-invalid/);
    assert.doesNotMatch(html, /<small/);
  });

  await it("links field errors to the input", async () => {
    const html = String(
      await FormInput({
        id: "hours",
        name: "hours",
        label: "Tunnit",
        type: "number",
        errors: ["Vähintään 0.1 tuntia", "Liian suuri"],
      }),
    );

    assert.match(html, /aria-invalid="true"/);
    assert.match(html, /aria-describedby="hours-error"/);
    assert.match(
      html,
      /<small id="hours-error">Vähintään 0.1 tuntia. Liian suuri.<\/small>/,
    );
  });

  await it("only marks login fields invalid when there are errors to show", async () => {
    const html = String(
      await LoginPage({
        fieldErrors: {
          username: { errors: [] },
          password: { errors: ["Salasana vaaditaan"] },
        },
      }),
    );

    assert.match(html, /<input[^>]*id="username"(?![^>]*aria-invalid)[^>]*>/);
    assert.doesNotMatch(html, /id="username-error"/);
    assert.match(
      html,
      /id="password"[^>]*aria-invalid="true" aria-describedby="password-error"/,
    );
    assert.match(
      html,
      /<small id="password-error">Salasana vaaditaan.<\/small>/,
    );
  });

  await it("marks the selected option", async () => {
    const html = String(
      await FormSelect({
        id: "month-select",
        name: "month",
        label: "Kuukausi",
        options: [
          { value: "2026-10", label: "lokakuu" },
          { value: "2026-11", label: "marraskuu", selected: true },
        ],
      }),
    );

    assert.match(html, /<option value="2026-10">lokakuu<\/option>/);
    assert.match(
      html,
      /<option value="2026-11" selected="">marraskuu<\/option>/,
    );
  });

  await it("starts the layout with the HTML doctype", async () => {
    const html = String(await Layout({}));

    assert.match(html, /^<!DOCTYPE html><html lang="fi">/);
  });

  await it("links to the source code in the layout footer", async () => {
    const html = String(await Layout({}));

    assert.match(
      html,
      new RegExp(
        `<footer class="site-footer container-fluid"><small><a href="${sourceCodeURL}">Lähdekoodi</a> \\(AGPL-3\\.0\\)</small></footer></body>`,
      ),
    );
  });

  await it("escapes page-level errors in the layout", async () => {
    const html = String(
      await Layout({ errors: ["<b>Tuntematon</b> toiminto"] }),
    );

    assert.match(
      html,
      /<section class="error-message container-fluid">&lt;b&gt;Tuntematon&lt;\/b&gt; toiminto<\/section>/,
    );
  });
});
