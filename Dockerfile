FROM node:20-bookworm-slim

WORKDIR /app

# Dépendances système pour compiler better-sqlite3
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install --omit=dev

# Nettoyage des outils de compilation
RUN apt-get purge -y python3 make g++ && apt-get autoremove -y

COPY server.js ./
COPY public ./public

RUN mkdir -p /data
ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/data/nihongo.db

EXPOSE 3000

CMD ["node", "server.js"]
