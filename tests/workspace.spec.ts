import { zoned, hour } from '../packages/shared/time.js'
import { model } from '../packages/shared/partners.js'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { test, expect, type Page, type BrowserContext } from '@playwright/test'
let ownerSession: Awaited<ReturnType<BrowserContext['cookies']>>
let managerSession: typeof ownerSession, partnerSession: typeof ownerSession
import { AxeBuilder } from '@axe-core/playwright'

const password = randomBytes(24).toString('hex')
const email = 'owner@example.test'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(0, 0)
  await page.screenshot({
    path: '.local/screenshots/' + name + '.png',
    fullPage: name === 'owner-setup',
    animations: 'disabled',
  })
}
async function check(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}
async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}
async function login(page: Page, user = email, pw = password) {
  await page.goto('/login')
  await field(page, 'Email address').fill(user)
  await field(page, 'Password').fill(pw)
  await button(page, 'Sign in').click()
  await expect(page.getByRole('heading', { name: /Welcome back,/ })).toBeVisible()
}
async function visit(page: Page, name: string) {
  if (
    page.viewportSize()!.width <= 980 &&
    ['Administration', 'Partners', 'Reports', 'Simulator'].includes(name)
  ) {
    await button(page, 'More').click()
    await page.getByRole('dialog').getByRole('link', { name, exact: true }).click()
  } else await link(page, name).first().click()
}

test.describe.configure({ mode: 'serial' })
test('sets up a single owner, signs in, invites two partners and signs out', async ({ page }) => {
  const key = execFileSync(process.execPath, ['dist/apps/api/src/owner-key.js'], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .at(-1)!
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Create your workspace' })).toBeVisible()
  await shot(page, 'owner-setup')
  await accessible(page)
  await field(page, 'Owner setup key').fill(key)
  await field(page, 'Business name').fill('Summit Studio')
  await field(page, 'Your name').fill('Maya Brooks')
  await field(page, 'Email address').fill(email)
  await field(page, 'New password').fill(password)
  await field(page, 'Confirm password').fill(password)
  await button(page, 'Create owner account').click()
  await expect(page.getByRole('status')).toContainText('Account created')
  await login(page)
  await visit(page, 'Partners')
  await link(page, 'Invite partner').click()
  for (const [name, address] of [
    ['Noah Chen', 'manager@example.test'],
    ['Avery Quinn', 'partner@example.test'],
  ]) {
    await field(page, 'Prospective partner name').fill(name)
    await field(page, 'Partner email').fill(address)
    await button(page, 'Create invitation').click()
    await page.getByText('Use a private code instead').click()
    const code = page.locator('.block-tip code')
    await expect(code).toBeVisible()
    const guest = await page.context().browser()!.newContext({ baseURL: process.env.APP_ORIGIN })
    const res = await guest.request.post('/api/accept', {
      data: {
        invitation: await code.textContent(),
        name,
        email: address,
        password,
        firstName: name.split(' ')[0],
        lastName: name.split(' ')[1],
        review: { ...model, agreed: true },
      },
      headers: { 'X-Revty': '1', Origin: process.env.APP_ORIGIN! },
    })
    expect(res.status()).toBe(200)
    await guest.close()
    await button(page, 'Dismiss').click()
  }
  await page.goto('/partners')
  await page.getByText('Noah Chen', { exact: true }).click()
  await button(page, 'Make manager').first().click()
  await button(page, 'Confirm').click()
  await expect(page.getByText('Manager · Active')).toBeVisible()
  await link(page, 'Back to directory').click()
  await shot(page, 'partners')
  await button(page, 'Sign out').click()
  await expect(button(page, 'Sign in')).toBeVisible()
  await page.goto('/administration')
  await expect(button(page, 'Sign in')).toBeVisible()
  await shot(page, 'login')
  await accessible(page)
})
for (const [width, height] of [
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1440, 980],
]) {
  test('navigates all screens at ' + width + 'px', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width, height })
    await login(page)
    await expect(page.getByText('Simulation mode')).toBeVisible()
    if (width <= 980) {
      await button(page, 'More').focus()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(button(page, 'More')).toBeFocused()
    }
    await expect(page.getByText('Open financials')).toHaveCount(1)
    await check(page)
    await shot(page, 'home-' + width)
    if ([390, 1440].includes(width)) await accessible(page)
    await button(page, 'Switch to dark mode').click()
    if (width === 1440 || width === 390) {
      await shot(page, 'dark-' + width)
      await accessible(page)
    }
    await button(page, 'Switch to light mode').click()
    for (const name of ['Schedule', 'Time', 'Financials', 'Reports', 'Partners', 'Administration']) {
      await visit(page, name)
      await expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeVisible()
      await check(page)
      if (name === 'Time') await expect(button(page, 'Clock In')).toBeVisible()
      else if (name === 'Schedule') await expect(link(page, 'Available Shifts')).toBeVisible()
      else if (name === 'Financials')
        await expect(page.getByRole('heading', { name: 'Financial overview' })).toBeVisible()
      else if (!['Partners', 'Administration'].includes(name))
        await expect(page.getByText('Coming soon')).toBeVisible()
    }
    await visit(page, 'Home')
    await link(page, 'My profile').first().click()
    await expect(field(page, 'Display name')).toHaveValue('Maya Brooks')
    await check(page)
    if (width === 390) await shot(page, 'profile-390')
    if (width <= 980) await button(page, 'More').click()
    await button(page, 'Sign out').click()
    await expect(button(page, 'Sign in')).toBeVisible()
    await check(page)
    expect(errors).toEqual([])
  })
}
test('saves settings and profile, reopens deep links and signs out after password change', async ({
  page,
}) => {
  await login(page)
  await visit(page, 'Administration')
  await field(page, 'Business name').fill('Summit Workshop')
  await field(page, 'Time zone').selectOption('UTC')
  await button(page, 'Save settings').click()
  await expect(page.getByRole('status')).toHaveText('Business settings saved.')
  await page.reload()
  await expect(field(page, 'Business name')).toHaveValue('Summit Workshop')
  await expect(field(page, 'Time zone')).toHaveValue('UTC')
  await link(page, 'Open my profile').click()
  await field(page, 'Display name').fill('Maya King')
  await button(page, 'Save profile').click()
  await expect(page.getByRole('status')).toHaveText('Profile saved.')
  await page.reload()
  await expect(field(page, 'Display name')).toHaveValue('Maya King')
  const next = randomBytes(24).toString('hex')
  await field(page, 'Current password').fill(password)
  await field(page, 'New password').fill(next)
  await field(page, 'Confirm password').fill(next)
  await button(page, 'Change password').click()
  await expect(button(page, 'Sign in')).toBeVisible()
  await login(page, email, next)
  ownerSession = await page.context().cookies()
})
test('protects administration for a manager and allows a private invitation', async ({
  page,
  browser,
}) => {
  await login(page, 'manager@example.test')
  await expect(link(page, 'Administration')).toHaveCount(0)
  await expect(link(page, 'Simulator')).toHaveCount(0)
  await page.goto('/simulator')
  await expect(page.getByRole('heading', { name: /Welcome back, Noah/ })).toBeVisible()
  await page.goto('/administration')
  await expect(page.getByRole('heading', { name: /Welcome back, Noah/ })).toBeVisible()
  await visit(page, 'Partners')
  await expect(button(page, 'Make manager')).toHaveCount(0)
  managerSession = await page.context().cookies()
  await link(page, 'Invite partner').click()
  await field(page, 'Prospective partner name').fill('Jordan Reed')
  const address = 'guest@example.test'
  await field(page, 'Partner email').fill(address)
  await button(page, 'Create invitation').click()
  await page.getByText('Use a private code instead').click()
  const code = await page.locator('.block-tip code').innerText()
  const guest = await browser.newPage({
    baseURL: process.env.APP_ORIGIN,
    viewport: { width: 360, height: 800 },
  })
  await guest.goto('/login')
  await link(guest, 'Join your team').click()
  await field(guest, 'Invitation code').fill(code)
  await button(guest, 'Check invitation').click()
  await button(guest, 'Get started').click()
  await field(guest, 'Display name').fill('Jordan')
  await field(guest, 'Email address').fill(address)
  await field(guest, 'New password').fill(password)
  await field(guest, 'Confirm password').fill(password)
  await button(guest, 'Continue to model').click()
  await button(guest, 'Continue to acknowledgment').click()
  await guest.getByRole('checkbox').check()
  await button(guest, 'Accept invitation').click()
  await button(guest, 'Open dashboard').click()
  await expect(guest.getByRole('heading', { name: /Welcome back, Jordan/ })).toBeVisible()
  await button(guest, 'More').click()
  await button(guest, 'Sign out').click()
  await expect(button(guest, 'Sign in')).toBeVisible()
  await login(guest, address)
  partnerSession = await guest.context().cookies()
  await visit(guest, 'Partners')
  await expect(button(guest, 'Create invitation')).toHaveCount(0)
  await expect(button(guest, 'Deactivate')).toHaveCount(0)
  await expect(link(guest, 'Simulator')).toHaveCount(0)
  await guest.close()
})

