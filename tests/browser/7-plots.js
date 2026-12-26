// Step 6, plots and export.
const fs = require('fs');
const path = require('path');
module.exports = async ({ test, t, page, unzip, near, assert }) => {
  await t.start();
  let tree, names;
  await test('E-01 one plot per gate and file', async () => {
    await t.open('Populations'); await t.quiet(); tree = await t.tree(); names = (await t.texts('.tree .item')).map((v) => v.split('\n')[0]);
    await t.open('Plots'); await t.quiet();
    assert.equal(await page.locator('figure').count(), 2 * (await page.locator('.wa-chip').count()));
  });
  await test('E-02 the plots show the counts of the Populations step', async () => {
    const text = (await t.texts('figure figcaption')).join(' ');
    names.forEach((n, i) => assert.ok(text.includes(`${n} ${tree[2 * i]}`), `${n} ${tree[2 * i]}`));
  });
  await test('E-03 the zip file has every plot of every file and two tables', async () => {
    const zip = await t.save('Export plots'); assert.equal(path.basename(zip), 'cytometry plots.zip');
    const list = unzip('-Z1', zip).trim().split('\n');
    assert.equal(list.filter((f) => f.endsWith('.png')).length, 2 * (1 + (await page.locator('.wa-chip').count())));
    const rows = unzip('-p', zip, '*populations.csv').trim().split('\n').slice(1).map((r) => r.replace(/"/g, '').split(','));
    assert.equal(rows.length, 2 * (1 + names.length));
    names.forEach((n, i) => near(parseFloat(rows.find((r) => r.includes(n)).pop()), parseFloat(tree[2 * i]), 0.11, n));
  });
  await test('E-04 a plot that is switched off is left out', async () => {
    const n = await page.locator('figure').count(); await page.locator('.wa-chip').first().click(); assert.equal(await page.locator('figure').count(), n - 2);
    assert.equal(unzip('-Z1', await t.save('Export plots')).split('\n').filter((f) => f.endsWith('.png')).length, n);
    await page.locator('.wa-chip').first().click();
  });
  await test('E-05 the script names all files and populations', async () => {
    const file = await t.save('Export R script'); assert.equal(path.basename(file), 'cytometry analysis.R');
    const code = fs.readFileSync(file, 'utf8'); names.forEach((n) => assert.ok(code.includes(`"${n}"`), n));
    assert.ok(code.includes('load_cytoset_from_fcs'));
  });
  await test('E-06 population names with special characters and long names can be exported', async () => {
    await t.open('Populations'); await t.population('T cells'); await page.locator('#pop-name').fill(`50% "T/NK": ä <b> ${'very long '.repeat(30)}`); await t.quiet();
    await t.open('Plots'); await t.quiet(); await t.save('Export plots'); await t.save('Export R script');
  });
  await test('E-07 at the width of a phone no page is wider than the screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const step of ['Files', 'Cells', 'Scales', 'Compensation', 'Populations', 'Plots']) {
      await t.open(step); await t.quiet();
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, step);
    }
  });
};
