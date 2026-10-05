FROM node:24-alpine
WORKDIR /app
COPY yaprak-api/package*.json ./
RUN npm ci --omit=dev=false
COPY yaprak-api/tsconfig.json ./
COPY yaprak-api/src ./src
COPY yaprak-studio/public /assets
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 DATA_DIR=/data ASSETS_DIR=/assets
VOLUME /data
EXPOSE 8787
CMD ["node", "--import", "tsx", "src/index.ts"]