async function simulator(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 980 })
  // Reuse the valid post-password-change session in memory within this serial journey.
  await page.context().addCookies(ownerSession)
  await page.goto('/')
  await visit(page, 'Simulator')
  await expect(page.getByRole('heading', { name: 'Simulator', exact: true })).toBeVisible()
}
const choose = (page: Page, i: number) => field(page, 'Load example').selectOption(String(i))
const saved = (page: Page) => page.getByRole('button', { name: /^Saved \(/ })
const summary = (page: Page) => page.getByRole('region', { name: 'Live summary' })

test('edits hypothetical entries, validates inputs, tracks ownership and explains results', async ({
  page,
}) => {
  await simulator(page)
  await choose(page, 0)
  await expect(summary(page)).toContainText('$30,000.00')
  await expect(summary(page)).toContainText('$42.00')
  await shot(page, 'simulator-inputs')
  await accessible(page)
  await button(page, 'Add revenue').click()
  await field(page, 'Revenue 2 description').fill('Extra sales')
  await field(page, 'Revenue 2 amount').fill('-0.99')
  await expect(button(page, 'Save')).toBeDisabled()
  await expect(summary(page)).toContainText('Check inputs')
  await field(page, 'Revenue 2 amount').fill('10.01')
  await expect(summary(page)).toContainText('$30,010.01')
  await button(page, 'Remove revenue 2').click()
  await button(page, 'Add expense').click()
  await field(page, 'Expense 2 category').selectOption('Fuel')
  await field(page, 'Expense 2 description').fill('Delivery')
  await field(page, 'Expense 2 amount').fill('5000')
  await expect(page.getByText('20.00% of expenses', { exact: true })).toBeVisible()
  await button(page, 'Remove expense 2').click()
  await button(page, 'Add partner').click()
  await field(page, 'Person 5 name').fill('Jules')
  await field(page, 'Person 5 role').selectOption('OWNER')
  await expect(field(page, 'Person 1 role')).toHaveValue('PARTNER')
  await button(page, 'Duplicate person 5').click()
  await expect(field(page, 'Person 6 role')).toHaveValue('PARTNER')
  await button(page, 'Remove person 6').click()
  await field(page, 'Person 1 role').selectOption('OWNER')
  await button(page, 'Remove person 5').click()
  await page.getByText('Set equal time for everyone').click()
  await field(page, 'Hours each').fill('125')
  await button(page, 'Apply to all').click()
  await expect(field(page, 'Person 1 hours')).toHaveValue('125')
  await field(page, 'Person 2 minutes').fill('60')
  await expect(button(page, 'Save')).toBeDisabled()
  await field(page, 'Person 2 minutes').fill('0')
  await field(page, 'Desired labor earnings / hour').fill('42')
  await expect(page.locator('.target-answer')).toContainText('$50,000.00')
  await button(page, 'Results').click()
  await expect(page.locator('.pay-list')).toContainText('$8,250.00')
  await page.getByText('How this was calculated').click()
  await expect(page.getByText('Reconciled to the cent')).toBeVisible()
  await expect(page.locator('.equation').first()).toContainText('7500 ÷ 30000')
  await check(page)
  await accessible(page)
  page.once('dialog', (d) => d.dismiss())
  await visit(page, 'Home')
  await expect(button(page, 'Inputs')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await choose(page, 0)
  await button(page, 'Results').click()
  await expect(page.locator('.pay-list')).toContainText('$9,720.00')
  await shot(page, 'simulator-results')
  await page.screenshot({ path: '.local/screenshots/simulator-report.png', fullPage: true })
})

test('saves and reopens a month, renames, reads history, forks, duplicates and compares stored results', async ({
  page,
}) => {
  await simulator(page)
  await choose(page, 0)
  await field(page, 'Simulation name').fill('Workshop')
  await page.getByText('Business details & balances').click()
  await field(page, 'Opening reserve').fill('350')
  await field(page, 'Operating cash').fill('5000')
  await field(page, 'Notes').fill('Fictional run')
  await button(page, 'Save').click()
  await expect(page.getByRole('status')).toContainText('Revision 1')
  await page.reload()
  await saved(page).click()
  await button(page, 'Open').click()
  await expect(field(page, 'Simulation name')).toHaveValue('Workshop')
  await page.getByText('Business details & balances').click()
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue('Fictional run')
  await expect(page.locator('.sim-stats')).toContainText('$6,350.00')
  await field(page, 'Simulation name').fill('Workshop · revised')
  await field(page, 'Revenue 1 amount').fill('49000')
  await button(page, 'Save').click()
  await expect(page.getByRole('status')).toContainText('Revision 2')
  await field(page, 'Revision').selectOption('1')
  await expect(field(page, 'Simulation name')).toHaveValue('Workshop')
  await expect(field(page, 'Simulation name')).toBeDisabled()
  page.once('dialog', (dialog) => dialog.accept('Alternate'))
  await button(page, 'Save as new').click()
  await expect(page.getByRole('status')).toContainText('Alternate')
  await button(page, 'Compare').click()
  const table = page.getByRole('table')
  await expect(table).toContainText('Workshop · revised')
  await expect(table).toContainText('Alternate')
  await expect(table).toContainText('$50,000.00')
  await expect(table).toContainText('$49,000.00')
  await accessible(page)
  await saved(page).click()
  const alt = page.getByRole('article').filter({ hasText: 'Alternate' })
  page.once('dialog', (dialog) => dialog.accept())
  await alt.getByRole('button', { name: 'Archive' }).click()
  await expect(page.getByRole('status')).toContainText('archived')
  await button(page, 'Show archived').click()
  await button(page, 'Restore').click()
  await expect(page.getByRole('status')).toContainText('restored')
  await button(page, 'Show active').click()
  await alt.getByRole('button', { name: 'Duplicate' }).click()
  await expect(field(page, 'Simulation name')).toHaveValue('Alternate (copy)')
  await button(page, 'New').click()
  await expect(field(page, 'Simulation name')).toHaveValue('Untitled scenario')
})

for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test(
    'displays loss, zero time, individual results and comparison at ' + width + 'px',
    async ({ page }) => {
      await simulator(page, width)
      await choose(page, 2)
      await expect(page.locator('.sim-warning')).toContainText('$5,000.00')
      await expect(summary(page)).toContainText('−$5,000.00')
      await check(page)
      await choose(page, 5)
      await expect(page.locator('.sim-warning')).toContainText('$7,000.00')
      await expect(summary(page)).toContainText('N/A')
      await check(page)
      if (width === 390) await shot(page, 'simulator-zero-time')
      await choose(page, 0)
      await check(page)
      if (width === 390) {
        await shot(page, 'simulator-mobile')
        await field(page, 'Person 2 hours').fill('121')
        await expect(page.locator('.sim-glance')).toContainText('$41.92')
        await shot(page, 'simulator-edit')
        await field(page, 'Person 2 hours').fill('120')
      }
      if (width === 390) await page.locator('.sim-glance button').click()
      else await button(page, 'Results').click()
      await expect(page.locator('.pay-list')).toContainText('$6,720.00')
      await check(page)
      if (width === 390) {
        await button(page, 'Switch to dark mode').click()
        await shot(page, 'simulator-dark')
        await accessible(page)
        await button(page, 'Switch to light mode').click()
      }
      await button(page, 'Compare').click()
      await page.getByRole('combobox', { name: 'Scenario A' }).selectOption('A')
      await page.getByRole('combobox', { name: 'Scenario B' }).selectOption('B')
      await expect(page.getByRole('table')).toContainText('$42.00')
      await expect(page.getByRole('table')).toContainText('$21.00')
      await check(page)
      if (width === 390 || width === 1440) await shot(page, 'simulator-compare-' + width)
      await saved(page).click()
      await expect(page.getByRole('article')).toHaveCount(3)
      await check(page)
    },
  )
}

async function asMember(page: Page, cookies: typeof ownerSession, width = 1440, path = '/partners') {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 980 })
  await page.context().addCookies(cookies)
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}
test('owner maintains a position, changes access and restores the same former partner', async ({
  page,
}) => {
  await asMember(page, ownerSession)
  await link(page, 'My history').click()
  await button(page, 'Review model').click()
  await page.getByRole('checkbox').check()
  await button(page, 'Record my review').click()
  await expect(page.getByText(/Reviewed .*Model 1.0/)).toBeVisible()
  await link(page, 'Back to directory').click()
  await field(page, 'Search partners').fill('Avery')
  await expect(page.locator('.directory-person')).toHaveCount(1)
  await page.locator('.directory-person').click()
  await field(page, 'Position or responsibility').fill('Project specialist')
  await button(page, 'Save position').click()
  await expect(page.getByText('Position saved.')).toBeVisible()
  await button(page, 'Record departure').click()
  await field(page, 'Private management reason (optional)').fill('End of project')
  await button(page, 'Confirm').click()
  await expect(button(page, 'Restore partner')).toBeVisible()
  await expect(page.getByText(/Private reason · End of project/)).toBeVisible()
  await link(page, 'Back to directory').click()
  await field(page, 'Filter partners').selectOption('FORMER')
  await page.getByText('Avery Quinn', { exact: true }).click()
  await button(page, 'Restore partner').click()
  await button(page, 'Confirm').click()
  await expect(page.getByText('Former partner restored', { exact: true })).toBeVisible()
  await accessible(page)
  await shot(page, 'partner-profile')
})
test('regular partner recommends someone and management converts, replaces and revokes a link', async ({
  page,
  browser,
}) => {
  await asMember(page, partnerSession, 390)
  await link(page, 'Recommendations').click()
  await field(page, 'Prospective partner name').fill('Jules Birch')
  await field(page, 'Contact information (optional)').fill('jules@example.test')
  await field(page, 'Why do you recommend them?').fill('Collaborated on an exhibition.')
  await button(page, 'Submit recommendation').click()
  await expect(page.getByText('Submitted', { exact: true })).toBeVisible()
  await expect(button(page, 'Review')).toHaveCount(0)
  await page.getByText('Jules Birch').scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await shot(page, 'partner-recommendation')
  const manager = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(manager, managerSession, 390, '/partners/recommendations')
  await button(manager, 'Review').click()
  await field(manager, 'Private management notes').fill('Interview next week')
  await button(manager, 'Confirm').click()
  await expect(manager.getByText('Under review', { exact: true })).toBeVisible()
  await link(manager, 'Invite').click()
  await expect(field(manager, 'Partner email')).toHaveValue('jules@example.test')
  await expect(field(manager, 'Prospective partner name')).toHaveValue('Jules Birch')
  await expect(manager.getByRole('combobox', { name: 'Assigned role' })).toHaveCount(0)
  await button(manager, 'Create invitation').click()
  const original = await field(manager, 'Invitation link').inputValue()
  await button(manager, 'Dismiss').click()
  await button(manager, 'Replace link').click()
  await button(manager, 'Confirm').click()
  const replacement = await field(manager, 'Invitation link').inputValue()
  expect(original !== replacement).toBe(true)
  await button(manager, 'Dismiss').click()
  await button(manager, 'Revoke').click()
  await button(manager, 'Confirm').click()
  await expect(manager.getByRole('article').getByText('Revoked', { exact: true })).toBeVisible()
  await manager.close()
  await page.reload()
  await expect(page.getByText('Invited', { exact: true })).toBeVisible()
  await expect(page.getByText(/Interview next week/)).toHaveCount(0)
})
test('warns on individual excess hours, recalculates, saves and reopens without changing money', async ({
  page,
}) => {
  await simulator(page, 390)
  await choose(page, 0)
  await field(page, 'Month').fill('2023-02')
  await field(page, 'Person 1 hours').fill('672')
  await expect(page.locator('.excess-hours')).toHaveCount(0)
  await field(page, 'Person 1 minutes').fill('1')
  await expect(page.locator('.excess-hours')).toHaveCount(1)
  await field(page, 'Month').fill('2024-02')
  await expect(page.locator('.excess-hours')).toHaveCount(0)
  await field(page, 'Person 1 hours').fill('697')
  await field(page, 'Person 2 hours').fill('700')
  await expect(page.locator('.excess-hours')).toHaveCount(2)
  await field(page, 'Simulation name').fill('Calendar limits')
  await button(page, 'Save').click()
  await expect(page.getByText(/Saved “Calendar limits”/)).toBeVisible()
  await page.reload()
  await saved(page).click()
  await page
    .getByRole('article')
    .filter({ hasText: 'Calendar limits' })
    .getByRole('button', { name: 'Open' })
    .click()
  await button(page, 'Results').click()
  await expect(page.getByText(/2 people exceed the 696/)).toBeVisible()
  await expect(page.locator('.pay-list .excess-hours')).toHaveCount(2)
  await expect(summary(page)).toContainText('$30,000.00')
  await shot(page, 'simulator-hours-warning')
  await button(page, 'Inputs').click()
  await field(page, 'Month').fill('2024-03')
  await expect(page.locator('.excess-hours')).toHaveCount(0)
})

