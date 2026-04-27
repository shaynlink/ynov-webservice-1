FROM oven/bun:1.3.7

WORKDIR /app

COPY . .

RUN bun install
