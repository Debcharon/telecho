import { sequentialize } from "@grammyjs/runner";
import { Bot, type Context } from "grammy";
import { hideToken } from "./redact.js";
import type { BusinessConnection, Message, MessageEntity, User } from "grammy/types";
import { config, THINKING_LEVELS } from "./config.js";
import { describeError, generateReply, modelLabel, searchEnabled, type ChatTurn, type GenerateResult, type Source } from "./ai/index.js";
import { detectLang, messagesFor, type Lang, type Messages } from "./i18n/index.js";
import { store } from "./store/index.js";
import { appVersion } from "./version.js";

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

interface ConnInfo {
  ownerId: number;
  ownerChatId: number;
  enabled: boolean;
  canReply: boolean;
}

// ---------- 存储小工具 ----------

const keys = {
  conn: (id: string) => `conn:${id}`,
  history: (connId: string, chatId: number) => `hist:${connId}:${chatId}`,
  pause: (connId: string, chatId: number) => `pause:${connId}:${chatId}`,
  globalOff: (ownerId: number) => `off:${ownerId}`,
  replySlot: (connId: string, chatId: number, slot: number) => `rate:${connId}:${chatId}:${slot}`,
  ownerReply: (connId: string, chatId: number) => `ownerreply:${connId}:${chatId}`,
  notice: (ownerId: number, kind: string) => `notice:${ownerId}:${kind}`,
  update: (id: number) => `upd:${id}`,
  lang: (ownerId: number) => `lang:${ownerId}`,
};

function toConnInfo(c: BusinessConnection): ConnInfo {
  return {
    ownerId: c.user.id,
    ownerChatId: c.user_chat_id,
    enabled: c.is_enabled,
    canReply: c.rights?.can_reply === true,
  };
}

/** 主人的 Telegram 换了语言就记下来：机器人主动发提醒时拿不到 language_code，只能用存下的 */
async function rememberLang(owner: User) {
  if (!owner.language_code) return;
  const lang = detectLang(owner.language_code);
  if ((await store.get<Lang>(keys.lang(owner.id))) !== lang) await store.set(keys.lang(owner.id), lang);
}

const ownerMessages = async (ownerId: number) => messagesFor(await store.get<Lang>(keys.lang(ownerId)));

async function getConn(ctx: Context, connId: string): Promise<ConnInfo> {
  const cached = await store.get<ConnInfo>(keys.conn(connId));
  if (cached) return cached;
  // 冷启动或内存存储丢失时，直接向 Telegram 查询
  const connection = await ctx.api.getBusinessConnection(connId);
  const info = toConnInfo(connection);
  if (isOwner(info.ownerId)) await rememberLang(connection.user);
  await store.set(keys.conn(connId), info, 30 * DAY);
  return info;
}

// 同一聊天的历史是「读出 → 追加 → 写回」，并发时要排队，否则会互相覆盖
const historyLocks = new Map<string, Promise<unknown>>();

/** 历史里的一条；主人亲自发的会带上 message_id，用来判断先后 */
type StoredTurn = ChatTurn & { ownerMessageId?: number };

/** beforeId：对方消息的 message_id，会插到主人在它之后发的回复前面 */
function appendHistory(connId: string, chatId: number, turn: StoredTurn, beforeId?: number): Promise<StoredTurn[]> {
  const key = keys.history(connId, chatId);
  const prev = historyLocks.get(key) ?? Promise.resolve();
  const task = prev.catch(() => {}).then(() => writeHistory(key, turn, beforeId));
  historyLocks.set(key, task);
  const release = () => {
    if (historyLocks.get(key) === task) historyLocks.delete(key);
  };
  task.then(release, release);
  return task;
}

async function writeHistory(key: string, turn: StoredTurn, beforeId = Infinity) {
  const list = (await store.get<StoredTurn[]>(key)) ?? [];
  // 主人的消息不排队，可能比更早的对方消息先记录
  const i = list.findIndex((t) => (t.ownerMessageId ?? 0) > beforeId);
  list.splice(i < 0 ? list.length : i, 0, turn);
  await store.set(key, list.slice(-config.historyLimit), 7 * DAY);
  return list.slice(-config.historyLimit);
}

