import type { Messages } from "./types.js";

export const en: Messages = {
  commands: {
    status: "Show the current state",
    off: "Pause all auto-replies, e.g. /off 2h",
    on: "Resume auto-replies",
    lang: "Choose my language",
    help: "List the commands",
    start: "How to connect me to your account",
  },
  start: (botName) =>
    `Hi! While you are away, I answer your private chats with AI.\n\nTo connect me (needs Telegram Premium):\n1. On your phone, open Settings → Telegram Business → Chatbots.\n2. Enter ${botName}, choose which chats I may handle and allow me to reply to messages.\n3. I will confirm the connection here.\n\nSend /help to see all commands.`,
  help: (commands) =>
    `${commands}\n\n/off accepts a duration, after which auto-replies resume by themselves: /off 30m, /off 2h, /off 1d. When you reply in a chat yourself, I pause in that chat only.`,
  connected: (provider) =>
    `Connected ✅ I will now use ${provider} to answer your private chats.\n\nSend /off here to pause all auto-replies, /on to resume, or /status to check the current state.`,
  disconnected: "Disconnected. Auto-replies have stopped.",
  noReplyRight:
    "Connected, but I am not allowed to reply to messages. Turn this on in Settings → Telegram Business → Chatbots.",
  off: "All auto-replies are paused. Send /on to resume.",
  offUntil: (time) => `All auto-replies are paused until ${time}. Send /on to resume earlier.`,
  offInvalid:
    "I did not understand that duration, so nothing has changed. Examples: /off 30m, /off 2h, /off 1d (365d at most). Send just /off to pause until you send /on.",
  on: "Auto-replies are on.",
  yourId: (id) => `Your Telegram ID: ${id}\nIf you own this bot, set OWNER_ID to this number and restart.`,
  chooseLang: "Which language should I use with you? This does not affect replies to other people.",
  followTelegram: "Same as Telegram",
  status: (s) =>
    [
      `Auto-reply: ${typeof s.off === "string" ? `paused until ${s.off}` : s.off ? "paused" : "on"}`,
      `Connection: ${
        {
          ok: "connected",
          noReplyRight: "connected, but I am not allowed to reply to messages",
          disconnected: "not connected, send /start for the steps",
          unknown: "none seen yet, send /start for the steps",
        }[s.connection]
      }`,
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