for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test(
    'partner and invitation workflows at ' + width + 'px for all roles',
    async ({ page, browser }) => {
      await asMember(page, ownerSession, width)
      await field(page, 'Sort partners').selectOption('Name')
      await expect(page.locator('.directory-person').first()).toContainText('Avery')
      await field(page, 'Filter partners').selectOption('MANAGER')
      await expect(page.locator('.directory-person')).toContainText(['Noah'])
      await field(page, 'Filter partners').selectOption('ALL')
      await check(page)
      if ([390, 1440].includes(width)) {
        await shot(page, 'directory-' + width)
        await accessible(page)
      }
      await link(page, 'Invite partner').click()
      const email = 'candidate' + width + '@example.test'
      await field(page, 'Prospective partner name').fill('Robin River ' + width)
      await field(page, 'Partner email').fill(email)
      await field(page, 'Personal message (optional)').fill('Welcome to the team!')
      if (width === 1440) {
        await page.getByRole('combobox', { name: 'Assigned role' }).selectOption('MANAGER')
        page.once('dialog', (d) => d.accept())
      }
      await check(page)
      await button(page, 'Create invitation').click()
      const url = await field(page, 'Invitation link').inputValue()
      await check(page)
      const newPage = async () =>
        (
          await browser.newContext({ baseURL: process.env.APP_ORIGIN, viewport: page.viewportSize()! })
        ).newPage()
      const guest = await newPage()
      await guest.goto(url)
      await expect(guest.getByText('Welcome to the team!')).toBeVisible()
      expect(guest.url().endsWith('/join')).toBe(true)
      await expect(
        guest.getByText(width === 1440 ? 'Manager' : 'Partner', { exact: true }),
      ).toBeVisible()
      await check(guest)
      await button(guest, 'Get started').click()
      await field(guest, 'Email address').fill(email)
      await field(guest, 'New password').fill(password)
      await field(guest, 'Confirm password').fill(password)
      await check(guest)
      await button(guest, 'Continue to model').click()
      await expect(guest.getByText(/10 of 100/)).toBeVisible()
      await check(guest)
      if (width === 390 || width === 1440) {
        await shot(guest, 'onboarding-' + width)
        await accessible(guest)
      }
      await button(guest, 'Continue to acknowledgment').click()
      await button(guest, 'Accept invitation').click()
      await expect(guest.getByRole('checkbox')).toBeVisible()
      await guest.getByRole('checkbox').check()
      await button(guest, 'Accept invitation').click()
      await button(guest, 'Open dashboard').click()
      await expect(guest.getByRole('heading', { name: /Welcome back, Robin/ })).toBeVisible()
      await guest.context().close()
      const manager = await newPage()
      await asMember(manager, managerSession, width)
      await manager.getByText('Avery Quinn', { exact: true }).click()
      await expect(button(manager, 'Make manager')).toHaveCount(0)
      await expect(button(manager, 'Record departure')).toHaveCount(0)
      await button(manager, 'Deactivate').click()
      await button(manager, 'Confirm').click()
      await expect(button(manager, 'Activate')).toBeVisible()
      await button(manager, 'Activate').click()
      await button(manager, 'Confirm').click()
      await expect(button(manager, 'Deactivate')).toBeVisible()
      await check(manager)
      await manager.context().close()
      const partner = await newPage()
      await asMember(partner, partnerSession, width)
      await expect(link(partner, 'Invitations')).toHaveCount(0)
      await link(partner, 'My history').click()
      await expect(partner.getByText('Model reviewed')).toBeVisible()
      await check(partner)
      await link(partner, 'Edit my profile').click()
      await field(partner, 'Skills').fill('Planning ' + width)
      await button(partner, 'Save profile').click()
      await expect(partner.getByText('Profile saved.')).toBeVisible()
      await check(partner)
      if (width === 390) {
        await button(partner, 'Switch to dark mode').click()
        await visit(partner, 'Partners')
        await field(partner, 'Search partners').fill('Robin')
        await accessible(partner)
        await shot(partner, 'partner-dark')
      }
      await partner.context().close()
    },
  )
}
for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test('clock, pause, checklist, summary and team transparency at ' + width + 'px', async ({ page }) => {
    await asMember(page, ownerSession, width, '/')
    if (width === 360) {
      await page.goto('/schedule/create')
      const businessZone = (await (await page.request.get('/api/time')).json()).zone
      const local = (t: number) =>
        zoned(t, businessZone).toPlainDateTime().toString({ smallestUnit: 'minute' })
      await field(page, 'Shift title').fill('Studio coverage')
      await field(page, 'Responsibilities').fill('Deliver samples')
      await field(page, 'Shift start').fill(local(Date.now() + 5 * 60000))
      await field(page, 'Shift end').fill(local(Date.now() + hour))
      await button(page, 'Publish shift').click()
      await expect(page.getByRole('status')).toContainText('Published')
      await link(page, 'Available Shifts').click()
      await button(page, 'Claim Shift').click()
      await button(page, 'Confirm claim').click()
      await expect(page.getByRole('status')).toContainText('Shift claimed')
      await page.goto('/')
    }
    await button(page, 'Clock In for Shift').click()
    await expect(button(page, 'Pause Work')).toBeVisible()
    await page.reload()
    await expect(button(page, 'Pause Work')).toBeVisible()
    await page.getByText(/Activity checklist/).click()
    await field(page, 'Accomplishment').fill('Delivered sample ' + width)
    await button(page, 'Add activity').click()
    await expect(page.getByText(/Activity checklist/)).toContainText('1 completed')
    await check(page)
    await button(page, 'Pause Work').click()
    await expect(button(page, 'Resume Work')).toBeVisible()
    if (width === 390 || width === 1440) {
      await shot(page, 'clock-' + width)
      await accessible(page)
    }
    await check(page)
    await button(page, 'Resume Work').click()
    await button(page, 'Clock Out').click()
    await expect(page.getByRole('textbox', { name: 'Work summary', exact: true })).toHaveValue(
      'Delivered sample ' + width,
    )
    await button(page, 'Submit summary').click()
    await expect(page.getByRole('textbox', { name: 'Work summary', exact: true })).toHaveCount(0)
    await visit(page, 'Time')
    await link(page, 'Team activity').first().click()
    await expect(page.getByText(/Maya King · Owner/)).toBeVisible()
    await page.getByText(/Maya King · Owner/).click()
    await page.locator('.time-open').first().click()
    await expect(page.getByText('Delivered sample ' + width, { exact: true })).toHaveCount(2)
    await check(page)
    if (width === 390 || width === 1440) {
      await shot(page, 'time-team-' + width)
      await accessible(page)
    }
  })
}
test('failed network clock action, logout persistence and cross-device reconciliation', async ({
  page,
  browser,
}) => {
  await asMember(page, managerSession, 1024, '/')
  await page.route('**/api/time', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  )
  await button(page, 'Clock In').click()
  await expect(page.getByRole('alert')).toContainText('check the recorded status')
  await expect(button(page, 'Clock In')).toBeVisible()
  await page.unroute('**/api/time')
  await button(page, 'Clock In').click()
  await expect(button(page, 'Pause Work')).toBeVisible()
  const second = await browser.newPage({ baseURL: process.env.APP_ORIGIN, timezoneId: 'Asia/Tokyo' })
  await asMember(second, managerSession, 430, '/')
  await button(second, 'Pause Work').click()
  await expect(button(second, 'End Session')).toBeVisible()
  await page.bringToFront()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(button(page, 'End Session')).toBeVisible()
  await button(page, 'Sign out').click()
  await expect(button(page, 'Sign in')).toBeVisible()
  // The previous regression cases use the full per-minute login allowance.
  test.setTimeout(125000)
  await field(page, 'Email address').fill('manager@example.test')
  await field(page, 'Password').fill(password)
  await button(page, 'Sign in').click()
  const limited = page.getByText('Too many attempts. Wait one minute and try again.')
  await expect(limited.or(button(page, 'End Session'))).toBeVisible()
  if (await limited.isVisible()) {
    await new Promise((resolve) => setTimeout(resolve, 61000))
    await login(page, 'manager@example.test')
  }
  await expect(button(page, 'End Session')).toBeVisible()
  managerSession = await page.context().cookies()
  await button(page, 'End Session').click()
  await page.getByRole('textbox', { name: 'Work summary', exact: true }).fill('Catalogued fixtures')
  await button(page, 'Save draft').click()
  await expect(page.getByText(/Draft saved/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Work summary', exact: true })).toHaveValue(
    'Catalogued fixtures',
  )
  await page.getByLabel(/Why was this unscheduled/).fill('Recovered an order')
  await button(page, 'Submit summary').click()
  await expect(page.getByRole('textbox', { name: 'Work summary', exact: true })).toHaveCount(0)
  await second.close()
  const owner = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(owner, ownerSession, 1024, '/time/review')
  await owner.locator('.time-open').filter({ hasText: 'Unscheduled' }).first().click()
  await expect(owner.getByText('Recovered an order')).toBeVisible()
  owner.once('dialog', (d) => d.accept())
  await button(owner, 'Accept').click()
  await expect(owner.getByText(/No matching sessions/)).toBeVisible()
  await owner.close()
})
test('manual time, manager approval, partner correction and designated reviewer access', async ({
  page,
  browser,
}) => {
  await asMember(page, partnerSession, 390, '/time/manual')
  await field(page, 'Work start').fill('2026-01-12T09:00')
  await field(page, 'Work end').fill('2026-01-12T13:00')
  await page.getByRole('textbox', { name: 'Work summary', exact: true }).fill('Prepared order forms')
  await field(page, 'Why was the clock not used?').fill('Travel without connection')
  await expect(page.getByRole('status')).toContainText('4h 00m')
  await check(page)
  await shot(page, 'time-manual')
  await button(page, 'Submit for review').click()
  await expect(page.getByText(/Sent for independent/)).toBeVisible()
  const manager = await (await browser.newContext({ baseURL: process.env.APP_ORIGIN })).newPage()
  await asMember(manager, managerSession, 1440, '/time/review')
  await manager.locator('.time-open').first().click()
  await expect(manager.getByText('Travel without connection')).toBeVisible()
  await check(manager)
  await shot(manager, 'time-review')
  manager.once('dialog', (d) => d.accept())
  await button(manager, 'Accept').click()
  await expect(manager.getByText(/No matching sessions/)).toBeVisible()
  await page.reload()
  await page.getByRole('combobox', { name: 'Date range', exact: true }).selectOption('All dates')
  await page.locator('.time-open').first().click()
  await link(page, 'Request correction or void').click()
  await field(page, 'Work end').fill('2026-01-12T12:15')
  await field(page, 'Reason for this change').fill('Incorrect final time')
  await expect(page.getByText('Adjustment −0h 45m')).toBeVisible()
  await button(page, 'Submit for review').click()
  await expect(page.getByText(/Sent for independent/)).toBeVisible()
  await manager.reload()
  await manager.locator('.time-open').first().click()
  await expect(manager.getByText('Adjustment −0h 45m')).toBeVisible()
  await field(manager, 'Review explanation').fill('Check the order date')
  await button(manager, 'Request clarification').click()
  await expect(manager.getByText('Correction · Clarification').first()).toBeVisible()
  await manager.context().close()
  const owner = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(owner, ownerSession, 1024, '/administration')
  owner.once('dialog', (d) => d.accept())
  await owner
    .locator('.clock-row')
    .filter({ hasText: 'Jordan · Partner' })
    .getByRole('button', { name: 'Assign reviewer' })
    .click()
  await expect(owner.getByText('Jordan · Designated')).toBeVisible()
  await page.goto('/time')
  await link(page, 'Review center').click()
  await expect(page.getByRole('heading', { name: 'Review center' })).toBeVisible()
  await page.getByRole('link', { name: /Notifications,/ }).click()
  await expect(page.getByText(/now a designated/)).toBeVisible()
  await button(page, 'Mark all as read').click()
  await expect(page.getByRole('link', { name: 'Notifications, 0 unread' })).toBeVisible()
  await owner.close()
})
test('manager previews recurring dates and publishes open work', async ({ page }) => {
  await asMember(page, managerSession, 390, '/schedule/recurring')
  await field(page, 'Shift title').fill('Client welcome')
  await field(page, 'Responsibilities').fill('Meet the new customers')
  await field(page, 'Occurrences').fill('3')
  await expect(page.getByText('Preview · 3 shifts')).toBeVisible()
  await check(page)
  await page.getByText('Preview · 3 shifts').scrollIntoViewIfNeeded()
  await shot(page, 'schedule-preview')
  await button(page, 'Publish series').click()
  await expect(page.getByRole('status')).toContainText('Published')
  await check(page)
  await shot(page, 'schedule-management')
})
for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test('voluntary claim, calendar and release at ' + width + 'px', async ({ page }) => {
    await asMember(page, partnerSession, width, '/schedule/available')
    await expect(link(page, 'Schedule Management')).toHaveCount(0)
    const first = page.getByRole('article', { name: 'Client welcome' }).first()
    await first.getByRole('button', { name: 'Claim Shift' }).click()
    await expect(first).toContainText('After claim')
    await check(page)
    if (width === 390 || width === 1440) {
      await shot(page, 'schedule-claim-' + width)
      await accessible(page)
    }
    await button(page, 'Confirm claim').click()
    await expect(page.getByRole('status')).toContainText('Shift claimed')
    await link(page, 'My Schedule').click()
    await button(page, 'Monthly').click()
    await check(page)
    await button(page, 'Next period').click()
    await button(page, 'Today').click()
    await button(page, 'Weekly').click()
    await check(page)
    await button(page, 'Agenda').click()
    await page.getByText('Release shift', { exact: true }).click()
    await button(page, 'Confirm release').click()
    await expect(page.getByRole('status')).toContainText('Shift released')
    await link(page, 'Team Schedule').click()
    await check(page)
  })
}
test('propose work and accept a voluntary first offer', async ({ page, browser }) => {
  await asMember(page, partnerSession, 360, '/schedule/requests')
  await link(page, 'Propose a shift').click()
  await page.getByLabel(/Suggested title/).fill('Partner workshop')
  await field(page, 'Responsibilities').fill('Teach painting')
  await page.getByLabel(/How will this/).fill('Share skills')
  await button(page, 'Send request').click()
  await expect(page.getByRole('status')).toContainText('requested')
  const manager = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(manager, managerSession, 1024, '/schedule/requests')
  await button(manager, 'Approve').click()
  await button(manager, 'Offer to requester first').click()
  await expect(manager.getByText('View published shift')).toBeVisible()
  await page.reload()
  await link(page, 'View published shift').click()
  await button(page, 'Claim Shift').click()
  await button(page, 'Confirm claim').click()
  await expect(page.getByRole('status')).toContainText('Shift claimed')
  await manager.close()
})
for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test('General messaging, safe rendering, replies and drafts at ' + width + 'px', async ({ page }) => {
    await asMember(page, ownerSession, width, '/messages')
    await page.locator('.room-item').filter({ hasText: 'General' }).first().click()
    const composer = field(page, 'Message text')
    const text = 'Studio update ' + width + ' · Thanks! 👍'
    await composer.fill(text)
    await button(page, 'Send message').click()
    await expect(
      page
        .locator('.chat-text')
        .getByText(text, { exact: true })
        .or(page.locator('.chat-text').filter({ hasText: text })),
    ).toBeVisible()
    await composer.fill('Local draft')
    await link(page, 'Back to inbox').click()
    await page.locator('.room-item').filter({ hasText: 'General' }).first().click()
    await expect(composer).toHaveValue('Local draft')
    await page.locator('.bubble').last().getByRole('button', { name: 'Reply' }).click()
    await composer.fill('Second line ' + width + '\nhttps://example.test/guide <em>plain</em>')
    await button(page, 'Send message').click()
    await expect(page.locator('.quoted').last()).toContainText(text)
    await expect(page.locator('.chat-text em')).toHaveCount(0)
    await expect(page.locator('.chat-text a').last()).toHaveAttribute('rel', /noopener/)
    await check(page)
    if ([390, 1440].includes(width)) {
      await page.locator('.chat-history').evaluate((el) => (el.scrollTop = el.scrollHeight))
      await shot(page, 'messages-' + width)
      await accessible(page)
    }
  })
}
test('two sessions receive live messages, retry an uncertain send, and sync the read cursor', async ({
  page,
  browser,
}) => {
  await asMember(page, ownerSession, 1440, '/messages')
  const other = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  const device = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(other, partnerSession, 390, '/messages')
  await asMember(device, partnerSession, 1024, '/messages')
  for (const p of [page, other, device])
    await p.locator('.room-item').filter({ hasText: 'General' }).first().click()
  await other.context().setOffline(true)
  await page.route(
    '**/api/messages',
    async (route) => {
      await route.fetch()
      await route.abort()
    },
    { times: 1 },
  )
  await field(page, 'Message text').fill('Restocked the blue ink')
  await button(page, 'Send message').click()
  await expect(button(page, 'Retry delivery')).toBeVisible()
  await button(page, 'Retry delivery').click()
  await expect(field(page, 'Message text')).toHaveValue('')
  await other.context().setOffline(false)
  await expect(other.locator('.chat-text').filter({ hasText: 'Restocked the blue ink' })).toHaveCount(
    1,
    { timeout: 12000 },
  )
  await expect(device.locator('.chat-text').filter({ hasText: 'Restocked the blue ink' })).toHaveCount(
    1,
    { timeout: 12000 },
  )
  await button(other, 'Mark as read').click()
  await expect(button(device, 'Mark as read')).toHaveCount(0, { timeout: 12000 })
  await other.close()
  await device.close()
})
test('group admission and removal clear the open conversation', async ({ page, browser }) => {
  await asMember(page, ownerSession, 1440, '/messages/new')
  await button(page, 'Group').click()
  await field(page, 'Group name').fill('Workshop team')
  await field(page, 'Jordan').check()
  await button(page, 'Create group').click()
  await expect(field(page, 'Message text')).toBeVisible()
  const other = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(other, partnerSession, 390, '/messages')
  await other.locator('.room-item').filter({ hasText: 'Workshop team' }).click()
  await expect(field(other, 'Message text')).toBeVisible()
  await button(page, 'Conversation information').click()
  page.once('dialog', (d) => d.accept())
  await button(page, 'Remove member').click()
  await expect(other.getByText('Conversation unavailable')).toBeVisible({ timeout: 12000 })
  await expect(field(other, 'Message text')).toHaveCount(0)
  await other.close()
})
test('management publishes a revision and requests renewed acknowledgment', async ({
  page,
  browser,
}) => {
  await asMember(page, managerSession, 1024, '/messages/publish')
  await field(page, 'Announcement title').fill('Gallery opening')
  await page.getByRole('textbox', { name: 'Announcement text', exact: true }).fill('Open at nine')
  await field(page, 'Require acknowledgment').check()
  await button(page, 'Publish now').click()
  await expect(page.locator('.bubble.news')).toBeVisible()
  const other = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(other, partnerSession, 360, '/messages')
  await other.locator('.room-item').filter({ hasText: 'Company announcements' }).click()
  await button(other, 'Acknowledge').click()
  await expect(other.getByText('Acknowledged', { exact: true })).toBeVisible()
  await page.locator('.bubble.news').getByRole('button', { name: 'More' }).click()
  await button(page, 'Revise').click()
  await page.getByRole('textbox', { name: 'Announcement text', exact: true }).fill('Open at ten')
  await button(page, 'Publish revision').click()
  await expect(button(other, 'Acknowledge')).toBeVisible({ timeout: 12000 })
  await expect(other.getByText('Open at ten')).toBeVisible()
  await check(other)
  await other.close()
})
test('reading above the latest message holds position until the reader catches up', async ({
  page,
  browser,
}) => {
  await asMember(page, ownerSession, 1440, '/messages')
  const device = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(device, partnerSession, 390, '/messages')
  for (const p of [page, device])
    await p.locator('.room-item').filter({ hasText: 'General' }).first().click()
  const list = device.locator('.chat-history')
  await expect(list.locator('.bubble').last()).toBeVisible()
  await list.evaluate((el) => (el.scrollTop = 0))
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0)
  await field(page, 'Message text').fill('Last delivery to the studio')
  await button(page, 'Send message').click()
  await expect(device.locator('.chat-jump')).toContainText('New messages', { timeout: 12000 })
  expect(await list.evaluate((el) => el.scrollTop)).toBe(0)
  await device.locator('.chat-jump').click()
  await expect(list.locator('.chat-text').last()).toContainText('Last delivery to the studio', {
    timeout: 12000,
  })
  await device.close()
})
for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test(
    'create, check a required step and complete one responsibility at ' + width + 'px',
    async ({ page }) => {
      await asMember(page, ownerSession, width, '/tasks')
      await link(page, 'Create task').click()
      const title = 'Prepare sample prints ' + width
      await field(page, 'Task title').fill(title)
      await page.getByRole('combobox', { name: 'Responsibility type' }).selectOption('Individual')
      await page.locator('fieldset input').first().check()
      await page.locator('summary').filter({ hasText: 'Checklist' }).click()
      await button(page, 'Add step').click()
      await field(page, 'Step 1').fill('Inspect the proof')
      await button(page, 'Publish task').click()
      await expect(page).toHaveURL(/tasks\/team/)
      const card = page.locator('.task-card').filter({ hasText: title })
      await expect(card).toBeVisible()
      await expect(card.getByRole('button', { name: 'Complete task' })).toHaveCount(0)
      await card.getByRole('checkbox').click()
      await expect(card.getByRole('checkbox')).toBeChecked()
      await expect(card.getByRole('button', { name: 'Complete task' })).toBeVisible()
      await check(page)
      if (width === 390 || width === 1440) {
        await shot(page, 'tasks-' + width)
        await accessible(page)
      }
      await card.getByRole('button', { name: 'Complete task' }).click()
      await expect(card.locator('.task-state')).toHaveText('Completed')
      await button(page, 'Board view').click()
      await expect(page.locator('.task-board')).toBeVisible()
      await check(page)
    },
  )
}
test('manager reviews operations and partner reports a blocker without management authority', async ({
  page,
  browser,
}) => {
  await asMember(page, managerSession, 1024, '/tasks/manage')
  await page.locator('summary').filter({ hasText: 'Operational measurements' }).click()
  await expect(page.getByText('Completion by category')).toBeVisible()
  await link(page, 'Create task').click()
  await field(page, 'Task title').fill('Package the sample cards')
  await button(page, 'Publish task').click()
  await expect(page).toHaveURL(/tasks\/team/)
  const partner = await browser.newPage({ baseURL: process.env.APP_ORIGIN })
  await asMember(partner, partnerSession, 360, '/tasks/available')
  await expect(partner.locator('.task-mobile-nav option[value="manage"]')).toHaveCount(0)
  await button(partner, 'Claim task').click()
  await partner.getByRole('combobox', { name: 'Task areas' }).selectOption('mine')
  await partner.locator('.task-link').filter({ hasText: 'Package the sample cards' }).click()
  await partner.locator('summary').filter({ hasText: 'Report obstacle' }).click()
  await partner.getByRole('combobox', { name: 'Cause' }).selectOption('Missing materials')
  await partner.getByRole('textbox', { name: 'Explain and report obstacle' }).fill('Need recycled paper')
  await button(partner, 'Explain and report obstacle').click()
  await expect(partner.getByText('Other work you can do')).toBeVisible()
  await check(partner)
  await partner.close()
})
for (const width of [360, 390, 430, 768, 1024, 1440])
  test('publish, search and bookmark instructions at ' + width + 'px', async ({ page }) => {
    await asMember(page, ownerSession, width, '/training/new/Article')
    const title = 'Gallery packing ' + width
    await field(page, 'Title').fill(title)
    await field(page, 'Short description').fill('Match the ticket code with the signed proof.')
    await button(page, 'Publish').click()
    await expect(page).toHaveURL(/training\/manage/)
    await page.goto('/training/knowledge')
    await field(page, 'Search training').fill(title)
    await expect(page.locator('.learn-card')).toHaveCount(1)
    await check(page)
    if (width === 390 || width === 1440) {
      await shot(page, 'training-' + width)
      await accessible(page)
    }
    await link(page, title).click()
    await button(page, 'Bookmark').click()
    await expect(button(page, 'Remove bookmark')).toBeVisible()
    await check(page)
    await page.goto('/training/peers')
    await expect(field(page, 'Find a partner or skill')).toBeVisible()
    await check(page)
  })
