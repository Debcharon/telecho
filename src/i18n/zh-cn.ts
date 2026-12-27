import type { Messages } from "./types.js";

export const zhCN: Messages = {
  commands: {
    status: "查看当前状态",
    off: "暂停全部自动回复，如 /off 2h",
    on: "恢复自动回复",
    lang: "选择我和你说话用的语言",
    help: "查看命令说明",
    start: "怎么把我连接到你的账号",
  },
  start: (botName) =>
    `你好！你不在的时候，我会用 AI 替你回复私聊。\n\n连接步骤（需要 Telegram Premium）：\n1. 在手机上打开 设置 → Telegram Business → 聊天机器人。\n2. 输入 ${botName}，选择要让我管理的聊天，并打开「回复消息」权限。\n3. 连接成功后，我会在这里告诉你。\n\n发 /help 查看全部命令。`,
  help: (commands) =>
    `${commands}\n\n/off 后面可以加时长，到时间会自动恢复：/off 30m（30 分钟）、/off 2h（2 小时）、/off 1d（1 天）。你在某个聊天里亲自回复后，我只会在那个聊天暂停。`,
  connected: (provider) =>
    `已连接 ✅ 现在会用 ${provider} 自动回复你的私聊。\n\n在这里发 /off 暂停全部自动回复，/on 恢复，/status 查看状态。`,
  disconnected: "已断开连接，自动回复停止。",
  noReplyRight: "已连接，但没有给机器人「回复消息」的权限，请在 设置 → Telegram Business → 聊天机器人 里打开。",
  off: "已暂停全部自动回复。发 /on 恢复。",
  offUntil: (time) => `已暂停全部自动回复，${time} 自动恢复。想提前恢复就发 /on。`,
  offInvalid:
    "没看懂这个时长，所以什么都没改。可以这样写：/off 30m、/off 2h、/off 1d（最长 365d）。只发 /off 会一直暂停，直到你发 /on。",
  on: "自动回复已开启。",
  yourId: (id) => `你的 Telegram ID：${id}\n如果你是机器人的主人，请把它填到 OWNER_ID 并重启。`,
  chooseLang: "我和你说话用哪种语言？不影响给别人的回复。",
  followTelegram: "跟随 Telegram",
  status: (s) =>
    [
      `自动回复：${typeof s.off === "string" ? `已暂停，${s.off} 恢复` : s.off ? "已暂停" : "开启中"}`,
      `连接：${
        {
          ok: "已连接",
          noReplyRight: "已连接，但没有「回复消息」的权限",
          disconnected: "未连接，发 /start 查看步骤",
          unknown: "还没有发现连接，发 /start 查看步骤",
        }[s.connection]
      }`,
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
