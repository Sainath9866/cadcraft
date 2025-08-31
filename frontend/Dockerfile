FROM node:18-alpine

WORKDIR /app

# Copy package files first for better caching
COPY package*.json ./

# Install dependencies with aggressive caching
RUN npm ci --silent --no-audit --no-fund --prefer-offline

# Copy source code
COPY . .

# Build with optimizations
RUN npm run build

# Expose port
EXPOSE 3000

# Start the application
CMD ["npm", "start"]
