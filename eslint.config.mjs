import js from "@eslint/js";
import { configs as tsConfigs } from "typescript-eslint";
import prettier from "eslint-config-prettier/flat";
import nodePlugin from "eslint-plugin-n";
import jsxA11y from "eslint-plugin-jsx-a11y-x";
import globals from "globals";
import { importX } from "eslint-plugin-import-x";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig(
  globalIgnores([
    "**/dist/",
    ".playwright-cli/",
    "blob-report/",
    "playwright-report/",
    "test-results/",
  ]),

  js.configs.recommended,

  // Rules enabled by this config in addition to recommended: https://typescript-eslint.io/rules/?=xrecommended-strict
  // Replace this with tsEslint.configs.recommendedTypeChecked, if you want to include recommended rules only
  tsConfigs.strictTypeChecked,

  // Rules enabled by this config: https://typescript-eslint.io/rules/?=stylistic
  // Remove this if you don't want to include stylistic rules
  tsConfigs.stylisticTypeChecked,

  importX.flatConfigs.recommended,
  importX.flatConfigs.typescript,

  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-exports": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/no-unused-expressions": [
        "error",
        { allowTaggedTemplates: true },
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "import-x/order": "error",
      "no-console": "error",
    },
  },
  {
    ignores: ["public/**/*.js"],
    extends: [nodePlugin.configs["flat/recommended"]],
    languageOptions: {
      globals: {
        ...globals.nodeBuiltin,
      },
    },
    rules: {
      "n/file-extension-in-import": ["error", "always"],
      // eslint-plugin-n cannot resolve the `.mjs` entry of @playwright/test
      // from TypeScript files. TypeScript still checks the import.
      "n/no-missing-import": ["error", { allowModules: ["@playwright/test"] }],
      "n/no-unsupported-features/node-builtins": [
        "error",
        {
          ignores: [
            "import.meta.main",
            "sqlite",
            "crypto.argon2Sync",
            "crypto.argon2",
            "module.registerHooks",
          ],
        },
      ],
      "n/prefer-node-protocol": "error",
    },
    settings: {
      n: {
        // Node loads TypeScript directly; no emitted extension mapping.
        typescriptExtensionMap: [],
      },
    },
  },
  {
    files: ["**/*.mjs", "**/*.cjs", "**/*.js"],
    ...tsConfigs.disableTypeChecked,
  },
  {
    files: ["public/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
  },
  {
    files: ["src/views/**/*.tsx"],
    extends: [jsxA11y.configs.recommended],
    settings: {
      "jsx-a11y-x": { attributes: { for: ["for"] } },
    },
  },
  prettier,
);
