import { en } from "./en.js";
import { ru } from "./ru.js";
import type { Messages } from "./types.js";
import { zhCN } from "./zh-cn.js";
import { zhTW } from "./zh-tw.js";

export { COMMANDS, type ConnectionState, type Messages, type StatusInfo } from "./types.js";

// 这里只放给主人看的文字。日志、报错和给 AI 的提示词统一用英文；发给对方的内容不带固定文字
const catalog = { en, "zh-cn": zhCN, "zh-tw": zhTW, ru } satisfies Record<string, Messages>;

export type Lang = keyof typeof catalog;
export const LANGS = Object.keys(catalog) as Lang[];
/** 语言按钮上的名字，用各语言自己的写法，看不懂当前界面也能选 */
export const LANG_NAMES: Record<Lang, string> = { en: "English", "zh-cn": "简体中文", "zh-tw": "繁體中文", ru: "Русский" };

/** 没有记录或不认识的语言用英文 */
export const messagesFor = (lang?: string | null): Messages => catalog[lang as Lang] ?? en;

/** 把 Telegram 的 language_code（如 zh-hans、ru、pt-br）对应到支持的语言，没有对应的用英文 */
export function detectLang(code = ""): Lang {
  const [base, sub = ""] = code.toLowerCase().replaceAll("_", "-").split("-");
  if (base === "ru") return "ru";
  // 只看紧跟着的一段：zh-Hans-HK 写明了简体，不能因为地区是香港就用繁体
  if (base === "zh") return ["hant", "tw", "hk", "mo"].includes(sub) ? "zh-tw" : "zh-cn";
  return "en";
}
