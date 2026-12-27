// 存储里的 key，以及主人、连接和语言的读写；bot.ts 和 commands.ts 共用
import type { Api } from "grammy";
import type { BusinessConnection, User } from "grammy/types";
import { config } from "./config.js";
import { detectLang, messagesFor, type ConnectionState, type Lang } from "./i18n/index.js";
import { store } from "./store/index.js";

export const HOUR = 60 * 60;
export const DAY = 24 * HOUR;

export interface ConnInfo {
  ownerId: number;
  ownerChatId: number;
  enabled: boolean;
  canReply: boolean;
}

export const keys = {
  conn: (id: string) => `conn:${id}`,
  /** 主人当前的连接 id，/status 用它查连接状态 */
  ownerConn: (ownerId: number) => `ownerconn:${ownerId}`,
  history: (connId: string, chatId: number) => `hist:${connId}:${chatId}`,
  pause: (connId: string, chatId: number) => `pause:${connId}:${chatId}`,
  /** true = 一直暂停；数字 = 定时暂停的恢复时间（毫秒），同时设了过期时间，到点自动消失 */
  globalOff: (ownerId: number) => `off:${ownerId}`,
  replySlot: (connId: string, chatId: number, slot: number) => `rate:${connId}:${chatId}:${slot}`,
  ownerReply: (connId: string, chatId: number) => `ownerreply:${connId}:${chatId}`,
  notice: (ownerId: number, kind: string) => `notice:${ownerId}:${kind}`,
  update: (id: number) => `upd:${id}`,
  /** 从 Telegram 识别到的语言 */
  lang: (ownerId: number) => `lang:${ownerId}`,
  /** 用 /lang 固定的语言，优先于识别到的 */
  chosenLang: (ownerId: number) => `chosenlang:${ownerId}`,
  menu: (botId: number, ownerId: number) => `menu:${botId}:${ownerId}`,
};

export const isOwner = (userId?: number) => userId !== undefined && config.ownerIds.includes(String(userId));

function toConnInfo(c: BusinessConnection): ConnInfo {
  return {
    ownerId: c.user.id,
    ownerChatId: c.user_chat_id,
    enabled: c.is_enabled,
    canReply: c.rights?.can_reply === true,
  };
}

/** 主人的 Telegram 换了语言就记下来：机器人主动发提醒时拿不到 language_code，只能用存下的 */
export async function rememberLang(owner: User) {
  if (!owner.language_code) return;
  const lang = detectLang(owner.language_code);
  if ((await store.get<Lang>(keys.lang(owner.id))) !== lang) await store.set(keys.lang(owner.id), lang);
}

/** 主人的 Telegram 语言，不管 /lang 选了什么 */
export const telegramLang = (ownerId: number) => store.get<Lang>(keys.lang(ownerId));

/** 给主人看的文字，优先用 /lang 选的语言 */
export const ownerMessages = async (ownerId: number) =>
  messagesFor((await store.get<Lang>(keys.chosenLang(ownerId))) ?? (await telegramLang(ownerId)));

/** 旧连接断开的通知可能比新连接来得晚，所以已断开的不覆盖现有记录 */
async function rememberOwnerConn(connId: string, info: ConnInfo) {
  const known = await store.get<string>(keys.ownerConn(info.ownerId));
  if (known !== connId && (info.enabled || !known)) await store.set(keys.ownerConn(info.ownerId), connId);
}

export async function saveConn(c: BusinessConnection): Promise<ConnInfo> {
  const info = toConnInfo(c);
  await store.set(keys.conn(c.id), info, 30 * DAY);
  if (isOwner(info.ownerId)) {
    await rememberOwnerConn(c.id, info);
    await rememberLang(c.user);
  }
  return info;
}

export async function getConn(api: Api, connId: string): Promise<ConnInfo> {
  const cached = await store.get<ConnInfo>(keys.conn(connId));
  // 冷启动或内存存储丢失时，直接向 Telegram 查询
  if (!cached) return saveConn(await api.getBusinessConnection(connId));
  if (isOwner(cached.ownerId)) await rememberOwnerConn(connId, cached);
  return cached;
}

/** 直接问 Telegram，顺便更新记录；问不到时用上次的记录 */
export async function connectionState(api: Api, ownerId: number): Promise<ConnectionState> {
  const connId = await store.get<string>(keys.ownerConn(ownerId));
  if (!connId) return "unknown";
  const info = await api
    .getBusinessConnection(connId)
    .then(saveConn)
    .catch(() => store.get<ConnInfo>(keys.conn(connId)));
  if (!info?.enabled) return "disconnected";
  return info.canReply ? "ok" : "noReplyRight";
}
