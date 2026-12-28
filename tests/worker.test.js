import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";

test("worker routes API and static assets", async () => {
  const env = { ASSETS: { fetch: async () => new Response("homepage") } };
  const ctx = { waitUntil() {} };
  const api = await worker.fetch(new Request("https://example.com/api/betslips/health"), env, ctx);
  assert.equal((await api.json()).available, true);
  const home = await worker.fetch(new Request("https://example.com/"), env, ctx);
  assert.equal(await home.text(), "homepage");
});
