// 存储里的 key，以及主人、连接和语言的读写
import type { Api } from "grammy";
import type { BusinessConnection, User } from "grammy/types";
import { config } from "./config.js";
import { detectLang, messagesFor, type Lang } from "./i18n/index.js";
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
  history: (connId: string, chatId: number) => `hist:${connId}:${chatId}`,
  pause: (connId: string, chatId: number) => `pause:${connId}:${chatId}`,
  globalOff: (ownerId: number) => `off:${ownerId}`,
  replySlot: (connId: string, chatId: number, slot: number) => `rate:${connId}:${chatId}:${slot}`,
  ownerReply: (connId: string, chatId: number) => `ownerreply:${connId}:${chatId}`,
  notice: (ownerId: number, kind: string) => `notice:${ownerId}:${kind}`,
  update: (id: number) => `upd:${id}`,
  lang: (ownerId: number) => `lang:${ownerId}`,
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

export const ownerLang = (ownerId: number) => store.get<Lang>(keys.lang(ownerId));

export const ownerMessages = async (ownerId: number) => messagesFor(await ownerLang(ownerId));

export async function saveConn(c: BusinessConnection): Promise<ConnInfo> {
  const info = toConnInfo(c);
  await store.set(keys.conn(c.id), info, 30 * DAY);
  if (isOwner(info.ownerId)) await rememberLang(c.user);
  return info;
}

export async function getConn(api: Api, connId: string): Promise<ConnInfo> {
  const cached = await store.get<ConnInfo>(keys.conn(connId));
  // 冷启动或内存存储丢失时，直接向 Telegram 查询
  return cached ?? saveConn(await api.getBusinessConnection(connId));
}
