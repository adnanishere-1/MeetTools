
FROM node:24-bookworm-slim

WORKDIR /app

# Install LibreOffice
RUN apt-get update \
    && apt-get install -y --no-install-recommends libreoffice \
    && rm -rf /var/lib/apt/lists/*

# Install dependencies
COPY package*.json ./
RUN npm install --include=dev

# Copy backend source
COPY . .

# Build TypeScript
RUN npm run build

# Remove development dependencies after build
RUN npm prune --omit=dev

# Production environment
ENV NODE_ENV=production
ENV LIBREOFFICE_PATH=/usr/bin/soffice

# Start backend
CMD ["npm", "start"]
