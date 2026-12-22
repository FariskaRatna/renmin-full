export const PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  'latin1',
)

export const FIXTURE_FILES = {
  pdf: { bytes: PDF_BYTES, contentType: 'application/pdf' },
}
