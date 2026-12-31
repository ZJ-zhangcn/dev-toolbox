import { expect, test, type Page } from '@playwright/test';

async function setInput(page: Page, value: string) {
  const input = page.locator('.editor-panel').first().locator('.cm-content');
  await input.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(value);
}

async function waitForSuccess(page: Page) {
  await expect(page.locator('.status-bar')).toContainText('处理完成');
}

async function setCronExpression(page: Page, value: string) {
  const input = page.locator('.cron-editor .cm-content');
  await input.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(value);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dev-toolbox:theme', 'light'));
});

test('home console stays at the root, filters tools, and opens a workbench', async ({ page }) => {
  await page.goto('/');
  await expect(page).not.toHaveURL(/#\/json$/);
  await expect(page.getByRole('heading', { name: '开发者工具箱', level: 1 })).toBeVisible();
  await expect(page.locator('.tool-card')).toHaveCount(6);
  await expect(page.getByRole('link', { name: '打开 GitHub 仓库' })).toHaveAttribute(
    'href',
    'https://github.com/ZJ-zhangcn/dev-toolbox',
  );

  await page.keyboard.press('/');
  const homeSearch = page.getByRole('textbox', { name: '搜索工具控制台' });
  await expect(homeSearch).toBeFocused();
  await page.keyboard.type('xml压缩');
  await expect(page.locator('.tool-card')).toHaveCount(1);
  await expect(page.getByRole('link', { name: /XML 工作台/ })).toBeVisible();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/#\/xml$/);
  await expect(page.getByRole('heading', { name: 'XML 工作台' })).toBeVisible();

  await page.getByRole('link', { name: '返回 Dev Toolbox 首页' }).click();
  await expect(page.getByRole('heading', { name: '开发者工具箱', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: /^字符编码/ }).click();
  await expect(page.locator('.tool-card')).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Hex 与字符编码/ })).toBeVisible();
  await page.getByRole('link', { name: /Hex 与字符编码/ }).click();

  await expect(page).toHaveURL(/#\/hex$/);
  await expect(page.getByRole('heading', { name: 'Hex 与字符编码' })).toBeVisible();

  await page.getByRole('link', { name: '返回 Dev Toolbox 首页' }).click();
  const aliasSearch = page.getByRole('textbox', { name: '搜索工具控制台' });
  await aliasSearch.fill('corn表达式');
  await expect(page.locator('.tool-card')).toHaveCount(1);
  await aliasSearch.press('Enter');
  await expect(page).toHaveURL(/#\/cron$/);
  await expect(page.getByRole('heading', { name: 'Cron 表达式', level: 1 })).toBeVisible();
});

test('Network generates outbound and return commands without sending requests', async ({ page }) => {
  const requests = new Set<string>();
  page.on('request', (request) => requests.add(new URL(request.url()).origin));
  await page.goto('/');

  const homeSearch = page.getByRole('textbox', { name: '搜索工具控制台' });
  await homeSearch.fill('ping');
  await expect(page.locator('.tool-card')).toHaveCount(1);
  await expect(page.getByRole('link', { name: /网络诊断/ })).toBeVisible();
  await homeSearch.press('Enter');
  await expect(page).toHaveURL(/#\/network$/);
  await expect(page.getByRole('heading', { name: '网络诊断', level: 1 })).toBeVisible();

  const nodeDirectory = page.getByRole('link', { name: /Zstatic CDN 三网节点目录/ });
  await expect(nodeDirectory).toHaveAttribute('href', 'https://www.zstaticcdn.com');
  await expect(nodeDirectory).toHaveAttribute('target', '_blank');

  const targetHost = page.getByLabel('目标主机');
  await targetHost.fill('he-ct-v4.ip.zstaticcdn.com:80');
  await targetHost.press('Tab');
  await expect(targetHost).toHaveValue('he-ct-v4.ip.zstaticcdn.com');
  await expect(page.getByLabel('目标端口')).toHaveValue('80');
  await page.getByLabel('本机公网地址').fill('203.0.113.10');
  await page.getByLabel('回程端口').fill('22');

  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.locator('.status-bar')).toContainText('命令已生成');

  const outbound = page.locator('.network-route-panel--outbound');
  await expect(outbound).toContainText('ping -n 4 -w 5000 he-ct-v4.ip.zstaticcdn.com');
  await expect(outbound).toContainText(
    'Test-NetConnection -ComputerName he-ct-v4.ip.zstaticcdn.com -Port 80',
  );
  await expect(outbound).toContainText('tracert -d -h 30 -w 5000 he-ct-v4.ip.zstaticcdn.com');

  const returnPath = page.locator('.network-route-panel--return');
  await expect(returnPath).toContainText('ping -c 4 -W 5 203.0.113.10');
  await expect(returnPath).toContainText('nc -vz -w 5 203.0.113.10 22');
  await expect(returnPath).toContainText('traceroute -n -m 30 -w 5 203.0.113.10');
  await expect(returnPath).toContainText('mtr -n -r -c 4 203.0.113.10');

  await targetHost.fill('bad host');
  await expect(page.getByText('命令已过期')).toBeVisible();
  await page.getByRole('button', { name: '生成命令' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('目标主机格式无效');
  await expect(alert).toContainText('字段：目标主机');

  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(storage).not.toContain('he-ct-v4.ip.zstaticcdn.com');
  expect(storage).not.toContain('203.0.113.10');
  expect(storage).not.toContain('bad host');
  expect([...requests]).toEqual([new URL(page.url()).origin]);
});
test('Cron parses schedules, previews timezones, and reports field errors', async ({ page }) => {
  await page.goto('/#/cron');
  await expect(page.getByRole('heading', { name: 'Cron 表达式', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: '工作日 09:00' }).click();
  await expect(page.locator('.cron-summary-callout')).toContainText('每周一至周五 09:00 执行。');
  await expect(page.locator('.cron-field')).toHaveCount(5);
  await expect(page.locator('.cron-run-list li')).toHaveCount(5);

  await page.getByLabel('时区').selectOption('utc');
  await expect(page.locator('.cron-next-panel')).toContainText('UTC');
  await expect(page.locator('.cron-run-list li')).toHaveCount(5);

  await setCronExpression(page, '*/10 * * * * *');
  await expect(page.getByText('结果已过期')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.locator('.cron-summary-callout')).toContainText('每 10 秒执行一次。');
  await expect(page.locator('.cron-field')).toHaveCount(6);
  await expect(page.getByText('6 字段 · 含秒')).toBeVisible();

  await setCronExpression(page, '61 * * * *');
  await page.getByRole('button', { name: '解析并预览' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('超出范围 0-59');
  await expect(alert).toContainText('字段：分钟');

  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(storage).not.toContain('61 * * * *');
});
test('JSON preserves large integers, duplicate keys, and never stores content', async ({ page }) => {
  const requests = new Set<string>();
  page.on('request', (request) => requests.add(new URL(request.url()).origin));
  await page.goto('/#/json');

  const secret = 'private-order-token';
  const source = `{"id":900719925474099312345,"id":900719925474099312346,"token":"${secret}","value":1.2300e+04}`;
  await setInput(page, source);
  await page.getByRole('button', { name: '格式化 JSON' }).click();
  await waitForSuccess(page);

  const output = await page.locator('.editor-panel--output .cm-content').innerText();
  expect(output).toContain('900719925474099312345');
  expect(output).toContain('900719925474099312346');
  expect(output).toContain('1.2300e+04');
  expect(output.match(/"id"/g)).toHaveLength(2);

  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(storage).not.toContain(secret);
  expect(storage).not.toContain('900719925474099312345');
  expect([...requests]).toEqual([new URL(page.url()).origin]);
});

test('JSON reports precise errors and marks old results as stale', async ({ page }) => {
  await page.goto('/#/json');
  await setInput(page, '{\n  "a": 1,\n}');
  await page.getByRole('button', { name: '格式化 JSON' }).click();
  await expect(page.getByRole('alert')).toContainText('对象键必须是双引号字符串');
  await expect(page.getByRole('alert')).toContainText('第 3 行，第 1 列');

  await page.getByRole('button', { name: '示例' }).click();
  await page.getByRole('button', { name: '格式化 JSON' }).click();
  await waitForSuccess(page);
  await page.locator('.editor-panel').first().locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText(' ');
  await expect(page.getByText('结果已过期')).toBeVisible();
});

test('a newer JSON task cancels the previous worker result', async ({ page }) => {
  await page.goto('/#/json');
  const large = JSON.stringify({ items: Array.from({ length: 40000 }, (_, index) => ({ index, value: '中文'.repeat(8) })) });
  await setInput(page, large);
  await page.getByRole('button', { name: '格式化 JSON' }).click();
  await page.getByRole('button', { name: '压缩' }).click();
  await waitForSuccess(page);
  const output = await page.locator('.editor-panel--output .cm-content').innerText();
  expect(output.startsWith('{"items":[{"index":0')).toBe(true);
  expect(output.split('\n')).toHaveLength(1);
});

test('SQL formats selected dialects and protects hints during minification', async ({ page }) => {
  await page.goto('/#/sql');
  const source = 'SELECT /* ordinary */ /*+ INDEX(users idx_users) */ id, name FROM users WHERE active = true;';
  await setInput(page, source);
  await page.getByRole('button', { name: '格式化 SQL' }).click();
  await waitForSuccess(page);
  await expect(page.locator('.editor-panel--output .cm-content')).toContainText('SELECT');

  await page.getByLabel('SQL 方言').selectOption('postgresql');
  await expect(page.getByText('结果已过期')).toBeVisible();
  await page.getByRole('button', { name: '压缩 SQL' }).click();
  await waitForSuccess(page);
  const output = await page.locator('.editor-panel--output .cm-content').innerText();
  expect(output).not.toContain('ordinary');
  expect(output).toContain('/*+ INDEX(users idx_users) */');
});

test('Hex converts GBK in both directions and rejects malformed input', async ({ page }) => {
  await page.goto('/#/hex');
  await setInput(page, 'D6 D0 CE C4');
  await page.getByRole('button', { name: '解码为文本' }).click();
  await waitForSuccess(page);
  await expect(page.locator('.editor-panel--output .cm-content')).toHaveText('中文');

  await page.getByRole('radio', { name: '文本 → Hex' }).click();
  await page.getByRole('switch', { name: '大写 Hex' }).click();
  await setInput(page, '中文');
  await page.getByRole('button', { name: '编码为 Hex' }).click();
  await waitForSuccess(page);
  await expect(page.locator('.editor-panel--output .cm-content')).toHaveText('D6 D0 CE C4');

  await page.getByRole('radio', { name: 'Hex → 文本' }).click();
  await setInput(page, '81');
  await page.getByRole('button', { name: '解码为文本' }).click();
  await expect(page.getByRole('alert')).toContainText('无法按 GBK 解码');
});

test('Hex decode suggests the declared GBK encoding and re-decodes in one click', async ({ page }) => {
  await page.goto('/#/hex');
  await page.getByLabel('字符编码').selectOption('utf-8');
  const source =
    '3c3f786d6c2076657273696f6e3d22312e302220656e636f64696e673d2247424b223f3e3c726f6f743ed6d0cec4c4dac8dd3c2f726f6f743e';
  await setInput(page, source);
  await page.getByRole('button', { name: '解码为文本' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('字节序列无法按 UTF-8 解码');
  await expect(alert).toContainText('XML 声明 encoding="GBK"');

  await page.getByRole('button', { name: '改用 GBK 解码' }).click();
  await waitForSuccess(page);
  await expect(page.getByLabel('字符编码')).toHaveValue('gbk');
  await expect(page.locator('.editor-panel--output .cm-content')).toHaveText(
    '<?xml version="1.0" encoding="GBK"?><root>中文内容</root>',
  );
  expect(await page.evaluate(() => localStorage.getItem('dev-toolbox:hex-charset'))).toBe(JSON.stringify('gbk'));
});

test('XML formats, minifies, protects CDATA, and reports structural errors', async ({ page }) => {
  await page.goto('/#/xml');
  const secret = 'private-xml-token';
  const source = `<?xml version="1.0" encoding="UTF-8"?><!-- note --><root><item id="1">value ${secret}</item><raw><![CDATA[a < b]]></raw></root>`;
  await setInput(page, source);
  await page.getByRole('button', { name: '格式化 XML' }).click();
  await waitForSuccess(page);

  const output = page.locator('.editor-panel--output .cm-content');
  const formatted = await output.innerText();
  expect(formatted.split('\n')).toEqual([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- note -->',
    '<root>',
    `  <item id="1">value ${secret}</item>`,
    '  <raw><![CDATA[a < b]]></raw>',
    '</root>',
  ]);

  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(storage).not.toContain(secret);

  await page.getByRole('button', { name: '压缩 XML' }).click();
  await waitForSuccess(page);
  await expect(output).toHaveText(
    '<?xml version="1.0" encoding="UTF-8"?><root><item id="1">value private-xml-token</item><raw><![CDATA[a < b]]></raw></root>',
  );

  await page.getByRole('switch', { name: '压缩时移除注释' }).click();
  await expect(page.getByText('结果已过期')).toBeVisible();
  await page.getByRole('button', { name: '压缩 XML' }).click();
  await waitForSuccess(page);
  await expect(output).toHaveText(
    '<?xml version="1.0" encoding="UTF-8"?><!-- note --><root><item id="1">value private-xml-token</item><raw><![CDATA[a < b]]></raw></root>',
  );

  await page.getByRole('radio', { name: '4 空格' }).click();
  await setInput(page, '<root><item></root>');
  await page.getByRole('button', { name: '格式化 XML' }).click();
  await expect(page.getByRole('alert')).toContainText('不匹配');
  await expect(page.getByRole('alert')).toContainText('第 1 行，第 13 列');
});

test('command palette finds tools by Chinese aliases and keyboard navigation', async ({ page }) => {
  await page.goto('/#/json');
  await page.keyboard.press('ControlOrMeta+K');
  const search = page.getByRole('textbox', { name: '搜索工具' });
  await expect(search).toBeFocused();
  await search.fill('hex转gbk');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/hex$/);
  await expect(page.getByRole('heading', { name: 'Hex 与字符编码' })).toBeVisible();

  await page.keyboard.press('ControlOrMeta+K');
  const xmlSearch = page.getByRole('textbox', { name: '搜索工具' });
  await expect(xmlSearch).toBeFocused();
  await xmlSearch.fill('xml压缩');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/xml$/);
  await expect(page.getByRole('heading', { name: 'XML 工作台' })).toBeVisible();
});

test('Ctrl/Cmd+Enter runs the primary action and stays inactive behind search', async ({ page }) => {
  await page.goto('/#/json');
  await setInput(page, '{"b":1,"a":2}');
  await page.keyboard.press('ControlOrMeta+Enter');
  await waitForSuccess(page);
  await expect(page.locator('.editor-panel--output .cm-content')).toContainText('"b": 1');

  await setInput(page, '{"broken":}');
  await page.keyboard.press('ControlOrMeta+K');
  await expect(page.getByRole('textbox', { name: '搜索工具' })).toBeFocused();
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.goto('/#/sql');
  await setInput(page, 'select a,b from t where id=1');
  await page.keyboard.press('ControlOrMeta+Enter');
  await waitForSuccess(page);
  await expect(page.locator('.editor-panel--output .cm-content')).toContainText('SELECT');

  await page.goto('/#/xml');
  await setInput(page, '<root><item/></root>');
  await page.keyboard.press('ControlOrMeta+Enter');
  await waitForSuccess(page);
  await expect(page.locator('.editor-panel--output .cm-content')).toContainText('<item/>');

  await page.goto('/#/hex');
  await setInput(page, 'D6 D0 CE C4');
  await page.keyboard.press('ControlOrMeta+Enter');
  await waitForSuccess(page);
  await expect(page.locator('.editor-panel--output .cm-content')).toHaveText('中文');
});

test('copy uses the raw decoded text while the editor visualizes control characters', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/hex');
  await setInput(page, '41 00 42');
  await page.getByRole('button', { name: '解码为文本' }).click();
  await waitForSuccess(page);
  await expect(page.locator('.editor-panel--output .cm-content')).toHaveText('A␀B');
  await page.getByRole('button', { name: '复制' }).click();
  await expect(page.getByRole('button', { name: '已复制' })).toBeVisible();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toBe('A\u0000B');
});
