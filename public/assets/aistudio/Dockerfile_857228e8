# Dockerfile — vulnlab demo app
FROM node:20-slim

WORKDIR /app

# Cài dependencies trước để tận dụng layer cache
COPY package*.json ./
RUN npm install --omit=dev

# Copy toàn bộ source code
COPY src/ ./src/
COPY scripts/ ./scripts/

# APP_MODE điều khiển baseline (cố ý yếu, giáo dục) hoặc hardened (đã fix).
# Mặc định an toàn: hardened. Đổi khi chạy container nếu muốn demo baseline.
ENV APP_MODE=hardened
ENV PORT=3000

EXPOSE 3000

CMD ["node", "src/server.js"]
