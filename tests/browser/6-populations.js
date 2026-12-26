// Step 5, the gating hierarchy and its gates.
module.exports = async ({ test, t, page, agree, near, assert }) => {
  const items = () => page.locator('.tree .item').count();
  const type = (name) => t.button(name, true).click();
  const limits = () => page.locator('.limits input').evaluateAll((a) => a.map((e) => e.value));
  await t.start(); await t.open('Populations'); await t.quiet();
  await test('P-01 a tree for the panel is suggested, following the cuts', async () => {
    assert.equal(await items(), 7);
    assert.deepEqual((await t.texts('.tree .item')).map((v) => v.split('\n')[0]), ['CD45+', 'B cells', 'Kappa+', 'Lambda+', 'CD5+ B', 'CD19-', 'T cells']);
  });
  await test('P-02 every gate type counts the same during a drag as R does afterwards', async () => {
    await t.population('Kappa+');
    for (const [name, grip] of [['Rectangle', /^Left edge/], ['Polygon', /^Corner 1,/], ['Quadrants', /^Center/], ['Range', /^Lower limit/]]) {
      await type(name); await t.hold(page.getByLabel(grip).first(), -25, 15);
      const preview = [await t.tree(), await t.gate()]; await t.drop(); await t.quiet();
      agree([await t.tree(), await t.gate()], preview, name);
    }
  });
  await test('P-03 four quadrants together hold all cells of their parent', async () => {
    await type('Quadrants');
    for (const box of await page.locator('.quads input:not(:checked)').all()) await page.locator('.quads input:not(:checked)').first().check();
    await t.quiet(); assert.equal(await page.locator('.quads input:checked').count(), 4);
    let sum = 0;
    for (const label of await page.locator('.quads label').allInnerTexts()) { await t.population(label.trim()); const [n, all] = await t.count(); sum += n; assert.ok(all); if (sum > all) break; }
    near(sum, (await t.count())[1], 0, 'sum of the quadrants');
    const n = await items(); await page.locator('.quads input').nth(3).uncheck(); await t.quiet(); assert.equal(await items(), n - 1);
  });
  await test('P-04 polygon corners can be added and removed', async () => {
    await type('Polygon'); const corners = page.getByLabel(/^Corner \d+, /), n = await corners.count();
    const files = await page.locator('.pops__gate section').count();
    await t.drag(page.getByLabel(/^Add a corner/).first(), 10, -30); await t.quiet(); assert.equal(await corners.count(), n + files);
    await corners.first().focus(); await page.keyboard.press('Delete'); await t.quiet(); assert.equal(await corners.count(), n);
    await corners.first().focus(); await page.keyboard.press('Delete'); await corners.first().focus(); await page.keyboard.press('Delete'); await t.quiet();
    assert.equal(await corners.count(), 3 * files, 'a polygon keeps three corners');
  });
  await test('P-05 a polygon keeps its cells when the scale changes', async () => {
    const before = await t.tree(), marker = (await page.locator('#pop-x option:checked').innerText()).split(' ')[0];
    await t.open('Scales'); await t.button(new RegExp(`^${marker} `)).first().click(); await t.type('cofactor', 9000);
    await t.open('Populations'); await t.quiet(); assert.deepEqual(await t.tree(), before);
  });
  await test('P-06 limits can be typed, and an empty limit is open', async () => {
    await t.population('T cells'); const input = page.locator('.limits input');
    await input.nth(0).fill('2000'); await input.nth(0).press('Enter'); await t.quiet(); const [some] = await t.count();
    await input.nth(0).fill('200'); await input.nth(0).press('Enter'); await t.quiet(); const [more, all] = await t.count(); assert.ok(more > some);
    for (let i = 0; i < 4; i++) { await input.nth(i).fill(''); await input.nth(i).press('Enter'); } await t.quiet();
    assert.equal((await t.count())[0], all);
    await input.nth(0).fill('500'); await input.nth(0).press('Enter'); await input.nth(1).fill('100'); await input.nth(1).press('Enter'); await t.quiet();
    assert.equal((await limits())[1], '', 'an upper limit below the lower one is ignored');
  });
  await test('P-07 "Start again from the cuts" goes back to the cut', async () => {
    await t.button('Start again from the cuts').click(); await t.quiet(); const v = (await limits())[0];
    const name = (await page.locator('#pop-x option:checked').innerText()).split(' ')[0];
    await t.open('Scales'); await t.button(new RegExp(`^${name} `)).first().click(); assert.equal(await page.locator('#cut').inputValue(), v);
  });
  await test('P-08 untouched gates follow a new cut, changed gates stay', async () => {
    await t.open('Populations'); await t.population('CD5+ B'); await page.locator('.limits input').nth(0).fill('4,321'); await page.locator('.limits input').nth(0).press('Enter'); await t.quiet();
    await t.open('Scales'); await t.button(/^CD5 /).first().click(); await t.type('cut', 5678);
    await t.open('Populations'); await t.quiet(); await t.population('CD5+ B'); assert.equal((await limits())[0], '4,321');
    await t.population('T cells'); assert.equal((await limits())[0], '5,678');
  });
  await test('P-09 populations can be added, renamed, deleted and restored', async () => {
    const n = await items(); await t.button(/^Add a population inside/).click(); await page.locator('#pop-name').fill('Mine'); await t.quiet(); assert.equal(await items(), n + 1);
    await t.button(/^Delete Mine/).click(); assert.equal(await items(), n);
    await t.button('Undo').click(); await t.quiet(); await page.locator('.tree .item', { hasText: 'Mine' }).waitFor();
  });
  await test('P-10 a missing or repeated name is pointed out', async () => {
    await t.population('Mine'); await page.locator('#pop-name').fill(''); await t.see('Give it a name');
    await t.button(/^Add inside Cells/).click(); await page.locator('#pop-name').fill('CD45+'); await t.see('Another population here has this name'); await t.quiet();
    await t.button(/^Delete CD45\+/).click(); await t.quiet();
    await t.population('No name'); await page.locator('#pop-name').fill('Mine'); await t.quiet();
  });
  await test('P-11 a population can move to another parent, never into itself', async () => {
    await t.population('B cells'); const options = await t.texts('#pop-parent option');
    ['B cells', 'Lambda+', 'CD5+ B'].forEach((v) => assert.ok(!options.includes(v), v));
    const [, inside] = await t.count(); await page.locator('#pop-parent').selectOption('Cells'); await t.quiet();
    assert.ok((await t.count())[1] >= inside);
  });
  await test('P-12 deleting a population also deletes what is inside, and Undo restores all', async () => {
    const n = await items(), before = await t.tree(); await t.population('B cells');
    await t.button(/^Delete B cells and the \d inside it/).click(); await t.quiet(); assert.ok((await items()) < n - 1);
    await t.button('Undo').click(); await t.quiet(); assert.equal(await items(), n); assert.deepEqual((await t.tree()).sort(), before.sort());
  });
  await test('P-13 channels can be changed, and swapped axes keep the cells', async () => {
    await t.population('T cells'); const before = await t.gate(), x = await page.locator('#pop-x').inputValue(), y = await page.locator('#pop-y').inputValue();
    await page.locator('#pop-x').selectOption(y); await t.quiet();
    assert.equal(await page.locator('#pop-y').inputValue(), x); assert.deepEqual(await t.gate(), before);
    await page.locator('#pop-x').selectOption({ label: 'FSC-A' }); await t.quiet(); assert.notDeepEqual(await t.gate(), before);
  });
  await test('P-14 a range can be drawn on a histogram', async () => {
    await t.population('CD45+'); await page.locator('#pop-y').selectOption('count'); await t.quiet();
    assert.equal(await page.locator('.pops__gate canvas').count(), 0);
    const before = await t.gate(); await t.drag(page.getByLabel(/^Lower limit/).first(), 260, 0); await t.quiet(); assert.notDeepEqual(await t.gate(), before);
  });
  await test('P-15 a gate can differ between files, or be shared again', async () => {
    await page.getByLabel(/^Use the same gate/).uncheck(); await t.drag(page.getByLabel(/^Lower limit/).nth(1), -80, 0); await t.quiet();
    let v = await limits(); assert.notEqual(v[0], v[2]);
    await page.getByLabel(/^Use the same gate/).check(); await t.quiet(); v = await limits(); assert.equal(v[0], v[2]);
  });
  await test('P-16 a gate that ends beyond the maximum of SSC-A keeps its cells', async () => {
    await t.population('CD45+'); await page.locator('#pop-y').selectOption({ label: 'SSC-A' }); await type('Rectangle');
    for (const [i, v] of [[0, ''], [2, ''], [3, 900000]]) { await page.locator('.limits input').nth(i).fill(String(v)); await page.locator('.limits input').nth(i).press('Enter'); }
    await t.quiet(); const before = await t.gate();
    await t.open('Cells'); await t.type('ssc-max', 400000); await t.open('Populations'); await t.quiet(); assert.deepEqual(await t.gate(), before);
    await t.hold(page.getByLabel(/^Top edge/).first(), 0, 60); const preview = await t.gate(); await t.drop(); await t.quiet(); agree(await t.gate(), preview);
    const v = Number((await limits())[3].replace(/,/g, '')); assert.ok(v > 200000 && v < 400000, `the edge follows the pointer: ${v}`);
    await t.open('Cells'); await t.button('Automatic maximum').click(); await t.open('Populations'); await t.quiet();
  });
  await test('P-17 the last population can be deleted and a new one started', async () => {
    for (let i = 0; i < 20 && (await items()); i++) await t.button(/^Delete /).click();
    await t.see('No populations yet'); await t.open('Plots'); await t.see('There are no populations yet'); await t.save('Export plots'); await t.save('Export R script');
    await t.open('Populations'); await t.button('Add a population inside Cells').click(); await t.quiet(); assert.equal(await items(), 1);
  });
};
