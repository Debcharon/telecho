// 用假的 Telegram API 和假的 OpenAI 兼容接口跑真实的 bot 逻辑
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, beforeEach, test } from "node:test";

const OWNER = 9;
const STRANGER = 666;

let onGenerate: (userText: string) => Promise<void> | void = () => {};
let aiCalls = 0;
let lastPrompt: { system: string; user: string };
let aiStatus = 200;
let aiChoice: unknown;
const ai = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", async () => {
    aiCalls++;
    const { messages } = JSON.parse(body);
    lastPrompt = { system: messages[0].content, user: messages.at(-1).content };
    await onGenerate(lastPrompt.user);
    res.writeHead(aiStatus, { "content-type": "application/json" });
    res.end(JSON.stringify(aiStatus === 200 ? { choices: [aiChoice] } : { error: { message: "secret detail" } }));
  });
});
await new Promise<void>((r) => ai.listen(0, "127.0.0.1", r));
after(() => {
  ai.closeAllConnections();
  ai.close();
});

Object.assign(process.env, {
  STORE: "memory",
  BOT_TOKEN: "1:test",
  BOT_INFO: JSON.stringify({ id: 1, is_bot: true, first_name: "bot", username: "test_bot" }),
  WEBHOOK_SECRET: "",
  OWNER_ID: String(OWNER),
  AI_PROVIDER: "openai",
  OPENAI_API_KEY: "test",
  OPENAI_BASE_URL: `http://127.0.0.1:${(ai.address() as AddressInfo).port}`,
  OWNER_TAKEOVER_MINUTES: "30",
  MAX_MESSAGE_AGE_MINUTES: "5",
  EXCLUDE_CHATS: "",
  ONLY_CHATS: "",
});

const { createBot } = await import("../src/bot.js");
const { config } = await import("../src/config.js");
const { formatTime, parseDuration } = await import("../src/commands.js");
const { store } = await import("../src/store/index.js");
const { appVersion } = await import("../src/version.js");
const { messagesFor } = await import("../src/i18n/index.js");

let sent: { chat: number; text: string }[] = [];
let calls: { method: string; payload: any }[] = [];
const called = (method: string) => calls.filter((c) => c.method === method).map((c) => c.payload);
/** 改写 getBusinessConnection 的结果；返回 Error 表示请求失败 */
let live: (id: string) => object | Error = () => ({});
/** 让某个方法返回失败 */
let failing: string | undefined;
const newBot = () => {
  const b = createBot();
  b.api.config.use(async (_prev, method, payload: any) => {
    calls.push({ method, payload });
    if (method === failing) return { ok: false, error_code: 400, description: "Bad Request: chat not found" } as any;
    if (method === "getBusinessConnection") {
      const ownerId = payload.business_connection_id === "stranger" ? STRANGER : OWNER;
      const override = live(payload.business_connection_id);
      if (override instanceof Error) throw override;
      return { ok: true, result: { ...connection(payload.business_connection_id, ownerId), ...override } } as any;
    }
    if (method === "sendMessage") sent.push({ chat: payload.chat_id, text: payload.text });
    return { ok: true, result: true } as any;
  });
  return b;
};
const bot = newBot();

let seq = 1;
let chat = 1000;
const nowSec = () => Math.floor(Date.now() / 1000);

function connection(id: string, ownerId: number, lang?: string) {
  return {
    id,
    user: { id: ownerId, is_bot: false, first_name: "o", language_code: lang },
    user_chat_id: ownerId,
    date: 1,
    is_enabled: true,
    rights: { can_reply: true },
  };
}
function message(
  chatId: number,
  from: number,
  text: string,
  opts: { conn?: string; date?: number; bot?: boolean; lang?: string } = {},
) {
  return {
    update_id: seq++,
    business_message: {
      message_id: seq++,
      date: opts.date ?? nowSec(),
      business_connection_id: opts.conn ?? "mine",
      chat: { id: chatId, type: "private", first_name: "c" },
      from: { id: from, is_bot: opts.bot ?? false, first_name: "c", language_code: opts.lang },
      text,
    },
  } as any;
}
function command(from: number, text: string, lang?: string) {
  return {
    update_id: seq++,
    message: {
      message_id: seq++,
      date: nowSec(),
      chat: { id: from, type: "private", first_name: "x" },
      from: { id: from, is_bot: false, first_name: "x", language_code: lang },
      text,
      entities: [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }],
    },
  } as any;
}
/** 点了 /lang 里的按钮 */
function click(from: number, data: string, lang?: string) {
  const user = { id: from, is_bot: false, first_name: "x", language_code: lang };
  const { message: panel } = command(from, "/lang");
  return { update_id: seq++, callback_query: { id: "q", chat_instance: "i", from: user, data, message: panel } } as any;
}

