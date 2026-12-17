import { execSync } from 'node:child_process'

// Runs Ruby against the app's database. CI runs Rails natively; locally the
// `api` compose service owns it.
export function runRails(script: string): string {
  const command = process.env.CI ? 'cd ../api && bin/rails runner -' : 'docker compose exec -T api bin/rails runner -'
  return execSync(command, {
    input: script,
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: '/bin/bash',
    encoding: 'utf8',
  })
}
