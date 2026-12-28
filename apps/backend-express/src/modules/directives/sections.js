export const SECTIONS = [
  { key: 'kasubbagren', label: 'Kasubbagren', kind: 'jabatan', unit: 'subbagren', role: 'br_kasubbagren' },
  { key: 'kasubbagsumda', label: 'Kasubbagsumda', kind: 'jabatan', unit: 'subbagsumda', role: 'br_kasubbagsumda' },
  {
    key: 'kasubbagbinfung',
    label: 'Kasubbagbinfung',
    kind: 'jabatan',
    unit: 'subbagbinfung',
    role: 'br_kasubbagbinfung',
  },
  { key: 'kasubbagurmin', label: 'Kaurmin', kind: 'jabatan', unit: 'urmin', role: 'br_ka_urmin' },
  { key: 'subbagren', label: 'Subbagren', kind: 'bagian', unit: 'subbagren', role: '' },
  { key: 'subbagsumda', label: 'Subbagsumda', kind: 'bagian', unit: 'subbagsumda', role: '' },
  { key: 'subbagbinfung', label: 'Subbagbinfung', kind: 'bagian', unit: 'subbagbinfung', role: '' },
  { key: 'urmin', label: 'Urmin', kind: 'bagian', unit: 'urmin', role: '' },
  // Kunci yang sama dengan baris sdl_paur di migrasi 043.
  { key: 'paur_sumda', label: 'Paur Sumda', kind: 'paur', unit: 'subbagsumda', role: 'paur_sumda' },
  { key: 'paur_log', label: 'Paur Log', kind: 'paur', unit: 'subbagsumda', role: 'paur_log' },
  { key: 'paur_ada', label: 'Paur ADA', kind: 'paur', unit: 'subbagsumda', role: 'paur_ada' },
]

export function sectionByKey(key) {
  return SECTIONS.find((s) => s.key === key)
}

export function uniqueSections(keys) {
  if (!Array.isArray(keys) || keys.length < 1 || keys.length > SECTIONS.length) return false
  const seen = new Set()
  for (const key of keys) {
    if (typeof key !== 'string' || !sectionByKey(key) || seen.has(key)) return false
    seen.add(key)
  }
  return true
}

/** Padanan validasi bagian pada draf (draft.go): 0..SECTIONS.length, boleh kosong. */
export function uniqueDraftSections(keys) {
  if (!Array.isArray(keys)) return false
  if (keys.length > SECTIONS.length) return false
  const seen = new Set()
  for (const key of keys) {
    if (typeof key !== 'string' || !sectionByKey(key) || seen.has(key)) return false
    seen.add(key)
  }
  return true
}

const SECTION_HOLDERS_SQL = `SELECT s.section_key AS section_key,u.id::text AS id,u.display_name AS name,
  bool_or(rp.permission_key IS NOT NULL AND g.scope IN ('unit','assigned')) AS can_biasa,
  bool_or(rp.permission_key IS NOT NULL AND g.scope IN ('unit','assigned') AND g.classification_limit='penting') AS can_penting
 FROM unnest($2::text[],$3::text[],$4::text[],$5::text[]) AS s(section_key,kind,unit_key,ref)
 JOIN sdl_org_units ou ON ou.unit_key=s.unit_key AND ou.is_active
 JOIN sdl_user_units uu ON uu.unit_key=s.unit_key
 JOIN sdl_users u ON u.id=uu.user_id
 JOIN sdl_access_grants g ON g.user_id=u.id AND g.unit_key=s.unit_key
   AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>NOW())
 JOIN sdl_roles ro ON ro.role_key=g.role_key AND ro.is_active
 LEFT JOIN sdl_role_permissions rp ON rp.role_key=g.role_key AND rp.permission_key='urmin.distribusi.receive'
 WHERE u.is_active AND NOT u.must_change_password AND u.id<>$1::uuid
   AND NOT EXISTS(SELECT 1 FROM sdl_user_roles sr WHERE sr.user_id=u.id AND sr.role_key='superadmin')
   AND NOT EXISTS(SELECT 1 FROM sdl_access_grants kb WHERE kb.user_id=u.id AND kb.role_key='br_kabagrenmin'
     AND kb.revoked_at IS NULL AND (kb.expires_at IS NULL OR kb.expires_at>NOW()))
   AND (s.kind<>'jabatan' OR EXISTS(SELECT 1 FROM sdl_access_grants j JOIN sdl_roles jr ON jr.role_key=j.role_key AND jr.is_active
     WHERE j.user_id=u.id AND j.role_key=s.ref AND j.unit_key=s.unit_key AND j.scope IN ('unit','assigned')
       AND j.revoked_at IS NULL AND (j.expires_at IS NULL OR j.expires_at>NOW())))
   AND (s.kind<>'paur' OR EXISTS(SELECT 1 FROM sdl_user_paur p WHERE p.user_id=u.id AND p.paur_key=s.ref))
 GROUP BY s.section_key,u.id,u.display_name
 ORDER BY s.section_key,u.display_name`

