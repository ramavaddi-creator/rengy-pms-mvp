FROM node:20-alpine
WORKDIR /opt/rengy
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production
RUN addgroup -S rengy && adduser -S -G rengy rengy && chown -R rengy:rengy /opt/rengy
USER rengy
EXPOSE 4000
CMD ["node", "src/server.js"]
