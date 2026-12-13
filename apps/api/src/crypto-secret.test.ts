import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { decryptSecret, encryptSecret, isEncryptedSecret } from "./crypto-secret.js";
import { ensureSecrets } from "./secrets.js";

test("encryptSecret round-trips and does not store plaintext", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "arcadehub-enc-"));
  try {
    await ensureSecrets(dir);
    const encrypted = await encryptSecret(dir, "re_test_FAKE_secret_value");
    assert.equal(isEncryptedSecret(encrypted), true);
    assert.equal(encrypted.includes("re_test_FAKE_secret_value"), false);
    assert.equal(await decryptSecret(dir, encrypted), "re_test_FAKE_secret_value");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
