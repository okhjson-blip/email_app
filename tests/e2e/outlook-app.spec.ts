import fs from 'fs'
import os from 'os'
import path from 'path'
import { test, expect, _electron as electron } from '@playwright/test'

test.describe('FluentMail Desktop E2E', () => {
  test('full Outlook workflow: demo onboarding, 3-pane thread reading, theme/density, search, image blocking, attachment preview, compose undo-send, command palette', async () => {
    const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluentmail-e2e-'))
    const screenshotDir = process.env['E2E_SCREENSHOT_DIR']

    const electronApp = await electron.launch({
      args: [path.resolve('out/main/index.js')],
      env: {
        ...process.env,
        FLUENTMAIL_DATA_DIR: tmpDataDir
      }
    })

    try {
      const page = await electronApp.firstWindow()
      await page.waitForLoadState('domcontentloaded')

      // 1. Onboarding Wizard appears automatically on clean profile
      const demoBtn = page.getByTestId('enable-demo-btn')
      await expect(demoBtn).toBeVisible({ timeout: 15000 })
      if (screenshotDir) {
        await page.waitForTimeout(300)
        fs.mkdirSync(screenshotDir, { recursive: true })
        await page.screenshot({ path: path.join(screenshotDir, '00_onboarding_wizard.png') })
      }
      await demoBtn.click()

      // 2. Verify 3-pane workspace & threads loaded
      await expect(page.getByTestId('nav-all-inboxes')).toBeVisible()
      const firstThread = page.locator('[data-testid^="thread-item-"]').first()
      await expect(firstThread).toBeVisible({ timeout: 10000 })
      await firstThread.click()

      // 3. Reading pane displays the 4-message UX review thread
      const subjectEl = page.getByTestId('reading-pane-subject')
      await expect(subjectEl).toContainText('UX 리뷰')

      if (screenshotDir) {
        await page.screenshot({ path: path.join(screenshotDir, '01_light_3pane_thread.png') })
      }

      // 4. Test Attachment Preview modal
      const previewBtn = page.getByTestId('attachment-preview-btn-Q4_UX_Architecture_Preview.svg')
      // Expand all messages if first message is collapsed to reveal its attachment
      if (!(await previewBtn.isVisible())) {
        await page.getByText('모두 펼치기').click()
      }
      await expect(previewBtn).toBeVisible()
      await previewBtn.click()
      await expect(page.getByRole('dialog').getByText('Q4_UX_Architecture_Preview.svg')).toBeVisible()
      await page.keyboard.press('Escape')

      // 5. Test Display Density Switching (Compact -> Cozy)
      await page.getByTestId('density-menu-btn').click()
      await page.getByTestId('density-compact').click()
      await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
      await page.getByTestId('density-menu-btn').click()
      await page.getByTestId('density-cozy').click()
      await expect(page.locator('html')).toHaveAttribute('data-density', 'cozy')

      // 6. Switch to Dark Mode & verify attribute + screenshot
      await page.getByTestId('theme-toggle-btn').click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      if (screenshotDir) {
        await page.waitForTimeout(250)
        await page.screenshot({ path: path.join(screenshotDir, '02_dark_mode_thread.png') })
      }

      // 7. Test External Image Blocking Banner on Newsletter email
      await page.getByText('Design Weekly').first().click()
      const imgBanner = page.getByTestId('external-image-banner')
      await expect(imgBanner).toBeVisible()
      await page.getByTestId('allow-external-images-btn').click()
      await expect(imgBanner).toBeHidden()

      // 8. Test Global FTS5 Korean Search
      const searchInput = page.getByTestId('global-search-input')
      await searchInput.fill('견적서')
      await searchInput.press('Enter')
      await expect(page.getByText('클라우드 인프라 비용 견적서').first()).toBeVisible()

      // 9. Test New Mail Compose + Undo Send Toast
      await page.getByTestId('new-mail-btn').click()
      await expect(page.getByTestId('compose-editor')).toBeVisible()
      const toInput = page.getByTestId('compose-to-input')
      await toInput.fill('jiyeon.park@company.kr')
      await toInput.press('Enter')
      await page.getByTestId('compose-subject-input').fill('E2E 자동 테스트 메일')

      if (screenshotDir) {
        await page.screenshot({ path: path.join(screenshotDir, '03_compose_tiptap.png') })
      }

      await page.getByTestId('compose-send-btn').click()
      const undoToast = page.getByTestId('undo-send-toast')
      await expect(undoToast).toBeVisible()
      await page.getByTestId('undo-send-cancel-btn').click()
      await expect(page.getByTestId('compose-editor')).toBeVisible()

      // 10. Test Ctrl+K Command Palette
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('command-palette')).toBeVisible()
      await page.keyboard.press('Escape')
    } finally {
      await electronApp.close()
      fs.rmSync(tmpDataDir, { recursive: true, force: true })
    }
  })
})