/** 当前聊天的历史，写成「角色:文字」方便比较 */
async function history() {
  const list = (await store.get<{ role: string; text: string }[]>(`hist:mine:${chat}`)) ?? [];
  return list.map((t) => `${t.role}:${t.text}`);
}

beforeEach(async () => {
  sent = [];
  calls = [];
  live = () => ({});
  failing = undefined;
  aiCalls = 0;
  aiStatus = 200;
  aiChoice = { finish_reason: "stop", message: { role: "assistant", content: "AI回复" } };
  onGenerate = () => {};
  chat++; // 每个测试用新的聊天，互不影响
  config.ownerIds = [String(OWNER)];
  config.ownerTakeoverMinutes = 30;
  config.maxRepliesPerHour = 30;
  await store.del(`off:${OWNER}`);
  for (const key of [`lang:${OWNER}`, `chosenlang:${OWNER}`, `ownerconn:${OWNER}`, `menu:1:${OWNER}`]) await store.del(key);
});

test("主人的私聊会自动回复", async () => {
  await bot.handleUpdate(message(chat, chat, "你好"));
  assert.deepEqual(sent, [{ chat, text: "AI回复" }]);
});

test("陌生人连接机器人后不会得到任何回复，也不消耗 AI", async () => {
  await bot.handleUpdate({ update_id: seq++, business_connection: connection("stranger", STRANGER) } as any);
  await bot.handleUpdate(message(chat, chat, "你好", { conn: "stranger" }));
  await bot.handleUpdate(command(STRANGER, "/start"));
  assert.deepEqual(sent, []);
  assert.equal(aiCalls, 0);
  assert.equal(await store.get(`hist:stranger:${chat}`), null);
});

test("没有设置 OWNER_ID 时不回复，但 /start 会告诉对方 ID", async () => {
  config.ownerIds = [];
  await bot.handleUpdate(message(chat, chat, "你好"));
  assert.equal(sent.length, 0);
  await bot.handleUpdate(command(OWNER, "/start"));
  assert.match(sent.map((s) => s.text).join(), new RegExp(`ID: ${OWNER}\\b`));
});

test("OWNER_ID 填用户名时启动报错", () => {
  config.ownerIds = ["someone"];
  assert.throws(() => createBot(), /OWNER_ID/);
});

test("存储里没有连接记录时 /off 和 /on 依然有效", async () => {
  await bot.handleUpdate(command(OWNER, "/off"));
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 0);
  await bot.handleUpdate(command(OWNER, "/on"));
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 1);
});

test("/status 显示模型和版本，只对主人可见", async () => {
  await bot.handleUpdate(command(STRANGER, "/status"));
  assert.equal(sent.length, 0);
  await bot.handleUpdate(command(OWNER, "/status"));
  assert.ok(sent[0].text.includes(`AI: openai (${config.openai.model})`));
  assert.match(sent[0].text, /Version: \d+\.\d+\.\d+/);
});

test("latest 镜像的版本带上短提交号", () => {
  const version = appVersion("dev");
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(appVersion(version), version);
  assert.equal(appVersion("main-62b3287aaaabbbbccccddddeeeeffff000011112"), `${version} (main-62b3287)`);
});

test("陌生人不能用 /off 关闭机器人", async () => {
  await bot.handleUpdate(command(STRANGER, "/off"));
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 1);
});

for (const minutes of [30, 0]) {
  test(`生成期间主人亲自回复，AI 不再发出（暂停 ${minutes} 分钟）`, async () => {
    config.ownerTakeoverMinutes = minutes;
    onGenerate = () => bot.handleUpdate(message(chat, OWNER, "我来说"));
    await bot.handleUpdate(message(chat, chat, "问题"));
    assert.equal(aiCalls, 1);
    assert.deepEqual(sent, []);
    assert.deepEqual(await history(), ["user:问题", "assistant:我来说"]);
  });
}

