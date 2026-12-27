import type { Messages } from "./types.js";

export const zhTW: Messages = {
  commands: {
    status: "查看目前狀態",
    off: "暫停全部自動回覆，如 /off 2h",
    on: "恢復自動回覆",
    lang: "選擇我和你說話用的語言",
    help: "查看指令說明",
    start: "如何把我連接到你的帳號",
  },
  start: (botName) =>
    `你好！你不在的時候，我會用 AI 替你回覆私訊。\n\n連接步驟（需要 Telegram Premium）：\n1. 在手機上開啟 設定 → Telegram Business → 聊天機器人。\n2. 輸入 ${botName}，選擇要讓我管理的聊天，並開啟「回覆訊息」權限。\n3. 連接成功後，我會在這裡告訴你。\n\n傳送 /help 查看全部指令。`,
  help: (commands) =>
    `${commands}\n\n/off 後面可以加時長，時間到會自動恢復：/off 30m（30 分鐘）、/off 2h（2 小時）、/off 1d（1 天）。你在某個聊天裡親自回覆後，我只會在那個聊天暫停。`,
  connected: (provider) =>
    `已連接 ✅ 現在會用 ${provider} 自動回覆你的私訊。\n\n在這裡傳送 /off 暫停全部自動回覆，/on 恢復，/status 查看狀態。`,
  disconnected: "已中斷連接，自動回覆停止。",
  noReplyRight: "已連接，但沒有給機器人「回覆訊息」的權限，請在 設定 → Telegram Business → 聊天機器人 裡開啟。",
  off: "已暫停全部自動回覆。傳送 /on 恢復。",
  offUntil: (time) => `已暫停全部自動回覆，${time} 自動恢復。想提前恢復就傳送 /on。`,
  offInvalid:
    "看不懂這個時長，所以什麼都沒改。可以這樣寫：/off 30m、/off 2h、/off 1d（最長 365d）。只傳送 /off 會一直暫停，直到你傳送 /on。",
  on: "自動回覆已開啟。",
  yourId: (id) => `你的 Telegram ID：${id}\n如果你是機器人的主人，請把它填到 OWNER_ID 並重新啟動。`,
  chooseLang: "我和你說話用哪種語言？不影響給別人的回覆。",
  followTelegram: "跟隨 Telegram",
  status: (s) =>
    [
      `自動回覆：${typeof s.off === "string" ? `已暫停，${s.off} 恢復` : s.off ? "已暫停" : "開啟中"}`,
      `連接：${
        {
          ok: "已連接",
          noReplyRight: "已連接，但沒有「回覆訊息」的權限",
          disconnected: "未連接，傳送 /start 查看步驟",
          unknown: "還沒有發現連接，傳送 /start 查看步驟",
        }[s.connection]
      }`,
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
