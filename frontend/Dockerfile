# ATLAS web client: static build served by nginx, /api proxied to the backend service.
FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN PUPPETEER_SKIP_DOWNLOAD=1 npm ci
COPY frontend/ .
RUN npx tsc -p . && npx vite build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