test("主人的回复先被处理时，历史仍按消息先后保存", async () => {
  config.ownerTakeoverMinutes = 0;
  let queued!: Promise<void>;
  onGenerate = async (text) => {
    if (text !== "A") return;
    queued = bot.handleUpdate(message(chat, chat, "B")); // 排在 A 后面
    await bot.handleUpdate(message(chat, OWNER, "C"));
  };
  await bot.handleUpdate(message(chat, chat, "A"));
  await queued;
  assert.deepEqual(sent, []);
  assert.deepEqual(await history(), ["user:A", "user:B", "assistant:C"]);
});

test("暂停设为 0 时，主人回复之后的新消息仍会自动回复", async () => {
  config.ownerTakeoverMinutes = 0;
  await bot.handleUpdate(message(chat, OWNER, "我来说"));
  await bot.handleUpdate(message(chat, chat, "新问题"));
  assert.equal(sent.length, 1);
});

test("生成期间发 /off，AI 不再发出", async () => {
  onGenerate = () => bot.handleUpdate(command(OWNER, "/off"));
  await bot.handleUpdate(message(chat, chat, "问题"));
  assert.deepEqual(sent.map((s) => s.chat), [OWNER]); // 只有 /off 的确认
});

test("旧消息只记入上下文，不回复", async () => {
  await bot.handleUpdate(message(chat, chat, "很久以前", { date: nowSec() - 20 * 3600 }));
  assert.equal(aiCalls, 0);
  assert.deepEqual(await store.get(`hist:mine:${chat}`), [{ role: "user", text: "很久以前" }]);
});

test("生成太久、消息已过期时不再发出", async () => {
  const incoming = message(chat, chat, "问题");
  onGenerate = () => {
    incoming.business_message.date -= 20 * 60;
  };
  await bot.handleUpdate(incoming);
  assert.equal(aiCalls, 1);
  assert.deepEqual(sent, []);
});

test("每小时回复次数到上限后不再调用 AI，一小时后恢复；聊天之间互不影响", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  config.maxRepliesPerHour = 2;
  for (const text of ["1", "2", "3"]) await bot.handleUpdate(message(chat, chat, text));
  assert.equal(aiCalls, 2);
  assert.deepEqual(sent.map((s) => s.chat), [chat, chat, OWNER]);
  await bot.handleUpdate(message(chat, chat, "3"));
  assert.equal(sent.length, 3); // 不重复提醒
  assert.equal((await history()).at(-1), "user:3"); // 仍记入上下文

  const other = chat + 500_000;
  await bot.handleUpdate(message(other, other, "你好"));
  assert.equal(aiCalls, 3);

  t.mock.timers.tick(3600_000 + 1);
  await bot.handleUpdate(message(chat, chat, "4"));
  assert.equal(aiCalls, 4);
});

test("多个实例同时处理同一个聊天时，也不会超过每小时上限", async (t) => {
  // 数据库有网络延迟，两个实例可能都读到更新前的数据
  const get = store.get;
  t.mock.method(store, "get", async (key: string) => {
    const v = await get(key);
    // 聊天记录在同一进程内会排队，给它加延迟会让两个“实例”错开，测不出竞争
    if (!key.startsWith("hist:")) await new Promise((r) => setTimeout(r, 20));
    return v;
  });
  config.maxRepliesPerHour = 1;
  await Promise.all(["1", "2"].map((text) => newBot().handleUpdate(message(chat, chat, text))));
  assert.equal(aiCalls, 1);
});

test("AI 出错时只私聊提醒主人，同样的错误不重复提醒，也不带原始错误信息", async () => {
  aiStatus = 401;
  await bot.handleUpdate(message(chat, chat, "你好"));
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.deepEqual(sent.map((s) => s.chat), [OWNER]);
  assert.match(sent[0].text, /API key is invalid/);
  assert.doesNotMatch(sent[0].text, /secret detail/);

  aiStatus = 404;
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.match(sent[1].text, /model or API address not found/);
});

test("输出上限被思考用完、回复为空时提醒主人", async () => {
  aiChoice = { finish_reason: "length", message: { role: "assistant", content: "" } };
  await bot.handleUpdate(message(chat, chat, "你好"));
  assert.deepEqual(sent.map((s) => s.chat), [OWNER]);
  assert.match(sent[0].text, /MAX_REPLY_TOKENS/);
});