test('ordinary partners have no training administration or promotions', async ({ page }) => {
  await asMember(page, partnerSession, 390, '/training')
  await expect(page.locator('.learn-page')).not.toContainText(
    /Training Management|Qualification Management|unlock|leaderboard|potential earnings|badges/i,
  )
  await page.goto('/training/manage')
  await expect(page.locator('.learn-page')).toContainText('Content unavailable')
})
for (const width of [360, 390, 430, 768, 1024, 1440])
  test('named suggestion and discussion at ' + width + 'px', async ({ page }) => {
    await asMember(page, partnerSession, width, '/ideas')
    const title = 'Organize sample returns ' + width
    await link(page, 'New suggestion').click()
    await field(page, 'Title').fill(title)
    await field(page, 'Description').fill('Keep signed proofs separate from returns.')
    await check(page)
    await button(page, 'Submit suggestion').click()
    await expect(page.getByText('Submitted to the team under your name.')).toBeVisible()
    await field(page, 'Search').fill(title)
    await check(page)
    if (width === 390 || width === 1440) {
      await shot(page, 'ideas-' + width)
      await accessible(page)
    }
    await link(page, title).click()
    await expect(page.locator('.idea-page')).not.toContainText(
      /Management review|Record owner decision|leaderboard|badges/i,
    )
    await check(page)
    await link(page, 'Open discussion').click()
    await expect(link(page, 'View idea and decisions')).toBeVisible()
    await check(page)
  })
