import { KepadaPick } from '../../persuratan/surat-internal'
import { SearchSelect } from '../../umum/SearchSelect'
import type { Field, Draft } from './tipe'
import { MultiPick, KodeArsipPick, JenisSuratPick } from './Pilihan'
import { SEARCHABLE_URMIN } from './skema'

export function IsianRegister({
  f,
  form,
  changeField,
  rujukanSuratLocked,
  suratOfArahan,
}: {
  f: Field
  form: Draft
  changeField: (key: string, value: string) => void
  rujukanSuratLocked: boolean
  suratOfArahan: Record<string, string>
}) {
  return f.input === 'kepada' ? (
    <KepadaPick
      key={f.key}
      className="sumda-field"
      label={f.label}
      kecuali="urmin"
      value={form.fields[f.key] || ''}
      onChange={(v) => changeField(f.key, v)}
    />
  ) : f.input === 'multi' ? (
    <MultiPick key={f.key} field={f} value={form.fields[f.key] || ''} onChange={(v) => changeField(f.key, v)} />
  ) : f.input === 'kodearsip' ? (
    <KodeArsipPick key={f.key} field={f} value={form.fields[f.key] || ''} onChange={(v) => changeField(f.key, v)} />
  ) : f.input === 'jenissurat' ? (
    <JenisSuratPick key={f.key} field={f} value={form.fields[f.key] || ''} onChange={(v) => changeField(f.key, v)} />
  ) : f.input === 'nomorsurat' ? (
    <label className="sumda-field" key={f.key}>
      <span>{f.label}</span>
      <output className="sdl-nomorsurat">{form.fields[f.key] || 'Terbit otomatis setelah disimpan'}</output>
      <small className="sdl-kodearsip__hint">
        Disusun dari Derajat, Jenis Surat, Kode Arsip, dan Lingkup Surat di bawah. Nomor urut diambil saat draf disimpan
        dan tidak dapat dipakai ulang.
      </small>
    </label>
  ) : f.key === 'rujukanSurat' && rujukanSuratLocked ? (
    <label className="sumda-field" key={f.key}>
      <span>{f.label}</span>
      <output className="sdl-nomorsurat">
        {form.fields.rujukanSurat || suratOfArahan[form.fields.rujukanArahan || '']}
      </output>
      <small className="sdl-kodearsip__hint">
        Mengikuti surat asal dari Rujukan Disposisi. Kosongkan Rujukan Disposisi untuk memilih surat lain.
      </small>
    </label>
  ) : (
    <label className={`sumda-field ${f.input === 'textarea' ? 'sumda-field-wide' : ''}`} key={f.key}>
      <span>{f.label}</span>
      {f.input === 'select' && SEARCHABLE_URMIN.has(f.key) ? (
        <SearchSelect
          value={form.fields[f.key] || ''}
          options={(f.choices || []).map((x) => ({ value: x, label: x }))}
          onChange={(v) => changeField(f.key, v)}
          placeholder={`Pilih ${f.label.toLowerCase()}`}
          ariaLabel={f.label}
        />
      ) : f.input === 'select' ? (
        <select value={form.fields[f.key] || ''} onChange={(e) => changeField(f.key, e.target.value)}>
          <option value="">Pilih {f.label.toLowerCase()}</option>
          {f.choices?.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
          {form.fields[f.key] && !f.choices?.includes(form.fields[f.key]) && (
            <option value={form.fields[f.key]}>{form.fields[f.key]} (nilai lama)</option>
          )}
        </select>
      ) : f.input === 'textarea' ? (
        <textarea
          rows={3}
          maxLength={200}
          value={form.fields[f.key] || ''}
          onChange={(e) => changeField(f.key, e.target.value)}
          placeholder={f.placeholder || 'Tambahkan keterangan...'}
        />
      ) : (
        <input
          type={f.input || 'text'}
          min={f.input === 'number' ? 0 : undefined}
          step={f.input === 'number' ? 1 : undefined}
          maxLength={f.input === 'number' ? undefined : 200}
          value={form.fields[f.key] || ''}
          onChange={(e) => changeField(f.key, e.target.value)}
          placeholder={f.placeholder || ''}
        />
      )}
    </label>
  )
}
