import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
test('edit notes and text on the canvas, save, cancel, undo, and sync', async ({ browser }) => {
  const a = await browser.newContext(), b = await browser.newContext();
  const page = await a.newPage(), peer = await b.newPage();
  const path = `/board/${randomBytes(16).toString('hex')}`;
  await Promise.all([page.goto(path), peer.goto(path)]);
  await expect(page.getByText('All changes saved')).toBeVisible({ timeout: 15000 });
  for (const [index, tool, label] of [[0, 'Sticky note', 'Edit sticky note on canvas'], [1, 'Text', 'Edit text on canvas']] as const) {
    await page.getByRole('button', { name: tool, exact: true }).click();
    await page.getByRole('application').click({ position: { x: 400 + index * 300, y: 300 } });
    const shape = page.locator('[data-shape]').nth(index), editor = page.getByRole('textbox', { name: label });
    await shape.dblclick(); await expect(editor).toBeFocused();
    await editor.fill('Written on the canvas'); await editor.press('End'); await editor.press('Enter'); await editor.pressSequentially('Second line');
    await expect(editor).toHaveValue('Written on the canvas\nSecond line');
    await page.getByRole('application').click({ position: { x: 1000, y: 650 } });
    await expect(editor).toHaveCount(0);
    await expect(peer.locator('[data-shape] text').nth(index)).toContainText('Written on the canvas');
    await shape.dblclick(); await editor.fill('This change should be canceled'); await editor.press('Escape');
    await expect(shape.locator('text')).toContainText('Written on the canvas');
    await expect(peer.locator('[data-shape] text').nth(index)).not.toContainText('canceled');
    await shape.dblclick(); await editor.fill('Committed edit'); await editor.press('Control+Enter');
    await expect(shape.locator('text')).toContainText('Committed edit');
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(shape.locator('text')).toContainText('Written on the canvas');
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await expect(shape.locator('text')).toContainText('Committed edit');
  }
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.locator('[data-shape]').first().dblclick();
  const editor = page.getByRole('textbox', { name: 'Edit sticky note on canvas' });
  await editor.fill('Editing while zoomed in');
  await page.screenshot({ path: 'test-results/inline-edit.png' });
  await editor.press('Control+Enter');
  await expect(peer.locator('[data-shape] text').first()).toContainText('Editing while');
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.reload(); await expect(page.locator('[data-shape] text').first()).toContainText('Editing while');
  await a.close(); await b.close();
});