test("回复和提醒跟随主人的 Telegram 语言，没拿到语言时用上次的", async () => {
  await bot.handleUpdate(command(OWNER, "/off"));
  await bot.handleUpdate(command(OWNER, "/off", "zh-hans"));
  await bot.handleUpdate(command(OWNER, "/on"));
  await bot.handleUpdate(command(OWNER, "/on", "ru"));
  assert.deepEqual(sent.map((s) => s.text), [
    messagesFor("en").off,
    messagesFor("zh-cn").off,
    messagesFor("zh-cn").on,
    messagesFor("ru").on,
  ]);
});

test("连接机器人或在聊天里发消息也能识别主人的语言，提醒用这个语言", async () => {
  aiStatus = 403; // 和其他测试用的状态码不同，避开一小时内的去重
  await bot.handleUpdate({ update_id: seq++, business_connection: connection("mine", OWNER, "zh-hant") } as any);
  await bot.handleUpdate(message(chat, chat, "你好"));
  assert.deepEqual(sent.map((s) => s.text), [
    messagesFor("zh-tw").connected("openai"),
    messagesFor("zh-tw").replyFailed(messagesFor("zh-tw").errors.unauthorized(403)),
  ]);

  // 换了语言，同样的问题一小时内也不重复提醒
  await bot.handleUpdate(message(chat + 500_000, OWNER, "我来说", { lang: "ru" }));
  assert.equal(await store.get(`lang:${OWNER}`), "ru");
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(sent.length, 2);
});

test("对方的语言不影响给主人的提醒", async () => {
  await bot.handleUpdate(command(OWNER, "/on", "zh-hans"));
  await bot.handleUpdate(message(chat, chat, "Привет", { lang: "ru" }));
  assert.equal(await store.get(`lang:${OWNER}`), "zh-cn");
  await bot.handleUpdate(command(STRANGER, "/status", "ru"));
  assert.equal(await store.get(`lang:${STRANGER}`), null); // 不记录陌生人
});

test("非文字消息用英文占位，并告诉 AI 看不出语言时该用什么语言", async () => {
  const photo = (lang?: string) => {
    const m = message(chat, chat, "", { lang });
    delete m.business_message.text;
    m.business_message.photo = [];
    return m;
  };
  await bot.handleUpdate(photo());
  assert.equal(lastPrompt.user, "[Photo]");
  assert.doesNotMatch(lastPrompt.system, /reply in:/); // 双方的语言都不知道
  await bot.handleUpdate(command(OWNER, "/on", "zh-hans"));
  await bot.handleUpdate(photo());
  assert.match(lastPrompt.system, /reply in: zh-cn$/); // 用主人的语言
  await bot.handleUpdate(photo("de"));
  assert.match(lastPrompt.system, /reply in: de$/); // 知道对方的语言时优先
});

test("对方是机器人时不回复", async () => {
  await bot.handleUpdate(message(chat, chat, "你好", { bot: true }));
  assert.equal(aiCalls, 0);
  assert.deepEqual(sent, []);
});

test("一个聊天在等 AI 时不影响其他聊天；同一聊天按顺序处理", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const seen: string[] = [];
  onGenerate = (text) => {
    seen.push(text);
    if (text === "慢") return gate;
  };
  const other = chat + 500_000;
  const slow = bot.handleUpdate(message(chat, chat, "慢"));
  const next = bot.handleUpdate(message(chat, chat, "第二条"));
  await bot.handleUpdate(message(other, other, "快"));
  assert.deepEqual(sent.map((s) => s.chat), [other]);
  assert.ok(!seen.includes("第二条"));
  release();
  await Promise.all([slow, next]);
  assert.deepEqual(sent.map((s) => s.chat), [other, chat, chat]);
  assert.equal(seen.at(-1), "第二条");
});

test("没有 WEBHOOK_SECRET 时 webhook 拒绝启动", async () => {
  await assert.rejects(import("../api/webhook.js"), /WEBHOOK_SECRET/);
});

test("webhook 拒绝密钥不对的请求", async () => {
  config.webhookSecret = "right";
  // 查询参数让模块重新加载一次（上一个测试里它加载失败了）
  const path = "../api/webhook.js?with-secret";
  const { POST } = await import(path);
  const res = await POST(
    new Request("http://localhost/api/webhook", {
      method: "POST",
      headers: { "X-Telegram-Bot-Api-Secret-Token": "wrong" },
      body: JSON.stringify(message(chat, chat, "伪造")),
    }),
  );
  assert.equal(res.status, 401);
  assert.equal(aiCalls, 0);
});

// ---------- 命令 ----------