function sectionArgs() {
  return [
    SECTIONS.map((s) => s.key),
    SECTIONS.map((s) => s.kind),
    SECTIONS.map((s) => s.unit),
    SECTIONS.map((s) => s.role),
  ]
}

export async function readSections(runner, actor) {
  const [keys, kinds, units, refs] = sectionArgs()
  const { rows } = await runner.query(SECTION_HOLDERS_SQL, [actor, keys, kinds, units, refs])
  const byKey = new Map()
  for (const row of rows) {
    const list = byKey.get(row.section_key) ?? []
    list.push({
      id: row.id,
      name: row.name,
      canReceiveBiasa: row.can_biasa === true,
      canReceivePenting: row.can_penting === true,
    })
    byKey.set(row.section_key, list)
  }
  return SECTIONS.map((s) => {
    const holders = byKey.get(s.key) ?? []
    return {
      key: s.key,
      label: s.label,
      kind: s.kind,
      unit: s.unit,
      holders,
      letterBiasa: holders.length > 0 && holders.every((h) => h.canReceiveBiasa),
      letterPenting: holders.length > 0 && holders.every((h) => h.canReceivePenting),
    }
  })
}

const KEKHUSUSAN = Object.freeze({ jabatan: 0, paur: 1, bagian: 2 })

/** Jabatan, lalu Paur, lalu bagian; urutan pilihan dipertahankan di dalam jenis yang sama. */
export function urutKhusus(keys) {
  const nilai = (key) => KEKHUSUSAN[sectionByKey(key)?.kind] ?? 3
  return [...keys].sort((a, b) => nilai(a) - nilai(b))
}

export class SectionVacant extends Error {}

export async function resolveSections(client, keys, actor) {
  const items = await readSections(client, actor)
  const index = new Map(items.map((it) => [it.key, it]))
  const out = []
  const seen = new Set()
  // R5H58 P3: orang yang terjaring beberapa pilihan dicatat di yang paling khusus, supaya Paur tidak
  // hilang dari hitungan tindak lanjut saat bagiannya juga dipilih.
  for (const key of urutKhusus(keys)) {
    const item = index.get(key)
    if (!item || item.holders.length === 0) throw new SectionVacant()
    for (const holder of item.holders) {
      if (seen.has(holder.id)) continue
      seen.add(holder.id)
      out.push({ userId: holder.id, section: item.key, unit: item.unit })
    }
  }
  return out
}

