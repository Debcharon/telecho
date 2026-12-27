# 第一阶段：把代码和依赖打包成一个文件。产物与 CPU 架构无关，所以固定在构建机的架构上跑，不用模拟 arm64
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# 第二阶段：只装 Alpine 自带的 Node（比官方镜像小得多），不需要 npm 和 node_modules。
# 它只带英文的区域数据，代码里格式化日期等请用 en-US
FROM alpine:3.25
ARG VERSION=dev
LABEL org.opencontainers.image.source="https://github.com/Debcharon/tg-ai-autoreply" \
      org.opencontainers.image.description="Telegram Business AI 自动回复机器人" \
      org.opencontainers.image.version="${VERSION}"
RUN apk add --no-cache nodejs
WORKDIR /app
ENV APP_VERSION=${VERSION} \
    NODE_ENV=production \
    NODE_OPTIONS="--disable-warning=ExperimentalWarning --disable-warning=DeprecationWarning" \
    SQLITE_PATH=/app/data/bot.db
COPY --from=build /app/dist/app.mjs ./
VOLUME /app/data
CMD ["node", "app.mjs"]
