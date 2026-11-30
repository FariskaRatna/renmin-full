# Backend Go: pensiun sejak R6A (2026-11-30)

Backend Go di folder ini **tidak lagi dibangun, dijalankan, atau di-deploy**. Seluruh API dilayani backend
Express (`apps/backend-express/`). Keputusan dan rinciannya: `docs/R6A-PENSIUN-GO-KESIAPAN-PRODUKSI.md`.

## Yang berubah

- Berkas migrasi SQL dipindah (byte-identik) ke **`db/migrations/`**. Runner migrasi kini Express
  (`node src/server.js --migrate`); penjaga yang dulu ada di `internal/migrations/migrate_test.go` diport
  ke `apps/backend-express/src/migrations/safety.js` + `apps/backend-express/test/migrations.test.js`.
- Akibatnya `cmd/api` dan suite `internal/securitytest` **tidak bisa dibangun dari pohon ini**:
  `//go:embed sql/*.sql` di `internal/migrations/migrate.go` tidak lagi menemukan berkas. Ini disengaja
  (keputusan K8): tidak ada symlink atau salinan.
- Service `api` dihapus dari `infra/compose.dev.yaml`, job CI `backend-go` dan suite keamanan Go dihapus.
- Masih dipakai sementara: `cmd/reset-all-passwords` (tidak bergantung pada paket migrasi; K18).

## Kalau perlu menjalankan versi Go

Versi terakhir yang berjalan di produksi ditandai tag **`pre-pensiun-go`**:

```bash
git worktree add ../sdl-pre-pensiun-go pre-pensiun-go
cd ../sdl-pre-pensiun-go
docker build -t sdl-go-arsip apps/backend          # go test ikut jalan
bash scripts/security-test-r2d5.sh                 # suite keamanan Go
```

Rollback produksi ke Go hanya mungkin selama belum ada migrasi baru sesudah R6A (K12).

Folder ini dihapus di rilis terpisah setelah Express dinilai stabil (K2).
