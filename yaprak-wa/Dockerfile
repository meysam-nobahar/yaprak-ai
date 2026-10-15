# WhatsApp gateway for Yaprak. Run it on a server that can reach WhatsApp (outside Iran) and the Yaprak API.
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-noto-core ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_SKIP_DOWNLOAD=1 CHROME_PATH=/usr/bin/chromium SESSION_DIR=/session NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY tsconfig.json ./
COPY src ./src
RUN npm install tsx --no-save
VOLUME /session
CMD ["node", "--import", "tsx", "src/index.ts"]
