// Drives the app in a browser with the synthetic files, or with files given on the command line:
//   Rscript -e 'shiny::runApp("app", port = 7788)'
//   node tests/browser.js [file.fcs ...]
// Needs Playwright. The main check: the numbers the browser shows while something is dragged are
// the ones R counts afterwards.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const url = process.env.APP_URL || 'http://127.0.0.1:7788';
const examples = path.join(__dirname, '..', 'test_data');
const files = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const step = async (name, fn) => { await fn(); console.log('ok  ', name); };
  const open = (name) => page.locator('.wa-stepnav a', { hasText: name }).click();
  const quiet = async () => { await page.waitForTimeout(50); await page.locator('main[aria-busy="false"]').waitFor(); };
  // Presses a handle and moves it. Returns after the last move, with the button still down.
  const hold = async (target, dx, dy) => {
    await target.scrollIntoViewIfNeeded();
    const b = await target.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 5; i++) await page.mouse.move(x + (dx * i) / 5, y + (dy * i) / 5);
    await page.waitForTimeout(100);
  };
  const field = (id) => page.locator(`#${id}`).inputValue().then((v) => Number(v.replace(/,/g, '')));
  const texts = (selector) => page.locator(selector).allInnerTexts();

  await page.goto(url);
  await step('files load', async () => {
    if (files.length) await page.setInputFiles('#files', files);
    else await page.getByText('Try it with the synthetic files').click();
    await page.getByText('1. Choose the keywords').waitFor();
  });
  await step('no keyword is imported until it is ticked', async () => {
    assert.equal(await page.locator('.keys input:checked').count(), 0);
    await page.getByLabel('Import Date').check();
    await page.getByText('1 keyword imported').waitFor();
  });
  await step('the cells gate can be dragged, also with swapped axes', async () => {
    await open('Cells');
    for (const swap of [false, true]) {
      if (swap) await page.getByRole('button', { name: 'Swap axes' }).click();
      await hold(page.getByLabel(/^Corner 1 of the cells gate/).first(), 40, -20);
      const preview = await texts('main section .num');
      await page.mouse.up(); await quiet();
      assert.deepEqual(await texts('main section .num'), preview);
    }
    await page.getByText('Back to the suggested gate').click(); await quiet();
  });
  await step('cofactor, minimum and cut can be dragged', async () => {
    await open('Scales');
    await page.locator('.card').first().click();
    const before = { c: await field('cofactor'), min: await field('minimum'), cut: await field('cut') };
    await hold(page.getByRole('slider', { name: 'Cofactor' }).first(), 120, 0); await page.mouse.up();
    const c = await field('cofactor');
    assert.ok(c > 2 * before.c, 'cofactor goes up to the right');
    assert.ok((await field('minimum')) !== before.min, 'the minimum follows');
    assert.equal(await field('cut'), before.cut, 'the cut keeps its value');
    await hold(page.getByRole('slider', { name: 'Minimum' }).first(), -60, 0); await page.mouse.up();
    assert.equal(await page.getByLabel('Move the minimum with the cofactor').isChecked(), false);
    assert.equal(await field('cofactor'), c, 'the cofactor stays when the minimum moves');
    await hold(page.getByRole('slider', { name: 'Positive from' }).first(), 50, 0); await page.mouse.up();
    assert.ok((await field('cut')) > before.cut);
    await page.locator('#cofactor').fill('2,500'); await page.locator('#cofactor').press('Enter');
    assert.equal(await field('cofactor'), 2500);
    await page.getByText('Reset to automatic').click();
    assert.deepEqual({ c: await field('cofactor'), min: await field('minimum'), cut: await field('cut') }, before);
    for (let i = 0; i < 10 && (await page.getByRole('button', { name: /^Save and/ }).count()); i++) await page.getByRole('button', { name: /^Save and/ }).click();
    await page.getByText(/^All \d+ markers are ready/).waitFor();
  });
  await step('compensation follows its handle and is applied when saved', async () => {
    await open('Compensation');
    const spill = page.locator('#spill-xy'), old = Number(await spill.inputValue());
    const handle = page.locator('.wa-handle--right');
    const from = await handle.boundingBox();
    await hold(handle, 0, 40);
    const to = await handle.boundingBox();
    await page.mouse.up();
    assert.ok(Math.abs(to.y - from.y - 40) < 6, `the handle stays under the pointer (${to.y - from.y})`);
    assert.ok(Number(await spill.inputValue()) > old, 'down subtracts more');
    assert.equal(await page.locator('.wa-matrix__cell--changed').count(), 1);
    await open('Scales');
    await page.getByText('Your changes to the compensation matrix are not saved').waitFor();
    await open('Compensation');
    await page.getByRole('button', { name: 'Save matrix' }).click(); await quiet();
    assert.ok(await page.getByRole('button', { name: 'Save matrix' }).isDisabled());
    await page.getByText('Reset the whole matrix').click();
    await page.getByRole('button', { name: 'Save matrix' }).click(); await quiet();
  });
  const tree = () => texts('.tree td.num');
  // The browser compensates with 32-bit numbers, so a cell exactly on the edge of a gate can fall on
  // the other side in R. Up to two cells per count, and the last digit of a percentage, may differ.
  const agree = (a, b, name) => {
    const numbers = (list) => list.flat().join(' ; ').replace(/,/g, '').match(/[\d.]+( %)?/g);
    const A = numbers(a), B = numbers(b);
    assert.equal(A.length, B.length, name);
    A.forEach((v, i) => assert.ok(Math.abs(parseFloat(v) - parseFloat(B[i])) <= (v.endsWith('%') ? 0.11 : 2), `${name}: ${v} and ${B[i]}`));
  };
  await step('every gate type gives the same counts in the browser and in R', async () => {
    await open('Populations'); await quiet();
    await page.locator('.tree .item').nth(2).click();
    for (const [type, grip] of [['Rectangle', /^Left edge/], ['Polygon', /^Corner 1,/], ['Quadrants', /^Center/], ['Range', /^Lower limit/]]) {
      await page.getByRole('button', { name: type, exact: true }).click();
      await hold(page.getByLabel(grip).first(), -25, 15);
      const preview = [await tree(), await texts('.pops__gate section .num')];
      await page.mouse.up(); await quiet();
      agree([await tree(), await texts('.pops__gate section .num')], preview, type);
    }
  });
  await step('a polygon keeps its cells when the scale changes', async () => {
    await page.getByRole('button', { name: 'Polygon', exact: true }).click();
    await hold(page.getByLabel(/^Corner 1,/).first(), 40, -40); await page.mouse.up();
    await hold(page.getByLabel(/^Add a corner/).first(), 10, -30); await page.mouse.up(); await quiet();
    assert.ok((await page.getByLabel(/^Corner \d+, /).count()) >= 5);
    const before = await tree(), marker = (await page.locator('#pop-x option:checked').innerText()).split(' ')[0];
    await open('Scales');
    await page.getByRole('button', { name: new RegExp(`^${marker} `) }).first().click();
    await page.locator('#cofactor').fill('9000'); await page.locator('#cofactor').press('Enter');
    await open('Populations'); await quiet();
    assert.deepEqual(await tree(), before);
  });
  await step('populations can be added, renamed, deleted and restored', async () => {
    const n = await page.locator('.tree .item').count();
    await page.getByRole('button', { name: /^Add a population inside/ }).click();
    await page.locator('#pop-name').fill('Mine'); await quiet();
    assert.equal(await page.locator('.tree .item').count(), n + 1);
    await page.getByRole('button', { name: /^Delete Mine/ }).click();
    assert.equal(await page.locator('.tree .item').count(), n);
    await page.getByRole('button', { name: 'Undo' }).click(); await quiet();
    await page.locator('.tree .item', { hasText: 'Mine' }).waitFor();
  });
  await step('a gate can differ between files', async () => {
    if ((await page.locator('.pops__gate section').count()) < 2) return;
    await page.getByLabel(/^Use the same gate/).uncheck();
    await hold(page.getByLabel(/^Lower limit/).nth(1), 30, 0); await page.mouse.up(); await quiet();
    const from = await page.locator('.limits label:first-child input').evaluateAll((a) => a.map((e) => e.value));
    assert.notEqual(from[0], from[1]);
  });
  await step('plots and script are exported', async () => {
    await open('Plots'); await quiet();
    for (const [button, name] of [['Export R script', 'cytometry analysis.R'], ['Export plots', 'cytometry plots.zip']]) {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: button }).click()]);
      assert.equal(download.suggestedFilename(), name);
      if (process.env.SAVE_TO) await download.saveAs(`${process.env.SAVE_TO}/${name}`);
    }
  });
  await step('files can be added one after another, and the work so far stays', async () => {
    const own = files.length ? files : fs.readdirSync(examples).filter((f) => f.endsWith('.fcs')).sort().map((f) => path.join(examples, f));
    if (own.length < 2) return;
    const loaded = () => texts('.loaded li:not(.loaded__all)');
    const add = async (list, n) => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /^(Choose|Add) files$/ }).click()]);
      await chooser.setFiles(list);
      await page.locator('.loaded li:not(.loaded__all)').nth(n - 1).waitFor(); await quiet();
      assert.equal((await loaded()).length, n);
    };
    await open('Files');
    await page.getByRole('button', { name: 'Remove all' }).click();
    await page.getByText('Try it with the synthetic files').waitFor();
    await add([own[0]], 1);
    await page.getByLabel('Import Date').check();
    await page.getByLabel(/^Group for/).first().fill('A');
    await open('Cells');
    await hold(page.getByLabel(/^Corner 1 of the cells gate/).first(), 40, -20); await page.mouse.up(); await quiet();
    const share = (await texts('main section .num'))[0];
    await open('Scales'); await page.locator('.card').first().click();
    await page.locator('#cofactor').fill('2,500'); await page.locator('#cofactor').press('Enter');
    await open('Compensation');
    await page.locator('#spill-xy').fill('7'); await page.locator('#spill-xy').press('Enter');
    await page.getByRole('button', { name: 'Save matrix' }).click(); await quiet();
    await open('Populations'); await quiet();
    await page.getByRole('button', { name: /^Add a population inside/ }).click();
    await page.locator('#pop-name').fill('Mine'); await quiet();
    const before = (await tree()).slice();

    await open('Files');
    await add([own[1]], 2);
    assert.ok(await page.getByLabel('Import Date').isChecked());
    assert.deepEqual(await page.getByLabel(/^Group for/).evaluateAll((a) => a.map((e) => e.value)), ['A', '']);
    await open('Cells'); assert.equal((await texts('main section .num'))[0], share);
    await open('Scales'); await page.locator('.card').first().click(); assert.equal(await field('cofactor'), 2500);
    await open('Compensation'); assert.equal(await field('spill-xy'), 7);
    await page.locator('select').first().selectOption({ index: 1 }); assert.notEqual(await field('spill-xy'), 7);
    await open('Populations'); await quiet();
    await page.locator('.tree .item', { hasText: 'Mine' }).waitFor();
    assert.equal((await tree()).length, 2 * before.length);
    // The export needs one gate, one matrix and one annotation per file.
    await open('Plots'); await quiet();
    await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: 'Export plots' }).click()]);

    await open('Files');
    const [again] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Add files' }).click()]);
    await again.setFiles([own[1]]);
    await page.getByText('is already loaded').waitFor();
    await page.getByRole('button', { name: 'Close' }).click();
    assert.equal((await loaded()).length, 2);
    await page.getByRole('button', { name: /^Remove / }).first().click();
    await page.waitForFunction(() => document.querySelectorAll('.loaded li').length === 1); await quiet();
    await add([own[0]], 2);
  });
  assert.deepEqual(errors, []);
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
