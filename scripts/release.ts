// 发版准备，由 .github/workflows/release.yml 调用：按当天日期（北京时间）生成版本号，
// 更新 package.json、package-lock.json 和 CHANGELOG.md，并写出 release-notes.md。提交、打 tag 和发布由 workflow 完成。
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const REPO_URL = `https://github.com/${process.env.GITHUB_REPOSITORY ?? "Debcharon/tg-ai-autoreply"}`;

export interface Commit {
  hash: string;
  subject: string;
  body: string;
}

/** 北京时间的 [年, 月, 日] */
function dateParts(now: Date): [number, number, number] {
  const d = new Date(now.getTime() + 8 * 3600_000);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}

/** 2026.12.27；当天已经发过就是 2026.12.27-2、-3…（月、日不补零，package.json 不接受 01 这种写法） */
export function nextVersion(now: Date, tags: string[]): string {
  const base = dateParts(now).join(".");
  let version = base;
  for (let n = 2; tags.includes(`v${version}`); n++) version = `${base}-${n}`;
  return version;
}

const SECTIONS = { feat: "Features", fix: "Bug Fixes", perf: "Performance", docs: "Documentation" };

/** 按 Conventional Commits 归类；build / ci / chore 等不写进更新日志 */
export function releaseNotes(commits: Commit[]): string {
  const lines: Record<string, string[]> = {};
  const add = (section: string, line: string) => (lines[section] ??= []).push(`* ${line}`);
  for (const { hash, subject, body } of commits) {
    const m = subject.match(/^(\w+)(?:\(([^)]+)\))?(!)?: (.+)$/);
    if (!m) continue;
    const [, type, scope, bang, text] = m;
    const prefix = scope ? `**${scope}:** ` : "";
    const breaking = body.match(/^BREAKING[ -]CHANGE: ([\s\S]+?)(?=\n\n|\n[\w-]+: |(?![\s\S]))/m)?.[1].replace(/\s*\n\s*/g, " ");
    if (breaking || bang) add("⚠ BREAKING CHANGES", prefix + (breaking ?? text));
    const section = SECTIONS[type as keyof typeof SECTIONS];
    if (section) add(section, `${prefix}${text} ([${hash.slice(0, 7)}](${REPO_URL}/commit/${hash}))`);
  }
  const order = ["⚠ BREAKING CHANGES", ...Object.values(SECTIONS)].filter((s) => lines[s]);
  return order.map((s) => `### ${s}\n\n${lines[s].join("\n")}`).join("\n\n") || "Internal changes only.";
}

function main() {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const last = git("describe", "--tags", "--abbrev=0", "--match", "v*");
  const commits = git("log", "--no-merges", "--format=%H%x1f%s%x1f%b%x1e", `${last}..HEAD`)
    .split("\x1e")
    .filter((c) => c.trim())
    .map((c) => {
      const [hash, subject, body] = c.trim().split("\x1f");
      return { hash, subject, body };
    });
  if (!commits.length) throw new Error(`${last} 之后没有新的提交，不需要发版`);

  const now = new Date();
  const version = nextVersion(now, git("tag").split("\n"));
  const notes = releaseNotes(commits);
  const day = dateParts(now).map((n) => String(n).padStart(2, "0")).join("-");
  const title = "# Changelog\n";
  const changelog = readFileSync("CHANGELOG.md", "utf8");
  if (!changelog.startsWith(title)) throw new Error(`CHANGELOG.md 应以「${title.trim()}」开头`);
  writeFileSync(
    "CHANGELOG.md",
    `${title}\n## [${version}](${REPO_URL}/compare/${last}...v${version}) (${day})\n\n${notes}\n${changelog.slice(title.length)}`,
  );
  writeFileSync("release-notes.md", `${notes}\n\n**Full changelog**: ${REPO_URL}/compare/${last}...v${version}\n`);
  execFileSync("npm", ["version", version, "--no-git-tag-version"], { stdio: "inherit" });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
  console.log(`${last} → v${version}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
