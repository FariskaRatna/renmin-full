-- R5H46 (2026-12-08): Subbagsumda — Kendaraan Dinas (ruang kerja Logistik). Dokumen: docs/R5H46-SUMDA-KENDARAAN.md.
-- EXPRESS SAJA (backend Go pensiun sejak R6A). Lima tabel baru, tiga permission, grant ke role BagRenmin yang sudah ada.
-- Prinsip K43 R5H30 / K23: hanya STRUKTURAL (daftar nilai, rentang, CHECK pemegang, maker-checker, SDL1, FK RESTRICT,
-- indeks unik identitas). Tahap tanggal, aturan impor, dan larangan ubah pemegang lewat PATCH ada di Express.
-- Tanpa CASCADE: kendaraan tidak pernah dihapus fisik. Penjaga safety.js menolak substring "UPDATE ": FK tanpa klausa
-- ON-UPDATE, deskripsi permission tanpa kata itu. Nomor 089: 087 = R5H44, 088 = R5H45 (belum di-merge), 079 dicadangkan R5H15.
-- Kolom bbm = "RANJEN" di DATA R4; arti singkatan belum dipastikan pemilik (label UI "Jenis BBM").

CREATE TABLE sdl_sumda_kendaraan (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 golongan VARCHAR(2) NOT NULL CHECK (golongan IN ('R2','R4')),
 jenis VARCHAR(60) NOT NULL CHECK (length(btrim(jenis)) BETWEEN 2 AND 60),
 merek_tipe VARCHAR(120) NOT NULL DEFAULT '',
 nopol_dinas VARCHAR(20) CHECK (nopol_dinas IS NULL OR length(btrim(nopol_dinas)) BETWEEN 1 AND 20),
 nomor_mesin VARCHAR(40) NOT NULL DEFAULT '',
 nomor_rangka VARCHAR(40) NOT NULL CHECK (length(btrim(nomor_rangka)) BETWEEN 3 AND 40),
 tahun SMALLINT CHECK (tahun BETWEEN 1950 AND 2100),
 cc INTEGER CHECK (cc BETWEEN 1 AND 20000),
 kondisi VARCHAR(12) NOT NULL CHECK (kondisi IN ('Baik','Rusak Ringan','Rusak Berat')),
 bbm VARCHAR(10) CHECK (bbm IN ('PERTAMAX','SOLAR','LAINNYA')),
 kode_barang VARCHAR(10) CHECK (kode_barang ~ '^[0-9]{10}$'),
 nup INTEGER CHECK (nup BETWEEN 1 AND 999999),
 subsatker VARCHAR(120) NOT NULL DEFAULT '',
 luar_satker BOOLEAN NOT NULL DEFAULT FALSE,
 pemegang_personel_id UUID REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 pemegang_teks VARCHAR(200) NOT NULL DEFAULT '',
 pemegang_jabatan VARCHAR(200) NOT NULL DEFAULT '',
 tanggal_pajak DATE,
 tanggal_stnk DATE,
 jadwal_servis DATE,
 catatan VARCHAR(2000) NOT NULL DEFAULT '',
 status VARCHAR(20) NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif','Perbaikan','Usulan Penghapusan','Dihapus')),
 status_sebelum VARCHAR(10) CHECK (status_sebelum IN ('Aktif','Perbaikan')),
 usulan_alasan VARCHAR(1000) NOT NULL DEFAULT '',
 usulan_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 usulan_at TIMESTAMPTZ,
 decided_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 decided_at TIMESTAMPTZ,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 -- K10: personel ATAU teks, tidak keduanya (boleh keduanya kosong: belum ada pemegang, R4).
 CONSTRAINT sdl_sumda_kendaraan_pemegang_check CHECK (pemegang_personel_id IS NULL OR pemegang_teks = ''),
 -- K7/R3: Kode Barang dan NUP diisi berpasangan.
 CONSTRAINT sdl_sumda_kendaraan_kode_nup_check CHECK ((kode_barang IS NULL) = (nup IS NULL)),
 CONSTRAINT sdl_sumda_kendaraan_usulan CHECK (status NOT IN ('Usulan Penghapusan','Dihapus')
   OR (status_sebelum IS NOT NULL AND usulan_by IS NOT NULL AND usulan_at IS NOT NULL)),
 -- K15 maker-checker: pemutus bukan pengusul (pola 072).
 CONSTRAINT sdl_sumda_kendaraan_pemutus CHECK ((decided_by IS NULL) = (decided_at IS NULL)
   AND (decided_by IS NULL OR decided_by <> usulan_by)),
 CONSTRAINT sdl_sumda_kendaraan_dihapus CHECK ((status = 'Dihapus') = (decided_by IS NOT NULL))
);
-- K7: identitas unik tanpa peka huruf/spasi di antara kendaraan yang belum Dihapus.
CREATE UNIQUE INDEX sdl_sumda_kendaraan_rangka_uq ON sdl_sumda_kendaraan(lower(regexp_replace(nomor_rangka, '\s', '', 'g'))) WHERE status <> 'Dihapus';
CREATE UNIQUE INDEX sdl_sumda_kendaraan_nopol_uq ON sdl_sumda_kendaraan(lower(regexp_replace(nopol_dinas, '\s', '', 'g'))) WHERE status <> 'Dihapus' AND nopol_dinas IS NOT NULL;
CREATE UNIQUE INDEX sdl_sumda_kendaraan_kode_nup_uq ON sdl_sumda_kendaraan(kode_barang, nup) WHERE status <> 'Dihapus' AND kode_barang IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_daftar_idx ON sdl_sumda_kendaraan(status, golongan, lower(jenis));
CREATE INDEX sdl_sumda_kendaraan_pajak_idx ON sdl_sumda_kendaraan(tanggal_pajak) WHERE status IN ('Aktif','Perbaikan') AND tanggal_pajak IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_stnk_idx ON sdl_sumda_kendaraan(tanggal_stnk) WHERE status IN ('Aktif','Perbaikan') AND tanggal_stnk IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_jadwal_servis_idx ON sdl_sumda_kendaraan(jadwal_servis) WHERE status IN ('Aktif','Perbaikan') AND jadwal_servis IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_pemegang_personel_idx ON sdl_sumda_kendaraan(pemegang_personel_id) WHERE pemegang_personel_id IS NOT NULL;

