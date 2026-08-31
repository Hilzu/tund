import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashPassword, verifyPassword } from "./password.ts";

const salt = Buffer.alloc(18, 7);

await describe("password hashing", async () => {
  await it("creates a verifiable Argon2id hash", () => {
    const hash = hashPassword("secret", salt);

    assert.match(hash, /^\$argon2id\$v=19\$m=47104,t=1,p=1,l=30\$/);
    assert.equal(
      verifyPassword({
        passwordToVerify: "secret",
        savedHashedPassword: hash,
      }),
      true,
    );
    assert.equal(
      verifyPassword({
        passwordToVerify: "incorrect",
        savedHashedPassword: hash,
      }),
      false,
    );
  });

  await it("normalizes Unicode before hashing", () => {
    assert.equal(hashPassword("é", salt), hashPassword("e\u0301", salt));
  });

  await it("performs a safe failed verification for an unknown user", () => {
    assert.equal(
      verifyPassword({
        passwordToVerify: "secret",
        savedHashedPassword: undefined,
      }),
      false,
    );
  });

  await it("rejects unsupported algorithms and parameters", () => {
    assert.throws(
      () =>
        verifyPassword({
          passwordToVerify: "secret",
          savedHashedPassword: "$argon2i$v=19$m=47104,t=1,p=1,l=30$salt$hash",
        }),
      /Unsupported password hashing algorithm/,
    );
    assert.throws(
      () =>
        verifyPassword({
          passwordToVerify: "secret",
          savedHashedPassword: "$argon2id$v=19$m=1,t=1,p=1,l=30$salt$hash",
        }),
      /Unsupported password hashing parameters/,
    );
  });

  await it("rejects malformed hashes", () => {
    assert.throws(
      () =>
        verifyPassword({
          passwordToVerify: "secret",
          savedHashedPassword: "$argon2id$v=19$m=47104,t=1,p=1,l=30",
        }),
      /Invalid password hash format/,
    );
  });
});
