# 原子工坊 Atoms-Demo —— 多阶段构建
# 数据库为外部 PostgreSQL（Neon），DATABASE_URL 由运行环境注入；启动时自动执行 prisma migrate deploy

FROM node:24-alpine AS base
# Prisma 引擎依赖 openssl
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# ---------- 依赖层 ----------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---------- 构建层 ----------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# 生成 Prisma Client 并构建生产产物
RUN npx prisma generate && npm run build

# ---------- 运行层 ----------
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3100
# DATABASE_URL（Postgres/Neon 连接串）由运行环境注入，不在镜像内写死

# 仅保留运行所需文件
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/next.config.ts ./next.config.ts

# 启动前迁移数据库（连接外部 Postgres），再启动服务；兼容 Railway / Render 的 $PORT
CMD sh -c "npx prisma migrate deploy && npm run start -- --port ${PORT:-3100}"