test('advisory result and a separate independent decision', async ({ page }) => {
  await asMember(page, ownerSession, 390, '/ideas/new/Proposal')
  const title = 'Compare supply plans'
  await field(page, 'Title').fill(title)
  await field(page, 'Executive summary').fill('Reduce packaging waste')
  await page.locator('summary').filter({ hasText: 'Financial assumptions' }).click()
  for (const [label, value] of [
    ['Initial cost', '5000'],
    ['Monthly operating expense', '800'],
    ['Additional monthly revenue', '2000'],
    ['Monthly expense savings', '300'],
  ])
    await field(page, label + ' ($)').fill(value)
  await expect(page.getByText('3.33 months')).toBeVisible()
  await button(page, 'Submit proposal').click()
  await link(page, title).click()
  await page.locator('summary').filter({ hasText: 'Prepare advisory ballot' }).click()
  await field(page, 'Close at').fill('2090-01-01T10:00')
  await field(page, 'Ballot explanation').fill('Compare ongoing costs')
  await button(page, 'Open ballot now').click()
  await page.getByRole('radio', { name: 'Support' }).check()
  await button(page, 'Record my vote').click()
  await expect(button(page, 'Change my vote')).toBeVisible()
  await button(page, 'Switch to dark mode').click()
  await page.getByRole('radio', { name: 'Support' }).scrollIntoViewIfNeeded()
  await shot(page, 'ideas-dark')
  await check(page)
  await accessible(page)
  await button(page, 'Switch to light mode').click()
  await page.locator('summary').filter({ hasText: 'Close ballot early' }).click()
  await page
    .locator('details[open]')
    .filter({ has: button(page, 'Close ballot early') })
    .getByLabel('Explanation', { exact: true })
    .fill('End test window')
  await button(page, 'Close ballot early').click()
  await expect(page.getByText('Advisory result', { exact: true })).toBeVisible()
  await page.locator('summary').filter({ hasText: 'Record owner decision' }).click()
  await page.getByRole('combobox', { name: 'Decision', exact: true }).selectOption('Decline')
  await field(page, 'Decision explanation').fill('Supplier withdrew the quoted terms.')
  await button(page, 'Record owner decision').click()
  await expect(page.getByRole('heading', { name: /Owner decision · Decline/ }).first()).toBeVisible()
  await check(page)
})

