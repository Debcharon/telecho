// 请求 Telegram 失败时，打印出来的错误里不能有 token
import assert from "node:assert/strict";
import dns from "node:dns";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, mock, test } from "node:test";
import { inspect } from "node:util";
import { Bot } from "grammy";

const TOKEN = "123:secret-token";
Object.assign(process.env, { STORE: "memory", OWNER_ID: "9", BOT_INFO: "" });
const { createBot } = await import("../src/bot.js");
const { hideToken } = await import("../src/redact.js");

const failure = (p: Promise<unknown>) => p.then(() => assert.fail("应该失败"), (err) => inspect(err, { depth: 9 }));

test("断网时的报错不含 token，但保留原因", async () => {
  mock.method(dns, "lookup", (host: string, _opts: unknown, cb: (err: Error) => void) =>
    process.nextTick(cb, new Error(`getaddrinfo EAI_AGAIN ${host}`)),
  );
  const text = await failure(createBot(TOKEN).api.deleteWebhook());
  mock.restoreAll();
  assert.ok(!text.includes(TOKEN), text);
  assert.match(text, /bot<token>\/deleteWebhook/);
  assert.match(text, /getaddrinfo EAI_AGAIN/);
});

test("返回内容不是 JSON 时的报错也不含 token", async () => {
  const srv = http.createServer((_req, res) => res.end("<html>502</html>"));
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  after(() => srv.close());
  const bot = new Bot(TOKEN, { client: { apiRoot: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` } });
  hideToken(bot);
  const text = await failure(bot.api.getMe());
  assert.ok(!text.includes(TOKEN), text);
  assert.match(text, /bot<token>\/getMe/);
});
