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
  const top = (channel, f = 0) => page.getByRole('slider', { name: `${channel} maximum` }).nth(f);
  await test('C-09 dragging the end of an axis changes its maximum in all files, not the counts', async () => {
    const before = [await t.field('fsc-max'), await t.field('ssc-max')], cells = await corner(2).boundingBox();
    await t.drag(top('FSC-A', 1), 150, 0);
    assert.ok((await t.field('fsc-max')) > 1.2 * before[0]); assert.equal(await t.field('ssc-max'), before[1]);
    assert.ok((await corner(2).boundingBox()).x < cells.x - 50, 'the gate is drawn on the new axis');
    await t.drag(top('SSC-A'), 0, 100);
    assert.ok((await t.field('ssc-max')) < 0.9 * before[1]);
    await t.quiet(); assert.deepEqual(await share(), first);
  });
  await test('C-10 the maximum can be typed, moved with the arrow keys and set back', async () => {
    await t.button('Automatic maximum').click(); const auto = await t.field('fsc-max');
    await t.type('fsc-max', '600,000'); assert.equal(await t.field('fsc-max'), 600000);
    await t.see(/lie above a maximum. They are not drawn, but they still count/);
    for (const bad of ['0', '-5', 'abc', '']) { await t.type('fsc-max', bad); assert.equal(await t.field('fsc-max'), 600000, `"${bad}"`); }
    await top('FSC-A').focus(); await page.keyboard.press('ArrowRight'); assert.equal(await t.field('fsc-max'), 606000);
    await t.button('Automatic maximum').click(); assert.equal(await t.field('fsc-max'), auto);
  });
  await test('C-11 swapped axes keep their maximum', async () => {
    await t.type('ssc-max', 700000); await t.button('Swap axes').click();
    await t.drag(top('SSC-A'), 200, 0); assert.ok((await t.field('ssc-max')) > 800000);
    await t.button('Swap axes').click(); await t.button('Automatic maximum').click();
  });
  await test('C-12 a corner beyond the end of the axis stays where it is until it is dragged', async () => {
    await t.type('fsc-max', 500000); await t.drag(corner(2), 0, -60); await t.quiet();
    await t.button('Automatic maximum').click();
    const right = (await corner(3).boundingBox()).x; assert.ok(Math.abs((await corner(2).boundingBox()).x - right) < 2);
    await t.button('Back to the suggested gate').click(); await t.quiet();
  });
};
