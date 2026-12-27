// 语言识别，以及四种语言的文字有没有漏填变量
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMANDS, detectLang, LANG_NAMES, LANGS, messagesFor, type Messages, type StatusInfo } from "../src/i18n/index.js";

test("按 Telegram 的 language_code 选语言", () => {
  const cases: Record<string, string> = {
    en: "en",
    "pt-br": "en",
    "": "en",
    ru: "ru",
    "ru-RU": "ru",
    zh: "zh-cn",
    "zh-hans": "zh-cn",
    "zh-CN": "zh-cn",
    "zh-Hans-HK": "zh-cn",
    "zh-hant": "zh-tw",
    zh_TW: "zh-tw",
    "zh-HK": "zh-tw",
    "zh-Hant-CN": "zh-tw",
  };
  for (const [code, lang] of Object.entries(cases)) assert.equal(detectLang(code), lang, code);
  assert.equal(detectLang(undefined), "en");
});

test("没有记录或不认识的语言用英文", () => {
  for (const lang of [null, undefined, "xx"]) assert.equal(messagesFor(lang), messagesFor("en"));
});

const info: StatusInfo = {
  off: false,
  connection: "ok",
  model: "MODEL",
  thinking: "low",
  search: true,
  excluded: ["a", "b"],
  takeoverMinutes: 37,
  version: "VERSION",
};

/** 每条文字，以及里面必须出现的内容 */
const required = (m: Messages): [string, string[]][] => [
  [m.connected("PROVIDER"), ["PROVIDER", "/off", "/on", "/status"]],
  [m.disconnected, []],
  [m.noReplyRight, ["Telegram", "→"]],
  [m.off, ["/on"]],
  [m.offUntil("TIME"), ["TIME", "/on"]],
  [m.offInvalid, ["/off 30m", "/off 2h", "/off 1d", "365d", "/on"]],
  [m.start("@BOT"), ["@BOT", "Telegram Premium", "1.", "2.", "3.", "/help"]],
  [m.help("LIST"), ["LIST", "/off 30m", "/off 2h", "/off 1d"]],
  [m.chooseLang, []],
  [m.followTelegram, ["Telegram"]],
  [m.status({ ...info, off: "TIME" }), ["TIME"]],
  [m.status({ ...info, connection: "unknown" }), ["/start"]],
  [m.status({ ...info, connection: "disconnected" }), ["/start"]],
  ...COMMANDS.map((name): [string, string[]] => [m.commands[name], name === "off" ? ["/off 2h"] : []]),
  [m.on, []],
  [m.yourId(123), ["123", "OWNER_ID"]],
  [m.status(info), ["MODEL", "low", "a, b", "37", "VERSION"]],
  [m.rateLimited("NAME", 30), ["NAME", "30", "MAX_REPLIES_PER_HOUR"]],
  [m.replyFailed("REASON"), ["REASON"]],
  [m.emptyReply, ["MAX_REPLY_TOKENS", "THINKING_LEVEL"]],
  [m.errors.timeout(45), ["45"]],
  [m.errors.unreachable, []],
  [m.errors.unauthorized(401), ["401"]],
  [m.errors.quota(429), ["429"]],
  [m.errors.notFound, ["404"]],
  [m.errors.server(503), ["503"]],
  [m.errors.rejected(400), ["400", "THINKING_LEVEL"]],
];

for (const lang of LANGS) {
  test(`${lang}：文字齐全，变量都填进去了`, () => {
    const m = messagesFor(lang);
    for (const [text, parts] of required(m)) {
      assert.ok(text.trim() && !/undefined|null/.test(text), text);
      for (const part of parts) assert.ok(text.includes(part), `${text} 缺少 ${part}`);
    }
    assert.notEqual(m.status(info), m.status({ ...info, off: true }));
    assert.notEqual(m.status(info), m.status({ ...info, search: false }));
    assert.equal(m.status(info).split("\n").length, 8);
    const states = (["ok", "noReplyRight", "disconnected", "unknown"] as const).map((connection) => m.status({ ...info, connection }));
    assert.equal(new Set(states).size, 4);
    assert.ok(COMMANDS.every((name) => m.commands[name].length <= 256)); // Telegram 的上限
    assert.ok(LANG_NAMES[lang]);
    assert.ok(!/undefined|null/.test(m.status({ ...info, thinking: undefined, excluded: [] })));
    if (lang !== "en") assert.ok(required(m).every(([text], i) => text !== required(messagesFor("en"))[i][0]));
    if (lang === "en" || lang === "ru") assert.doesNotMatch(required(m).flat().join(), /[\p{Script=Han}：（）「」]/u);
  });
}
