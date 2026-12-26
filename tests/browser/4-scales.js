// Step 3, histograms and dot plots, positive and negative, automatic and manual scales.
module.exports = async ({ test, t, page, examples, assert }) => {
  const slider = (name) => page.getByRole('slider', { name }).first();
  const now = async () => ({ c: await t.field('cofactor'), min: await t.field('minimum'), cut: await t.field('cut') });
  const card = (i) => page.locator('.card').nth(i);
  const positive = async () => parseFloat((await t.texts('.marker__plots section .num'))[0].replace('about ', ''));
  await t.start(); await t.open('Scales');
  await test('S-01 one plot per marker, ordered by laser line', async () => {
    assert.deepEqual((await t.texts('.laser')).map((v) => v.toLowerCase()), ['violet laser', 'blue laser', 'red laser']);
    assert.equal(await page.locator('.card').count(), 10);
  });
  await test('S-02 histograms can be switched to dot plots with SSC-A', async () => {
    assert.equal(await page.locator('.card canvas').count(), 0);
    await t.button('Dot plot with SSC-A').click(); assert.equal(await page.locator('.card canvas').count(), 10);
    await t.button('Histogram').click(); assert.equal(await page.locator('.card canvas').count(), 0);
  });
  await test('S-03 markers the app could not measure are named', async () => {
    const todo = await page.locator('.card', { hasText: 'Check' }).count();
    assert.ok(todo > 0); await t.see(`${10 - todo} of 10 markers are ready`);
  });
  let before;
  await test('S-04 the automatic scale hides next to no cells and its limits enclose the cut', async () => {
    for (let i = 0; i < 10; i++) {
      await card(i).click();
      const v = await now(); assert.ok(v.c > 0 && v.min < 0 && v.cut > v.min, JSON.stringify(v));
      for (const line of await t.texts('.marker__plots section .num')) {
        const [hidden, all] = line.split('positive, ')[1].match(/[\d,]+/g).map((n) => Number(n.replace(/,/g, '')));
        assert.ok(hidden <= 0.002 * all, line);
      }
      await t.button('Show all markers').click();
    }
  });
  await test('S-05 dragging the cofactor also moves the minimum, not the cut', async () => {
    await card(0).click(); before = await now(); const share = await positive();
    await t.drag(slider('Cofactor'), 120, 0);
    const v = await now(); assert.ok(v.c > 2 * before.c); assert.notEqual(v.min, before.min); assert.equal(v.cut, before.cut);
    assert.equal(await positive(), share, 'a scale does not change which cells are positive');
    await t.see('Set by hand');
  });
  await test('S-06 dragging the minimum leaves the cofactor and unties the two', async () => {
    const c = await t.field('cofactor'), min = await t.field('minimum');
    await t.drag(slider('Minimum'), -60, 0);
    assert.equal(await t.field('cofactor'), c); assert.ok((await t.field('minimum')) < min);
    assert.equal(await page.getByLabel('Move the minimum with the cofactor').isChecked(), false);
    const own = await t.field('minimum'); await t.type('cofactor', 2000); assert.equal(await t.field('minimum'), own);
  });
  await test('S-07 moving the cut changes the share of positive cells', async () => {
    const share = await positive();
    await t.drag(slider('Positive from'), 250, 0);
    assert.ok((await t.field('cut')) > before.cut); assert.ok((await positive()) < share);
  });
  await test('S-08 "Reset to automatic" brings back all three', async () => {
    await t.button('Reset to automatic').click(); assert.deepEqual(await now(), before);
  });
  await test('S-09 numbers can be typed, and impossible ones are ignored', async () => {
    await t.type('cofactor', '2,500'); assert.equal(await t.field('cofactor'), 2500);
    for (const bad of ['0', '-5', 'abc', '']) { await t.type('cofactor', bad); assert.equal(await t.field('cofactor'), 2500, `"${bad}"`); }
    await page.locator('summary', { hasText: 'Maximum' }).click();
    const max = await t.field('maximum');
    await t.type('minimum', max + 1); assert.ok((await t.field('minimum')) < max);
    await t.type('maximum', 1); assert.equal(await t.field('maximum'), max);
    await t.type('maximum', 2 * max); assert.equal(await t.field('maximum'), 2 * max);
  });
  await test('S-10 the app warns when a setting misleads', async () => {
    await t.type('minimum', -1); await t.see('Events are hidden');
    await t.button('Reset to automatic').click(); await t.type('cofactor', 20); await t.see('The negatives can split into two peaks');
    await t.type('cofactor', 900000); await t.see('Dim events can merge with negatives');
    await t.button('Reset to automatic').click();
  });
  await test('S-11 handles can be moved with the arrow keys', async () => {
    const v = await now(); await slider('Cofactor').focus(); for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    assert.ok((await t.field('cofactor')) > v.c); await t.button('Reset to automatic').click();
  });
  await test('S-12 a scale can be copied to other markers', async () => {
    await t.type('cofactor', 3100); const min = await t.field('minimum');
    await page.locator('.wa-chip').first().click(); await t.see('They change when you save');
    const name = await page.locator('.wa-chip').first().innerText();
    await t.button(/^Save and/).click();
    await page.locator('.marker__list .item', { hasText: name }).first().click();
    assert.equal(await t.field('cofactor'), 3100); assert.equal(await t.field('minimum'), min);
  });
  await test('S-13 saving walks through all markers to check', async () => {
    for (let i = 0; i < 12 && (await t.button(/^Save and/).count()); i++) await t.button(/^Save and/).click();
    await t.see('All 10 markers are ready');
    assert.equal(await page.locator('.card', { hasText: 'Check' }).filter({ hasNotText: 'Checked' }).count(), 0);
  });
  await test('S-14 a scale set by hand stays when the cells gate changes', async () => {
    await t.open('Cells'); await t.drag(page.getByLabel(/^Corner 1 of the cells gate/).first(), 40, -20); await t.quiet();
    await t.open('Scales'); await card(0).click(); assert.equal(await t.field('cofactor'), 3100);
    await t.see('Set by hand');
  });
  await test('S-15 the settings are in the exported table', async () => {
    await t.type('cut', 7777); await t.open('Plots'); await t.quiet();
    const csv = require('child_process').execFileSync('unzip', ['-p', await t.save('Export plots'), '*scales.csv']).toString().split('\n');
    assert.equal(csv.length, 1 + 2 + 10 + 1); const row = csv[3].split(',');
    assert.equal(row[2], '3100'); assert.equal(row[5], '7777');
  });
  await test('S-16 the SSC-A maximum can be changed on the dot plots and is used everywhere', async () => {
    await t.open('Scales'); assert.equal(await page.locator('#ssc-max').count(), 0, 'histograms have no SSC-A axis');
    await t.button('Dot plot with SSC-A').click(); const auto = await t.field('ssc-max');
    await t.type('ssc-max', 900000); await card(0).click(); assert.equal(await t.field('ssc-max'), 900000);
    const share = await positive();
    await t.drag(page.getByRole('slider', { name: 'SSC-A maximum' }).first(), 0, 60);
    const own = await t.field('ssc-max'); assert.ok(own < 800000); assert.equal(await positive(), share);
    await t.open('Cells'); assert.equal(await t.field('ssc-max'), own);
    await t.open('Plots'); await t.quiet();
    const csv = require('child_process').execFileSync('unzip', ['-p', await t.save('Export plots'), '*scales.csv']).toString().split('\n');
    assert.equal(Number(csv[2].split(',')[4]), own, 'the export uses it');
    await t.open('Scales'); await card(0).click(); await t.button('Automatic maximum').click(); assert.equal(await t.field('ssc-max'), auto);
  });
};
