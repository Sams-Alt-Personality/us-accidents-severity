# Stage 1: build the production bundle
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: serve the files and pass /api requests to the PHP service
FROM nginx:1.30-alpine
ENV API_UPSTREAM=http://backend-php:80
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/frontend/browser/ /usr/share/nginx/html/
EXPOSE 80
