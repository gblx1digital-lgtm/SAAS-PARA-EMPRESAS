FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# Navegador para conferir os sites montados pela IA (capturas de celular, tablet e computador,
# medições e nota). O sistema acha o Chromium sozinho; sem ele, os sites ficam sem nota.
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont
COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY . .
# Contatos e configurações ficam no volume persistente /data
ENV DATA_DIR=/data PORT=3000
RUN mkdir -p /data
EXPOSE 3000
CMD ["node", "server.js"]
