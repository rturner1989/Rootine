// A fingerprint of the plant pictures, shared by render-pictures.mjs, which
// writes it into src/utils/plant/pictureVersion.ts, and the test that checks
// the two still agree. Any changed, added or removed file changes it.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIGEST_LENGTH = 8

export function pictureDigest(folder) {
  const hash = createHash('sha256')
  const files = readdirSync(folder)
    .filter((file) => file.endsWith('.webp'))
    .sort()
  for (const file of files) {
    hash.update(file)
    hash.update(readFileSync(join(folder, file)))
  }
  return hash.digest('hex').slice(0, DIGEST_LENGTH)
}
