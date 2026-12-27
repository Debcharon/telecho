import type { Messages } from "./types.js";

export const en: Messages = {
  connected: (provider) =>
    `Connected ✅ I will now use ${provider} to answer your private chats.\n\nSend /off here to pause all auto-replies, /on to resume, or /status to check the current state.`,
  disconnected: "Disconnected. Auto-replies have stopped.",
  noReplyRight:
    "Connected, but I am not allowed to reply to messages. Turn this on in Settings → Telegram Business → Chatbots.",
  off: "All auto-replies are paused. Send /on to resume.",
  on: "Auto-replies are on.",
  yourId: (id) => `Your Telegram ID: ${id}\nIf you own this bot, set OWNER_ID to this number and restart.`,
  status: (s) =>
    [
      `Auto-reply: ${s.off ? "paused" : "on"}`,
      `AI: ${s.model}`,
      `Thinking level: ${s.thinking ?? "default"}`,
      `Web search: ${s.search ? "on" : "off"}`,
      `Excluded chats: ${s.excluded.join(", ") || "none"}`,
      `Pause after you reply: ${s.takeoverMinutes} min`,
      `Version: ${s.version}`,
    ].join("\n"),
  rateLimited: (name, limit) =>
    `⚠️ Auto-replies in the chat with “${name}” have reached the hourly limit (${limit}), so I am pausing there for now. You can change the limit with MAX_REPLIES_PER_HOUR.`,
  replyFailed: (reason) =>
    `⚠️ Auto-reply failed: ${reason}.\nSee the server log for details. You will be told about the same problem at most once an hour.`,
  emptyReply:
    "⚠️ The auto-reply was empty: thinking used up the whole output limit. Raise MAX_REPLY_TOKENS or set THINKING_LEVEL to low.",
  errors: {
    timeout: (seconds) => `the AI did not finish within ${seconds} s`,
    unreachable: "could not reach the AI, or the configuration is wrong",
    unauthorized: (status) => `the API key is invalid or lacks permission (${status})`,
    quota: (status) => `out of quota or too many requests (${status})`,
    notFound: "model or API address not found (404)",
    server: (status) => `the AI service is having problems (${status})`,
    rejected: (status) => `the AI rejected the request; check the API key, model name and THINKING_LEVEL (${status})`,
  },
};
