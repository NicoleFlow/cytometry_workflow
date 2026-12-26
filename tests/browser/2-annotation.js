// Step 1, pull metadata from keywords and annotate.
module.exports = async ({ test, t, page, unzip, assert }) => {
  const heads = () => page.locator('table').nth(1).locator('thead th');
  await t.start();
  await test('A-01 no keyword is imported until it is ticked', async () => {
    assert.equal(await page.locator('.keys input:checked').count(), 0);
    await t.see('0 keywords imported');
    assert.equal(await heads().count(), 2);
  });
  await test('A-02 a ticked keyword becomes a column with one value per file', async () => {
    await page.getByLabel('Import Date').check(); await page.getByLabel('Import Case').check();
    await t.see('2 keywords imported');
    assert.deepEqual((await heads().allInnerTexts()).slice(1, 3).sort(), ['Case', 'Date']);
  });
  await test('A-03 the column goes away when the keyword is unticked', async () => {
    await page.getByLabel('Import Date').uncheck(); await t.see('1 keyword imported');
    assert.equal(await heads().count(), 3);
  });
  await test('A-04 the table says whether a keyword differs between the files', async () => {
    const row = (label) => page.locator('.keys tbody tr').filter({ has: page.getByLabel(`Import ${label}`, { exact: true }) }).innerText();
    assert.match(await row('Case'), /Different/); assert.match(await row('Panel'), /Same/);
  });
  await test('A-05 technical keywords are hidden at first and can be searched', async () => {
    const few = await page.locator('.keys tbody tr').count();
    assert.equal(await page.getByLabel('Import $TOT').count(), 0);
    await page.getByLabel('Show technical keywords').check();
    assert.ok((await page.locator('.keys tbody tr').count()) > few);
    await page.getByLabel('Find a keyword').fill('$tot');
    assert.equal(await page.getByLabel('Import $TOT').count(), 1);
    await page.getByLabel('Find a keyword').fill('nothing like this'); await t.see('No keyword matches');
    await page.getByLabel('Show technical keywords').uncheck();
    assert.equal(await page.locator('.keys tbody tr').count(), few);
  });
  await test('A-06 your own columns can be named, filled in and removed', async () => {
    await page.getByLabel(/^Group for/).nth(0).fill('Control'); await page.getByLabel(/^Group for/).nth(1).fill('Patient, "new"');
    await t.button('Add your own column').click();
    await page.getByLabel('Name of your own column').nth(1).fill('Case');       // the same name as a keyword
    await page.getByLabel(/^Case for/).first().fill('x');
    await t.button('Add your own column').click(); assert.equal(await page.getByLabel('Name of your own column').count(), 3);
    await t.button('Remove the last column').click(); assert.equal(await page.getByLabel('Name of your own column').count(), 2);
  });
  await test('A-07 the annotation is in the exported table and script', async () => {
    await t.open('Plots'); await t.quiet();
    const csv = unzip('-p', await t.save('Export plots'), '*populations.csv').split('\n');
    assert.equal(csv[0].split(',').slice(0, 4).join(), '"file","Case","Group","Case 1"');
    assert.match(csv[1], /"1","Control","x"/);
    assert.ok(csv.some((l) => l.includes('"Patient, ""new"""')));
    assert.match(require('fs').readFileSync(await t.save('Export R script'), 'utf8'), /"Group" = c\("Control", "Patient, \\"new\\""\)/);
  });
};
