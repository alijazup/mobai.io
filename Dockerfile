# Use lightweight Node.js base image
FROM node:20-alpine

# Set port environment variable
ENV PORT=7860

# Set working directory
WORKDIR /app

# Copy dependency definitions
COPY shared/ ./shared/
COPY client/package*.json ./client/
COPY server/package*.json ./server/

# Install client and server dependencies
RUN cd client && npm install
RUN cd server && npm install

# Copy source code files
COPY client/ ./client/
COPY server/ ./server/

# Build client production bundle (Vite)
RUN cd client && npm run build

# Expose server port (Hugging Face default)
EXPOSE 7860

# Set working directory to server and launch
WORKDIR /app/server
CMD ["npm", "run", "dev"]
