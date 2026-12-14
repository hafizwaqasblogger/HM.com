import crypto from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

/**
 * Generates a cryptographically secure random opaque token (hex).
 */
export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

/**
 * Computes SHA-256 hex digest for storing session/reset tokens safely.
 */
export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Hashes a plaintext password using Node's scrypt with per-password salt.
 */
export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(
      password,
      salt,
      KEY_LEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derived) => {
        if (err) return reject(err);
        resolve(`scrypt$${salt}$${derived.toString("hex")}`);
      }
    );
  });
}

/**
 * Verifies a plaintext password against a stored scrypt hash in constant time.
 */
export function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
      return resolve(false);
    }
    const [, salt, hashHex] = parts;
    if (!salt || !hashHex) {
      return resolve(false);
    }
    const expected = Buffer.from(hashHex, "hex");
    crypto.scrypt(
      password,
      salt,
      expected.length,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derived) => {
        if (err) return resolve(false);
        if (derived.length !== expected.length) return resolve(false);
        resolve(crypto.timingSafeEqual(derived, expected));
      }
    );
  });
}

let cachedFallbackKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  const configured = process.env.APP_ENCRYPTION_KEY?.trim();
  if (configured && configured.length >= 32) {
    return crypto.createHash("sha256").update(configured, "utf8").digest();
  }
  const sessionFallback = process.env.SESSION_COOKIE_SECRET?.trim();
  if (sessionFallback && sessionFallback.length >= 32) {
    return crypto.createHash("sha256").update(sessionFallback, "utf8").digest();
  }
  // In local dev without explicit env key, derive a stable process key from a deterministic machine/workspace fallback
  // and warn loudly; production deployments must always configure APP_ENCRYPTION_KEY.
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_EPHEMERAL_KEYS) {
    throw new Error(
      "APP_ENCRYPTION_KEY must be set (32+ characters) in production."
    );
  }
  if (!cachedFallbackKey) {
    cachedFallbackKey = crypto
      .createHash("sha256")
      .update(`hm-com-local-dev-key:${process.cwd()}`, "utf8")
      .digest();
  }
  return cachedFallbackKey;
}

/**
 * Encrypts sensitive secrets (e.g., user AI provider API keys) using AES-256-GCM.
 */
export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `aes256gcm:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts AES-256-GCM ciphertext stored in database.
 */
export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== "aes256gcm") {
    throw new Error("Invalid encrypted secret format");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 4) return "****";
  return `...${trimmed.slice(-4)}`;
}
