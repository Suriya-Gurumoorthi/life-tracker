# Life Tracker API for a Hugging Face Docker Space.
# The deploy script places this file at the root of a copy of the monorepo.
FROM node:22-slim

ENV NODE_ENV=production \
    API_PORT=7860 \
    COREPACK_HOME=/home/node/.cache/corepack \
    PNPM_HOME=/home/node/.local/share/pnpm

RUN corepack enable

# Spaces run the container as uid 1000, which is "node" in this image.
USER node
WORKDIR /home/node/app

COPY --chown=node:node . .
RUN pnpm install --frozen-lockfile --filter "@life/api..." && pnpm store prune

EXPOSE 7860
# Apply pending migrations, then serve the API.
CMD ["sh", "-c", "pnpm --filter @life/db migrate && pnpm --filter @life/api start"]
