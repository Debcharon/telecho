// 主人和机器人私聊时用的命令，以及 Telegram 里的命令菜单
import { GrammyError, type Api, type Bot } from "grammy";
import type { InlineKeyboardButton } from "grammy/types";
import { modelLabel, searchEnabled } from "./ai/index.js";
import { config } from "./config.js";
import { COMMANDS, detectLang, LANG_NAMES, LANGS, messagesFor, type Lang } from "./i18n/index.js";
import { connectionState, DAY, HOUR, isOwner, keys, ownerMessages, rememberLang } from "./state.js";
import { store } from "./store/index.js";
import { appVersion } from "./version.js";

const MAX_PAUSE = 365 * DAY;

/** 把 30m、2h、1d12h 这样的时长换算成秒；看不懂、为 0 或太长时返回 undefined */
export function parseDuration(text: string): number | undefined {
  const compact = text.trim().toLowerCase().replace(/ (?=[dhm])/g, "");
  const m = /^(?:(\d+)d)? ?(?:(\d+)h)? ?(?:(\d+)m)?$/.exec(compact);
  if (!m) return undefined;
  const [d, h, min] = m.slice(1).map((n) => Number(n ?? 0));
  const seconds = d * DAY + h * HOUR + min * 60;
  return seconds > 0 && seconds <= MAX_PAUSE ? seconds : undefined;
}

/** 如 2026-12-27 20:30 (Asia/Shanghai)。用 en-US：Docker 镜像里的 Node 只带英文区域数据 */
export function formatTime(ms: number): string {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: config.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(format.formatToParts(ms).map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} (${config.timeZone})`;
}

/**
 * 按主人的语言设置命令菜单，只在主人的私聊里显示，陌生人看不到。
 * 存下设过的内容，没有变化就不再请求 Telegram；换语言或升级后命令有变时会自动更新。
 */
export async function syncMenu(api: Api, botId: number, ownerId: number) {
  try {
    const { commands } = await ownerMessages(ownerId);
    const menu = COMMANDS.map((command) => ({ command, description: commands[command] }));
    const key = keys.menu(botId, ownerId);
    if (JSON.stringify(await store.get(key)) === JSON.stringify(menu)) return;
    await api.setMyCommands(menu, { scope: { type: "chat", chat_id: ownerId } });
    await store.set(key, menu);
  } catch (err) {
    // 主人还没和机器人说过话时会失败，等主人发来第一条命令时再设
    console.warn(`[bot] could not set the command menu for ${ownerId}:`, err instanceof GrammyError ? err.description : err);
  }
}

async function langPanel(ownerId: number) {
  const chosen = (await store.get<Lang>(keys.chosenLang(ownerId))) ?? "auto";
  const t = await ownerMessages(ownerId);
  const button = (code: Lang | "auto", label: string): InlineKeyboardButton => ({
    text: code === chosen ? `✅ ${label}` : label,
    callback_data: `lang:${code}`,
  });
  return {
    text: t.chooseLang,
    reply_markup: {
      inline_keyboard: [
        [button("auto", t.followTelegram)],
        ...LANGS.map((code) => [button(code, LANG_NAMES[code])]),
      ],
    },
  };
}

export function registerCommands(bot: Bot) {
  // 只听和机器人的私聊；business_message 也算“私聊”，所以要先限定 update 的种类
  const chat = bot.on(["message", "callback_query:data"]).chatType("private");

  // 还没配置主人时，告诉对方自己的 ID，方便填写 OWNER_ID
  chat.command(["start", "help", "status"], async (ctx, next) => {
    if (config.ownerIds.length) return next();
    await ctx.reply(messagesFor(detectLang(ctx.from.language_code)).yourId(ctx.from.id));
  });

  const owner = chat.filter((ctx) => isOwner(ctx.from.id));
  owner.use(async (ctx, next) => {
    await rememberLang(ctx.from);
    await next();
    await syncMenu(ctx.api, ctx.me.id, ctx.from.id); // 放在最后，不耽误回复
  });

  owner.command("start", async (ctx) => {
    const name = ctx.me.username ? `@${ctx.me.username}` : ctx.me.first_name;
    await ctx.reply((await ownerMessages(ctx.from.id)).start(name));
  });

  owner.command("help", async (ctx) => {
    const t = await ownerMessages(ctx.from.id);
    await ctx.reply(t.help(COMMANDS.map((name) => `/${name} — ${t.commands[name]}`).join("\n")));
  });

  owner.command("status", async (ctx) => {
    const off = await store.get<true | number>(keys.globalOff(ctx.from.id));
    const connection = await connectionState(ctx.api, ctx.from.id);
    const t = await ownerMessages(ctx.from.id);
    await ctx.reply(
      t.status({
        off: typeof off === "number" ? formatTime(off) : Boolean(off),
        connection,
        model: modelLabel(),
        thinking: config.thinkingLevel,
        search: searchEnabled(),
        excluded: config.excludeChats,
        takeoverMinutes: config.ownerTakeoverMinutes,
        version: appVersion(),
      }),
    );
  });

  owner.command("off", async (ctx) => {
    const t = await ownerMessages(ctx.from.id);
    if (!ctx.match.trim()) {
      await store.set(keys.globalOff(ctx.from.id), true);
      await ctx.reply(t.off);
      return;
    }
    const seconds = parseDuration(ctx.match);
    if (!seconds) {
      await ctx.reply(t.offInvalid);
      return;
    }
    const until = Date.now() + seconds * 1000;
    await store.set(keys.globalOff(ctx.from.id), until, seconds);
    await ctx.reply(t.offUntil(formatTime(until)));
  });

  owner.command("on", async (ctx) => {
    await store.del(keys.globalOff(ctx.from.id));
    await ctx.reply((await ownerMessages(ctx.from.id)).on);
  });

  owner.command("lang", async (ctx) => {
    const { text, reply_markup } = await langPanel(ctx.from.id);
    await ctx.reply(text, { reply_markup });
  });

  owner.callbackQuery(/^lang:(.+)$/, async (ctx) => {
    const code = ctx.match[1];
    if (code === "auto") await store.del(keys.chosenLang(ctx.from.id));
    else if (LANGS.includes(code as Lang)) await store.set(keys.chosenLang(ctx.from.id), code);
    await ctx.answerCallbackQuery().catch(() => {}); // 点击太久以前的按钮会报错，不影响切换
    const { text, reply_markup } = await langPanel(ctx.from.id);
    await ctx.editMessageText(text, { reply_markup }).catch((err) => {
      // 点了当前已选的语言，内容没有变化
      if (!(err instanceof GrammyError && err.description.includes("not modified"))) throw err;
    });
  });
}
