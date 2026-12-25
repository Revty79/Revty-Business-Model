// Run the bounded PDF inspection in a child with no application credentials.
import { PDFDocument, PDFName, PDFDict, PDFRawStream } from 'pdf-lib'
import { readFileSync } from 'node:fs'
try {
  const file = readFileSync(0)
  const doc = await PDFDocument.load(file, { throwOnInvalidObject: true, updateMetadata: false })
  if (doc.isEncrypted || !doc.getPageCount() || doc.getPageCount() > 100) throw Error()
  const banned =
    /^(AA|A|OpenAction|JavaScript|JS|Launch|EmbeddedFiles?|Filespec|EF|RichMedia|XFA|AcroForm|GoToR|SubmitForm|URI|Sound|Movie|Rendition|ImportData|3D|FileAttachment)$/i
  const visit = (obj: unknown, depth = 0) => {
    if (depth > 50) throw Error()
    if (obj instanceof PDFName && banned.test(obj.decodeText())) throw Error()
    if (obj instanceof PDFRawStream) visit(obj.dict, depth + 1)
    if (obj instanceof PDFDict)
      for (const [k, v] of obj.entries()) {
        visit(k, depth + 1)
        visit(v, depth + 1)
      }
    if (obj && typeof obj === 'object' && 'asArray' in obj && typeof obj.asArray === 'function')
      for (const v of obj.asArray()) visit(v, depth + 1)
  }
  for (const [, obj] of doc.context.enumerateIndirectObjects()) visit(obj)
  process.stdout.write('valid')
} catch {
  process.exitCode = 1
}