/** 把一条消息转成给 AI 看的文字；非文字消息用英文占位描述，避免带偏回复的语言 */
function messageText(m: Message): string | undefined {
  if (m.text) return m.text;
  const cap = m.caption ? `: ${m.caption}` : "";
  if (m.photo) return `[Photo${cap}]`;
  if (m.sticker) return m.sticker.emoji ? `[Sticker ${m.sticker.emoji}]` : "[Sticker]";
  if (m.voice) return "[Voice message]";
  if (m.video || m.video_note) return `[Video${cap}]`;
  if (m.document) return `[File${m.document.file_name ? ` ${m.document.file_name}` : ""}${cap}]`;
  if (m.location) return "[Location]";
  return undefined;
}

function isExcluded(chat: Message["chat"]): boolean {
  const ids = [String(chat.id), ("username" in chat && chat.username?.toLowerCase()) || ""].filter(Boolean);
  if (config.onlyChats.length && !ids.some((i) => config.onlyChats.includes(i))) return true;
  return ids.some((i) => config.excludeChats.includes(i));
}

const isOwner = (userId?: number) => userId !== undefined && config.ownerIds.includes(String(userId));

function isStale(msg: Message): boolean {
  return config.maxMessageAgeMinutes > 0 && Date.now() / 1000 - msg.date > config.maxMessageAgeMinutes * 60;
}

/** 主人是否已关闭自动回复、暂停了这个聊天，或已经亲自回复了这条消息 */
async function ownerBlocks(connId: string, ownerId: number, msg: Message): Promise<boolean> {
  if (await store.get(keys.globalOff(ownerId))) return true;
  if (await store.get(keys.pause(connId, msg.chat.id))) return true;
  // 同一聊天里 message_id 递增，比它大说明主人是在这条消息之后回复的
  const repliedAt = await store.get<number>(keys.ownerReply(connId, msg.chat.id));
  return repliedAt !== null && repliedAt > msg.message_id;
}

/**
 * 这个聊天一小时内的回复次数还没到上限时，占一个名额并返回 true。
 * 每个名额是一个一小时后过期的 key，用 setIfAbsent 抢占：Vercel 多个实例同时处理也不会超额。
 */
async function takeReplySlot(connId: string, chatId: number): Promise<boolean> {
  if (config.maxRepliesPerHour <= 0) return true;
  for (let slot = 0; slot < config.maxRepliesPerHour; slot++)
    if (await store.setIfAbsent(keys.replySlot(connId, chatId, slot), HOUR)) return true;
  return false;
}

/** 用主人的语言私聊提醒；同样的提醒一小时最多发一次。默认按英文文字去重，换了语言也不会重复提醒 */
async function notifyOwner(ctx: Context, conn: ConnInfo, text: (t: Messages) => string, kind = text(messagesFor("en"))) {
  try {
    if (await store.setIfAbsent(keys.notice(conn.ownerId, kind), HOUR))
      await ctx.api.sendMessage(conn.ownerChatId, text(await ownerMessages(conn.ownerId)));
  } catch (err) {
    console.error("[bot] failed to notify the owner", err);
  }
}

/**
 * 同一聊天里对方的消息按顺序处理；主人的消息单独排队，
 * 这样 AI 还在生成时主人的回复也能立刻生效。
 */
function queueKey(ctx: Context): string | undefined {
  const m = ctx.businessMessage;
  if (m) {
    const side = m.from?.id === m.chat.id ? "peer" : "owner";
    return `${side}:${m.business_connection_id}:${m.chat.id}`;
  }
  const userId = ctx.businessConnection?.user.id ?? ctx.from?.id;
  return userId === undefined ? undefined : `user:${userId}`;
}

// ---------- 机器人 ----------

