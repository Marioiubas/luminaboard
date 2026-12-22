import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import {
  answerRequestErrors,
  forwardAsyncErrors,
} from "../server/requestErrors";

test("a request that fails always gets a short answer, never silence or a stack trace", async () => {
  const app = express();
  forwardAsyncErrors(app);
  app.use(express.json({ limit: "1kb" }));
  const pass: express.RequestHandler = (_req, _res, next) => next();
  app.post("/later", pass, async () => {
    await null;
    throw new Error("secret detail");
  });
  app.post("/now", () => {
    throw new TypeError("secret detail");
  });
  app.get("/ok", async (_req, res) => {
    res.json({ ok: app.get("env") !== undefined });
  });
  app.use(answerRequestErrors);
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = async (path: string, body: string) => {
    const res = await fetch(base + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: AbortSignal.timeout(3000),
    });
    return {
      status: res.status,
      body: (await res.json()) as { error: string },
    };
  };
  const quiet = console.error;
  console.error = () => {};
  try {
    for (const path of ["/later", "/now"]) {
      const res = await post(path, "{}");
      assert.equal(res.status, 500);
      assert.match(res.body.error, /went wrong/);
      assert.doesNotMatch(res.body.error, /secret/);
    }
    assert.equal((await post("/now", "{bad")).status, 400);
    assert.equal(
      (await post("/now", JSON.stringify({ a: "x".repeat(3000) }))).status,
      413,
    );
    assert.deepEqual(await (await fetch(base + "/ok")).json(), { ok: true });
  } finally {
    console.error = quiet;
    server.close();
  }
});
