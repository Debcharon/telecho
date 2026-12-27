# Telecho

[English](README.md) | 简体中文

你不在时，用 AI 替你回复 Telegram 私聊：把机器人连接到你自己的账号（Telegram Business）后，别人私聊你，它会以你的口吻自动回复。

- AI 可切换：**Gemini（默认）**、OpenAI 及所有 OpenAI 兼容接口（DeepSeek、通义千问、OpenRouter、Ollama…）、Claude。改 `AI_PROVIDER` 即可。
- 可选联网搜索（`WEB_SEARCH=on`），需要最新信息时自动查，并附上来源。
- 带最近聊天记录作为上下文，可自定义语气（`PERSONA_PROMPT`）。
- 排除名单 / 白名单；你亲自回复后该聊天自动暂停一段时间，避免抢话。
- 只为 `OWNER_ID` 指定的账号工作，别人连接你的机器人不会生效。
- 和机器人私聊发命令就能开关、定时暂停、查看状态，见[命令](#命令)。
- 每个聊天限制每小时回复次数；AI 出错时私聊提醒你。
- 机器人发给你的文字支持简体中文、繁体中文、英语和俄语，默认跟随你的 Telegram 语言（其他语言显示英文），也可以用 `/lang` 固定。
- 存储可切换：**SQLite（默认）**、MySQL/MariaDB、PostgreSQL、Upstash Redis。
- 部署方式：自己的服务器（Docker 或 systemd，长轮询，不需要域名和 HTTPS），或者 Vercel webhook。

## 前提

1. **Telegram Premium**：只有 Premium 账号才能连接聊天机器人。
2. 在 [@BotFather](https://t.me/BotFather) 创建机器人，拿到 token；然后 `/mybots` → 选你的机器人 → **Bot Settings → Secretary Mode（旧称 Business Mode）→ 打开**。
3. 一个 AI 的 API key（Gemini 在 https://aistudio.google.com/apikey 申请）。
4. Node.js 26 LTS（推荐，最低 22.13，因为用了 Node 内置的 SQLite）；用 Docker 部署则不需要装 Node。

## 本地运行

```bash
npm install
cp .env.example .env    # 填 BOT_TOKEN 和 GEMINI_API_KEY
npm run dev
```

给机器人发 `/start`，把它回复的数字 ID 填到 `.env` 的 `OWNER_ID`，然后重启（**不填不会自动回复**）。

然后在 Telegram 手机端：**设置 → Telegram Business → 聊天机器人（Chatbots）**，输入你的机器人用户名，
选择要管理的聊天，并打开「回复消息」权限。连接成功后机器人会私聊你一条确认消息。
用另一个账号给你发私聊试试。

## 命令

在和机器人的私聊里发送，只有 `OWNER_ID` 指定的账号有效。命令菜单也只有你能看到，第一次发命令后出现。

| 命令 | 作用 |
|---|---|
| `/status` | 查看是否暂停、连接和权限、当前模型、版本等 |
| `/off` | 暂停全部自动回复，直到发 `/on` |
| `/off 2h` | 暂停一段时间后自动恢复。单位是 `d`（天）、`h`（小时）、`m`（分钟），可以组合成 `1d12h`，最长 `365d` |
| `/on` | 恢复自动回复 |
| `/lang` | 选择机器人和你说话用的语言，不影响给别人的回复 |
| `/help` | 查看命令说明 |
| `/start` | 查看怎么把机器人连接到你的账号 |

恢复时间按 `TZ_DISPLAY` 设定的时区显示（默认 `Asia/Shanghai`）。

## 部署到自己的服务器（推荐）

机器人用长轮询主动向 Telegram 拉消息，**不需要域名、HTTPS 或开放端口**，服务器能访问 Telegram 和 AI 接口就行
（国内服务器需要能访问 api.telegram.org 和 Google/OpenAI 等接口）。

### 选存储

| STORE | 说明 |
|---|---|
| `sqlite` | 默认。数据存在 `./data/bot.db` 一个文件里，不用装任何数据库 |
| `mysql` | 已有 MySQL / MariaDB 时用。先建库和用户，表会自动创建：`DATABASE_URL=mysql://用户:密码@127.0.0.1:3306/tgbot` |
| `postgres` | `DATABASE_URL=postgres://用户:密码@127.0.0.1:5432/tgbot` |

MySQL 建库示例：
```sql
CREATE DATABASE tgbot CHARACTER SET utf8mb4;
CREATE USER 'tgbot'@'%' IDENTIFIED BY '换成你的密码';
GRANT ALL ON tgbot.* TO 'tgbot'@'%';
```

### 方式一：Docker

镜像已发布（amd64 / arm64）：`microcharon/telecho`（Docker Hub）和 `ghcr.io/debcharon/telecho`。
`latest` 跟随 main 分支；想固定版本就用发布日期标签，如 `2026.12.27`。只需要 `docker-compose.yml` 和 `.env` 两个文件：

```bash
cp .env.example .env      # 填 BOT_TOKEN、OWNER_ID、GEMINI_API_KEY，选 STORE
docker compose pull
docker compose up -d
docker compose logs -f    # 看到 `Bot started` 就行
```
SQLite 数据保存在宿主机的 `./data` 目录。数据库装在宿主机上时，`DATABASE_URL` 的主机名写 `host.docker.internal`
（MySQL 需要允许来自 Docker 网段的连接，即 `bind-address` 不能只绑 127.0.0.1）。

### 方式二：systemd（不用 Docker）

```bash
sudo mkdir -p /opt/telecho && sudo chown $USER /opt/telecho
# 把代码放进去，然后：
cd /opt/telecho
npm ci --omit=dev
cp .env.example .env      # 填好
npm start                 # 先前台跑一下确认没问题，Ctrl+C 退出
# 修改 deploy/telecho.service 里的 User，然后：
sudo cp deploy/telecho.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now telecho
journalctl -u telecho -f
```
运行用户要对 `/opt/telecho/data` 有写权限。

> 同一个 BOT_TOKEN 同时只能有一个地方在运行（长轮询和 webhook 也不能同时用），否则会报 409 冲突。

## 部署到 Vercel

1. 把代码推到 GitHub，在 Vercel 导入项目（无需构建命令）。
2. Vercel → Storage → 添加 **Upstash Redis** 并关联到项目（serverless 上 SQLite 文件不能持久保存，所以要用它）。环境变量里不要设 `STORE=sqlite`。
3. 在 Environment Variables 里填 `.env.example` 里的变量（至少 `BOT_TOKEN`、`OWNER_ID`、`WEBHOOK_SECRET`、`GEMINI_API_KEY`）。
4. 部署后，在本地执行一次（.env 里要有同样的 `BOT_TOKEN` 和 `WEBHOOK_SECRET`）：
   ```bash
   npm run set-webhook -- https://你的项目.vercel.app
   ```
5. 想回到本地调试时直接 `npm run dev`，它会自动删除 webhook。

> 从 `2026.12.27` 或更早的版本升级时，要重新执行一次第 4 步，否则 `/lang` 的按钮点了没有反应。

> AWS Lambda 也可以：`webhookCallback(bot, "aws-lambda-async")` 换个适配器即可，逻辑都在 `src/bot.ts`。

## 发布（维护者）

版本号就是发布日期（北京时间），如 `2026.12.27`；同一天再发一版是 `2026.12.27-2`。月和日不补零，1 月 5 日是 `2026.1.5`。

- 推送到 `main`：GitHub Actions 检查类型、构建镜像，并把 `latest` 推到 Docker Hub 和 GHCR。
- 发布正式版本：在 GitHub 打开 Actions → Release → Run workflow，分支选 `main`。它会更新 `package.json` 和 `CHANGELOG.md`、打 tag、创建 GitHub Release，发布镜像 `2026.12.27` 和 `latest`，并附上源码包和校验和。
- 更新日志来自上次发版后的提交信息：`feat` / `fix` / `perf` / `docs` 会写进去，`feat!:` 或 `BREAKING CHANGE` 单独标出，`build` / `ci` / `chore` 不写。日期版本号看不出有没有不兼容改动，升级前请看更新日志。

## 切换 AI

| AI_PROVIDER | 需要的变量 | 说明 |
|---|---|---|
| `gemini` | `GEMINI_API_KEY`、`GEMINI_MODEL` | 默认 |
| `openai` | `OPENAI_API_KEY`、`OPENAI_MODEL`、`OPENAI_BASE_URL` | 改 base URL 可接 DeepSeek 等 |
| `claude` | `ANTHROPIC_API_KEY`、`CLAUDE_MODEL` | |

### 思考强度和回复上限

现在的模型大多会先思考再回答，思考用掉的 token 也算在 `MAX_REPLY_TOKENS`（默认 2048）里，太小会导致回复被截断甚至为空，日志里有 `hit the output limit`。

`THINKING_LEVEL` 可设为 `low`、`medium`、`high`，留空则用模型自己的默认值。模型不支持时会报错，留空即可。日常聊天用 `low` 通常就够。

| 接口 | 说明 |
|---|---|
| Gemini | 看模型；`gemini-3.8-flash` 默认 `medium`，`gemini-3.5-flash-lite` 默认几乎不思考 |
| OpenAI | 推理模型支持，其他模型请留空 |
| Claude | 多数新模型支持，Haiku 4.5 不支持 |
| DeepSeek | 默认就是 `high`；`medium` 会当成 `high`，想省钱用 `low` |
| 通义千问 | 看模型，部分模型的 `medium` 会当成 `high` |
| OpenRouter / Ollama | 取决于实际使用的模型 |

## 联网搜索

默认关闭，设 `WEB_SEARCH=on` 开启。AI 自己判断要不要搜，闲聊一般不会搜；搜过的回复末尾会附上可点击的来源。

| AI_PROVIDER | 搜索费用（另加 token 费用，以官网为准） | 限制 |
|---|---|---|
| `gemini` | 每月 5000 次免费，之后 $14 / 1000 次 | 免费层不支持，要付费账号；不能限制单条回复的搜索次数 |
| `openai` | $10 / 1000 次 | 只支持官方接口，设了 `OPENAI_BASE_URL` 时不会搜索 |
| `claude` | $10 / 1000 次 | |

- 任何能给你发私聊的人都可能触发搜索，建议在 AI 平台设置消费上限。
- 搜索失败时会退回普通回复，日志里有 `web search failed`。
- 开启后单条回复的输出上限至少是 2048 token（搜索过程也占用），`MAX_REPLY_TOKENS` 更大时以它为准。
- Google 条款要求原样展示它的搜索建议组件，Telegram 里做不到，这里用 Google 搜索链接代替。用 Gemini 搜索前请自行确认能否接受。

## 注意事项

- Telegram 只允许机器人在**对方 24 小时内发过消息**的私聊里回复，所以只会被动回复，不会主动发消息。
- 只处理私聊；群聊不在 Telegram Business 的范围内。
- 图片、语音等非文字消息目前只会以 `[Photo]`、`[Voice message]` 的描述传给 AI，不会识别内容。
- AI 出错时不会给对方发任何消息，只会私聊提醒你，同样的问题一小时内只提醒一次。
- 一次回复最多等 AI `AI_TIMEOUT_SECONDS` 秒（默认 45），超时就不回。本地模型较慢时可以调大。
- 每个聊天一小时内最多自动回复 `MAX_REPLIES_PER_HOUR` 次（默认 30），到上限会提醒你；对方是机器人时不回复。
- 你自己发的消息会记入上下文；在某个聊天里亲自回复后，机器人在那个聊天暂停 `OWNER_TAKEOVER_MINUTES` 分钟。AI 正在生成时你先回复了，那条 AI 回复也不会发出。
- 超过 `MAX_MESSAGE_AGE_MINUTES` 分钟（默认 5）的旧消息只记入上下文，不回复。

## 代码结构

```
api/webhook.ts       Vercel 入口
src/bot.ts           核心逻辑：连接、收消息、过滤、调用 AI、回复
src/commands.ts      命令和命令菜单
src/state.ts         存储的 key，主人、连接和语言的读写
src/ai/              Gemini / OpenAI 兼容 / Claude 三个实现
src/store/           SQLite / MySQL / PostgreSQL / Upstash / 内存
src/config.ts        环境变量
src/i18n/            给主人看的文字：英语、简体中文、繁体中文、俄语
src/dev.ts           长轮询入口（本地开发和自建服务器都用）
scripts/set-webhook.ts
Dockerfile, docker-compose.yml, deploy/*.service   服务器部署
```

## 许可证

[MIT](LICENSE)
