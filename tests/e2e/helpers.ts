import type { Page } from '@playwright/test';

/** Replace the contents of the (first) CodeMirror editor on the page. */
export async function setEditor(page: Page, code: string, index = 0) {
  const editor = page.locator('.cm-content').nth(index);
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
}
