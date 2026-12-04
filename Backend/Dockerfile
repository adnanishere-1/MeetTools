
FROM node:24-bookworm-slim

WORKDIR /app

# Install LibreOffice only
RUN apt-get update \
    && apt-get install -y --no-install-recommends libreoffice \
    && rm -rf /var/lib/apt/lists/*

# Install existing backend dependencies
COPY package*.json ./
RUN npm install --include=dev

# Copy backend source
COPY . .

# Build TypeScript
RUN npm run build

# LibreOffice executable path
ENV LIBREOFFICE_PATH=/usr/bin/soffice

# Start existing Express backend
CMD ["npm", "start"]
