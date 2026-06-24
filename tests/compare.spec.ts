import { test } from '@playwright/test';
import fs from 'fs';
import csvParser from 'csv-parser';

// Function to get a sample of pharmacies from CSV for debugging
async function getSamplePharmaciesFromCSV(brName: string, csvFile: string): Promise<string[]> {
  const pharmacies: string[] = [];
  return new Promise((resolve, reject) => {
    fs.createReadStream(csvFile)
      .pipe(csvParser())
      .on('data', row => {
        if (row['Pharmacy Name'] && row['BR Name'] === brName) {
          pharmacies.push(row['Pharmacy Name'].trim().replace(/\s+/g, ' '));
        }
      })
      .on('end', () => resolve(pharmacies.slice(0, 10))) // Get first 10
      .on('error', reject);
  });
}

test('Compare Sample Data', async ({ page }) => {
  test.setTimeout(60000);

  const csvFile = 'pharmacies.csv';
  const testBR = 'Ummi Faqihah Binti Mohd Faisal'; // Based on debug output

  // Get sample from CSV
  const csvSample = await getSamplePharmaciesFromCSV(testBR, csvFile);
  console.log('Sample from CSV:');
  csvSample.forEach((pharmacy, index) => {
    console.log(`CSV ${index}: "${pharmacy}"`);
  });

  // Login and get sample from web
  await page.goto('https://br.haleonrewards.com/adminlogin');
  await page.getByRole('textbox', { name: 'Admin ID' }).fill('HaleonBrAdmin');
  await page.getByRole('textbox', { name: 'Enter your password' }).fill('Abcd123456');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('link', { name: 'Pharmacy' }).click();

  await page.waitForSelector('div.p-3.text-center >> p');
  const allCells = await page.locator('div.p-3.text-center >> p').all();
  const columnsPerRow = 16;
  const numRows = Math.ceil(allCells.length / columnsPerRow);

  console.log('Sample from Web:');
  let webSample = 0;
  for (let row = 0; row < numRows && webSample < 10; row++) {
    const pharmacyCell = allCells[row * columnsPerRow + 2];
    const brCell = allCells[row * columnsPerRow + 15];

    const pharmacyName = (await pharmacyCell.textContent())?.trim();
    const brName = (await brCell.textContent())?.trim();

    if (pharmacyName && brName === testBR) {
      const normalizedPharmacyName = pharmacyName.replace(/\s+/g, ' ').trim();
      console.log(`Web ${webSample}: "${normalizedPharmacyName}"`);
      webSample++;
    }
  }
});