test("时长换算：支持天、小时、分钟，看不懂的不接受", () => {
  const cases: Record<string, number | undefined> = {
    "30m": 1800,
    "2h": 7200,
    " 2 H ": 7200,
    "1d": 86400,
    "1d12h": 129600,
    "1h 30m": 5400,
    "365d": 365 * 86400,
    "366d": undefined,
    "0h": undefined,
    "": undefined,
    "2": undefined,
    "-2h": undefined,
    "1.5h": undefined,
    "1 2h": undefined,
    "30m2h": undefined,
    "2 hours": undefined,
    ["9".repeat(400) + "d"]: undefined,
  };
  for (const [text, seconds] of Object.entries(cases)) assert.equal(parseDuration(text), seconds, text);
});

test("恢复时间按设定的时区显示，午夜写成 00 点", () => {
  assert.equal(formatTime(Date.UTC(2026, 11, 27, 12, 30)), "2026-12-27 20:30 (Asia/Shanghai)");
  assert.equal(formatTime(Date.UTC(2026, 11, 27, 16, 5)), "2026-12-28 00:05 (Asia/Shanghai)");
});

test("/off 2h 到时间自动恢复，/status 显示恢复时间", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const until = formatTime(Date.now() + 2 * 3600_000);
  await bot.handleUpdate(command(OWNER, "/off 2h"));
  assert.equal(sent[0].text, messagesFor("en").offUntil(until));
  await bot.handleUpdate(command(OWNER, "/status"));
  assert.ok(sent[1].text.includes(`paused until ${until}`));
  t.mock.timers.tick(2 * 3600_000 - 1000);
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 0);
  t.mock.timers.tick(2000);
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 1);
});

test("定时暂停之后再发 /off，就一直暂停；/on 随时恢复", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  await bot.handleUpdate(command(OWNER, "/off 30m"));
  await bot.handleUpdate(command(OWNER, "/off"));
  t.mock.timers.tick(24 * 3600_000);
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 0);
  await bot.handleUpdate(command(OWNER, "/off 1d"));
  await bot.handleUpdate(command(OWNER, "/on"));
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 1);
});

test("/off 的时长看不懂时说明用法，不改变当前状态", async () => {
  await bot.handleUpdate(command(OWNER, "/off soon"));
  assert.equal(sent[0].text, messagesFor("en").offInvalid);
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 1);
  await bot.handleUpdate(command(OWNER, "/off"));
  await bot.handleUpdate(command(OWNER, "/off soon"));
  assert.equal(await store.get(`off:${OWNER}`), true);
});

test("/start 给出连接步骤，/help 列出全部命令；没设置 OWNER_ID 时都只告诉对方 ID", async () => {
  await bot.handleUpdate(command(OWNER, "/start"));
  await bot.handleUpdate(command(OWNER, "/help"));
  assert.match(sent[0].text, /@test_bot/);
  for (const name of ["start", "help", "status", "off", "on", "lang"]) assert.match(sent[1].text, new RegExp(`^/${name} — `, "m"));
  sent = [];
  for (const name of ["/start", "/help", "/off", "/lang"]) await bot.handleUpdate(command(STRANGER, name));
  assert.equal(sent.length, 0);
  config.ownerIds = [];
  await bot.handleUpdate(command(STRANGER, "/help", "ru"));
  assert.deepEqual(sent.map((s) => s.text), [messagesFor("ru").yourId(STRANGER)]);
});

test("命令只在和机器人的私聊里有效", async () => {
  const update = command(OWNER, "/off");
  update.message.chat = { id: -100, type: "supergroup", title: "g" };
  await bot.handleUpdate(update);
  assert.deepEqual(sent, []);
  assert.equal(await store.get(`off:${OWNER}`), null);
});

test("/lang 固定语言后不再跟随 Telegram，选回自动就恢复跟随", async () => {
  await bot.handleUpdate(command(OWNER, "/lang", "zh-hans"));
  const [panel] = called("sendMessage");
  assert.equal(panel.text, messagesFor("zh-cn").chooseLang);
  const labels = (p: any) => p.reply_markup.inline_keyboard.flat().map((b: any) => b.text);
  assert.deepEqual(labels(panel), ["✅ 跟随 Telegram", "English", "简体中文", "繁體中文", "Русский"]);

  await bot.handleUpdate(click(OWNER, "lang:ru", "zh-hans"));
  assert.equal(called("answerCallbackQuery").length, 1);
  const [edited] = called("editMessageText");
  assert.equal(edited.text, messagesFor("ru").chooseLang);
  assert.ok(labels(edited).includes("✅ Русский"));
  await bot.handleUpdate(command(OWNER, "/on", "zh-hans"));
  assert.equal(sent.at(-1)!.text, messagesFor("ru").on);

  await bot.handleUpdate(click(OWNER, "lang:auto", "zh-hans"));
  await bot.handleUpdate(command(OWNER, "/on", "zh-hans"));
  assert.equal(sent.at(-1)!.text, messagesFor("zh-cn").on);
});

