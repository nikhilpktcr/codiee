import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test.skip(existsSync('.env.local'), 'Firebase is configured')

test('explains missing configuration', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Firebase is not configured. See README.')).toBeVisible()
})