for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test('annual workspaces and allocations at ' + width, async ({ page }) => {
    await asMember(page, ownerSession, width, '/simulator')
    await button(page, 'Financial models').click()
    const rate = page.getByRole('textbox', { name: 'Ownership (%)', exact: true })
    await rate.fill('31')
    await expect(button(page, 'Save configuration')).toBeDisabled()
    await rate.fill('12.34')
    await expect(page.getByText('67.66%', { exact: true }).first()).toBeVisible()
    await check(page)
    if (width === 390 || width === 1440) {
      await shot(page, 'models-' + width)
      await accessible(page)
    }
    await button(page, 'Annual').click()
    await page.getByRole('combobox', { name: 'Annual example' }).selectOption('0')
    await expect(page.locator('.fin-totals')).toContainText('$60,000.00')
    await check(page)
    await shot(page, 'annual-' + width)
    if (width === 390 || width === 1440) await accessible(page)
    await page.getByRole('button', { name: /^June/ }).click()
    await expect(field(page, 'Growth spending')).toHaveValue('30000')
    await button(page, 'Protection').click()
    await expect(field(page, 'Desired total protection')).toHaveValue('30000')
    await check(page)
    await button(page, 'Summary').click()
    await page
      .locator('summary')
      .filter({ hasText: /^Owner · / })
      .click()
    await expect(page.getByText('$9,000.00', { exact: true }).first()).toBeVisible()
    await check(page)
    await button(page, 'Compare years').click()
    await expect(page.locator('.fin-columns:visible article')).toHaveCount(3)
    await check(page)
    if (width === 390 || width === 1440) {
      await button(page, 'Switch to dark mode').click()
      await page.getByRole('heading', { name: 'Compare annual scenarios' }).scrollIntoViewIfNeeded()
      await shot(page, 'comparison-dark-' + width)
      await accessible(page)
    }
  })
}
test('owner saves and reopens a historical year, publishes a model and imports a saved month', async ({
  page,
  browser,
}) => {
  await asMember(page, ownerSession, 1024, '/simulator')
  await button(page, 'Annual').click()
  await page.getByRole('combobox', { name: 'Annual example' }).selectOption('0')
  await field(page, 'Annual simulation name').fill('Scenario with history')
  await button(page, 'Save annual simulation').click()
  await expect(page.getByText(/Annual scenario saved · r1/)).toBeVisible()
  await field(page, 'Monthly revenue').fill('100')
  await page.getByRole('button', { name: /^February/ }).click()
  await page.getByRole('button', { name: /^January/ }).click()
  await expect(field(page, 'Monthly revenue')).toHaveValue('100')
  await button(page, 'Save annual simulation').click()
  await expect(page.getByText(/Annual scenario saved · r2/)).toBeVisible()
  await button(page, 'Saved years').click()
  await page.getByRole('combobox', { name: 'Show versions' }).selectOption('History')
  await page
    .locator('.fin-saved')
    .filter({ hasText: 'Scenario with history' })
    .getByRole('button', { name: 'Open' })
    .click()
  await expect(field(page, 'Monthly revenue')).toHaveValue('75000')
  await expect(field(page, 'Monthly revenue')).toBeDisabled()
  await button(page, 'Duplicate year').click()
  await page.getByText('Import saved monthly inputs').click()
  const chooseMonth = () =>
    page
      .getByRole('combobox', { name: 'Monthly source' })
      .selectOption({ label: 'Calendar limits · through r1' })
  await chooseMonth()
  await button(page, 'Import into January').click()
  await expect(page.getByText(/Conflicting partner ID/)).toBeVisible()
  await expect(field(page, 'Monthly revenue')).toHaveValue('75000')
  page.once('dialog', (d) => d.accept())
  await button(page, 'New year').click()
  await page.getByText('Import saved monthly inputs').click()
  await chooseMonth()
  page.once('dialog', (d) => d.accept())
  await button(page, 'Import into January').click()
  await expect(page.getByText(/Edits stay in this year/)).toBeVisible()
  await button(page, 'Financial models').click()
  await field(page, 'Configuration name').fill('Shared proposal')
  await field(page, 'Private notes').fill('Owner-only notes')
  await page.getByRole('checkbox', { name: /Publish this simulation/ }).check()
  page.once('dialog', (d) => d.accept())
  await button(page, 'Save configuration').click()
  await expect(page.getByText(/Model saved/)).toBeVisible()
  await button(page, 'Use in monthly editor').click()
  await page
    .locator('summary')
    .filter({ hasText: /Monthly allocation/ })
    .click()
  await expect(
    page.getByRole('combobox', { name: 'Model version' }).locator('option:checked'),
  ).toContainText('Shared proposal')
  const partnerContext = await browser.newContext()
  const partner = await partnerContext.newPage()
  try {
    await asMember(partner, partnerSession, 390, '/financial-models')
    await expect(partner.getByRole('heading', { name: /Shared proposal/ })).toBeVisible()
    await expect(partner.getByText('Owner-only notes')).toHaveCount(0)
    await check(partner)
    await accessible(partner)
  } finally {
    await partnerContext.close()
  }
})

