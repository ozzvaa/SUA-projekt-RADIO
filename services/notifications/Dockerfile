FROM node:24-alpine
WORKDIR /app
COPY . .
RUN npm ci && npm run build && npm prune --omit=dev && npm cache clean --force
EXPOSE 8000
CMD ["node", "dist/src/main.js"]
