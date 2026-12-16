# Life Tracker API for Render (build context: repo root).
# Render passes the listening port via API_PORT (set in render.yaml).
FROM node:22-slim

ENV NODE_ENV=production \
    API_PORT=10000 \
    COREPACK_HOME=/home/node/.cache/corepack \
    PNPM_HOME=/home/node/.local/share/pnpm

RUN corepack enable

USER node
WORKDIR /home/node/app

COPY --chown=node:node . .
RUN pnpm install --frozen-lockfile --filter "@life/api..." && pnpm store prune

EXPOSE 10000
# Apply pending migrations, then serve the API.
CMD ["sh", "-c", "pnpm --filter @life/db migrate && pnpm --filter @life/api start"]
