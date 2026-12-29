import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const port = 4175;
const baseUrl = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--bypass-lock'], {
  stdio: 'ignore',
});

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Production preview did not start in time');
}

const routes = [
  ['#/json', 'JSON 工作台'],
  ['#/sql', 'SQL 工作台'],
  ['#/xml', 'XML 工作台'],
  ['#/hex', 'Hex 与字符编码'],
  ['#/cron', 'Cron 表达式'],
];

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ channel: process.env.CI ? undefined : 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const origins = new Set();

  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => origins.add(new URL(request.url()).origin));

  await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: '开发者工具箱', level: 1 }).waitFor();
  await page.getByRole('textbox', { name: '搜索工具控制台' }).waitFor();
  if (new URL(page.url()).hash) {
    throw new Error(`Production root unexpectedly redirected to: ${page.url()}`);
  }

  const cardCount = await page.locator('.tool-card').count();
  if (cardCount !== 5) throw new Error(`Unexpected production tool card count: ${cardCount}`);

  const repoHref = await page.getByRole('link', { name: '打开 GitHub 仓库' }).getAttribute('href');
  if (repoHref !== 'https://github.com/ZJ-zhangcn/dev-toolbox') {
    throw new Error(`Unexpected production repository link: ${repoHref}`);
  }

  for (const [route, heading] of routes) {
    await page.goto(`${baseUrl}/${route}`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: heading, level: 1 }).waitFor();
  }

  await page.goto(`${baseUrl}/#/hex`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '示例' }).click();
  await page.getByRole('button', { name: '解码为文本' }).click();
  await page.locator('.status-bar').getByText('处理完成').waitFor();
  const hexOutput = await page.locator('.editor-panel--output .cm-content').innerText();

  if (hexOutput !== '中文') throw new Error(`Unexpected production Hex output: ${hexOutput}`);

  await page.goto(`${baseUrl}/#/cron`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '工作日 09:00' }).click();
  await page.locator('.status-bar').getByText('解析完成').waitFor();
  const cronSummary = await page.locator('.cron-summary-callout').innerText();

  if (!cronSummary.includes('每周一至周五 09:00 执行。')) {
    throw new Error(`Unexpected production Cron output: ${cronSummary}`);
  }

  await page.goto(`${baseUrl}/#/xml`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '示例' }).click();
  await page.getByRole('button', { name: '格式化 XML' }).click();
  await page.locator('.status-bar').getByText('处理完成').waitFor();
  const xmlOutput = await page.locator('.editor-panel--output .cm-content').innerText();

  if (!xmlOutput.includes('<order id="ORD-2026-0042"') || !xmlOutput.includes('<![CDATA[')) {
    throw new Error(`Unexpected production XML output: ${xmlOutput}`);
  }

  if (errors.length > 0) throw new Error(`Production console errors:\n${errors.join('\n')}`);
  if (origins.size !== 1 || !origins.has(baseUrl)) {
    throw new Error(`Unexpected production request origins: ${[...origins].join(', ')}`);
  }

  console.log('Production smoke test passed.');
} finally {
  await browser?.close();
  server.kill();
}