for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test('records and traces cash at ' + width + 'px', async ({ page }) => {
    await asMember(page, ownerSession, width, '/financials')
    await expect(page.getByRole('heading', { name: 'Financial overview' })).toBeVisible()
    await button(page, 'Record receipt').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Description', { exact: true }).fill('Print run ' + width)
    await dialog.getByLabel('Amount (USD)').fill('100.25')
    await dialog.getByLabel('Category', { exact: true }).selectOption('Product sales')
    await dialog.getByLabel('Revenue source').fill('Counter')
    await dialog.getByLabel('Payment method').selectOption('Card')
    await check(page)
    if (width === 390) await shot(page, 'ledger-entry')
    await button(page, 'Save record').click()
    await expect(page.getByText('Record saved.')).toBeVisible()
    await expect(page.getByText('Print run ' + width, { exact: true })).toBeVisible()
    await check(page)
    await page.getByRole('button', { name: /Back to Financial overview/ }).click()
    await expect(page.getByText('Preliminary allocation')).toBeVisible()
    await shot(page, 'ledger-' + width)
    await check(page)
    if (width === 390 || width === 1440) await accessible(page)
    await page.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption('Financial review')
    await expect(page.getByText('Accounts balance')).toBeVisible()
    await check(page)
  })
}
test('partner submits an expense and manager reviews and reimburses once', async ({ page, browser }) => {
  await asMember(page, partnerSession, 360, '/financials')
  await expect(button(page, 'Record receipt')).toHaveCount(0)
  await button(page, 'Submit expense').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Description', { exact: true }).fill('Paper for brochures')
  await dialog.getByLabel('Category', { exact: true }).selectOption('Materials')
  await dialog.getByLabel('Amount (USD)').fill('12.50')
  await dialog.getByLabel('Business purpose').fill('Prepare print samples')
  await button(page, 'Save record').click()
  await expect(page.getByText('Record saved.')).toBeVisible()
  await expect(button(page, 'Approve expense')).toHaveCount(0)
  const ctx = await browser.newContext()
  try {
    const m = await ctx.newPage()
    await asMember(m, managerSession, 1024, '/financials')
    await m.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption('Expenses')
    await m.getByText('Paper for brochures', { exact: true }).click()
    await button(m, 'Approve expense').click()
    await m.getByLabel('Explanation', { exact: true }).fill('Verified cost')
    await m.getByRole('checkbox', { name: /I have reviewed/ }).check()
    await button(m, 'Save record').click()
    await expect(m.getByText('Record saved.')).toBeVisible()
    await m.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption('Reimbursements')
    await m.locator('summary').filter({ hasText: 'Post claim' }).click()
    await button(m, 'Record reimbursement').click()
    await m.getByLabel('Description', { exact: true }).fill('Settled receipt')
    await button(m, 'Save record').click()
    await expect(m.getByText('Record saved.')).toBeVisible()
    await page.reload()
    await page.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption('Reimbursements')
    await expect(page.getByText(/Outstanding \$0.00/)).toBeVisible()
    await check(page)
  } finally {
    await ctx.close()
  }
})

