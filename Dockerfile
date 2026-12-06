FROM oven/bun:1-slim

WORKDIR /app
ENV NODE_ENV=production

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY src ./src
COPY public ./public

ENV PORT=8080
EXPOSE 8080

CMD ["bun", "src/server.js"]
