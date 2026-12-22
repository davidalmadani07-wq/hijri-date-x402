// The money path of the paid route, against a stand-in facilitator that counts what it is asked to settle.
// Offline: nothing leaves this machine, nothing is signed.
import test from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import express from "express";
import { LIFETIME_SECONDS, ROUTE, createRoutes } from "../src/routes.mjs";

const USDC = {
  "stellar:testnet": "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  "stellar:pubnet": "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
};

function standInFacilitator(network) {
  const calls = { verify: 0, settle: 0 };
  const payer = Keypair.random().publicKey();
  return {
    calls,
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: "exact", network, extra: { areFeesSponsored: true } }], extensions: [], signers: {} };
    },
    async verify() {
      calls.verify += 1;
      return { isValid: true, payer };
    },
    async settle() {
      calls.settle += 1;
      return { success: true, transaction: "stand-in-transaction", network, payer };
    },
  };
}

async function withSeller(network, run) {
  const payTo = Keypair.random().publicKey();
  const facilitator = standInFacilitator(network);
  const app = express().use(createRoutes({ facilitatorClient: facilitator, network, payTo })); // as server.mjs does
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${server.address().port}${ROUTE}`;
  try {
    await run({ url, payTo, facilitator });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function challenge(url) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal(response.status, 402);
  return decodePaymentRequiredHeader(response.headers.get("payment-required"));
}

async function pay(url, required, body, contentType = "application/json") {
  const payload = { x402Version: 2, accepted: required.accepts[0], resource: required.resource, payload: { transaction: "AAAA" } };
  return fetch(url, {
    method: "POST",
    headers: { "content-type": contentType, "payment-signature": encodePaymentSignatureHeader(payload) },
    body,
  });
}

for (const network of ["stellar:testnet", "stellar:pubnet"]) {
  test(`${network}: the 402 asks for the configured payTo, network, USDC and lifetime`, async () => {
    await withSeller(network, async ({ url, payTo, facilitator }) => {
      const required = await challenge(url);
      assert.equal(required.accepts.length, 1);
      const [offer] = required.accepts;
      assert.equal(offer.scheme, "exact");
      assert.equal(offer.network, network);
      assert.equal(offer.payTo, payTo);
      assert.equal(offer.asset, USDC[network]);
      assert.equal(offer.amount, "100000");
      assert.equal(offer.maxTimeoutSeconds, LIFETIME_SECONDS);
      assert.deepEqual(facilitator.calls, { verify: 0, settle: 0 });
    });
  });
}

test("a Gregorian date with a payment is converted to Hijri, answered 200 and settled once", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const response = await pay(url, await challenge(url), JSON.stringify({ date: "2026-12-22", to: "hijri" }));
    assert.equal(response.status, 200);
    const answer = await response.json();
    assert.equal(answer.hijri.date, "1448-07-13");
    assert.equal(answer.hijri.formatted.id, "13 Rajab 1448 H");
    assert.equal(answer.gregorian.formatted.id, "Selasa, 22 Desember 2026");
    assert.equal(answer.calendar, "islamic-umalqura");
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

test("a Hijri date with a payment is converted to Gregorian, answered 200 and settled once", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const response = await pay(url, await challenge(url), JSON.stringify({ date: "1447-09-01", to: "gregorian" }));
    assert.equal(response.status, 200);
    const answer = await response.json();
    assert.equal(answer.gregorian.date, "2026-02-18");
    assert.equal(answer.hijri.monthName.id, "Ramadan");
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

const json = (value) => JSON.stringify(value);
const refused = [
  ["the reject case (no date)", json({ note: "no date here" }), "application/json", 400],
  ["a date without to", json({ date: "2026-12-22" }), "application/json", 400],
  ["an unknown direction", json({ date: "2026-12-22", to: "julian" }), "application/json", 400],
  ["a date in the wrong shape", json({ date: "22/12/2026", to: "hijri" }), "application/json", 400],
  ["a Gregorian date that does not exist", json({ date: "2026-02-30", to: "hijri" }), "application/json", 400],
  ["a Gregorian date out of range", json({ date: "1850-01-01", to: "hijri" }), "application/json", 400],
  ["a Hijri month 13", json({ date: "1448-13-01", to: "gregorian" }), "application/json", 400],
  ["a Hijri year out of range", json({ date: "1200-01-01", to: "gregorian" }), "application/json", 400],
  ["an unknown calendar", json({ date: "2026-12-22", to: "hijri", calendar: "lunar" }), "application/json", 400],
  ["a JSON array", json([{ date: "2026-12-22", to: "hijri" }]), "application/json", 400],
  ["a body that is not JSON", "{not json", "application/json", 400],
  ["a body over 16 KB", json({ date: "x".repeat(17 * 1024), to: "hijri" }), "application/json", 413],
  ["a body that is not sent as JSON", "date=2026-12-22&to=hijri", "application/x-www-form-urlencoded", 400],
];
for (const [what, body, contentType, status] of refused) {
  test(`${what}: refused with ${status} after the payment is verified, and not settled`, async () => {
    await withSeller("stellar:testnet", async ({ url, facilitator }) => {
      const response = await pay(url, await challenge(url), body, contentType);
      assert.equal(response.status, status);
      assert.equal(facilitator.calls.verify, 1, "the payment was verified, so X402-11 has something to watch");
      assert.equal(facilitator.calls.settle, 0, "a refused request is not settled");
    });
  });
}

test("without a payment, the paid route answers 402 and the facilitator is not asked to settle", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    for (const path of ["", "/", "?x=1"]) {
      const response = await fetch(url + path, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      assert.equal(response.status, 402, `POST ${ROUTE}${path}`);
    }
    assert.equal(facilitator.calls.settle, 0);
  });
});

test("/health is free", async () => {
  await withSeller("stellar:testnet", async ({ url }) => {
    const response = await fetch(url.replace(ROUTE, "/health"));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, network: "stellar:testnet" });
  });
});

test("the demo page at / is free, and settles nothing", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const response = await fetch(url.replace(ROUTE, "/"));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    const html = await response.text();
    assert.match(html, /<title>Hijri Date x402<\/title>/);
    assert.match(html, /fetch\("convert"/);
    assert.deepEqual(facilitator.calls, { verify: 0, settle: 0 });
  });
});
