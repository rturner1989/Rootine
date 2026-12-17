import { runRails } from './rails'

// registerUser names every account test-<uuid>@example.com; matching the
// whole shape keeps the sweep off any hand-made account on a dev database.
const SPEC_USER_EMAIL = '^test-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}@example\\\\.com$'

export default function globalTeardown(): void {
  const output = runRails(`
users = User.where("email ~ ?", '${SPEC_USER_EMAIL}')
count = users.count
users.find_each(&:destroy!)
puts count
`)
  const removedCount = output.trim().split('\n').at(-1)
  console.log(`Removed ${removedCount} users created by the specs`)
}
