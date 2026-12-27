import type { Bot } from "grammy";

/** Telegram 的请求地址里带着 token，断网等错误会把整个地址写进报错；在源头遮掉，之后怎么打印都不会泄露 */
export function hideToken(bot: Bot): void {
  bot.api.config.use(async (prev, method, payload, signal) => {
    try {
      return await prev(method, payload, signal);
    } catch (err) {
      // grammY 的 HttpError 把原始错误放在 error 里
      for (const e of [err, (err as { error?: unknown } | undefined)?.error]) {
        if (!(e instanceof Error)) continue;
        e.message = e.message.replaceAll(bot.token, "<token>");
        e.stack = e.stack?.replaceAll(bot.token, "<token>");
      }
      throw err;
    }
  });
}
