ARG NODE_VERSION=26.13.0

FROM node:${NODE_VERSION}-trixie AS deps
ENV NODE_ENV=production
WORKDIR /opt/deps
RUN npm install -g pnpm@12.18.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod && mkdir -p node_modules


FROM node:${NODE_VERSION}-trixie-slim AS app
ENV NODE_ENV=production
ENV PORT=8863
ENV DATABASE_FILE=/var/lib/tund/db.sqlite
WORKDIR /opt/app

COPY --from=deps /opt/deps/node_modules ./node_modules
COPY . .

ARG APP_REVISION=unknown
ENV APP_REVISION=${APP_REVISION}

RUN mkdir -p /var/lib/tund && chown node:node /var/lib/tund
VOLUME /var/lib/tund
USER node:node
EXPOSE 8863
ENTRYPOINT ["node"]
CMD ["."]


FROM app AS scheduler

USER root:root
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Latest releases available at https://github.com/aptible/supercronic/releases
ENV SUPERCRONIC_URL=https://github.com/aptible/supercronic/releases/download/v0.2.45/supercronic-linux-amd64 \
    SUPERCRONIC_SHA1SUM=e894b193bea75a5ee644e700c59e30eedc804cf7 \
    SUPERCRONIC=supercronic-linux-amd64

RUN curl -fsSLO "$SUPERCRONIC_URL" \
 && echo "${SUPERCRONIC_SHA1SUM}  ${SUPERCRONIC}" | sha1sum -c - \
 && chmod +x "$SUPERCRONIC" \
 && mv "$SUPERCRONIC" "/usr/local/bin/${SUPERCRONIC}" \
 && ln -s "/usr/local/bin/${SUPERCRONIC}" /usr/local/bin/supercronic

COPY resources/crontab /usr/local/etc/crontab
RUN mkdir -p /var/backups/tund && chown node:node /var/backups/tund

USER node:node
ENTRYPOINT ["supercronic"]
CMD ["/usr/local/etc/crontab"]
