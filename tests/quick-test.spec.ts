import { test } from '@playwright/test';
import fs from 'fs';
import csvParser from 'csv-parser';

// list of BR names to check
const brList = [
  'Fazliana Binti Mohd Noor',
  'Nurizzati Khairudin',
  'Hilmi Zikri Bin Salehuddin',
  'Ummi Faqihah Binti Mohd Faisal',
  'Thilaka AP Ratha',
  'Nur Shakirah Binti Awang Su @ Ashaari',
  'Raihan Syahirah Binti Mubaisir',
  'Mohamad Azri Bin Zamberi'
];

async function getPharmaciesFromCSV(brName: string, csvFile: string): Promise<Set<string>> {
  const pharmacies = new Set<string>();
  
  if (!fs.existsSync(csvFile)) {
    console.log(`Warning: CSV file '${csvFile}' not found. Returning empty set for ${brName}.`);
    return pharmacies;
  }
  
  return new Promise((resolve, reject) => {
    fs.createReadStream(csvFile)
      .pipe(csvParser())
      .on('data', row => {
        if (row['Pharmacy Name'] && row['BR Name'] === brName) {
          const normalizedPharmacyName = row['Pharmacy Name'].trim().replace(/\s+/g, ' ');
          pharmacies.add(normalizedPharmacyName);
        }
      })
      .on('end', () => resolve(pharmacies))
      .on('error', reject);
  });
}

test('Test First 20 Pages - Quick Validation', async ({ page }) => {
  test.setTimeout(60000);

  const totalPages = 20; // Just first 20 pages for quick validation
  const columnsPerRow = 16;
  const csvFile = 'pharmacies.csv';
  const resultCsv = 'csv_not_on_web_sample.csv';

  const brPharmacyMap: Record<string, Set<string>> = {};
  brList.forEach(br => brPharmacyMap[br] = new Set());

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

      if (pharmacyName && brName && brPharmacyMap[brName]) {
        const normalizedPharmacyName = pharmacyName.replace(/\s+/g, ' ').trim();
        brPharmacyMap[brName].add(normalizedPharmacyName);
      }
    }

    console.log(`Page ${pageNum} processed`);

    if (pageNum < totalPages) {
      const nextBtn = page.locator('button:has-text("→")');
      await nextBtn.click();
      await page.waitForLoadState('networkidle');
    }
  }

  // Compare with CSV and write output
  const outputRows: string[] = ['BR Name,Pharmacy In CSV But Not On Web'];

  for (const br of brList) {
    const webSet = brPharmacyMap[br];
    const csvSet = await getPharmaciesFromCSV(br, csvFile);

    const inCsvNotWeb = [...csvSet].filter(pharmacy => !webSet.has(pharmacy));

    for (const pharmacy of inCsvNotWeb) {
      outputRows.push(`${br},${pharmacy}`);
    }

    console.log(`${br}: ${webSet.size} on Web (first 20 pages) | ${csvSet.size} in CSV | Missing: ${inCsvNotWeb.length}`);
  }

  fs.writeFileSync(resultCsv, outputRows.join('\n'), 'utf-8');
  console.log(`Sample output saved to ${resultCsv}`);
});
