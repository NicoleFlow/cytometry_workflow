// Step 4, automatic and manual compensation.
module.exports = async ({ test, t, page, assert }) => {
  const changed = () => page.locator('.wa-matrix__cell--changed').count();
  const save = async () => { await t.button('Save matrix').click(); await t.quiet(); };
  await t.start(); await t.open('Compensation');
  let stored;
  await test('K-01 the matrix stored in the file is shown and applied', async () => {
    assert.equal(await page.locator('.wa-matrix__cell').count(), 100);
    await t.see('No changes yet'); assert.ok(await t.button('Save matrix').isDisabled());
    stored = [await t.field('spill-xy'), await t.field('spill-yx')];
  });
  await test('K-02 the right handle changes x into y and stays under the pointer', async () => {
    const handle = page.locator('.wa-handle--right'), from = await handle.boundingBox();
    await t.hold(handle, 0, 40); const to = await handle.boundingBox(); await t.drop();
    assert.ok(Math.abs(to.y - from.y - 40) < 8, `${to.y - from.y}`);
    assert.ok((await t.field('spill-xy')) > stored[0]); assert.equal(await t.field('spill-yx'), stored[1]);
    assert.equal(await changed(), 1);
  });
  await test('K-03 the top handle changes y into x', async () => {
    const x = await t.field('spill-xy');
    await t.drag(page.locator('.wa-handle--top'), -40, 0);
    assert.ok((await t.field('spill-yx')) > stored[1]); assert.equal(await t.field('spill-xy'), x);
    await t.see('2 values changed');
  });
  await test('K-04 other steps say that changes are not saved, and can discard them', async () => {
    await t.open('Scales'); await t.see('Your changes to the compensation matrix are not saved');
    await t.button('Discard the changes').click(); await t.gone('Your changes to the compensation matrix are not saved');
    await t.open('Compensation'); assert.equal(await changed(), 0);
  });
  await test('K-05 a saved matrix changes the counts, for this file only', async () => {
    const spill = page.locator('#comp-x');
    await t.open('Populations'); await t.quiet(); const before = await t.tree();
    // Too little is taken away, so that kappa cells look lambda positive. Too much would leave the counts alone.
    await t.open('Compensation'); await spill.waitFor(); await t.type('spill-xy', 2); await save();
    assert.ok(await t.button('Save matrix').isDisabled());
    await t.open('Populations'); await t.quiet(); const after = await t.tree();
    const column = (list, f) => list.filter((_, i) => i % 2 === f);
    assert.notDeepEqual(column(after, 0), column(before, 0));
    await t.open('Compensation'); await page.locator('#comp-file').selectOption({ index: 1 }); assert.equal(await changed(), 0);
    await page.locator('#comp-file').selectOption({ index: 0 }); assert.equal(await t.field('spill-xy'), 2);
  });
  await test('K-06 two values, or the whole matrix, can be reset', async () => {
    await page.locator('.wa-matrix tbody tr').nth(0).locator('button').nth(1).click(); await t.type('spill-xy', 9);
    await t.see('2 values changed'); await t.button('Reset these two values').click(); await t.see('1 value changed');
    await t.button('Reset the whole matrix').click(); await t.see('No changes yet'); await save();
  });
  await test('K-07 a click in the matrix plots that pair', async () => {
    const cell = page.locator('.wa-matrix tbody tr').nth(2).locator('button').nth(5); await cell.click();
    assert.equal(await page.locator('.wa-matrix__cell[aria-pressed="true"]').count(), 2);
    const names = await t.texts('.wa-matrix thead th');
    assert.ok((await page.locator('#comp-x option:checked').innerText()).startsWith(names[3]));
    assert.ok((await page.locator('#comp-y option:checked').innerText()).startsWith(names[6]));
  });
  await test('K-08 choosing the same marker for both axes swaps them', async () => {
    const x = await page.locator('#comp-x').inputValue(), y = await page.locator('#comp-y').inputValue();
    await page.locator('#comp-x').selectOption(y);
    assert.equal(await page.locator('#comp-y').inputValue(), x);
  });
  await test('K-09 impossible values are ignored', async () => {
    const v = await t.field('spill-xy');
    for (const bad of ['200', '-50', 'abc', '']) { await t.type('spill-xy', bad); assert.equal(await t.field('spill-xy'), v, `"${bad}"`); }
  });
  await test('K-10 handles can be moved with the arrow keys', async () => {
    const v = await t.field('spill-xy'); await page.locator('.wa-handle--right').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
    assert.ok((await t.field('spill-xy')) > v);
    await t.button('Reset the whole matrix').click();
  });
  await test('K-11 the changed value is in the exported script', async () => {
    await t.type('spill-xy', 12.3); await save(); await t.open('Plots'); await t.quiet();
    assert.match(require('fs').readFileSync(await t.save('Export R script'), 'utf8'), /comp\[\[.*\]\]\[.*\] <- 0\.123\n/);
  });
};
