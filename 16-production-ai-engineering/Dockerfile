# Multi-stage build for the LLM gateway. Runs as a non-root user.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts && npm install tsx@4 --no-save --ignore-scripts

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3016
COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY src ./src
USER node
EXPOSE 3016
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:3016/health || exit 1
CMD ["node", "--import", "tsx", "src/main.ts"]
