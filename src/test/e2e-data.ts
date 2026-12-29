// Data seeded by `e2e-server.ts`. Browser tests and agents using
// playwright-cli rely on these values, so keep them stable.

/** Every seeded and test user starts here, so months from then on can be chosen. */
export const e2eUserStartDate = "2026-01-01";

/**
 * Signs in to the browser-test server for manual and agent testing. It is an
 * administrator so the management pages can be tried as well.
 */
export const e2eDemoUser = {
  username: "demo",
  password: "demo-password",
  isAdmin: true,
};

export const e2eCodes = [
  { codeID: 1, codeText: "PROJECT", label: "Project work" },
  { codeID: 2, codeText: "INTERNAL", label: "Internal work" },
] as const;
