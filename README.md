# Telecho

English | [简体中文](README_CN.md)

Let AI answer your private Telegram chats while you are away. Connect the bot to your own account through Telegram Business, and it replies to people who message you, in your voice.

- Choose your AI: **Gemini (default)**, OpenAI or any OpenAI-compatible API (DeepSeek, Qwen, OpenRouter, Ollama and more), or Claude. Just change `AI_PROVIDER`.
- Optional web search (`WEB_SEARCH=on`) looks things up when current information is needed and links the sources.
- Recent messages are used as context, and you can set the tone with `PERSONA_PROMPT`.
- Exclude chats or allow only some. When you reply yourself, the bot pauses in that chat for a while so it does not talk over you.
- Works only for the accounts in `OWNER_ID`. Nothing happens if someone else connects your bot.
- Send the bot commands to turn replies on or off, pause for a set time or check the status. See [Commands](#commands).
- Limits replies per chat per hour, and messages you when the AI fails.
- Talks to you in English, Simplified Chinese, Traditional Chinese or Russian. It follows your Telegram language (English for any other), or you can pick one with `/lang`.
- Choose your storage: **SQLite (default)**, MySQL/MariaDB, PostgreSQL or Upstash Redis.
- Runs on your own server (Docker or systemd, long polling, no domain or HTTPS needed) or on Vercel with a webhook.

## Requirements

1. **Telegram Premium**. Only Premium accounts can connect a chatbot.
2. A bot from [@BotFather](https://t.me/BotFather). Create it and copy the token, then open `/mybots` → your bot → **Bot Settings → Secretary Mode (formerly Business Mode)** and turn it on.
3. An API key for one AI provider. For Gemini, get one at https://aistudio.google.com/apikey.
4. Node.js 26 LTS (recommended). The minimum is 22.13, because the bot uses Node's built-in SQLite. You do not need Node if you deploy with Docker.

## Run locally

```bash
npm install
cp .env.example .env    # set BOT_TOKEN and GEMINI_API_KEY
npm run dev
```

Send `/start` to the bot. Put the numeric ID it replies with into `OWNER_ID` in `.env`, then restart. **Without `OWNER_ID`, the bot does not reply to anyone.**

Then, in Telegram on your phone, open **Settings → Telegram Business → Chatbots**, enter your bot's username, choose which chats it may handle and allow it to reply to messages. The bot sends you a message once it is connected. To try it out, message yourself from another account.

## Commands

Send these in your private chat with the bot. They work only for the accounts in `OWNER_ID`. The command menu is also visible only to you, and appears after you send the first command.

| Command | What it does |
|---|---|
| `/status` | Show whether replies are paused, the connection and its permission, the current model, the version and more |
| `/off` | Pause all auto-replies until you send `/on` |
| `/off 2h` | Pause for a set time, then resume automatically. Units are `d` (days), `h` (hours) and `m` (minutes). You can combine them, as in `1d12h`, up to `365d` |
| `/on` | Resume auto-replies |
| `/lang` | Choose the language the bot uses with you. Replies to other people are not affected |
| `/help` | List the commands |
| `/start` | Show how to connect the bot to your account |

The resume time is shown in the time zone set by `TZ_DISPLAY` (`Asia/Shanghai` by default).

## Deploy to your own server (recommended)

The bot fetches messages from Telegram with long polling, so **you do not need a domain, HTTPS or an open port**. The server only has to reach Telegram and your AI provider. In mainland China, make sure it can reach api.telegram.org and the Google, OpenAI or other API you use.

### Choose a storage

| STORE | Notes |
|---|---|
| `sqlite` | Default. Everything is stored in one file, `./data/bot.db`, with no database to install |
| `mysql` | For an existing MySQL or MariaDB server. Create the database and user first; the table is created automatically: `DATABASE_URL=mysql://user:password@127.0.0.1:3306/tgbot` |
| `postgres` | `DATABASE_URL=postgres://user:password@127.0.0.1:5432/tgbot` |

To create a MySQL database:
```sql
CREATE DATABASE tgbot CHARACTER SET utf8mb4;
CREATE USER 'tgbot'@'%' IDENTIFIED BY 'your-password';
GRANT ALL ON tgbot.* TO 'tgbot'@'%';
```

### Option 1: Docker

Images for amd64 and arm64 are published as `microcharon/telecho` (Docker Hub) and `ghcr.io/debcharon/telecho`.
`latest` follows the main branch. To stay on one version, use a release date tag such as `2026.12.27`. You only need two files, `docker-compose.yml` and `.env`:

```bash
cp .env.example .env      # set BOT_TOKEN, OWNER_ID and GEMINI_API_KEY, and choose STORE
docker compose pull
docker compose up -d
docker compose logs -f    # `Bot started` means it is running
```
SQLite data is kept in `./data` on the host. If your database runs on the host, use `host.docker.internal` as the host name in `DATABASE_URL`.
MySQL must accept connections from the Docker network, so `bind-address` cannot be just 127.0.0.1.

### Option 2: systemd (without Docker)

```bash
sudo mkdir -p /opt/telecho && sudo chown $USER /opt/telecho
# Put the code there, then:
cd /opt/telecho
npm ci --omit=dev
cp .env.example .env      # fill it in
npm start                 # check that it works, then press Ctrl+C
# Change User in deploy/telecho.service, then:
sudo cp deploy/telecho.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now telecho
journalctl -u telecho -f
```
The service user needs write access to `/opt/telecho/data`.

> Each BOT_TOKEN can run in only one place at a time, and long polling and a webhook cannot be used together. Otherwise you get a 409 conflict.

## Deploy to Vercel

1. Push the code to GitHub and import the project in Vercel. No build command is needed.
2. In Vercel → Storage, add **Upstash Redis** and connect it to the project. SQLite files do not persist on serverless, so do not set `STORE=sqlite` there.
3. In Environment Variables, add the variables from `.env.example`. You need at least `BOT_TOKEN`, `OWNER_ID`, `WEBHOOK_SECRET` and `GEMINI_API_KEY`.
4. After deploying, run this once on your computer, with the same `BOT_TOKEN` and `WEBHOOK_SECRET` in `.env`:
   ```bash
   npm run set-webhook -- https://your-project.vercel.app
   ```
5. To go back to local development, just run `npm run dev`. It removes the webhook automatically.

> When upgrading from `2026.12.27` or earlier, repeat step 4. Until you do, the `/lang` buttons do nothing.

> AWS Lambda works too: switch the adapter to `webhookCallback(bot, "aws-lambda-async")`. All the logic is in `src/bot.ts`.

## Releases (for maintainers)

The version is the release date in Beijing time, such as `2026.12.27`. A second release on the same day is `2026.12.27-2`. Months and days have no leading zeros, so January 5 is `2026.1.5`.

- Pushing to `main`: GitHub Actions checks the types, builds the image and pushes `latest` to Docker Hub and GHCR.
- Publishing a release: on GitHub, open Actions → Release → Run workflow and select `main`. This updates `package.json` and `CHANGELOG.md`, creates the tag and GitHub Release, publishes the images `2026.12.27` and `latest`, and attaches the source archive and its checksum.
- The changelog is built from the commits since the last release. It includes `feat`, `fix`, `perf` and `docs`, marks `feat!:` and `BREAKING CHANGE` separately, and leaves out `build`, `ci` and `chore`. A date version does not show whether anything breaks, so read the changelog before upgrading.

## Switch the AI

| AI_PROVIDER | Variables | Notes |
|---|---|---|
| `gemini` | `GEMINI_API_KEY`, `GEMINI_MODEL` | Default |
| `openai` | `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL` | Change the base URL to use DeepSeek and others |
| `claude` | `ANTHROPIC_API_KEY`, `CLAUDE_MODEL` | |

### Thinking level and output limit

Most current models think before they answer, and those tokens count towards `MAX_REPLY_TOKENS` (2048 by default). If the limit is too low, replies are cut off or even empty, and the log says `hit the output limit`.

Set `THINKING_LEVEL` to `low`, `medium` or `high`, or leave it empty to use the model's own default. A model that does not support it returns an error, so leave it empty in that case. `low` is usually enough for everyday chats.

| API | Notes |
|---|---|
| Gemini | Depends on the model. `gemini-3.8-flash` defaults to `medium`; `gemini-3.5-flash-lite` hardly thinks by default |
| OpenAI | Supported by reasoning models. Leave it empty for others |
| Claude | Supported by most newer models, but not by Haiku 4.5 |
| DeepSeek | Defaults to `high`, and treats `medium` as `high`. Use `low` to save money |
| Qwen | Depends on the model. Some treat `medium` as `high` |
| OpenRouter / Ollama | Depends on the model you use |

## Web search

Off by default. Set `WEB_SEARCH=on` to turn it on. The AI decides when to search and usually does not for small talk. Replies that used a search end with clickable sources.

| AI_PROVIDER | Search price (tokens are extra; check the official pricing) | Limits |
|---|---|---|
| `gemini` | 5,000 free per month, then $14 per 1,000 | Needs a paid account, as the free tier does not support it. The number of searches per reply cannot be limited |
| `openai` | $10 per 1,000 | Official API only. There is no search when `OPENAI_BASE_URL` is set |
| `claude` | $10 per 1,000 | |

- Anyone who can message you may trigger a search, so set a spending limit with your AI provider.
- If a search fails, the bot falls back to a normal reply, and the log says `web search failed`.
- With search on, the output limit per reply is at least 2048 tokens, because searching uses them too. A higher `MAX_REPLY_TOKENS` still applies.
- Google's terms require its search suggestions to be shown exactly as provided. Telegram cannot do that, so the bot links to Google Search instead. Decide whether that is acceptable to you before using search with Gemini.

## Good to know

- Telegram lets the bot reply only in private chats where **the other person has written within the last 24 hours**. It only answers and never starts a conversation.
- Only private chats are handled. Telegram Business does not cover groups.
- Photos, voice messages and other non-text messages reach the AI only as descriptions such as `[Photo]` and `[Voice message]`. Their content is not recognized.
- When the AI fails, the other person gets no message. Only you are told, at most once an hour for the same problem.
- The bot waits for the AI for up to `AI_TIMEOUT_SECONDS` seconds (45 by default), then gives up on that reply. Raise it for slow local models.
- Each chat gets at most `MAX_REPLIES_PER_HOUR` auto-replies per hour (30 by default), and you are told when the limit is reached. The bot does not reply to other bots.
- Your own messages are added to the context. After you reply in a chat yourself, the bot pauses there for `OWNER_TAKEOVER_MINUTES` minutes. If you reply while the AI is still writing, its reply is not sent.
- Messages older than `MAX_MESSAGE_AGE_MINUTES` minutes (5 by default) are added to the context but not answered.

## Code layout

```
api/webhook.ts       Vercel entry point
src/bot.ts           Core logic: connections, incoming messages, filters, AI calls, replies
src/commands.ts      Commands and the command menu
src/state.ts         Storage keys; reads and writes the owner, connection and language
src/ai/              Gemini, OpenAI-compatible and Claude providers
src/store/           SQLite, MySQL, PostgreSQL, Upstash and memory
src/config.ts        Environment variables
src/i18n/            Texts shown to the owner: English, Simplified and Traditional Chinese, Russian
src/dev.ts           Long polling entry point, for local development and your own server
scripts/set-webhook.ts
Dockerfile, docker-compose.yml, deploy/*.service   Server deployment
```

## License

[MIT](LICENSE)
