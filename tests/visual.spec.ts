import { expect, test, type Page } from '@playwright/test';

async function prepareCron(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((value) => {
    localStorage.setItem('dev-toolbox:theme', value);
    localStorage.setItem('dev-toolbox:cron-timezone', JSON.stringify('utc'));
    localStorage.setItem('dev-toolbox:cron-count', JSON.stringify(5));
  }, theme);
  await page.clock.install({ time: new Date('2026-12-29T10:00:00.000Z') });
  await page.goto('/#/cron');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: '工作日 09:00' }).click();
  await expect(page.locator('.status-bar')).toContainText('解析完成');
  await page.evaluate(() => document.fonts.ready);
}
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

async function prepareHexSuggestion(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((value) => localStorage.setItem('dev-toolbox:theme', value), theme);
  await page.goto('/#/hex');
  await page.evaluate(() => document.fonts.ready);
  await page.getByLabel('字符编码').selectOption('utf-8');
  const input = page.locator('.editor-panel').first().locator('.cm-content');
  await input.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(
    '3c3f786d6c2076657273696f6e3d22312e302220656e636f64696e673d2247424b223f3e3c726f6f743ed6d0cec4c4dac8dd3c2f726f6f743e',
  );
  await page.getByRole('button', { name: '解码为文本' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function prepareHome(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((value) => localStorage.setItem('dev-toolbox:theme', value), theme);
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
}

async function prepareNetwork(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((value) => {
    localStorage.setItem('dev-toolbox:theme', value);
    localStorage.setItem('dev-toolbox:network-local-platform', JSON.stringify('windows'));
    localStorage.setItem('dev-toolbox:network-target-platform', JSON.stringify('linux'));
    localStorage.setItem('dev-toolbox:network-count', JSON.stringify(4));
    localStorage.setItem('dev-toolbox:network-timeout', JSON.stringify(5));
  }, theme);
  await page.goto('/#/network');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: '示例' }).click();
  await expect(page.locator('.status-bar')).toContainText('命令已生成');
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
test('Hex encoding suggestion light desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareHexSuggestion(page, 'light');
  await expect(page).toHaveScreenshot('hex-suggestion-light.png');
});

test('Hex encoding suggestion dark desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareHexSuggestion(page, 'dark');
  await expect(page).toHaveScreenshot('hex-suggestion-dark.png');
});

test('Hex encoding suggestion light mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareHexSuggestion(page, 'light');
  await page.getByRole('alert').scrollIntoViewIfNeeded();
  await expect(page).toHaveScreenshot('hex-suggestion-mobile.png');
});

test('Home console light desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareHome(page, 'light');
  await expect(page).toHaveScreenshot('home-light.png');
});

test('Home console dark desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareHome(page, 'dark');
  await expect(page).toHaveScreenshot('home-dark.png');
});

test('Home console light mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareHome(page, 'light');
  await expect(page).toHaveScreenshot('home-mobile.png');
});

test('Cron workbench light desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareCron(page, 'light');
  await expect(page).toHaveScreenshot('cron-light.png');
});

test('Cron workbench dark desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareCron(page, 'dark');
  await expect(page).toHaveScreenshot('cron-dark.png');
});

test('Cron workbench light mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareCron(page, 'light');
  await page.locator('.cron-result-grid').scrollIntoViewIfNeeded();
  await expect(page).toHaveScreenshot('cron-mobile.png');
});
test('Network workbench light desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareNetwork(page, 'light');
  await expect(page).toHaveScreenshot('network-light.png');
});

test('Network workbench dark desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareNetwork(page, 'dark');
  await expect(page).toHaveScreenshot('network-dark.png');
});

test('Network workbench light mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareNetwork(page, 'light');
  await page.locator('.network-result-grid').scrollIntoViewIfNeeded();
  await expect(page).toHaveScreenshot('network-mobile.png');
});
