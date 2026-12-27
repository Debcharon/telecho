export interface StatusInfo {
  off: boolean;
  model: string;
  thinking?: string;
  search: boolean;
  excluded: string[];
  takeoverMinutes: number;
  version: string;
}

/** 给主人看的全部文字；每种语言都要实现，漏一条就过不了类型检查 */
export interface Messages {
  connected(provider: string): string;
  disconnected: string;
  noReplyRight: string;
  off: string;
  on: string;
  yourId(id: number | undefined): string;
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
