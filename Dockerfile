ARG NODE_VERSION=25.5.0

FROM node:${NODE_VERSION} AS deps
ENV NODE_ENV=production
WORKDIR /opt/deps
RUN npm install -g pnpm@10
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod && mkdir -p node_modules


FROM node:${NODE_VERSION}-slim AS app
ENV NODE_ENV=production
ENV PORT=8863
ENV DATABASE_FILE=/var/lib/tund/db.sqlite
WORKDIR /opt/app

COPY --from=deps /opt/deps/node_modules ./node_modules
COPY . .

RUN mkdir -p /var/lib/tund && chown node:node /var/lib/tund
VOLUME /var/lib/tund
USER node:node
EXPOSE 8863
CMD ["node", "--run", "start"]
