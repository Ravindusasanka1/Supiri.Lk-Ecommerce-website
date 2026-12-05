# Hugging Face Spaces (Docker) deployment for the Supiri.Lk API server.
# The Space repository root is this repo's root; the API lives in server/.
FROM node:20-slim

WORKDIR /app

COPY server/package*.json ./
RUN npm install --omit=dev

COPY server/ ./

EXPOSE 7860
CMD ["node", "server.js"]
