---
description: Jalankan gerbang uji yang relevan dengan perubahan di branch ini
---
Tentukan area yang berubah dari `git diff --name-only main...HEAD` dan `git status`, lalu jalankan
gerbang yang relevan. Laporkan hasilnya dalam satu tabel (gerbang · hasil · catatan).

- Frontend berubah → `npm run build` di apps/frontend.
- Migrasi atau Express berubah → `npm test` di apps/backend-express (penjaga migrasi; R6A menggantikan
  build Go yang dulu menjalankan go test).
- Suite keamanan SELALU dijalankan:
  `bash scripts/security-test-express.sh` (suite Go pensiun sejak R6A).
- Express berubah → `npm run verify` di apps/backend-express, ditambah verify script fitur terkait.
- Harness golden (`npm run harness:compare`) hanya jika stack sedang `up`. Ingat: jalankan
  `harness seed-docs` lebih dulu (lihat MIGRATION-PLAN.md). Kalau stack mati, JANGAN menyalakan
  atau merekam ulang golden sendiri — cukup laporkan bahwa gerbang ini belum dijalankan.

Docker Desktop harus berjalan. Kalau tidak, laporkan gerbang mana yang tertunda.
Jangan memperbaiki kegagalan di zona kripto/otorisasi tanpa persetujuan saya.
