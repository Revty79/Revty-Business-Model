import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { z } from 'zod'
import { Problem } from '../security.js'
export const limit =
  z.coerce.number().int().min(1).max(10).default(5).parse(process.env.REVTY_RECEIPT_MB) * 1024 * 1024
export const attachment = z.strictObject({
  format: z.enum(['jpeg', 'png', 'pdf']),
  base64: z.base64().max(Math.ceil(limit / 3) * 4),
})
function pdf(data: Buffer) {
  return new Promise<boolean>((resolve) => {
    const ts = import.meta.url.endsWith('.ts')
    const child = spawn(
      process.execPath,
      [
        '--max-old-space-size=128',
        ...(ts ? ['--import', 'tsx'] : []),
        fileURLToPath(new URL(ts ? './pdf.ts' : './pdf.js', import.meta.url)),
      ],
      {
        windowsHide: true,
        timeout: 4000,
        env: { SystemRoot: process.env.SystemRoot },
        stdio: ['pipe', 'pipe', 'ignore'],
      },
    )
    let output = ''
    child.stdout.on('data', (chunk) => (output += chunk))
    child.on('error', () => resolve(false))
    child.stdin.on('error', () => resolve(false))
    child.on('close', (code) => resolve(code === 0 && output === 'valid'))
    child.stdin.end(data)
  })
}
export async function validateFile(x: z.infer<typeof attachment>, shared: boolean) {
  const data = Buffer.from(x.base64, 'base64')
  try {
    if (!data.length || data.length > limit) throw Error()
    if (x.format === 'pdf') {
      if (
        shared ||
        !/^%PDF-[12]\.\d/.test(data.subarray(0, 12).toString('latin1')) ||
        !/%%EOF\s*$/.test(data.subarray(-32).toString('latin1')) ||
        !(await pdf(data))
      )
        throw Error()
      return { format: x.format, content: new Uint8Array(data) }
    }
    const input = sharp(data, { limitInputPixels: 25000000, failOn: 'warning' })
    const meta = await input.metadata()
    if (meta.format !== x.format || (meta.pages ?? 1) !== 1) throw Error()
    const buffer = await input.rotate().flatten({ background: '#fff' }).toFormat(x.format).toBuffer()
    if (buffer.length > limit) throw Error()
    return { format: x.format, content: new Uint8Array(buffer) }
  } catch {
    throw new Problem(
      400,
      'Use one valid JPEG, PNG or simple private PDF within the size limit. Shared copies must be images.',
    )
  }
}
