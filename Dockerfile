FROM node:20-slim

WORKDIR /app

# Install runtime dependencies cleanly
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

# Copy standalone VulnLab backend source
COPY src/app.js src/server.js ./src/
COPY src/db ./src/db
COPY src/utils ./src/utils
COPY src/data ./src/data

# Run as non-root user
USER node

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV APP_MODE=hardened

EXPOSE 3000

CMD ["node", "src/server.js"]
