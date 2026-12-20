import test from "node:test";
import assert from "node:assert/strict";
import { getTokenExpiry, isTokenExpired } from "../src/services/tokenExpiry.js";

function tokenWithPayload(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `header.${encoded}.signature`;
}

test("reads JWT expiration from a base64url payload", () => {
  assert.equal(getTokenExpiry(tokenWithPayload({ exp: 1_800_000_000 })), 1_800_000_000_000);
});

test("detects expired and valid JWTs at the expiration boundary", () => {
  const token = tokenWithPayload({ exp: 100 });
  assert.equal(isTokenExpired(token, 99_999), false);
  assert.equal(isTokenExpired(token, 100_000), true);
});

test("rejects malformed tokens and payloads without a valid expiration", () => {
  assert.equal(getTokenExpiry("not-a-jwt"), null);
  assert.equal(getTokenExpiry(tokenWithPayload({ sub: "user-id" })), null);
  assert.equal(getTokenExpiry(tokenWithPayload({ exp: "1800000000" })), null);
  assert.equal(isTokenExpired("not-a-jwt"), true);
});
