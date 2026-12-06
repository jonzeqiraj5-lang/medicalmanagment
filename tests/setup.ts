// Deterministic test keys (never used outside tests) and the clinic time zone.
process.env.TZ = "Europe/Belgrade";
process.env.APP_ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
process.env.APP_HMAC_KEY ||= Buffer.alloc(32, 9).toString("base64");
