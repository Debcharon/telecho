// 用假的 AI 接口检查思考强度、输出上限和超时
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, beforeEach, test } from "node:test";

let requests: { path: string; body: any }[] = [];
let respond: (body: any) => unknown;
const ai = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    const parsed = JSON.parse(body);
    requests.push({ path: req.url!, body: parsed });
    const json = respond(parsed);
    if (json === undefined) return; // 一直不响应
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(json));
  });
});
await new Promise<void>((r) => ai.listen(0, "127.0.0.1", r));
after(() => {
  ai.closeAllConnections();
  ai.close();
});
const base = `http://127.0.0.1:${(ai.address() as AddressInfo).port}`;

Object.assign(process.env, {
  STORE: "memory",
  WEB_SEARCH: "",
  THINKING_LEVEL: "",
  GEMINI_API_KEY: "test",
  GOOGLE_GEMINI_BASE_URL: base,
  ANTHROPIC_API_KEY: "test",
  ANTHROPIC_BASE_URL: base,
});
const { AITimeoutError, describeError, generateReply } = await import("../src/ai/index.js");
const { GeminiProvider } = await import("../src/ai/gemini.js");
const { ClaudeProvider } = await import("../src/ai/claude.js");
const { OpenAIProvider } = await import("../src/ai/openai.js");
const { config } = await import("../src/config.js");
const { createBot } = await import("../src/bot.js");
const { messagesFor } = await import("../src/i18n/index.js");

const input = { system: "S", history: [{ role: "user" as const, text: "你好" }], maxTokens: 500 };

/** 三家各自的假响应：半句话，并标明达到输出上限 */
const providers = [
  {
    name: "Gemini",
    make: () => new GeminiProvider("test", "gemini-3.8-flash"),
    json: { candidates: [{ finishReason: "MAX_TOKENS", content: { role: "model", parts: [{ text: "半句" }] } }] },
    level: (b: any) => b.generationConfig.thinkingConfig?.thinkingLevel?.toLowerCase(),
  },
  {
    name: "Claude",
    make: () => new ClaudeProvider("test", "claude-haiku-5-5"),
    json: { content: [{ type: "text", text: "半句" }], stop_reason: "max_tokens" },
    level: (b: any) => b.output_config?.effort,
  },
  {
    name: "OpenAI",
    make: () => new OpenAIProvider("test", "gpt-5-mini", base),
    json: { choices: [{ finish_reason: "length", message: { role: "assistant", content: "半句" } }] },
    level: (b: any) => b.reasoning_effort,
  },
  {
    name: "OpenAI 联网搜索",
    make: () => new OpenAIProvider("test", "gpt-5-mini", base),
    search: true,
    json: {
      object: "response",
      incomplete_details: { reason: "max_output_tokens" },
      output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: "半句", annotations: [] }] }],
    },
    level: (b: any) => b.reasoning?.effort,
  },
];

beforeEach(() => {
  requests = [];
  config.provider = "gemini";
  config.webSearch = false;
  config.thinkingLevel = undefined;
  config.aiTimeoutSeconds = 45;
});

for (const { name, make, json, level, search } of providers) {
  test(`${name}：思考强度留空时不传，设置后传对应参数；能识别回复被截断`, async () => {
    respond = () => json;
    assert.deepEqual(await make().generate({ ...input, search }), { text: "半句", sources: [], truncated: true });
    config.thinkingLevel = "low";
    await make().generate({ ...input, search });
    assert.deepEqual(requests.map((r) => level(r.body)), [undefined, "low"]);
  });
}

test("回复因上限为空时写日志说明原因", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  respond = () => ({ candidates: [{ finishReason: "MAX_TOKENS", content: { role: "model", parts: [] } }] });
  assert.deepEqual(await generateReply(input), { text: "", sources: [], truncated: true });
  assert.match(String(warn.mock.calls[0].arguments[0]), /empty.*MAX_REPLY_TOKENS/);
});

test("只有 DeepSeek 官方接口用 max_tokens", async (t) => {
  const bodies: any[] = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return Response.json({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: "嗯" } }] });
  });
  for (const url of ["https://api.deepseek.com", "https://api.deepseek.com/v1", "https://openrouter.ai/api/v1", undefined])
    await new OpenAIProvider("test", "m", url).generate(input);
  assert.deepEqual(bodies.map((b) => [b.max_tokens, b.max_completion_tokens]), [
    [500, undefined],
    [500, undefined],
    [undefined, 500],
    [undefined, 500],
  ]);
});

test("THINKING_LEVEL 填错时启动报错", () => {
  config.thinkingLevel = "max" as any;
  assert.throws(() => createBot("1:test"), /THINKING_LEVEL/);
});

test("AI 一直不响应时按时放弃", async () => {
  config.aiTimeoutSeconds = 0.1;
  respond = () => undefined;
  for (const provider of ["gemini", "claude"] as const) {
    config.provider = provider;
    await assert.rejects(generateReply(input), AITimeoutError);
  }
  assert.equal(requests.length, 2); // 超时后不再重试
});

test("搜索和普通回复都超时，提醒里写的是设定的总时长", async () => {
  config.aiTimeoutSeconds = 0.3;
  config.webSearch = true;
  respond = () => undefined;
  const err = await generateReply(input).catch((e) => e);
  assert.equal(describeError(err, messagesFor("zh-cn")), "AI 超过 0.3 秒没有完成");
});

test("搜索超时后仍有时间退回普通回复", async () => {
  config.aiTimeoutSeconds = 0.6;
  config.webSearch = true;
  respond = (body) =>
    body.tools ? undefined : { candidates: [{ content: { role: "model", parts: [{ text: "不清楚" }] } }] };
  assert.equal((await generateReply(input)).text, "不清楚");
});
