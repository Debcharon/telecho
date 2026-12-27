import type { Messages } from "./types.js";

export const zhTW: Messages = {
  connected: (provider) =>
    `已連接 ✅ 現在會用 ${provider} 自動回覆你的私訊。\n\n在這裡傳送 /off 暫停全部自動回覆，/on 恢復，/status 查看狀態。`,
  disconnected: "已中斷連接，自動回覆停止。",
  noReplyRight: "已連接，但沒有給機器人「回覆訊息」的權限，請在 設定 → Telegram Business → 聊天機器人 裡開啟。",
  off: "已暫停全部自動回覆。傳送 /on 恢復。",
  on: "自動回覆已開啟。",
  yourId: (id) => `你的 Telegram ID：${id}\n如果你是機器人的主人，請把它填到 OWNER_ID 並重新啟動。`,
  status: (s) =>
    [
      `自動回覆：${s.off ? "已暫停" : "開啟中"}`,
      `AI：${s.model}`,
      `思考強度：${s.thinking ?? "預設"}`,
      `網路搜尋：${s.search ? "開啟" : "關閉"}`,
      `排除名單：${s.excluded.join(", ") || "無"}`,
      `手動回覆後暫停：${s.takeoverMinutes} 分鐘`,
      `版本：${s.version}`,
    ].join("\n"),
  rateLimited: (name, limit) =>
    `⚠️ 和「${name}」的聊天一小時內已自動回覆 ${limit} 次，先暫停回覆。上限可用 MAX_REPLIES_PER_HOUR 調整。`,
  replyFailed: (reason) => `⚠️ 自動回覆失敗：${reason}。\n詳情請見伺服器日誌，同樣的問題一小時內只提醒一次。`,
  emptyReply: "⚠️ 自動回覆是空的：輸出上限被思考用完了。請調高 MAX_REPLY_TOKENS，或把 THINKING_LEVEL 設為 low。",
  errors: {
    timeout: (seconds) => `AI 超過 ${seconds} 秒沒有完成`,
    unreachable: "無法連上 AI，或設定有誤",
    unauthorized: (status) => `API key 無效或沒有權限（${status}）`,
    quota: (status) => `額度用完或請求太頻繁（${status}）`,
    notFound: "找不到模型或 API 位址（404）",
    server: (status) => `AI 服務暫時出錯（${status}）`,
    rejected: (status) => `AI 拒絕了請求，請檢查 API key、模型名稱和 THINKING_LEVEL（${status}）`,
  },
};
