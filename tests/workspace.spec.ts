import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { test, expect, type Page } from '@playwright/test'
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
  if (page.viewportSize()!.width <= 980 && ['Administration', 'Partners', 'Reports'].includes(name))
    await button(page, 'More').click()
  await link(page, name).first().click()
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
  for (const [name, address] of [
    ['Noah Chen', 'manager@example.test'],
    ['Avery Quinn', 'partner@example.test'],
  ]) {
    await field(page, 'Partner email').fill(address)
    await button(page, 'Create invitation').click()
    const code = page.locator('.block-tip code')
    await expect(code).toBeVisible()
    const res = await page.request.post('/api/accept', {
      data: { invitation: await code.textContent(), name, email: address, password },
      headers: { 'X-Revty': '1', Origin: process.env.APP_ORIGIN! },
    })
    expect(res.status()).toBe(200)
    await button(page, 'Dismiss').click()
  }
  await page.reload()
  await button(page, 'Make manager').first().click()
  await button(page, 'Confirm').click()
  await expect(page.getByText('Manager · Active')).toBeVisible()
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
    await expect(page.getByText('Coming soon')).toHaveCount(3)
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
      if (!['Partners', 'Administration'].includes(name))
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
})
test('protects administration for a manager and allows a private invitation', async ({
  page,
  browser,
}) => {
  await login(page, 'manager@example.test')
  await expect(link(page, 'Administration')).toHaveCount(0)
  await page.goto('/administration')
  await expect(page.getByRole('heading', { name: /Welcome back, Noah/ })).toBeVisible()
  await visit(page, 'Partners')
  await expect(button(page, 'Make manager')).toHaveCount(0)
  const address = 'guest@example.test'
  await field(page, 'Partner email').fill(address)
  await button(page, 'Create invitation').click()
  const code = await page.locator('.block-tip code').innerText()
  const guest = await browser.newPage({
    baseURL: process.env.APP_ORIGIN,
    viewport: { width: 360, height: 800 },
  })
  await guest.goto('/login')
  await link(guest, 'Join your team').click()
  await field(guest, 'Invitation code').fill(code)
  await field(guest, 'Your name').fill('Jordan')
  await field(guest, 'Email address').fill(address)
  await field(guest, 'New password').fill(password)
  await field(guest, 'Confirm password').fill(password)
  await button(guest, 'Accept invitation').click()
  await expect(button(guest, 'Sign in')).toBeVisible()
  await login(guest, address)
  await visit(guest, 'Partners')
  await expect(button(guest, 'Create invitation')).toHaveCount(0)
  await expect(button(guest, 'Deactivate')).toHaveCount(0)
  await guest.close()
})
