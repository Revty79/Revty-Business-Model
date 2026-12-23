import { db } from './config.js'
import { issueKey, Problem } from './security.js'
try {
  const key = await issueKey()
  console.log('Private owner setup key (valid for 15 minutes, use once):\n' + key)
} catch (e) {
  console.error(
    e instanceof Problem ? e.message : 'Could not issue key. Check the database and migrations.',
  )
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
