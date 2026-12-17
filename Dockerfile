# Aprende C#: un solo servicio (páginas y API salen del mismo servidor Node).
# Tres etapas: compilador de C# para el navegador, build de la web y la imagen final, pequeña.

# 1. Compilador de C# que corre en el navegador (Playground). No va en git: se genera aquí.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS playground
WORKDIR /src
COPY playground ./playground
RUN dotnet publish playground/Playground.csproj -c Release -o /out \
 && test -d /out/wwwroot/_framework

# 2. Dependencias y build de la web.
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
COPY --from=playground /out/wwwroot/_framework ./public/playground/_framework
RUN npm run build && npm prune --omit=dev

# 3. Imagen final: sin herramientas de compilación y sin root.
FROM node:26-slim AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4400 \
    DATA_DIR=/data
WORKDIR /app
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/scripts ./scripts
# Lo necesita "npm run admin:create" (se ejecuta con docker exec).
COPY --from=build --chown=node:node /app/src/server ./src/server
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 4400
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://localhost:4400/api/me').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "scripts/start.js"]
