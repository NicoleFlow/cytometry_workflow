// Step 1, load files.
module.exports = async ({ test, t, page, examples, odd, assert }) => {
  await test('F-01 steps 2 to 6 stay closed until files are loaded', async () => {
    await page.locator('.wa-stepnav a', { hasText: 'Scales' }).click({ force: true });
    await t.see('Drop FCS files here');
    assert.equal(await page.locator('.wa-stepnav a[aria-disabled="true"]').count(), 5);
  });
  await test('F-02 the synthetic files load with one click', async () => {
    await t.button('Try it with the synthetic files').click(); await t.settle(2);
    await t.see('2 files loaded, both with the same 10 markers');
  });
  await test('F-03 your own files replace the synthetic ones', async () => {
    await t.pick([odd('Tube 1.fcs')]); await t.settle(1);
    assert.deepEqual(await t.loaded(), ['Tube 1']);
  });
  await test('F-04 a file chosen later is added to the open ones', async () => {
    await t.add([odd('Tube 2.fcs')], 2); await t.add([odd('Tube 3.fcs')], 3);
    assert.deepEqual(await t.loaded(), ['Tube 1', 'Tube 2', 'Tube 3']);
  });
  await test('F-05 a single file can be removed and added again', async () => {
    await t.button('Remove Tube 2').click(); await t.settle(2);
    assert.deepEqual(await t.loaded(), ['Tube 1', 'Tube 3']);
    await t.add([odd('Tube 2.fcs')], 3);
  });
  await test('F-06 "Remove all" goes back to the start', async () => {
    await t.button('Remove all').click(); await t.see('Try it with the synthetic files');
    assert.equal(await page.locator('.wa-stepnav a[aria-disabled="true"]').count(), 5);
  });
  await test('F-07 several files can be chosen at once', async () => {
    const chooser = await t.pick([1, 2, 3, 4, 5].map((i) => odd(`Tube ${i}.fcs`))); await t.settle(5);
    assert.ok(chooser.isMultiple());
    await t.see('5 files loaded, all with the same 10 markers');
  });
  await test('F-08 every step shows all five files', async () => {
    await t.open('Cells'); assert.equal(await page.locator('main section').count(), 5);
    await t.open('Scales'); await page.locator('.card').first().click(); assert.equal(await page.locator('.marker__plots section').count(), 5);
    await t.open('Compensation'); assert.equal(await page.locator('#comp-file option').count(), 5);
    await t.open('Populations'); await t.quiet(); assert.equal(await page.locator('.pops__gate section').count(), 5);
    await t.open('Plots'); await t.quiet(); assert.equal(await page.locator('main section').count(), 5);
    await t.open('Files');
  });
  await test('F-09 several files can be dropped, and dropped files are added', async () => {
    await t.empty();
    await t.dropFiles([odd('Tube 1.fcs'), odd('Tube 2.fcs')]); await t.settle(2);
    await t.dropFiles([odd('Tube 3.fcs')]); await t.settle(3);
  });
  await test('F-10 a file that is open is not loaded twice', async () => {
    await t.pick([odd('Tube 1.fcs')]); await t.refused('Tube 1.fcs is already loaded', 3);
    await t.pick([odd('Tube 1.fcs'), odd('Tube 2.fcs')]); await t.refused('These files are already loaded', 3);
    await t.add([odd('Tube 1.fcs'), odd('Tube 4.fcs')], 4);
  });
  await test('F-11 another sample with the same file name gets a number', async () => {
    await t.add([odd('other folder/Tube 1.fcs')], 5);
    assert.ok((await t.loaded()).includes('Tube 1 (2)'));
  });
  await test('F-12 a file that can\'t be used is explained, and the open files stay', async () => {
    await t.pick([odd('broken.fcs')]); await t.refused('broken.fcs is not a valid FCS file', 5);
    await t.pick([odd('cut off.fcs')]); await t.refused('cut off.fcs could not be read', 5);
    await t.dropFiles([odd('wrong type.lmd')]); await t.refused(/reads FCS files.*wrong type\.lmd/, 5);
    await t.pick([odd('no side scatter.fcs')]); await t.refused('no side scatter.fcs has no SSC channel', 5);
    await t.pick([odd('missing channel.fcs')]); await t.refused(/missing channel\.fcs differs from Tube 1\.fcs: it has no FL3-A/, 5);
  });
  await test('F-13 a missing Time channel or another channel order is no problem', async () => {
    await t.add([odd('no time.fcs'), odd('other order.fcs')], 7);
    await t.open('Cells');
    const share = await t.texts('main section .num');
    assert.equal(share[5], share[1]); assert.equal(share[6], share[1]);
    await t.open('Files');
  });
  await test('F-14 another marker on the same channel is pointed out', async () => {
    assert.equal(await page.getByText('The files name their markers differently').count(), 0);
    await t.add([odd('other panel.fcs')], 8);
    await t.see(/other panel\.fcs: CD99 instead of CD10/);
    await t.button('Remove other panel').click(); await t.settle(7);
    await t.gone('The files name their markers differently');
  });
  await test('F-15 capital letters and special characters in file names work', async () => {
    await t.empty();
    await t.add([odd('CAPITALS.FCS'), odd('100% it\'s "odd" & (long), #1.fcs')], 2);
    await t.open('Plots'); await t.quiet(); await t.save('Export plots'); await t.save('Export R script'); await t.open('Files');
  });
  await test('F-16 a file with one event, or without a matrix, can be used', async () => {
    await t.add([odd('one event.fcs')], 3); await t.add([odd('no matrix.fcs')], 4);
    await t.open('Cells'); await t.see('1 of 4 files have no stored compensation');
    for (const step of ['Scales', 'Compensation', 'Populations', 'Plots', 'Files']) { await t.open(step); await t.quiet(); }
  });
  await test('F-17 with more than 100,000 events the plots use a sample and the counts use all', async () => {
    await t.empty();
    await t.add([odd('150000 events.fcs')], 1);
    await t.open('Cells'); await t.see('The plots show 100,000 events per file, the counts use all of them');
    await t.open('Populations'); await t.quiet();
    assert.ok((await t.count())[1] > 130000);
    await t.open('Files');
  });
  await test('F-18 what was set before stays when a file is added', async () => {
    await t.empty();
    await t.add([examples[0]], 1);
    await page.getByLabel('Import Date').check();
    await page.getByLabel(/^Group for/).first().fill('A');
    await t.open('Cells'); await t.drag(page.getByLabel(/^Corner 1 of the cells gate/).first(), 40, -20); await t.quiet();
    const share = (await t.texts('main section .num'))[0]; await t.type('fsc-max', 1500000);
    await t.open('Scales'); await page.locator('.card').first().click(); await t.type('cofactor', '2,500');
    await t.open('Compensation'); await t.type('spill-xy', 7); await t.button('Save matrix').click(); await t.quiet();
    await t.open('Populations'); await t.quiet();
    await t.button(/^Add a population inside/).click(); await page.locator('#pop-name').fill('Mine'); await t.quiet();
    const before = await t.tree();
    await t.open('Files'); await t.add([examples[1]], 2);
    assert.ok(await page.getByLabel('Import Date').isChecked());
    assert.deepEqual(await page.getByLabel(/^Group for/).evaluateAll((a) => a.map((e) => e.value)), ['A', '']);
    await t.open('Cells'); assert.equal((await t.texts('main section .num'))[0], share); assert.equal(await t.field('fsc-max'), 1500000);
    await t.open('Scales'); await page.locator('.card').first().click(); assert.equal(await t.field('cofactor'), 2500);
    await t.open('Compensation'); assert.equal(await t.field('spill-xy'), 7);
    await page.locator('#comp-file').selectOption({ index: 1 }); assert.notEqual(await t.field('spill-xy'), 7);
    await t.open('Populations'); await t.quiet(); await page.locator('.tree .item', { hasText: 'Mine' }).waitFor();
    assert.equal((await t.tree()).length, 2 * before.length);
    await t.open('Plots'); await t.quiet(); await t.save('Export plots');
  });
};
