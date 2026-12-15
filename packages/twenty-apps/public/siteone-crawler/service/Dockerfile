# SiteOne Crawler's glibc build needs glibc 2.39+, which Debian trixie provides.
FROM node:24-trixie-slim

ARG SITEONE_CRAWLER_VERSION=2.5.1
ARG TARGETARCH

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl dumb-init \
  && case "${TARGETARCH:-amd64}" in arm64) arch=arm64 ;; *) arch=x64 ;; esac \
  && curl -fsSL "https://github.com/janreges/siteone-crawler/releases/download/v${SITEONE_CRAWLER_VERSION}/siteone-crawler-v${SITEONE_CRAWLER_VERSION}-linux-${arch}.tar.gz" \
    | tar -xz -C /opt \
  && ln -s /opt/siteone-crawler/siteone-crawler /usr/local/bin/siteone-crawler \
  && apt-get purge -y curl && apt-get autoremove -y \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data \
    SITEONE_CRAWLER_BIN=/usr/local/bin/siteone-crawler

WORKDIR /app
COPY package.json server.mjs report.mjs target-guard.mjs egress-proxy.mjs ./
RUN mkdir -p /data && chown node:node /data

USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:8080/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server.mjs"]
