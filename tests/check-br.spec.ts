import { test } from '@playwright/test';
import fs from 'fs';

test('Check Web BR Assignments', async ({ page }) => {
  test.setTimeout(60000);

  const brCounts: Record<string, number> = {};
  const brSamples: Record<string, string[]> = {};

  // Login
  await page.goto('https://br.haleonrewards.com/adminlogin');
  await page.getByRole('textbox', { name: 'Admin ID' }).fill('HaleonBrAdmin');
  await page.getByRole('textbox', { name: 'Enter your password' }).fill('Abcd123456');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('link', { name: 'Pharmacy' }).click();

  // Check first 3 pages only for speed
  for (let pageNum = 1; pageNum <= 3; pageNum++) {
    await page.waitForSelector('div.p-3.text-center >> p');
    const allCells = await page.locator('div.p-3.text-center >> p').all();
    const columnsPerRow = 16;
    const numRows = Math.ceil(allCells.length / columnsPerRow);

    for (let row = 0; row < numRows; row++) {
      const pharmacyCell = allCells[row * columnsPerRow + 2];
      const brCell = allCells[row * columnsPerRow + 15];

      const pharmacyName = (await pharmacyCell.textContent())?.trim();
      const brName = (await brCell.textContent())?.trim();

      if (pharmacyName && brName) {
        // Count BRs
        brCounts[brName] = (brCounts[brName] || 0) + 1;
        
        // Collect samples
        if (!brSamples[brName]) {
          brSamples[brName] = [];
        }
        if (brSamples[brName].length < 3) {
          brSamples[brName].push(pharmacyName);
        }
      }
    }

    if (pageNum < 3) {
      const nextBtn = page.locator('button:has-text("→")');
      await Promise.all([
        page.waitForLoadState('networkidle'),
        nextBtn.click(),
      ]);
    }
  }

  console.log('\n=== BR Assignments on Web (First 3 pages) ===');
  Object.entries(brCounts)
    .sort(([,a], [,b]) => b - a)
    .forEach(([brName, count]) => {
      console.log(`\n${brName}: ${count} pharmacies`);
      if (brSamples[brName]) {
        brSamples[brName].forEach((pharmacy, i) => {
          console.log(`  Sample ${i+1}: ${pharmacy}`);
        });
      }
    });
});
