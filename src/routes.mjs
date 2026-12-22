// The seller's routes, as an Express router: two free routes (the demo page at / and /health) and one paid route (POST /convert), which
// converts a date between the Gregorian and the Hijri calendar (the conversion is in src/hijri.mjs). Kept apart
// from server.mjs so the tests can run them against a stand-in facilitator, without a network.
// server.mjs creates the Express app and mounts this router. Not named app.mjs or index.mjs: hosts such as Vercel
// take app.*, index.* and server.* (also under src/) as the entrypoint, and the entrypoint must import express.
//
// The route answers 400 to a body without a valid `date` and `to`. The payment middleware has verified the payment by then, and it
// does not settle it because the answer is 400 or above: that is the request wasit.config.json declares invalid
// (its `reject` case), which Wasit's check X402-11 sends to prove that a refused request is not charged.
// Note: @x402/express settles every answer below 400, redirects included. Refuse with 4xx or 5xx only.
import { fileURLToPath } from "node:url";
import express from "express";
import { paymentMiddlewareFromConfig } from "@x402/express";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { ConversionError, convert } from "./hijri.mjs";

export const PRICE = "$0.01"; // keep it low: on mainnet the run pays it with your own funds
export const LIFETIME_SECONDS = 60; // how long a signed payment stays valid (maxTimeoutSeconds); X402-11 needs 30 to 300
export const ROUTE = "/convert";
const DEMO_PAGE = fileURLToPath(new URL("../public/index.html", import.meta.url));

export function createRoutes({ facilitatorClient, network, payTo }) {
  const router = express.Router();

  // Free: a demo page (public/index.html). It sends POST /convert without a payment and shows the 402 terms.
  router.get("/", (_req, res) => res.sendFile(DEMO_PAGE));

  // Free: Wasit waits for this address before a run (service.ready in wasit.config.json).
  router.get("/health", (_req, res) => res.json({ ok: true, network }));

  router.use(
    paymentMiddlewareFromConfig(
      {
        [`POST ${ROUTE}`]: {
          accepts: { scheme: "exact", price: PRICE, network, payTo, maxTimeoutSeconds: LIFETIME_SECONDS },
        },
      },
      facilitatorClient,
      [{ network, server: new ExactStellarScheme() }],
    ),
  );

  // Paid: one date conversion. Body: { "date": "YYYY-MM-DD", "to": "hijri" | "gregorian", "calendar"?: ... }.
  // A request it cannot answer gets 400, so the payment is not settled.
  router.post(ROUTE, express.json({ limit: "16kb" }), (req, res) => {
    const body = req.body;
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: 'send a JSON object: { "date": "YYYY-MM-DD", "to": "hijri" | "gregorian" }' });
    }
    try {
      const { date, to, calendar } = body;
      const result = convert({ date, to, calendar });
      return res.json({ request: { date, to, calendar: calendar ?? null }, ...result, network });
    } catch (error) {
      if (error instanceof ConversionError) return res.status(400).json({ error: error.message });
      return res.status(500).json({ error: "internal error" });
    }
  });

  // A body that is not JSON, or too large, gets a short JSON error (no stack trace). An error answer is never settled.
  router.use((error, _req, res, _next) => {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    res.status(status).json({ error: status === 500 ? "internal error" : "bad request" });
  });

  return router;
}