export function createBot(token = config.botToken) {
  if (!token) throw new Error("BOT_TOKEN is missing");
  const badId = config.ownerIds.find((id) => !/^\d+$/.test(id));
  if (badId) throw new Error(`OWNER_ID must be a numeric ID, not a username: ${badId}`);
  if (config.thinkingLevel && !THINKING_LEVELS.includes(config.thinkingLevel))
    throw new Error(`THINKING_LEVEL must be ${THINKING_LEVELS.join(" / ")} or empty: ${config.thinkingLevel}`);
  if (!config.ownerIds.length)
    console.warn("[bot] OWNER_ID is not set, so no message will be answered. Send /start to the bot to find your ID.");
  const bot = new Bot(token, process.env.BOT_INFO ? { botInfo: JSON.parse(process.env.BOT_INFO) } : undefined);
  hideToken(bot);

  bot.use(sequentialize(queueKey));

  // 去重：Telegram 在 webhook 超时后会重发同一个 update
  bot.use(async (ctx, next) => {
    if (await store.setIfAbsent(keys.update(ctx.update.update_id), DAY)) await next();
  });

  // 1) 你在 Telegram 设置里连接/断开/修改机器人权限时
  bot.on("business_connection", async (ctx) => {
    const c = ctx.businessConnection;
    if (!isOwner(c.user.id)) {
      console.warn(`[bot] ignored a connection from an account that is not the owner: ${c.user.id}`);
      return;
    }
    const info = toConnInfo(c);
    await store.set(keys.conn(c.id), info, 30 * DAY);
    await rememberLang(c.user);

    const t = await ownerMessages(info.ownerId);
    const note = !info.enabled ? t.disconnected : info.canReply ? t.connected(config.provider) : t.noReplyRight;
    await ctx.api.sendMessage(info.ownerChatId, note).catch(() => {});
  });

  // 2) 你的私聊里来了新消息（包括你自己发的）
  bot.on("business_message", async (ctx) => {
    const msg = ctx.businessMessage;
    const connId = msg.business_connection_id;
    if (!connId) return;
    const chatId = msg.chat.id;
    const conn = await getConn(ctx, connId);
    if (!isOwner(conn.ownerId)) return; // 别人把机器人连到了自己的账号
    const text = messageText(msg);

    // 机器人自己代发的消息：已经记录过了
    if (msg.sender_business_bot) return;

    // 你本人手动回复：记进历史，并让机器人在这个聊天里暂停一段时间
    if (msg.from?.id === conn.ownerId) {
      await store.set(keys.ownerReply(connId, chatId), msg.message_id, DAY);
      if (config.ownerTakeoverMinutes > 0)
        await store.set(keys.pause(connId, chatId), true, config.ownerTakeoverMinutes * 60);
      if (text) await appendHistory(connId, chatId, { role: "assistant", text, ownerMessageId: msg.message_id });
      await rememberLang(msg.from);
      return;
    }

    // 对方是机器人时不回复，避免两个机器人无限对聊
    if (msg.from?.is_bot) return;

    if (!text) return;
    const history = await appendHistory(connId, chatId, { role: "user", text }, msg.message_id);

    if (!conn.enabled || !conn.canReply) return;
    if (isExcluded(msg.chat)) return;
    if (isStale(msg)) return;
    if (await ownerBlocks(connId, conn.ownerId, msg)) return;

    if (!(await takeReplySlot(connId, chatId))) {
      console.warn(`[bot] chat ${chatId} reached the limit of ${config.maxRepliesPerHour} replies per hour, not replying`);
      const name = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || String(chatId);
      await notifyOwner(ctx, conn, (t) => t.rateLimited(name, config.maxRepliesPerHour), `rate:${chatId}`);
      return;
    }

    await ctx.replyWithChatAction("typing").catch(() => {});

    const system = config.persona + (await contextLine(msg, conn.ownerId));
    let reply: GenerateResult;
    try {
      reply = await generateReply({
        system,
        history,
        maxTokens: config.maxReplyTokens,
      });
    } catch (err) {
      console.error("[ai] failed to generate a reply", err);
      await notifyOwner(ctx, conn, (t) => t.replyFailed(describeError(err, t)));
      return; // 出错就不回，避免发出奇怪的内容
    }
    if (!reply.text) {
      console.warn("[ai] the reply is empty, nothing was sent");
      if (reply.truncated) await notifyOwner(ctx, conn, (t) => t.emptyReply);
      return;
    }
    if (isStale(msg)) return; // 等得太久，现在回复已经不合适
    // 生成要花几秒，期间主人可能已经亲自回复或发了 /off
    if (await ownerBlocks(connId, conn.ownerId, msg)) return;

    // grammY 会自动带上 business_connection_id
    for (const { text: body, entities } of toMessages(reply.text, reply.sources))
      await ctx.reply(body, entities.length ? { entities, link_preview_options: { is_disabled: true } } : undefined);
    await appendHistory(connId, chatId, { role: "assistant", text: reply.text });
  });

  // 3) 你直接和机器人私聊：开关命令
  bot.command("off", async (ctx) => {
    if (!isOwner(ctx.from?.id)) return;
    await store.set(keys.globalOff(ctx.from!.id), true);
    await rememberLang(ctx.from!);
    await ctx.reply((await ownerMessages(ctx.from!.id)).off);
  });
  bot.command("on", async (ctx) => {
    if (!isOwner(ctx.from?.id)) return;
    await store.del(keys.globalOff(ctx.from!.id));
    await rememberLang(ctx.from!);
    await ctx.reply((await ownerMessages(ctx.from!.id)).on);
  });
  bot.command(["status", "start"], async (ctx) => {
    // 还没配置主人时，告诉对方自己的 ID，方便填写 OWNER_ID
    if (!config.ownerIds.length) {
      await ctx.reply(messagesFor(detectLang(ctx.from?.language_code)).yourId(ctx.from?.id));
      return;
    }
    if (!isOwner(ctx.from?.id)) return;
    await rememberLang(ctx.from!);
    const t = await ownerMessages(ctx.from!.id);
    await ctx.reply(
      t.status({
        off: Boolean(await store.get(keys.globalOff(ctx.from!.id))),
        model: modelLabel(),
        thinking: config.thinkingLevel,
        search: searchEnabled(),
        excluded: config.excludeChats,
        takeoverMinutes: config.ownerTakeoverMinutes,
        version: appVersion(),
      }),
    );
  });

  bot.catch((err) => console.error("[bot] failed to handle an update", err.error));
  return bot;
}

