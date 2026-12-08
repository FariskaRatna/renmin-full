/**
 * Verifikasi R5H43: Subbagbinfung — Perpol (migrasi 086). EXPRESS SAJA:
 *
 *   CLI="--env-file .env -f infra/compose.dev.yaml -f infra/compose.express.yaml -f infra/compose.harness.yaml --profile harness"
 *   docker compose $CLI run --rm --build --entrypoint node -e SDL_HARNESS_API_BASE=http://api-express:8080 harness verify/r5h43-binfung-perpol.js
 *
 * Perpol memakai cetakan yang sama dengan Dokumen Hukum (peraturan.js, R5H43 P5), jadi seluruh pemeriksaan verify R5H41
 * dijalankan ulang terhadap /subbagbinfung/perpol dan tabel sdl_binfung_perpol*. Data uji berawalan UJI-R5H43-.
 * Pemisahan hak Dokumen Hukum ↔ Perpol diuji di skenario keamanan x22 (database sekali pakai).
 */
process.env.SDL_VERIFY_PERATURAN = 'perpol'
await import('./r5h41-binfung-dokumen-hukum.js')
