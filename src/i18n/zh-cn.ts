import type { Messages } from "./types.js";

export const zhCN: Messages = {
  connected: (provider) =>
    `已连接 ✅ 现在会用 ${provider} 自动回复你的私聊。\n\n在这里发 /off 暂停全部自动回复，/on 恢复，/status 查看状态。`,
  disconnected: "已断开连接，自动回复停止。",
  noReplyRight: "已连接，但没有给机器人「回复消息」的权限，请在 设置 → Telegram Business → 聊天机器人 里打开。",
  off: "已暂停全部自动回复。发 /on 恢复。",
  on: "自动回复已开启。",
  yourId: (id) => `你的 Telegram ID：${id}\n如果你是机器人的主人，请把它填到 OWNER_ID 并重启。`,
  status: (s) =>
    [
      `自动回复：${s.off ? "已暂停" : "开启中"}`,
      `AI：${s.model}`,
      `思考强度：${s.thinking ?? "默认"}`,
      `联网搜索：${s.search ? "开启" : "关闭"}`,
      `排除名单：${s.excluded.join(", ") || "无"}`,
      `手动回复后暂停：${s.takeoverMinutes} 分钟`,
      `版本：${s.version}`,
    ].join("\n"),
  rateLimited: (name, limit) =>
    `⚠️ 和「${name}」的聊天一小时内已自动回复 ${limit} 次，先暂停回复。上限可用 MAX_REPLIES_PER_HOUR 调整。`,
  replyFailed: (reason) => `⚠️ 自动回复失败：${reason}。\n详情见服务器日志，同样的问题一小时内只提醒一次。`,
  emptyReply: "⚠️ 自动回复为空：输出上限被思考用完了。请调大 MAX_REPLY_TOKENS，或把 THINKING_LEVEL 设为 low。",
  errors: {
    timeout: (seconds) => `AI 超过 ${seconds} 秒没有完成`,
    unreachable: "没有连上 AI，或配置有误",
    unauthorized: (status) => `API key 无效或没有权限（${status}）`,
    quota: (status) => `额度用完或请求太频繁（${status}）`,
    notFound: "找不到模型或接口地址（404）",
    server: (status) => `AI 服务暂时出错（${status}）`,
    rejected: (status) => `AI 拒绝了请求，请检查 API key、模型名和 THINKING_LEVEL（${status}）`,
  },
};
