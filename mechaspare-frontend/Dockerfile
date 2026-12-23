# MechaSpare website: built once, served by nginx.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Same address as the site: Caddy sends /api, /socket.io and /uploads to the backend.
ARG REACT_APP_API_BASE_URL=/api
ARG SITE_URL=https://mechaspare.pk
ARG REACT_APP_SENTRY_DSN=
ENV REACT_APP_API_BASE_URL=$REACT_APP_API_BASE_URL SITE_URL=$SITE_URL REACT_APP_SENTRY_DSN=$REACT_APP_SENTRY_DSN
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