const MAX_MESSAGE_LENGTH = 4096; // Telegram 单条消息的上限
// 来源是发给对方的，不知道对方用什么语言，所以只用符号
const SOURCES_PREFIX = "🔗 ";
const SOURCES_SEPARATOR = " · ";

interface OutgoingMessage {
  text: string;
  entities: MessageEntity[];
}

/**
 * 把回复拆成 Telegram 能发出的消息，太长就分多条。
 * 联网搜索时在末尾附上可点击的来源（各家 AI 都要求展示），放不下就单独发一条。
 */
export function toMessages(text: string, sources: Source[]): OutgoingMessage[] {
  const messages: OutgoingMessage[] = [];
  while (text.length > MAX_MESSAGE_LENGTH) {
    // 尽量在换行处断开；没有合适的换行就硬切，但不切开 emoji
    let end = text.lastIndexOf("\n", MAX_MESSAGE_LENGTH);
    if (end < MAX_MESSAGE_LENGTH / 2) end = MAX_MESSAGE_LENGTH;
    if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    messages.push({ text: text.slice(0, end), entities: [] });
    text = text.slice(end).trimStart();
  }
  if (text) messages.push({ text, entities: [] });
  if (!sources.length) return messages;

  // 限制数量和标题长度，保证来源本身不会超过一条消息
  const shown = sources.slice(0, 50).map(({ title, url }) => ({ title: [...title].slice(0, 30).join(""), url }));
  const block = SOURCES_PREFIX + shown.map((s) => s.title).join(SOURCES_SEPARATOR);
  let last = messages.at(-1);
  if (last && last.text.length + 2 + block.length <= MAX_MESSAGE_LENGTH) last.text += "\n\n";
  else messages.push((last = { text: "", entities: [] }));
  let offset = last.text.length + SOURCES_PREFIX.length;
  last.text += block;
  for (const { title, url } of shown) {
    last.entities.push({ type: "text_link", offset, length: title.length, url });
    offset += title.length + SOURCES_SEPARATOR.length;
  }
  return messages;
}

async function contextLine(msg: Message, ownerId: number): Promise<string> {
  const name = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ");
  // 用 en-US：Docker 镜像里的 Node 只带英文区域数据
  const now = new Date().toLocaleString("en-US", { timeZone: config.timeZone, dateStyle: "full", timeStyle: "short" });
  // 对方只发了图片或贴纸时看不出语言；不说明的话，AI 会跟着英文提示词用英文回复
  const lang = msg.from?.language_code ?? (await store.get<Lang>(keys.lang(ownerId)));
  return (
    `\n\nChatting with: ${name || "unknown"}${msg.from?.username ? ` (@${msg.from.username})` : ""}` +
    `\nCurrent time: ${now}` +
    (lang ? `\nOnly if the chat does not show which language they use, reply in: ${lang}` : "")
  );
}
