import { test } from '@playwright/test';
import fs from 'fs';

test('Extract KHAIRUL IZANI BIN MD ARIF Pharmacies', async ({ page }) => {
  test.setTimeout(190000);

  const totalPages = 147;
  const columnsPerRow = 16;
  const targetBR = 'KHAIRUL IZANI BIN MD ARIF';
  
  const targetBRPharmacies: string[] = [];

  //Login
  await page.goto('https://br.haleonrewards.com/adminlogin');
  await page.getByRole('textbox', { name: 'Admin ID' }).fill('HaleonBrAdmin');
  await page.getByRole('textbox', { name: 'Enter your password' }).fill('Abcd123456');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('link', { name: 'Pharmacy' }).click();

  //Scrape data page by page
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    await page.waitForSelector('div.p-3.text-center >> p', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    
    const allCells = await page.locator('div.p-3.text-center >> p').all();
    const numRows = Math.ceil(allCells.length / columnsPerRow); 

    console.log(`Page ${pageNum}: Found ${allCells.length} cells, ${numRows} rows`);

    for (let row = 0; row < numRows; row++) {
      const pharmacyCell = allCells[row * columnsPerRow + 2];
      const brCell = allCells[row * columnsPerRow + 15];

      const pharmacyName = (await pharmacyCell.textContent())?.trim();
      const brName = (await brCell.textContent())?.trim();

      if (pharmacyName && brName === targetBR) {
        const normalizedPharmacyName = pharmacyName.replace(/\s+/g, ' ').trim();
        targetBRPharmacies.push(normalizedPharmacyName);
        console.log(`Found: ${normalizedPharmacyName}`);
      }
    }

    console.log(`Page ${pageNum} processed`);

    if (pageNum < totalPages) {
      const nextBtn = page.locator('button:has-text("→")');
      await nextBtn.click();
      await page.waitForLoadState('networkidle');
    }
  }

  // Create CSV rows for KHAIRUL IZANI BIN MD ARIF
  const csvRows: string[] = ['BR Name,Pharmacy Name'];
  targetBRPharmacies.forEach(pharmacy => {
    csvRows.push(`"${targetBR}","${pharmacy}"`);
  });

  // Save to file
  const outputFile = 'khairul_izani_pharmacies.csv';
  try {
    fs.writeFileSync(outputFile, csvRows.join('\n'), 'utf-8');
    console.log(`\n=== RESULTS ===`);
    console.log(`Found ${targetBRPharmacies.length} pharmacies for ${targetBR}`);
    console.log(`Data saved to ${outputFile}`);
    console.log(`\nYou can copy these rows and add them to your main pharmacies.csv file.`);
  } catch (error: any) {
    if (error.code === 'EBUSY') {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const altOutputFile = `khairul_izani_pharmacies_${timestamp}.csv`;
      fs.writeFileSync(altOutputFile, csvRows.join('\n'), 'utf-8');
      console.log(`Original file was locked. Output saved to ${altOutputFile}`);
    } else {
      throw error;
    }
  }
});
