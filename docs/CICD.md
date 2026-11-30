# CI/CD — push ke GitHub, server ter-update

> **R6A (2026-11-30):** CI tidak lagi membangun backend Go maupun menjalankan suite keamanan Go.
> Cek: frontend, backend Express (`npm test` penjaga migrasi + build image), suite keamanan Express.
> Deploy menjalankan migrasi lewat `api-express --migrate` dan menghentikan container Go lama.


Mengganti alur lama (tarball → scp → ekstrak → tukar folder) di
`DEPLOY-SERVER.md`. Alur lama tetap berlaku sebagai jalan darurat kalau
GitHub atau runner bermasalah.

```
push ke staging
  │
  ├─ Cek di mesin GitHub (paralel, ±10 menit)
  │    frontend: tsc + vite build
  │    backend Go: build image (go test ikut jalan)
  │    backend Express: build image
  │    uji keamanan r2d5 + express (Postgres sementara)
  │    → satu merah = berhenti, server tidak disentuh
  │
  └─ Deploy ke environment staging (runner di 172.16.173.34, menunggu Approve)
       scripts/deploy.sh:
       1 periksa  2 migrasi tertunda?  3 backup  4 ganti kode
       5 server-check pre  6 build  7 -migrate (kalau diizinkan)
       8 up  9 server-check post
       → gagal di langkah 5–9 = rollback otomatis ke commit & image sebelumnya
```

Push ke `main` dan pull request hanya menjalankan cek. Deploy hanya dari
branch `staging`, ke environment GitHub `staging` = server 172.16.173.34
(server yang dipakai pengguna nyata — nama environment tidak mengubah itu).

## Aturan yang tetap berlaku

- **Migrasi tidak pernah otomatis.** Kalau commit membawa SQL baru, deploy
  berhenti di langkah 2 *sebelum menyentuh apa pun*. Untuk menjalankannya:
  Actions → **CI/CD** → **Run workflow** → branch `staging` → centang
  **Izinkan migrasi database**.
- **`.env` dan `infra/certs/` tidak pernah lewat GitHub.** Keduanya tetap di
  server; git mengabaikannya, jadi deploy tidak menimpanya.
- **Database tidak ikut di-rollback.** Migrasi hanya menambah; backend lama
  tetap mau start di atas skema baru. Pemulihan DB dari backup tetap manual
  (`DEPLOY-SERVER.md`, "Rollback Fase 1").
- **Worker email (R6A):** dikunci menyala di Express lewat `infra/compose.prod.yaml`.
  `-f infra/compose.email-express.yaml` di variabel repo `SDL_COMPOSE_EXTRA` kini **disaring** oleh
  `deploy.sh` (berkasnya sudah dihapus) dan sengaja dibiarkan untuk rollback ke tag `pre-pensiun-go`.
  Jangan edit `deploy.sh` di server.

## Pemasangan (sekali saja)

### 1. GitHub: environment "staging"

Repo → **Settings** → **Environments** → **New environment** → `staging`:

- **Required reviewers**: centang, tambahkan `FariskaRatna`
- **Deployment branches and tags**: *Selected branches* → `staging`

Opsional, **Settings → Secrets and variables → Actions → Variables**:
`SDL_APP` kalau folder instalasi bukan `/home/devops/renmin/1.siera-delta-lima`.

### 2. Server: pasang runner

Repo → **Settings** → **Actions** → **Runners** → **New self-hosted runner** →
**Linux**, **x64**. Halaman itu memberi perintah dengan token sekali pakai.
Jalankan sebagai `devops`, dengan **satu perubahan** di langkah `config.sh`:

```bash
mkdir -p ~/actions-runner && cd ~/actions-runner
# curl -o ... && tar xzf ...      ← salin dari halaman GitHub
./config.sh --url https://github.com/FariskaRatna/renmin-full --token <TOKEN> \
  --name sdl-staging --labels sdl-staging --unattended
```

`--labels sdl-staging` wajib: workflow hanya mau jalan di runner berlabel itu.

Jadikan service supaya hidup lagi setelah server reboot:

```bash
sudo ./svc.sh install devops
sudo ./svc.sh start
sudo ./svc.sh status        # harus: active (running)
```

Cek di GitHub → Settings → Actions → Runners: `sdl-staging` berstatus **Idle**.

Runner berjalan sebagai `devops`, user yang sama yang selama ini menjalankan
`docker compose` — tidak butuh sudo untuk deploy.

### 3. Deploy pertama

Folder instalasi sekarang hasil ekstrak tarball, belum git. Deploy pertama
mengubahnya jadi checkout git: berkas yang dikenal repo diganti versi baru,
`.env`, `infra/certs/`, `mockup/` dan berkas lain yang tidak dikenal repo
dibiarkan (dicetak di log). Backup folder lengkap dibuat lebih dulu.

Pilih jam di luar kerja (container dibuat ulang, jeda ±1 menit). Lalu:

1. Actions → **CI/CD** → **Run workflow** → branch `staging`, centang
   **Izinkan migrasi database** → **Run workflow**.
   (Repo saat ini membawa `044_berkas_pendukung.sql` yang belum ada di server.)
2. Tunggu cek hijau → job **Deploy** menunggu → **Review deployments** →
   centang `staging` → **Approve and deploy**.
3. Baca log job Deploy sampai `SELESAI`.

Push ke `staging` sebelum langkah ini juga memicu deploy; kalau di-approve, ia
berhenti aman di langkah 2 karena migrasi belum diizinkan. Boleh di-*Reject*.

## Sehari-hari

Kerja di `main`, lalu bawa ke staging untuk deploy:

```bash
git add ... && git commit -m "..." && git push            # main: cek saja
git checkout staging && git merge --ff-only main && git push && git checkout main
```

Lalu GitHub → Actions → run terbaru → **Review deployments** → Approve.
Pengguna perlu F5 untuk tampilan baru.

## Rollback manual

Rollback otomatis menangani deploy yang gagal. Untuk mundur dari deploy yang
*berhasil* tapi ternyata bermasalah, cara paling bersih: `git revert` commit-nya
di laptop lalu bawa ke `staging` — deploy berikutnya memasang keadaan sebelumnya.

Darurat tanpa GitHub, di server:

```bash
cd ~/renmin/1.siera-delta-lima
git log --oneline -5                       # pilih commit sebelumnya
git reset --hard <commit>
for s in api api-express frontend; do docker tag sdl-foundation-r1-$s:prev sdl-foundation-r1-$s:latest; done
CF="--env-file .env -f infra/compose.dev.yaml -f infra/compose.proxy.yaml -f infra/compose.express.yaml -f infra/compose.db-local.yaml"
docker compose $CF up -d --no-deps --no-build --force-recreate --wait api api-express frontend
docker compose $CF up -d --no-deps --force-recreate caddy
```

## Bersih-bersih

Tiap deploy membuat backup di `~/sdl-backup/<waktu>/` (DB + folder). Simpan
beberapa yang terakhir, hapus sisanya manual. Image lama: `docker image prune`.
