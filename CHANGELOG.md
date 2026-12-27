# Changelog

## [2026.12.27](https://github.com/Debcharon/tg-ai-autoreply/compare/v2.0.0...v2026.12.27) (2026-12-27)

### Features

* show the model and version in /status and the startup log ([67eba1c](https://github.com/Debcharon/tg-ai-autoreply/commit/67eba1c27439a26a57834cd4c8f91de2d533750b))
* notify the owner when AI replies fail ([1907543](https://github.com/Debcharon/tg-ai-autoreply/commit/1907543ad8926c4e9d9736e317527b1c849ab826))
* limit replies per chat and ignore bot senders ([07f765a](https://github.com/Debcharon/tg-ai-autoreply/commit/07f765ad51f91c0ef2fd2cda518751c51d5384f8))
* time out slow AI requests and drop stale replies ([b19de88](https://github.com/Debcharon/tg-ai-autoreply/commit/b19de885d6c7154e4f1340e9db8fdb0e71a06549))
* add THINKING_LEVEL and warn when replies hit the output limit ([b4f2db8](https://github.com/Debcharon/tg-ai-autoreply/commit/b4f2db8a614ba94f7acd3287660f1b50873bbf23))

### Bug Fixes

* enforce the hourly reply limit across webhook instances ([9340fa0](https://github.com/Debcharon/tg-ai-autoreply/commit/9340fa0ac171381744ba7110c434a705ef9041f9))
* keep the bot token out of error logs ([ba6d06d](https://github.com/Debcharon/tg-ai-autoreply/commit/ba6d06d9e15649d7c9d1d84f03ae12c951163cec))
* apply the output limit on the DeepSeek API ([8cd9df3](https://github.com/Debcharon/tg-ai-autoreply/commit/8cd9df37d062a223245046dbd5fe47266d0f014d))

### Documentation

* document the reliability settings and Secretary Mode ([ce4673f](https://github.com/Debcharon/tg-ai-autoreply/commit/ce4673fa03037ce5d12ef7ca4d2da275e7262b2f))

## [2.0.0](https://github.com/Debcharon/tg-ai-autoreply/compare/v1.0.0...v2.0.0) (2026-12-24)


### ⚠ BREAKING CHANGES

* OWNER_ID must be set, otherwise the bot does not reply to any message.
* **webhook:** webhook deployments must set WEBHOOK_SECRET.

### Features

* add optional web search with source links ([e85c27a](https://github.com/Debcharon/tg-ai-autoreply/commit/e85c27af0a30f2ce9ce7663d44e87aa38414ad9a))
* process chats concurrently in long polling mode ([2eaa5eb](https://github.com/Debcharon/tg-ai-autoreply/commit/2eaa5ebffece1f5d0f7443218dc9e61e1ae293c1))
* restrict the bot to accounts listed in OWNER_ID ([8476503](https://github.com/Debcharon/tg-ai-autoreply/commit/8476503602f7746c45c2f4139aa99a28166026ac))
* skip replies to stale messages ([2d62ee4](https://github.com/Debcharon/tg-ai-autoreply/commit/2d62ee4e199784375e262ad9c4ae45f0c7e55b3a))


### Bug Fixes

* **deps:** Bump @vercel/node from 36.0.0 to 39.0.1 ([ce6369a](https://github.com/Debcharon/tg-ai-autoreply/commit/ce6369a415dfb55362c63141c433eec430d1f02b))
* **deps:** Bump @vercel/node from 36.0.0 to 39.0.1 ([b032182](https://github.com/Debcharon/tg-ai-autoreply/commit/b0321826a9b993a64bec1afe9d3e3019cdb3cfdd))
* **deps:** Bump the npm-minor-patch group across 1 directory with 7 updates ([0a8a0e9](https://github.com/Debcharon/tg-ai-autoreply/commit/0a8a0e9035547207c7e158bb4526ffc7a0281a75))
* **deps:** Bump the npm-minor-patch group across 1 directory with 7 updates ([542d1ac](https://github.com/Debcharon/tg-ai-autoreply/commit/542d1acac8ae77b6e93b91f8846b0e3fc53ede4d))
* drop AI replies once the owner has stepped in ([e2c4ce2](https://github.com/Debcharon/tg-ai-autoreply/commit/e2c4ce2008713eb2169163777bc55bcea96c2afc))
* keep Claude answers written between searches ([f48a796](https://github.com/Debcharon/tg-ai-autoreply/commit/f48a796cda748eda96d2caf6b2d06fece6c8e1a2))
* keep history in order when the owner replies first ([5b259b9](https://github.com/Debcharon/tg-ai-autoreply/commit/5b259b93b408eb0c4250b89cadafd60269dcde17))
* split replies that exceed Telegram's message limit ([118c927](https://github.com/Debcharon/tg-ai-autoreply/commit/118c9278662bcbc03780a8f8047b22f5f6cd2608))
* **webhook:** require WEBHOOK_SECRET ([5655d7e](https://github.com/Debcharon/tg-ai-autoreply/commit/5655d7eaabe5afed163ceb787287a501fa1071e6))


### Documentation

* describe web search setup, costs and limits ([f1a1b26](https://github.com/Debcharon/tg-ai-autoreply/commit/f1a1b261a07e830475732a153af25752a77e4638))

## 1.0.0 (2026-12-07)


### Documentation

* document SemVer release flow with npm version ([f14e2c9](https://github.com/Debcharon/tg-ai-autoreply/commit/f14e2c96b3be27d2ffbf767d9ec754dd45ec49a4))
* document the release-please release flow ([76b03b2](https://github.com/Debcharon/tg-ai-autoreply/commit/76b03b2ea64d83377f28dc73e0ad134ce2fdb6c8))
* recommend Node.js 26 LTS ([93af950](https://github.com/Debcharon/tg-ai-autoreply/commit/93af9509acd7b9321d2ead25bb42be68272ae3cb))
* use published image in compose and document the release flow ([de27138](https://github.com/Debcharon/tg-ai-autoreply/commit/de2713833f1ebd4173aece48b8526c929e787313))