-- K18: lampiran PDF tersegel SDL_EVIDENCE_KEY di body (mode db) ATAU objek RustFS sd-kd/ di storage_key (mode s3),
-- tidak pernah keduanya (pola 086). Tabel berkas R6C ke-25.
CREATE TABLE sdl_sumda_kendaraan_lampiran (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 kendaraan_id UUID NOT NULL REFERENCES sdl_sumda_kendaraan(id) ON DELETE RESTRICT,
 jenis VARCHAR(16) NOT NULL CHECK (jenis IN ('BA_SERAH_TERIMA','SK_PENGHAPUSAN','STNK','BPKB','LAINNYA')),
 filename VARCHAR(160) NOT NULL,
 size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
 sha256 CHAR(64) NOT NULL,
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 uploaded_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_kendaraan_lampiran_kendaraan_uq UNIQUE (id, kendaraan_id),
 CONSTRAINT sdl_sumda_kendaraan_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL))
);
CREATE UNIQUE INDEX sdl_sumda_kendaraan_lampiran_storage_key_uq ON sdl_sumda_kendaraan_lampiran(storage_key) WHERE storage_key IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_lampiran_idx ON sdl_sumda_kendaraan_lampiran(kendaraan_id, uploaded_at);

-- K11: riwayat serah terima, append-only oleh aplikasi; salah catat -> entri koreksi berlampiran BA.
CREATE TABLE sdl_sumda_kendaraan_pemegang (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 urutan BIGINT GENERATED ALWAYS AS IDENTITY,
 kendaraan_id UUID NOT NULL REFERENCES sdl_sumda_kendaraan(id) ON DELETE RESTRICT,
 asal VARCHAR(12) NOT NULL CHECK (asal IN ('awal','impor','serah_terima','koreksi')),
 tanggal DATE,
 pemegang_personel_id UUID REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 pemegang_teks VARCHAR(200) NOT NULL DEFAULT '',
 pemegang_jabatan VARCHAR(200) NOT NULL DEFAULT '',
 subsatker VARCHAR(120) NOT NULL DEFAULT '',
 luar_satker BOOLEAN NOT NULL DEFAULT FALSE,
 catatan VARCHAR(1000) NOT NULL DEFAULT '',
 lampiran_id UUID,
 koreksi_dari UUID,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_kendaraan_pemegang_kendaraan_uq UNIQUE (id, kendaraan_id),
 -- Tepat satu: personel ATAU teks.
 CONSTRAINT sdl_sumda_kendaraan_pemegang_isi_check CHECK ((pemegang_personel_id IS NULL) <> (pemegang_teks = '')),
 -- K2/K11: serah terima dan koreksi wajib BA; awal dan impor tanpa BA.
 CONSTRAINT sdl_sumda_kendaraan_pemegang_ba_check CHECK ((asal IN ('serah_terima','koreksi')) = (lampiran_id IS NOT NULL)),
 CONSTRAINT sdl_sumda_kendaraan_pemegang_tanggal_check CHECK (asal IN ('awal','impor') OR tanggal IS NOT NULL),
 CONSTRAINT sdl_sumda_kendaraan_pemegang_koreksi_check CHECK ((asal = 'koreksi') = (koreksi_dari IS NOT NULL)),
 -- BA dan entri yang dikoreksi wajib milik kendaraan yang sama (pola FK komposit 070/072).
 CONSTRAINT sdl_sumda_kendaraan_pemegang_lampiran_fk FOREIGN KEY (lampiran_id, kendaraan_id)
   REFERENCES sdl_sumda_kendaraan_lampiran(id, kendaraan_id) ON DELETE RESTRICT,
 CONSTRAINT sdl_sumda_kendaraan_pemegang_koreksi_fk FOREIGN KEY (koreksi_dari, kendaraan_id)
   REFERENCES sdl_sumda_kendaraan_pemegang(id, kendaraan_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX sdl_sumda_kendaraan_pemegang_lampiran_uq ON sdl_sumda_kendaraan_pemegang(lampiran_id) WHERE lampiran_id IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_pemegang_idx ON sdl_sumda_kendaraan_pemegang(kendaraan_id, urutan);

-- K13: catatan servis append-only + koreksi (pola sdl_sumda_aset_pemeliharaan) + km.
CREATE TABLE sdl_sumda_kendaraan_servis (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 kendaraan_id UUID NOT NULL REFERENCES sdl_sumda_kendaraan(id) ON DELETE RESTRICT,
 tanggal DATE NOT NULL,
 jenis VARCHAR(12) NOT NULL CHECK (jenis IN ('RUTIN','PERBAIKAN','PEMERIKSAAN')),
 uraian VARCHAR(1000) NOT NULL,
 pelaksana VARCHAR(200) NOT NULL DEFAULT '',
 km INTEGER CHECK (km BETWEEN 0 AND 9999999),
 kondisi VARCHAR(12) NOT NULL CHECK (kondisi IN ('Baik','Rusak Ringan','Rusak Berat')),
 jadwal_berikutnya DATE,
 koreksi_dari UUID,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_kendaraan_servis_kendaraan_uq UNIQUE (id, kendaraan_id),
 CONSTRAINT sdl_sumda_kendaraan_servis_koreksi_fk FOREIGN KEY (koreksi_dari, kendaraan_id)
   REFERENCES sdl_sumda_kendaraan_servis(id, kendaraan_id) ON DELETE RESTRICT
);
CREATE INDEX sdl_sumda_kendaraan_servis_idx ON sdl_sumda_kendaraan_servis(kendaraan_id, tanggal DESC, created_at DESC);

CREATE TABLE sdl_sumda_kendaraan_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kendaraan_id UUID NOT NULL REFERENCES sdl_sumda_kendaraan(id) ON DELETE RESTRICT,
 dari VARCHAR(20) CHECK (dari IN ('Aktif','Perbaikan','Usulan Penghapusan','Dihapus')),
 ke VARCHAR(20) NOT NULL CHECK (ke IN ('Aktif','Perbaikan','Usulan Penghapusan','Dihapus')),
 catatan VARCHAR(1000) NOT NULL DEFAULT '',
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_sumda_kendaraan_riwayat_idx ON sdl_sumda_kendaraan_riwayat(kendaraan_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagsumda.kendaraan.read', 'Lihat data kendaraan dinas Subbagsumda'),
 ('subbagsumda.kendaraan.manage', 'Catat kendaraan dinas, serah terima pemegang, servis, impor, dan usulan penghapusan'),
 ('subbagsumda.kendaraan.approve', 'Putuskan usulan penghapusan kendaraan dinas')
ON CONFLICT (permission_key) DO NOTHING;

-- K1/K20: pola Inventaris. Role yang belum ada (database baru) dilewati JOIN; seed-bagrenmin membawa hak yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagsumda', 'subbagsumda.kendaraan.read'),
    ('br_op_subbagsumda', 'subbagsumda.kendaraan.manage'),
    ('br_staf_subbagsumda', 'subbagsumda.kendaraan.read'),
    ('br_staf_subbagsumda', 'subbagsumda.kendaraan.manage'),
    ('br_kasubbagsumda', 'subbagsumda.kendaraan.read'),
    ('br_kasubbagsumda', 'subbagsumda.kendaraan.manage'),
    ('br_kasubbagsumda', 'subbagsumda.kendaraan.approve'),
    ('br_kabagrenmin', 'subbagsumda.kendaraan.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
