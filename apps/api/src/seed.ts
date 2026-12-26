import { seedResources } from './inventory/fixtures.js'
import { seedLedger } from './ledger/fixtures.js'
import { seedExperiments } from './experiments.js'
import { seedIdeas } from './ideas/fixtures.js'
import { seedTraining } from './training/fixtures.js'
import { seedTasks } from './tasks/fixtures.js'
import { seedMessages } from './messages/fixtures.js'
import { seedSchedule } from './schedule/fixtures.js'
import { seedTime } from './time/fixtures.js'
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
    const reference =
      profile.target === 'test' && process.env.REVTY_DEMO_DATE
        ? new Date(process.env.REVTY_DEMO_DATE)
        : new Date(Math.floor(Date.now() / 60000) * 60000)
    if (!Number.isFinite(+reference) || +reference > Date.now() || +reference < Date.UTC(2025, 5, 1))
      throw new Problem(400, 'Use a valid past demo reference from June 2025 onward.')
    const accounts = await seedFoundation(tx, profile.target === 'test' ? reference : undefined)
    if (accounts.length && profile.target === 'test') {
      await seedTime(tx, reference)
      await seedSchedule(tx, reference)
      await seedMessages(tx, reference)
      await seedTasks(tx, reference)
      await seedTraining(tx, reference)
      await seedIdeas(tx, reference)
      await seedExperiments(tx, reference)
      await seedResources(tx, reference, await seedLedger(tx, reference))
    }
    return accounts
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
