FROM node:26-alpine

WORKDIR /app

# Copied first so code changes do not reinstall the dependencies
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 4200
# 0.0.0.0 makes the development server reachable outside the container.
# The Docker proxy file sends /api requests to the Compose backend service.
CMD ["npm", "start", "--", "--host", "0.0.0.0", "--proxy-config", "proxy.docker.json"]
