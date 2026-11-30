# Backend Express SDL.
#
# Profil pengerasan (sejak era Go): read_only, cap_drop ALL, no-new-privileges. Node butuh lebih banyak direktori
# tulis daripada binary Go statis, jadi tmpfs-nya disiapkan eksplisit di compose
# — BUKAN dengan melonggarkan read_only.
FROM node:24.22.0-alpine3.24 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# R6A: pengaman migrasi (pengganti `go test ./internal/migrations/` yang dulu jalan saat build Go).
# Struktur folder meniru repo (apps/backend-express + db/migrations) supaya lokasi bawaan
# `migrationsDir()` ikut diuji. Build GAGAL bila manifes bergeser atau ada SQL yang tidak aman.
FROM node:24.22.0-alpine3.24 AS verify
WORKDIR /repo/apps/backend-express
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY test ./test
COPY --from=migrations . /repo/db/migrations
RUN node --test test/*.test.js && touch /tmp/verify.ok

FROM node:24.22.0-alpine3.24
WORKDIR /app
ENV NODE_ENV=production
# Memaksa stage verify ikut dibangun (BuildKit melewati stage yang tidak dirujuk).
COPY --from=verify /tmp/verify.ok /tmp/verify.ok

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src

# Berkas SQL migrasi (R6A: dari `db/migrations/` di root repo).
#
# Datang dari build context bernama `migrations` yang ditunjuk compose dan CI ke
# `db/migrations` — satu sumber kebenaran, tidak ada salinan kedua di working tree.
# Tanpa ini `--migrate` hanya bisa dijalankan dari checkout source, yang berarti
# database baru mustahil dibangun dari image saja.
COPY --from=migrations . ./migrations/sql
ENV SDL_MIGRATIONS_DIR=/app/migrations/sql

RUN addgroup -S sdl && adduser -S -G sdl sdl && chown -R sdl:sdl /app
USER sdl
EXPOSE 8080
ENTRYPOINT ["node", "src/server.js"]
