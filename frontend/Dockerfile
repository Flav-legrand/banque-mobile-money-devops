# Image en 2 étapes (multi-stage build)
# 1. On construit l'interface React avec Node
FROM node:22-alpine AS construction
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

# 2. On ne garde que les fichiers construits, servis par Nginx (image légère)
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=construction /app/dist /usr/share/nginx/html
EXPOSE 80
