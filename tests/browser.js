// Test cases for the app in a browser, one group per step. tests/TEST_CASES.md lists them.
//   Rscript -e 'shiny::runApp("app", port = 7788)'
//   node tests/browser.js                  all groups, at the same time
//   node tests/browser.js scales plots     only these groups
// Needs Playwright. Other settings: APP_URL, RSCRIPT (the command for R), and FILES with the paths of
// two FCS files, separated by a line break, to use instead of the synthetic ones.
const { chromium } = require('playwright');
const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const url = process.env.APP_URL || 'http://127.0.0.1:7788';
const root = path.join(__dirname, '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cytometry-tests-'));
const examples = (process.env.FILES || '').split('\n').filter(Boolean);
if (!examples.length) examples.push(...fs.readdirSync(path.join(root, 'test_data')).filter((f) => f.endsWith('.fcs')).sort().map((f) => path.join(root, 'test_data', f)));
const odd = (name) => path.join(work, name);

// What a test can do with the page.
function helpers(page) {
  const t = { page };
  t.open = (name) => page.locator('.wa-stepnav a', { hasText: name }).click();
  t.button = (name, exact = false) => page.getByRole('button', { name, exact });
  t.quiet = async () => { await page.waitForTimeout(60); await page.locator('main[aria-busy="false"]').waitFor(); };
  t.texts = (selector) => page.locator(selector).allInnerTexts();
  t.field = (id) => page.locator(`#${id}`).inputValue().then((v) => Number(v.replace(/,/g, '')));
  t.type = async (id, value) => { await page.locator(`#${id}`).fill(String(value)); await page.locator(`#${id}`).press('Enter'); };
  t.see = (text) => page.getByText(text).first().waitFor();
  t.gone = (text) => page.getByText(text).first().waitFor({ state: 'detached' });
  // Presses a handle and moves it. Returns after the last move, with the button still down.
  t.hold = async (target, dx, dy) => {
    await target.scrollIntoViewIfNeeded();
    const b = await target.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 5; i++) await page.mouse.move(x + (dx * i) / 5, y + (dy * i) / 5);
    await page.waitForTimeout(100);
  };
  t.drop = () => page.mouse.up();
  t.drag = async (target, dx, dy) => { await t.hold(target, dx, dy); await t.drop(); };
  // Files
  t.loaded = async () => (await t.texts('.loaded li:not(.loaded__all)')).map((v) => v.split('\n')[0].trim());
  t.pick = async (list) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), t.button(/^(Choose|Add) files$/).click()]);
    await chooser.setFiles(list);
    return chooser;
  };
  t.settle = async (n) => { await page.waitForFunction((k) => document.querySelectorAll('.loaded li:not(.loaded__all)').length === k && !document.querySelector('.top__busy').textContent, n); await t.quiet(); };
  t.add = async (list, n) => { await t.pick(list); await t.settle(n); };
  t.dropFiles = async (list) => {
    const data = await page.evaluateHandle((files) => {
      const d = new DataTransfer();
      files.forEach((f) => d.items.add(new File([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name)));
      return d;
    }, list.map((f) => ({ name: path.basename(f), data: fs.readFileSync(f).toString('base64') })));
    await page.dispatchEvent('.drop', 'drop', { dataTransfer: data });
  };
  t.refused = async (text, n) => { await t.see(text); assert.equal((await t.loaded()).length, n, 'the open files stay'); await t.button('Close', true).click(); };
  t.empty = async () => { while ((await t.loaded()).length) { const all = t.button('Remove all'); await ((await all.count()) ? all : t.button(/^Remove /).first()).click(); await page.waitForFunction(() => !document.querySelector('.top__busy').textContent); await page.waitForTimeout(100); } await t.see('Try it with the synthetic files'); };
  t.start = async () => { await t.pick(examples); await t.settle(examples.length); };
  // Populations
  t.tree = () => t.texts('.tree td.num');
  t.gate = () => t.texts('.pops__gate section .num');
  t.population = async (name) => { await page.locator('.tree .item').filter({ hasText: name }).first().click(); };
  t.count = async (file = 0) => (await t.gate())[file].match(/[\d,]+/g).slice(0, 2).map((v) => Number(v.replace(/,/g, '')));
  t.save = async (name) => {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), t.button(name, true).click()]);
    const file = path.join(fs.mkdtempSync(path.join(work, 'save-')), d.suggestedFilename());
    await d.saveAs(file); await t.quiet();
    return file;
  };
  return t;
}

// The browser compensates with 32-bit numbers, so a cell exactly on the edge of a gate can fall on the
// other side in R. Up to two cells per count, and the last digit of a percentage, may differ.
function agree(a, b, name = '') {
  const numbers = (list) => list.flat().join(' ; ').replace(/,/g, '').match(/[\d.]+( %)?/g);
  const A = numbers(a), B = numbers(b);
  assert.equal(A.length, B.length, name);
  A.forEach((v, i) => assert.ok(Math.abs(parseFloat(v) - parseFloat(B[i])) <= (v.endsWith('%') ? 0.11 : 2), `${name}: ${v} and ${B[i]}`));
}
const unzip = (...args) => execFileSync('unzip', args, { maxBuffer: 1e8 }).toString();
const near = (a, b, d, text) => assert.ok(Math.abs(a - b) <= d, `${text || ''} ${a} and ${b}`);

const groups = {};
fs.readdirSync(path.join(__dirname, 'browser')).filter((f) => f.endsWith('.js')).sort()
  .forEach((f) => { groups[f.replace(/^\d+-|\.js$/g, '')] = require(path.join(__dirname, 'browser', f)); });

(async () => {
  const wanted = process.argv.slice(2);
  execFileSync(process.env.RSCRIPT || 'Rscript', ['tests/make_test_cases.R', work], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const browser = await chromium.launch();
  let passed = 0;
  const failed = [];
  await Promise.all(Object.entries(groups).filter(([name]) => !wanted.length || wanted.includes(name)).map(async ([name, group]) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } }), errors = [];
    page.setDefaultTimeout(60000); // one R process serves all groups
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t = helpers(page);
    const test = async (title, fn) => {
      errors.length = 0;
      try {
        await fn(); assert.deepEqual(errors, [], 'errors in the browser');
        passed++; console.log('ok    ', title);
      } catch (e) {
        failed.push(title);
        const picture = path.join(os.tmpdir(), `failed ${title.split(' ')[0]}.png`);
        await page.screenshot({ path: picture }).catch(() => {});
        console.log('FAILED', title, `\n       ${e.message.split('\n').slice(0, 6).join('\n       ')}\n       ${picture}`);
        await page.mouse.up().catch(() => {});
      }
    };
    await page.goto(url);
    await t.see('Drop FCS files here');
    try { await group({ test, t, page, examples, odd, agree, near, unzip, assert }); } catch (e) { failed.push(name); console.log('FAILED', name, 'stopped:', e.message.split('\n')[0]); }
    await page.close();
  }));
  await browser.close();
  fs.rmSync(work, { recursive: true });
  console.log(`\n${passed} passed, ${failed.length} failed${failed.length ? `:\n${failed.join('\n')}` : ''}`);
  process.exit(failed.length ? 1 : 0);
})();
