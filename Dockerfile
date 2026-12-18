# Official Apify Node.js 22 base image
FROM apify/actor-node:22

# Copy package definition first to leverage Docker layer caching
COPY package*.json ./

# Install dependencies including TypeScript compiler
RUN npm install --include=dev --no-audit --no-fund

# Copy project source and configuration
COPY . ./

# Compile TypeScript to dist/
RUN npm run build

# Prune devDependencies to keep image lean
RUN npm prune --omit=dev

# Run the compiled Actor
CMD ["npm", "start", "--silent"]
