import { argon2, argon2Sync, randomBytes, timingSafeEqual } from "node:crypto";

// https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id
const inputs = { memory: 47104, passes: 1, parallelism: 1, tagLength: 30 };

export const hashPassword = (
  password: string,
  salt = randomBytes(18),
): string => {
  const hash = argon2Sync("argon2id", {
    ...inputs,
    message: password.normalize(),
    nonce: salt,
  });
  return encodeHash(salt, hash);
};

const encodeHash = (salt: Buffer, hash: Buffer): string => {
  // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
  const paramString = `m=${inputs.memory},t=${inputs.passes},p=${inputs.parallelism},l=${inputs.tagLength}`;
  return `$argon2id$v=19$${paramString}$${salt.toString("base64")}$${hash.toString("base64")}`;
};

const computeHash = (password: string, salt: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    argon2(
      "argon2id",
      { ...inputs, message: password.normalize(), nonce: salt },
      (error, hash) => {
        if (error) reject(error);
        else resolve(hash);
      },
    );
  });

export const hashPasswordAsync = async (password: string): Promise<string> => {
  const salt = randomBytes(18);
  return encodeHash(salt, await computeHash(password, salt));
};

// Dummy invalid hash to use when user is not found to prevent timing attacks
const invalidHash =
  "$argon2id$v=19$m=47104,t=1,p=1,l=30$q2wZpy8qTkqZRmF8PaOpDxpa$fN4r74o4RoIsvLi8KF/79Gr7ltF1z3B1l6oKQrlP";

interface VerifyPasswordParams {
  passwordToVerify: string;
  savedHashedPassword: string | undefined;
}

export const verifyPassword = async ({
  passwordToVerify,
  savedHashedPassword,
}: VerifyPasswordParams): Promise<boolean> => {
  const [, algorithm, version, params, saltB64, hashB64] = (
    savedHashedPassword ?? invalidHash
  ).split("$");
  if (algorithm !== "argon2id")
    throw new Error(
      `Unsupported password hashing algorithm: ${String(algorithm)}`,
    );
  if (!saltB64 || !hashB64) throw new Error(`Invalid password hash format`);
  if (version !== "v=19" || params !== "m=47104,t=1,p=1,l=30")
    throw new Error(
      `Unsupported password hashing parameters: ${String(params)}`,
    );

  const salt = Buffer.from(saltB64, "base64");
  const computedHash = await computeHash(passwordToVerify, salt);
  const expectedHash = Buffer.from(hashB64, "base64");
  return (
    savedHashedPassword !== undefined &&
    computedHash.length === expectedHash.length &&
    timingSafeEqual(computedHash, expectedHash)
  );
};
