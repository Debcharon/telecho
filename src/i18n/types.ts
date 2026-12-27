/** 命令菜单和 /help 都按这个顺序显示 */
export const COMMANDS = ["status", "off", "on", "lang", "help", "start"] as const;
export type CommandName = (typeof COMMANDS)[number];

/** unknown：机器人还没见过任何连接，说不准有没有连上 */
export type ConnectionState = "ok" | "noReplyRight" | "disconnected" | "unknown";

export interface StatusInfo {
  /** 定时暂停时是恢复的时间 */
  off: boolean | string;
  connection: ConnectionState;
  model: string;
  thinking?: string;
  search: boolean;
  excluded: string[];
  takeoverMinutes: number;
  version: string;
}

/** 给主人看的全部文字；每种语言都要实现，漏一条就过不了类型检查 */
export interface Messages {
  /** 命令菜单里的说明 */
  commands: Record<CommandName, string>;
  start(botName: string): string;
  /** commands：每行一条「/命令 — 说明」 */
  help(commands: string): string;
  connected(provider: string): string;
  disconnected: string;
  noReplyRight: string;
  off: string;
  offUntil(time: string): string;
  offInvalid: string;
  on: string;
  yourId(id: number | undefined): string;
  chooseLang: string;
  followTelegram: string;
  status(s: StatusInfo): string;
  rateLimited(name: string, limit: number): string;
  replyFailed(reason: string): string;
  emptyReply: string;
  /** AI 出错的原因，会填进 replyFailed */
  errors: {
    timeout(seconds: number): string;
    unreachable: string;
    unauthorized(status: number): string;
    quota(status: number): string;
    notFound: string;
    server(status: number): string;
    rejected(status: number): string;
  };
}
