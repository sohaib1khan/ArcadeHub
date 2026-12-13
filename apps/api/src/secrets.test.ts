import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { SECRET_FILES, ensureSecrets } from "./secrets.js";

test("ensureSecrets writes 32-byte keys and does not rotate them", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "arcadehub-secrets-"));
  try {
    const first = await ensureSecrets(dir);
    assert.deepEqual([...first.created].sort(), [...SECRET_FILES].sort());

    const original = await readFile(path.join(dir, "secrets", "master.key"));
    assert.equal(original.length, 32);

    for (const name of SECRET_FILES) {
      const info = await stat(path.join(dir, "secrets", name));
      assert.equal(info.mode & 0o777, 0o600);
      assert.equal(info.size, 32);
    }

    const directory = await stat(path.join(dir, "secrets"));
    assert.equal(directory.mode & 0o777, 0o700);

    const second = await ensureSecrets(dir);
    assert.deepEqual(second.created, []);
    const again = await readFile(path.join(dir, "secrets", "master.key"));
    assert.deepEqual(again, original);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ensureSecrets tightens a loose key without changing its bytes", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "arcadehub-secrets-"));
  try {
    await ensureSecrets(dir);
    const filePath = path.join(dir, "secrets", "game-token.key");
    const original = await readFile(filePath);
    await chmod(filePath, 0o644);

    await ensureSecrets(dir);

    const info = await stat(filePath);
    assert.equal(info.mode & 0o777, 0o600);
    assert.deepEqual(await readFile(filePath), original);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ensureSecrets refuses to overwrite a key of the wrong length", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "arcadehub-secrets-"));
  try {
    await ensureSecrets(dir);
    const filePath = path.join(dir, "secrets", "internal.key");
    await writeFile(filePath, Buffer.from("short"));

    await assert.rejects(() => ensureSecrets(dir), /internal\.key is 5 bytes/);
    assert.equal((await readFile(filePath)).toString(), "short");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
