FROM mcr.microsoft.com/playwright:v1.65.2-noble

WORKDIR /app
RUN npm install --omit=dev --no-audit --no-fund playwright-core@1.65.2
COPY server.mjs ./

USER pwuser
EXPOSE 3000
CMD ["node", "server.mjs"]
