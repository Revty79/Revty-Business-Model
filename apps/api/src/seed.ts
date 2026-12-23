import { db, settings } from './config.js'
import { Problem, write } from './security.js'
import { seedFoundation } from './fixtures.js'
import { identitySQL, localProfile, verifyIdentity } from '../../../infrastructure/local-db.js'

try {
  if (settings.NODE_ENV === 'production') throw new Problem(403, 'Production seed refused.')
  const profile = localProfile(settings.NODE_ENV, true)
  const accounts = await write(async (tx) => {
    const [identity] = await tx.$queryRawUnsafe<Record<string, unknown>[]>(identitySQL)
    verifyIdentity(profile, identity)
    return seedFoundation(tx)
  })
  if (!accounts.length) console.log('Fixture already present. Existing data and passwords preserved.')
  else {
    console.log(
      'Fictional local accounts for ' + profile.database + '. Store credentials privately. Shown once.',
    )
    for (const account of accounts) console.log(account.email, account.password, account.status)
  }
} catch (e) {
  console.error(
    e instanceof Problem
      ? e.message
      : 'Seed refused or failed. Check local configuration, database identity and migrations.',
  )
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