export const LINKABLE_LETTERS_SQL = `SELECT i.id::text AS id,i.agenda_no,i.letter_number,i.sender,i.subject,
  i.classification,i.derajat,it.letter_kind,i.letter_date::text AS letter_date,
  d.received_at::text AS received_at,
  (SELECT COUNT(*) FROM sdl_leadership_directives ld WHERE ld.incoming_id=i.id AND ld.issuer_id=$1::uuid)::int AS directive_count
 FROM sdl_urmin_incoming_intake it
 JOIN sdl_urmin_incoming i ON i.id=it.incoming_id
 JOIN sdl_urmin_distributions d ON d.incoming_id=it.incoming_id AND d.recipient_user=$1::uuid AND d.status='received'
 WHERE it.kabag_recipient=$1::uuid AND it.route_status='awaiting_kabag'
 ORDER BY d.received_at DESC,i.agenda_no DESC LIMIT 100`

export function mapLinkableLetter(row) {
  return {
    id: row.id,
    agendaNo: Number(row.agenda_no),
    letterNumber: row.letter_number,
    sender: row.sender,
    subject: row.subject,
    classification: row.classification,
    derajat: row.derajat,
    letterKind: row.letter_kind,
    letterDate: row.letter_date,
    receivedAt: row.received_at ?? null,
    directiveCount: row.directive_count,
  }
}

const DISTRIBUTION_ELIGIBLE_SQL = `SELECT EXISTS(
 SELECT 1 FROM sdl_users u
  JOIN sdl_user_units uu ON uu.user_id=u.id AND uu.unit_key=$2
  JOIN sdl_access_grants g ON g.user_id=u.id AND g.unit_key=uu.unit_key AND g.revoked_at IS NULL
    AND (g.expires_at IS NULL OR g.expires_at>now()) AND g.scope IN ('unit','assigned')
  JOIN sdl_roles ro ON ro.role_key=g.role_key AND ro.is_active AND ro.role_key<>'superadmin'
  JOIN sdl_role_permissions rp ON rp.role_key=g.role_key AND rp.permission_key='urmin.distribusi.receive'
  JOIN sdl_org_units ou ON ou.unit_key=uu.unit_key AND ou.is_active
 WHERE u.id=$1::uuid AND u.is_active AND NOT u.must_change_password
   AND NOT EXISTS(SELECT 1 FROM sdl_user_roles ur WHERE ur.user_id=u.id AND ur.role_key='superadmin')
   AND ($3='biasa' OR g.classification_limit='penting')) AS ok`

const HANDOVER_INSERT_SQL = `INSERT INTO sdl_urmin_distributions(incoming_id,sent_by,recipient_unit,recipient_user,reason)
 VALUES($1::uuid,$2::uuid,$3,$4::uuid,$5)
 ON CONFLICT (incoming_id,recipient_user) WHERE status='sent' DO NOTHING
 RETURNING id::text AS id`

/** Bagian yang tidak berhak menerima surat seklasifikasi itu. */
export class HandOverRefused extends Error {}

export async function handOverLetter(client, { incoming, actor, title, targets }) {
  const letter = await client.query('SELECT classification FROM sdl_urmin_incoming WHERE id=$1::uuid', [incoming])
  if (letter.rows.length === 0) throw new Error('letter_vanished_mid_transaction')
  const classification = letter.rows[0].classification

  const reason = `Arahan Kabagrenmin: ${title}`

  for (const target of targets) {
    const eligible = await client.query(DISTRIBUTION_ELIGIBLE_SQL, [target.userId, target.unit, classification])
    if (eligible.rows[0].ok !== true) continue

    const inserted = await client.query(HANDOVER_INSERT_SQL, [incoming, actor, target.unit, target.userId, reason])
    if (inserted.rows.length === 0) continue
    const distId = inserted.rows[0].id

    await client.query(
      `INSERT INTO sdl_urmin_distribution_events(distribution_id,actor_id,event_key,reason)
       VALUES($1::uuid,$2::uuid,'sent',$3)`,
      [distId, actor, 'Penunjukan bagian lewat arahan pimpinan'],
    )
    await client.query(
      `INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata)
       VALUES($1::uuid,'urmin.distribution.sent','urmin.surat_masuk',$2,
              jsonb_build_object('section',$3::text,'via','arahan'))`,
      [actor, distId, target.section],
    )
  }
}
