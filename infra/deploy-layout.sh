# shellcheck shell=bash
# Susunan compose produksi (R6A, 2026-11-30). Di-*source* oleh scripts/deploy.sh dan
# scripts/server-check.sh, BUKAN dijalankan sendiri.
#
# Kenapa berkas tersendiri: saat deploy gagal, rollback mengembalikan kode ke commit sebelumnya
# lalu harus menyalakan susunan SEBELUMNYA. Dengan susunan di sini, rollback cukup men-*source*
# berkas ini dari pohon kode lama; pohon yang lebih tua dari R6A (tanpa berkas ini) memakai susunan
# bawaan di sdl_layout_legacy (scripts/deploy.sh).
#
#   SDL_LAYOUT   nama susunan (untuk log)
#   CF_FILES     daftar -f compose (urutan penting: overlay belakangan menimpa yang depan)
#   SERVICES     service yang dibangun dan dinyalakan oleh deploy
#   RETIRED      service yang container-nya dihentikan setelah up (image TIDAK dihapus: rollback)
SDL_LAYOUT=r6a
CF_FILES=(-f infra/compose.dev.yaml -f infra/compose.proxy.yaml -f infra/compose.express.yaml
          -f infra/compose.prod.yaml -f infra/compose.db-local.yaml)
SERVICES=(api-express frontend)
RETIRED=(api)

# SDL_COMPOSE_EXTRA (variabel repo GitHub) dulu berisi `-f infra/compose.email-express.yaml`
# untuk Fase 3. Berkas itu sudah dihapus di R6A (worker email dikunci di compose.prod.yaml),
# tetapi variabelnya sengaja dibiarkan untuk rollback ke tag pre-pensiun-go (K11). Di susunan
# ini token tersebut disaring.
sdl_layout_extra() {
  local extra="${SDL_COMPOSE_EXTRA:-}"
  if [[ "$extra" == *compose.email-express.yaml* ]]; then
    echo "catatan: -f infra/compose.email-express.yaml di SDL_COMPOSE_EXTRA diabaikan (R6A)" >&2
    extra="${extra//-f infra\/compose.email-express.yaml/}"
  fi
  printf '%s' "$extra"
}