test("/lang 只管机器人和主人说话的语言，不影响给对方的回复", async () => {
  const sticker = () => {
    const m = message(chat, chat, "");
    delete m.business_message.text;
    m.business_message.sticker = {};
    return m;
  };
  await bot.handleUpdate(click(OWNER, "lang:ru"));
  await bot.handleUpdate(sticker());
  assert.doesNotMatch(lastPrompt.system, /reply in:/); // 不知道主人的 Telegram 语言时，也不拿 /lang 的选择代替
  await bot.handleUpdate(command(OWNER, "/on", "zh-hans"));
  await bot.handleUpdate(sticker());
  assert.match(lastPrompt.system, /reply in: zh-cn$/);
});

test("陌生人点按钮或按钮内容不对时，语言不变", async () => {
  await bot.handleUpdate(click(STRANGER, "lang:ru"));
  assert.equal(called("editMessageText").length, 0);
  await bot.handleUpdate(click(OWNER, "lang:xx"));
  assert.equal(await store.get(`chosenlang:${OWNER}`), null);
  assert.equal(await store.get(`chosenlang:${STRANGER}`), null);
});

test("命令菜单只给主人设置，内容没变不重复设置，换语言后更新", async () => {
  await bot.handleUpdate(command(STRANGER, "/status"));
  assert.equal(called("setMyCommands").length, 0);
  await bot.handleUpdate(command(OWNER, "/status"));
  await bot.handleUpdate(command(OWNER, "/on"));
  await bot.handleUpdate(click(OWNER, "lang:ru"));
  const menus = called("setMyCommands");
  assert.deepEqual(menus.map((m) => m.scope), Array(2).fill({ type: "chat", chat_id: OWNER }));
  assert.deepEqual(menus[0].commands.map((c: any) => c.command), ["status", "off", "on", "lang", "help", "start"]);
  assert.deepEqual(menus.map((m) => m.commands[2].description), [messagesFor("en").commands.on, messagesFor("ru").commands.on]);
});

test("命令菜单设置失败不影响命令，下次再试", async () => {
  failing = "setMyCommands";
  await bot.handleUpdate(command(OWNER, "/on"));
  assert.equal(sent.length, 1);
  failing = undefined;
  await bot.handleUpdate(command(OWNER, "/on"));
  assert.equal(called("setMyCommands").length, 2);
});

test("/status 显示连接状态，并用查到的权限更新记录", async () => {
  const connectionLine = async () => {
    await bot.handleUpdate(command(OWNER, "/status"));
    return sent.at(-1)!.text.split("\n")[1];
  };
  assert.match(await connectionLine(), /none seen yet/);
  await bot.handleUpdate(message(chat, chat, "你好")); // 升级前就连着的，收到消息后也能认出来
  assert.equal(await connectionLine(), "Connection: connected");
  live = () => ({ rights: {} });
  assert.match(await connectionLine(), /not allowed to reply/);
  await bot.handleUpdate(message(chat, chat, "在吗"));
  assert.equal(aiCalls, 1); // 没有权限就不再调用 AI
  live = () => new Error("offline");
  assert.match(await connectionLine(), /not allowed to reply/); // 问不到时用上次的记录
  live = () => ({ is_enabled: false });
  assert.match(await connectionLine(), /not connected/);
  live = () => ({});
  assert.equal(await connectionLine(), "Connection: connected");
});

test("旧连接断开的通知来得晚，不会盖掉新连接", async () => {
  const event = (id: string, enabled: boolean) =>
    ({ update_id: seq++, business_connection: { ...connection(id, OWNER), is_enabled: enabled } }) as any;
  await bot.handleUpdate(event("new", true));
  await bot.handleUpdate(event("old", false));
  assert.equal(await store.get(`ownerconn:${OWNER}`), "new");
});
