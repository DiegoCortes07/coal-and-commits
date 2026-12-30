FROM node:22-alpine

WORKDIR /app

# Copy only runtime files — zero npm install, zero secrets, zero private state
COPY package.json curator.mjs index.html museum-data.js receipt.json ./
COPY lib ./lib
COPY web ./web
COPY archive ./archive

ENV NODE_ENV=production
EXPOSE 8080

CMD ["node", "curator.mjs", "serve", "--dir", "/app", "--host", "0.0.0.0", "--port", "8080"]
