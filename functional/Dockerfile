FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates fonts-liberation && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN npm install --ignore-scripts --no-audit playwright-core@1.56.1
COPY test.cjs server.cjs ./
ENV CHROME_PATH=/usr/bin/chromium
USER node
CMD ["node","server.cjs"]
