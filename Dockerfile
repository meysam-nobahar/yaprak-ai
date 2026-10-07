# One container: builds the React app, then the API serves both the website and /api.
FROM node:24-alpine AS web
WORKDIR /web
COPY yaprak-studio/package*.json ./
RUN npm ci --include=dev
COPY yaprak-studio/ ./
ENV VITE_API_URL=/
RUN npm run build

FROM node:24-alpine
WORKDIR /app
COPY yaprak-api/package*.json ./
RUN npm ci --include=dev
COPY yaprak-api/tsconfig.json ./
COPY yaprak-api/src ./src
COPY --from=web /web/dist /web
COPY yaprak-studio/public /assets
ENV NODE_ENV=production HOST=0.0.0.0 PORT=80 DATA_DIR=/data ASSETS_DIR=/assets WEB_DIR=/web
VOLUME /data
EXPOSE 80
CMD ["node", "--import", "tsx", "src/index.ts"]
