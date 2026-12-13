import assert from "node:assert/strict";
import { test } from "node:test";
import { redactSecrets } from "./redact.js";

test("redactSecrets hides connection strings and token assignments", () => {
  const input =
    "connect failed postgres://arcade:super-secret@postgres:5432/arcadehub token=abc123 password: hunter2";
  const output = redactSecrets(input);

  assert.equal(output.includes("super-secret"), false);
  assert.equal(output.includes("abc123"), false);
  assert.equal(output.includes("hunter2"), false);
  assert.match(output, /postgresql:\/\/\[redacted\]/);
  assert.match(output, /token=\[redacted\]/);
  assert.match(output, /password: \[redacted\]/);
});
