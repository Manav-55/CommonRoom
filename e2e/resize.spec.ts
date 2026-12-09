import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
test('shape picker, all resize handles, zoom, undo, and peer synchronization', async ({ browser }) => {
  const context = await browser.newContext(), peerContext = await browser.newContext();
  const page = await context.newPage(), peer = await peerContext.newPage();
  const path = `/board/${randomBytes(16).toString('hex')}`;
  await Promise.all([page.goto(path), peer.goto(path)]);
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Choose a shape' })).toBeVisible();
  for (const name of ['Rectangle', 'Ellipse', 'Triangle', 'Diamond', 'Hexagon', 'Arrow']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Triangle', exact: true }).click();
  await page.mouse.move(450, 330); await page.mouse.down(); await page.mouse.move(670, 500, { steps: 5 }); await page.mouse.up();
  await expect(page.locator('[data-shape] polygon')).toBeVisible();
  const width = page.getByRole('spinbutton', { name: 'Width', exact: true });
  const height = page.getByRole('spinbutton', { name: 'Height', exact: true });
  for (const [handle, dx, dy] of [['top left', -15, -15], ['top', 0, -15], ['top right', 15, -15], ['right', 15, 0], ['bottom right', 15, 15], ['bottom', 0, 15], ['bottom left', -15, 15], ['left', -15, 0]] as const) {
    const beforeW = Number(await width.inputValue()), beforeH = Number(await height.inputValue());
    const box = (await page.getByRole('button', { name: `Resize ${handle}`, exact: true }).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy, { steps: 4 }); await page.mouse.up();
    await expect(width).toHaveValue(String(beforeW + (dx ? 15 : 0)));
    await expect(height).toHaveValue(String(beforeH + (dy ? 15 : 0)));
  }
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const before = Number(await width.inputValue());
  const right = (await page.getByRole('button', { name: 'Resize right', exact: true }).boundingBox())!;
  await page.mouse.move(right.x + right.width / 2, right.y + right.height / 2); await page.mouse.down();
  await page.mouse.move(right.x + right.width / 2 + 44, right.y + right.height / 2); await page.mouse.up();
  await expect(width).toHaveValue(String(before + 40));
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(width).toHaveValue(String(before));
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(width).toHaveValue(String(before + 40));
  await expect(peer.locator('[data-shape] polygon')).toHaveAttribute('points', await page.locator('[data-shape] polygon').getAttribute('points') as string);
  await expect(page.getByText('All changes saved')).toBeVisible();
  await peer.reload(); await expect(peer.locator('[data-shape] polygon')).toBeVisible();
  await page.screenshot({ path: 'test-results/resize.png' });
  await context.close(); await peerContext.close();
});
test('small text boxes keep all text inside their bounds without clipping', async ({ page }) => {
  await page.goto(`/board/${randomBytes(16).toString('hex')}`);
  await expect(page.getByText('All changes saved')).toBeVisible();
  for (const type of ['Sticky note', 'Text']) {
    await page.getByRole('button', { name: type, exact: true }).click();
    await page.getByRole('application').click({ position: { x: type === 'Text' ? 650 : 380, y: 250 } });
    await page.locator('[data-shape]').last().dblclick();
    const editor = page.getByRole('textbox', { name: type === 'Sticky note' ? 'Edit sticky note on canvas' : 'Edit text on canvas' });
    await editor.fill('WWW and wide words\nAll these lines should stay readable, even when the box gets small.');
    await editor.press('Control+Enter');
    await page.getByRole('spinbutton', { name: 'Width', exact: true }).fill('40');
    await page.getByRole('spinbutton', { name: 'Height', exact: true }).fill('20');
    const fits = await page.locator('[data-shape]').last().evaluate(node => {
      const shape = node as unknown as SVGGElement;
      const text = shape.querySelector('text')!;
      const box = text.getBBox();
      const rect = shape.querySelector('rect')!;
      return { inside: box.x >= 0 && box.y >= 0 && box.x + box.width <= Number(rect.getAttribute('width')) + 1 && box.y + box.height <= Number(rect.getAttribute('height')) + 1, clipped: !!text.getAttribute('clip-path'), content: text.textContent?.replace(/\s/g, '') };
    });
    expect(fits.inside).toBe(true); expect(fits.clipped).toBe(false);
    expect(fits.content).toBe('WWW and wide words\nAll these lines should stay readable, even when the box gets small.'.replace(/\s/g, ''));
  }
  await page.screenshot({ path: 'test-results/text-fit.png' });
});
