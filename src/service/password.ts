import { argon2Sync, randomBytes } from "node:crypto";

export const hashPassword = (
  password: string,
  salt = randomBytes(18),
): string => {
  // https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id
  const inputs = { memory: 47104, passes: 1, parallelism: 1, tagLength: 30 };
  const hash = argon2Sync("argon2id", {
    ...inputs,
    message: password.normalize(),
    nonce: salt,
  });
  // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
  const paramString = `m=${inputs.memory},t=${inputs.passes},p=${inputs.parallelism},l=${inputs.tagLength}`;
  return `$argon2id$v=19$${paramString}$${salt.toString("base64")}$${hash.toString("base64")}`;
};

// Dummy invalid hash to use when user is not found to prevent timing attacks
const invalidHash =
  "$argon2id$v=19$m=47104,t=1,p=1,l=30$q2wZpy8qTkqZRmF8PaOpDxpa$fN4r74o4RoIsvLi8KF/79Gr7ltF1z3B1l6oKQrlP";

interface VerifyPasswordParams {
  passwordToVerify: string;
  savedHashedPassword: string | undefined;
}

export const verifyPassword = ({
  passwordToVerify,
  savedHashedPassword,
}: VerifyPasswordParams): boolean => {
  const [, algorithm, _version, params, saltB64, hashB64] = (
    savedHashedPassword ?? invalidHash
  ).split("$");
  if (algorithm !== "argon2id")
    throw new Error(
      `Unsupported password hashing algorithm: ${String(algorithm)}`,
    );
  if (!saltB64 || !hashB64) throw new Error(`Invalid password hash format`);
  if (params !== "m=47104,t=1,p=1,l=30")
    throw new Error(
      `Unsupported password hashing parameters: ${String(params)}`,
    );

  const salt = Buffer.from(saltB64, "base64");
  const computedHash = hashPassword(passwordToVerify, salt);
  return computedHash === savedHashedPassword;
};
