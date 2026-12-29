import { expect, test, type Page } from '@playwright/test';

async function prepareJson(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((value) => localStorage.setItem('dev-toolbox:theme', value), theme);
  await page.goto('/#/json');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: '示例' }).click();
  await page.getByRole('button', { name: '格式化 JSON' }).click();
  await expect(page.locator('.status-bar')).toContainText('处理完成');
  await page.evaluate(() => document.fonts.ready);
}

async function prepareXml(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((value) => localStorage.setItem('dev-toolbox:theme', value), theme);
  await page.goto('/#/xml');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: '示例' }).click();
  await page.getByRole('button', { name: '格式化 XML' }).click();
  await expect(page.locator('.status-bar')).toContainText('处理完成');
  await page.evaluate(() => document.fonts.ready);
}

test('JSON workbench light desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareJson(page, 'light');
  await expect(page).toHaveScreenshot('json-light.png');
});

test('JSON workbench dark desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareJson(page, 'dark');
  await expect(page).toHaveScreenshot('json-dark.png');
});

test('JSON workbench light mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareJson(page, 'light');
  await expect(page).toHaveScreenshot('json-mobile.png');
});

test('XML workbench light desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareXml(page, 'light');
  await expect(page).toHaveScreenshot('xml-light.png');
});

test('XML workbench dark desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareXml(page, 'dark');
  await expect(page).toHaveScreenshot('xml-dark.png');
});

test('XML workbench light mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareXml(page, 'light');
  await expect(page).toHaveScreenshot('xml-mobile.png');
});
