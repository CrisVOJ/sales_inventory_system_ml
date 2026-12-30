# --- ETAPA 1: Dependencias ---
FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# --- ETAPA 2: Desarrollo (hot reload) ---
FROM deps AS dev
EXPOSE 4200
CMD ["npx", "ng", "serve", "--host", "0.0.0.0", "--port", "4200", "--poll", "2000"]

# --- ETAPA 3: Compilación de Angular ---
FROM deps AS build
COPY . .
RUN npm run build

# --- ETAPA 4: Servir con Nginx ---
FROM nginx:alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend-simsml/browser /usr/share/nginx/html

EXPOSE 80