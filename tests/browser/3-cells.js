// Step 2, gate the cells on forward and side scatter.
module.exports = async ({ test, t, page, near, assert }) => {
  const share = () => t.texts('main section .num'), values = async () => (await share()).map(parseFloat);
  const corner = (i, f = 0) => page.getByLabel(new RegExp(`^Corner ${i} of the cells gate`)).nth(f);
  await t.start(); await t.open('Cells');
  let first;
  await test('C-01 a gate that leaves out debris is suggested', async () => {
    first = await share();
    (await values()).forEach((v) => assert.ok(v > 70 && v < 100, `${v} % cells`));
    await t.see('The compensation stored in each file is already applied');
  });
  await test('C-02 the numbers during a drag are the ones R counts afterwards', async () => {
    await t.hold(corner(1), 60, -20); const preview = await values(); await t.drop(); await t.quiet();
    (await values()).forEach((v, i) => near(v, preview[i], 0.11));
    assert.notDeepEqual(await share(), first);
  });
  await test('C-03 swapped axes show the same gate and the same cells', async () => {
    const before = await share();
    const xAxis = () => page.locator('.wa-plot__caption').first().innerText();
    assert.equal(await xAxis(), 'FSC-A'); await t.button('Swap axes').click(); assert.equal(await xAxis(), 'SSC-A');
    assert.deepEqual(await share(), before);
    await t.hold(corner(1), 20, -40); const preview = await values(); await t.drop(); await t.quiet();
    (await values()).forEach((v, i) => near(v, preview[i], 0.11));
    await t.button('Swap axes').click();
  });
  await test('C-04 the gate moves in all files, also when it is dragged in the second', async () => {
    const before = await values();
    await t.drag(corner(2, 1), -200, 0); await t.quiet();
    (await values()).forEach((v, i) => assert.notEqual(v, before[i]));
  });
  await test('C-05 a corner can be moved with the arrow keys', async () => {
    const before = await corner(1).boundingBox();
    await corner(1).focus(); for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await t.quiet();
    assert.ok((await corner(1).boundingBox()).x > before.x + 5);
  });
  await test('C-06 "Back to the suggested gate" brings back the first gate', async () => {
    await t.button('Back to the suggested gate').click(); await t.quiet();
    assert.deepEqual(await share(), first);
  });
  await test('C-07 all later steps count inside this gate', async () => {
    await t.open('Populations'); await t.quiet(); const all = (await t.count())[1];
    await t.open('Cells'); await t.drag(corner(1), 120, 0); await t.quiet();
    await t.open('Populations'); await t.quiet();
    assert.ok((await t.count())[1] < all);
  });
  await test('C-08 a gate without any cells does not stop the app', async () => {
    await t.open('Cells');
    await t.drag(corner(2), -2000, 0); await t.drag(corner(3), -2000, 0); await t.drag(corner(1), -2000, 0); await t.drag(corner(4), -2000, 0); await t.quiet();
    assert.ok((await values()).every((v) => v < 5));
    for (const step of ['Scales', 'Compensation', 'Populations', 'Plots']) { await t.open(step); await t.quiet(); }
    await t.save('Export plots');
    await t.open('Cells'); await t.button('Back to the suggested gate').click(); await t.quiet();
    assert.deepEqual(await share(), first);
  });
};
