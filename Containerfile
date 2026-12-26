# Official Node.js 24 LTS, pinned to the multi-platform image index.
FROM docker.io/library/node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

WORKDIR /app
ENV NODE_ENV=production PORT=3000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

COPY server.js config.js ./
COPY lib/ ./lib/
COPY routes/ ./routes/
COPY public/ ./public/
COPY test/ ./test/

# Only the bundled practice fixture belongs in this demo image. The existing
# app writes it in place; its directory and file must be writable by node.
RUN mkdir -p /app/data && chown node:node /app/data
COPY --chown=node:node data/db.json ./data/db.json

USER node
EXPOSE 3000
CMD ["node", "server.js"]