test('maintains a register and records a physical receipt without posting money', async ({ page }) => {
  await asMember(page, ownerSession, 1440, '/inventory')
  const submit = async () => {
    const dialog = page.locator('.inv-dialog')
    await dialog.locator('textarea[name=purpose]').fill('Workshop supplies')
    await button(page, 'Save record').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('Record saved.', { exact: true })).toBeVisible()
  }
  for (const [kind, name] of [
    ['Location', 'Stock room'],
    ['Category', 'Studio supplies'],
  ]) {
    await button(page, kind).click()
    await field(page, 'Name').fill(name)
    await submit()
  }
  await page
    .getByRole('combobox', { name: 'Inventory workspace', exact: true })
    .selectOption({ label: 'Materials and Supplies' })
  await button(page, 'Material').click()
  await field(page, 'Name').fill('Ink')
  await field(page, 'Internal number').fill('INK-10')
  await page
    .getByRole('combobox', { name: 'Category', exact: true })
    .selectOption({ label: 'Studio supplies' })
  await page
    .getByRole('combobox', { name: 'Location', exact: true })
    .selectOption({ label: 'Stock room' })
  await page
    .getByRole('combobox', { name: 'Acquisition', exact: true })
    .selectOption({ label: 'Existing' })
  await page.getByRole('combobox', { name: 'Unit', exact: true }).selectOption({ label: 'Liter' })
  await page.getByRole('combobox', { name: 'Decimal places', exact: true }).selectOption({ label: '3' })
  await submit()
  await button(page, 'Opening inventory').click()
  await field(page, 'Quantity').fill('7.375')
  await submit()
  await expect(page.getByText('7.375 Liter available')).toBeVisible()
  await check(page)
  await accessible(page)
})
for (const width of [360, 390, 430, 768, 1024, 1440]) {
  test('inventory consumption and availability at ' + width + 'px', async ({ page }) => {
    await asMember(page, partnerSession, width, '/inventory')
    await page
      .getByRole('combobox', { name: 'Inventory workspace', exact: true })
      .selectOption({ label: 'Materials and Supplies' })
    await page.locator('.inv-item').filter({ hasText: 'INK-10' }).click()
    await expect(button(page, 'Allocate')).toHaveCount(0)
    await expect(button(page, 'Opening inventory')).toHaveCount(0)
    await check(page)
    await shot(page, 'inventory-' + width)
    await button(page, 'Consumption').click()
    const dialog = page.locator('.inv-dialog')
    await field(page, 'Quantity').fill('0.125')
    await dialog.locator('textarea[name=purpose]').fill('Proof print')
    if (width === 360 || width === 1440) await accessible(page)
    await button(page, 'Save record').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('Record saved.', { exact: true })).toBeVisible()
    await expect(page.locator('.inv-row').first()).toContainText('Proof print')
    await check(page)
  })
}
