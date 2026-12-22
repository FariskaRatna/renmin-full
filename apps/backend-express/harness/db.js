import { createHash, randomBytes } from 'node:crypto'
import pg from 'pg'

export class HarnessDb {
  #pool
  #mintedTokens = []

  constructor(databaseUrl) {
    this.#pool = new pg.Pool({ connectionString: databaseUrl, max: 4 })
  }

  async close() {
    await this.#pool.end()
  }

  async #one(sql, params = []) {
    const { rows } = await this.#pool.query(sql, params)
    return rows[0]
  }

  async ping() {
    await this.#pool.query('SELECT 1')
  }

  async userIdByUsername(username) {
    const row = await this.#one('SELECT id::text AS id FROM sdl_users WHERE lower(username)=lower($1)', [username])
    return row?.id
  }

  async superadminUserId() {
    const row = await this.#one(
      `SELECT u.id::text AS id FROM sdl_users u
         JOIN sdl_user_roles ur ON ur.user_id=u.id AND ur.role_key='superadmin'
        WHERE u.is_active ORDER BY u.created_at LIMIT 1`,
    )
    return row?.id
  }

  async clearMustChangePassword() {
    const result = await this.#pool.query(
      `UPDATE sdl_users SET must_change_password=FALSE
        WHERE must_change_password=TRUE
          AND NOT EXISTS (SELECT 1 FROM sdl_user_roles ur
                           WHERE ur.user_id=sdl_users.id AND ur.role_key='superadmin')`,
    )
    return result.rowCount ?? 0
  }

  async mintSession(userId) {
    const token = randomBytes(32).toString('base64url')
    if (token.length !== 43) throw new Error(`panjang token ${token.length}, seharusnya 43`)
    const tokenHash = createHash('sha256').update(token).digest('hex')
    await this.#pool.query(
      `INSERT INTO sdl_sessions(token_hash,user_id,expires_at)
       VALUES($1,$2,NOW()+INTERVAL '8 hours')`,
      [tokenHash, userId],
    )
    this.#mintedTokens.push(tokenHash)
    return token
  }

  /** Cabut semua sesi yang dicetak harness, supaya tidak tertinggal di database. */
  async revokeMintedSessions() {
    if (this.#mintedTokens.length === 0) return
    await this.#pool.query('UPDATE sdl_sessions SET revoked_at=NOW() WHERE token_hash = ANY($1::char(64)[])', [
      this.#mintedTokens,
    ])
  }

  async loadFixtures() {
    const lookups = [
      ['userId', 'SELECT id::text AS v FROM sdl_users ORDER BY created_at LIMIT 1'],
      ['roleKey', "SELECT role_key AS v FROM sdl_roles WHERE role_key<>'superadmin' ORDER BY role_key LIMIT 1"],
      ['unitKey', 'SELECT unit_key AS v FROM sdl_org_units ORDER BY unit_key LIMIT 1'],
      // Tabel ini tidak punya created_at; id-nya varchar yang ditulis tangan.
      ['roadmapId', 'SELECT id::text AS v FROM sdl_project_roadmap_records ORDER BY section, sort_order, id LIMIT 1'],
      ['portalPostId', 'SELECT id::text AS v FROM sdl_portal_posts ORDER BY created_at LIMIT 1'],
      ['incomingId', 'SELECT id::text AS v FROM sdl_urmin_incoming ORDER BY created_at LIMIT 1'],
      ['attachmentId', 'SELECT id::text AS v FROM sdl_urmin_incoming_attachments ORDER BY created_at LIMIT 1'],
      ['distributionId', 'SELECT id::text AS v FROM sdl_urmin_distributions ORDER BY sent_at, id LIMIT 1'],
      ['dispositionTaskId', 'SELECT id::text AS v FROM sdl_urmin_disposition_tasks ORDER BY created_at LIMIT 1'],
      // Kunci primernya register_id (1:1 dengan register), bukan kolom id sendiri.
      [
        'outgoingId',
        'SELECT register_id::text AS v FROM sdl_outgoing_workflows ORDER BY updated_at, register_id LIMIT 1',
      ],
      ['unitWorkRecordId', 'SELECT id::text AS v FROM sdl_unit_work_records ORDER BY created_at LIMIT 1'],
      ['unitWorkFileId', 'SELECT id::text AS v FROM sdl_unit_work_files ORDER BY created_at LIMIT 1'],
      ['unitWorkTaskId', 'SELECT id::text AS v FROM sdl_unit_work_tasks ORDER BY created_at LIMIT 1'],
      ['sumdaId', 'SELECT id::text AS v FROM sdl_sumda_registry ORDER BY created_at LIMIT 1'],
      ['binfungId', 'SELECT id::text AS v FROM sdl_binfung_registry ORDER BY created_at LIMIT 1'],
      ['urminRegistryId', 'SELECT id::text AS v FROM sdl_urmin_registry ORDER BY created_at LIMIT 1'],
      ['proposalId', 'SELECT id::text AS v FROM sdl_subbagren_proposals ORDER BY created_at LIMIT 1'],
      ['paguId', 'SELECT id::text AS v FROM sdl_subbagren_pagu ORDER BY created_at LIMIT 1'],
      ['realisasiId', 'SELECT id::text AS v FROM sdl_subbagren_realisasi ORDER BY created_at LIMIT 1'],
      ['evidenceId', 'SELECT id::text AS v FROM sdl_subbagren_evidence ORDER BY created_at LIMIT 1'],
      ['directiveId', 'SELECT id::text AS v FROM sdl_leadership_directives ORDER BY created_at LIMIT 1'],
      ['directiveFileId', 'SELECT id::text AS v FROM sdl_leadership_directive_files ORDER BY created_at LIMIT 1'],

      ...[
        ['proposalUpdateId', 'Sasaran uji penyuntingan draf'],
        ['proposalSubmitId', 'Sasaran uji pengajuan draf'],
        ['proposalReviewId', 'Sasaran uji telaah maker-checker'],
        ['proposalRevisionId', 'Sasaran uji perbaikan revisi'],
        ['proposalResubmitId', 'Sasaran uji pengajuan ulang'],
        ['proposalPaguRegisterId', 'Sasaran uji pendaftaran pagu'],
      ].map(([key, title]) => [
        key,
        'SELECT id::text AS v FROM sdl_subbagren_proposals WHERE title=$1 LIMIT 1',
        [title],
      ]),

      [
        'paguVerifyId',
        'SELECT id::text AS v FROM sdl_subbagren_pagu WHERE authorization_number=$1 LIMIT 1',
        ['DIPA-2026-9002'],
      ],
      [
        'paguRecordId',
        'SELECT id::text AS v FROM sdl_subbagren_pagu WHERE authorization_number=$1 LIMIT 1',
        ['DIPA-2026-9003'],
      ],
      [
        'realisasiChainId',
        'SELECT id::text AS v FROM sdl_subbagren_realisasi WHERE evidence_reference=$1 LIMIT 1',
        ['SP2D-2026-900001'],
      ],
      [
        'realisasiEvidenceUploadId',
        'SELECT id::text AS v FROM sdl_subbagren_realisasi WHERE evidence_reference=$1 LIMIT 1',
        ['SP2D-2026-900002'],
      ],
      [
        'evidenceChainId',
        'SELECT id::text AS v FROM sdl_subbagren_evidence WHERE filename=$1 LIMIT 1',
        ['bukti-rantai-uji.pdf'],
      ],

      ['directiveRecipientId', "SELECT id::text AS v FROM sdl_users WHERE lower(username)='ka-urmin'"],

      ...[
        ['incomingEditId', '011/UJI/2026'],
        ['incomingRegisterId', '012/UJI/2026'],
        ['incomingDistributeId', '013/UJI/2026'],
        ['incomingInboxId', '014/UJI/2026'],
        ['incomingAttachId', '016/UJI/2026'],
      ].map(([key, number]) => [
        key,
        'SELECT id::text AS v FROM sdl_urmin_incoming WHERE letter_number=$1 LIMIT 1',
        [number],
      ]),

      ['distributionRecipientId', "SELECT id::text AS v FROM sdl_users WHERE lower(username)='kabagrenmin'"],

      [
        'inboxDistributionId',
        'SELECT id::text AS v FROM sdl_urmin_distributions WHERE reason=$1 LIMIT 1',
        ['Diteruskan ke Kasubbagren untuk uji rantai kotak masuk.'],
      ],

      ['jenisSuratCode', 'SELECT code AS v FROM sdl_surat_jenis WHERE lower(name)=$1 LIMIT 1', ['nota dinas']],

      [
        'dispositionFileId',
        'SELECT id::text AS v FROM sdl_urmin_disposition_files WHERE filename=$1 LIMIT 1',
        ['bukti-tindak-lanjut.pdf'],
      ],

      [
        'arahanIncomingId',
        'SELECT id::text AS v FROM sdl_urmin_incoming WHERE letter_number=$1 LIMIT 1',
        ['017/UJI/2026'],
      ],

      ['dispositionAssigneeId', "SELECT id::text AS v FROM sdl_users WHERE lower(username)='op-subbagren'"],

      ...[
        ['dispositionHistoryId', 'Uji riwayat disposisi: laporkan hasil telaah berkas.'],
        ['dispositionAcceptId', 'Uji penerimaan disposisi: terima tugas ini lalu kerjakan.'],
        ['dispositionCompleteId', 'Uji penyelesaian disposisi: selesaikan dan laporkan hasilnya.'],
        ['dispositionReviewId', 'Uji telaah disposisi: hasil pekerjaan menunggu penilaian penerbit.'],
        ['dispositionCandidatesId', 'Uji daftar calon penerusan disposisi berjenjang.'],
        ['dispositionForwardId', 'Uji penerusan disposisi berjenjang kepada staf pelaksana.'],
        ['dispositionFinalStatusId', 'Uji pembacaan status persetujuan final disposisi.'],
        ['dispositionSubmitFinalId', 'Uji pengajuan persetujuan final disposisi kepada pimpinan.'],
        ['dispositionDecideFinalId', 'Uji keputusan akhir pimpinan atas disposisi yang diajukan.'],
      ].map(([key, instruction]) => [
        key,
        'SELECT id::text AS v FROM sdl_urmin_disposition_tasks WHERE instruction=$1 LIMIT 1',
        [instruction],
      ]),

      ['dispositionForwardTargetId', "SELECT id::text AS v FROM sdl_users WHERE lower(username)='staf-subbagren'"],

      ...[
        ['workUpdateId', 'Berkas uji penyuntingan unit-work'],
        ['workDeleteId', 'Berkas uji penghapusan unit-work'],
        ['workAssignId', 'Berkas uji penugasan unit-work'],
        ['workReceiveId', 'Berkas uji penerimaan tugas unit-work'],
        ['workCompleteId', 'Berkas uji penyelesaian tugas unit-work'],
        ['workCancelId', 'Berkas uji pembatalan tugas unit-work'],
      ].map(([key, title]) => [key, 'SELECT id::text AS v FROM sdl_unit_work_records WHERE title=$1 LIMIT 1', [title]]),

      ...[
        ['taskReceiveId', 'Mohon terima tugas ini sebagai uji transisi pending ke received.'],
        ['taskCompleteId', 'Mohon selesaikan tugas ini sebagai uji transisi received ke completed.'],
        ['taskCancelId', 'Tugas ini akan dibatalkan pemberinya sebagai uji transisi cancelled.'],
      ].map(([key, instruction]) => [
        key,
        'SELECT id::text AS v FROM sdl_unit_work_tasks WHERE instruction=$1 LIMIT 1',
        [instruction],
      ]),

      ['workAssigneeId', "SELECT id::text AS v FROM sdl_users WHERE lower(username)='staf-urmin'"],

      ...[
        ['registryUpdateId', 'SK-2026-911'],
        ['registryDeleteId', 'SK-2026-912'],
        ['registrySubmitId', 'SK-2026-913'],
        ['registryApproveId', 'SK-2026-914'],
        ['registryRejectId', 'SK-2026-915'],
      ].map(([key, code]) => [
        key,
        "SELECT id::text AS v FROM sdl_urmin_registry WHERE kind='surat_keluar' AND ref_code=$1 LIMIT 1",
        [code],
      ]),
    ]

    const fixtures = {}
    for (const [key, sql, params = []] of lookups) {
      try {
        const row = await this.#one(sql, params)
        if (row?.v) fixtures[key] = row.v
      } catch (error) {
        process.stderr.write(`  fixture ${key} gagal: ${error.message}\n`)
      }
    }
    return fixtures
  }
}
