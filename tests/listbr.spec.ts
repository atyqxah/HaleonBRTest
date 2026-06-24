import { test } from '@playwright/test';
import fs from 'fs';
import csvParser from 'csv-parser';

// list of BR names to check
// Note: Ensure this list matches the one used in the CSV file
const brList = [
  'Nurizzati Khairudin',
  'Hilmi Zikri Bin Salehuddin',
  'Ummi Faqihah Binti Mohd Faisal',
  'Thilaka AP Ratha',
  'Nur Shakirah Binti Awang Su @ Ashaari',
  'Mohamad Azri Bin Zamberi',
  'KHAIRUL IZANI BIN MD ARIF',
  'RAHMAH BEGAM BINTI BASIR MOHAMMED',
  'RAJES AP SHUBAS'
];

// Function to read pharmacies from CSV file for a specific BR
// This function returns a Set of pharmacy names for the given BR name
// It reads the CSV file and filters rows based on the BR name
// It uses the 'csv-parser' library to read the CSV file and extract pharmacy names
// The function returns a Promise that resolves to a Set of pharmacy names
// If the BR name is not found in the CSV, it returns an empty Set
// The CSV file is expected to have a column named 'Pharmacy Name' and 'BR Name'
async function getPharmaciesFromCSV(brName: string, csvFile: string): Promise<Set<string>> {
  const pharmacies = new Set<string>();
  
  // Check if CSV file exists
  if (!fs.existsSync(csvFile)) {
    console.log(`Warning: CSV file '${csvFile}' not found. Returning empty set for ${brName}.`);
    return pharmacies;
  }
  
  return new Promise((resolve, reject) => {
    fs.createReadStream(csvFile)
      .pipe(csvParser())
      .on('data', row => {
        if (row['Pharmacy Name'] && row['BR Name'] === brName) {
          // Normalize the pharmacy name for better matching
          const normalizedPharmacyName = row['Pharmacy Name'].trim().replace(/\s+/g, ' ');
          pharmacies.add(normalizedPharmacyName);
        }
      })
      .on('end', () => resolve(pharmacies))
      .on('error', reject);
  });
}

test('Correct Web Count & Export CSV Not on Web', async ({ page }) => {
  test.setTimeout(190000);

  const totalPages = 146;
  const columnsPerRow = 16;
  const csvFile = 'pharmacies.csv';
  const resultCsv = 'csv_not_on_web.csv';

  const brPharmacyMap: Record<string, Set<string>> = {};
  brList.forEach(br => brPharmacyMap[br] = new Set());

  // Track all BRs found on web (not just the ones in our list)
  const allWebBRs: Record<string, number> = {};

  //Login
  await page.goto('https://br.haleonrewards.com/adminlogin');
  await page.getByRole('textbox', { name: 'Admin ID' }).fill('HaleonBrAdmin');
  await page.getByRole('textbox', { name: 'Enter your password' }).fill('Abcd123456');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('link', { name: 'Pharmacy' }).click();

  //Scrape data page by page
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    // Wait for page to fully load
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

      if (pharmacyName && brName) {
        // Count all BRs found on web
        allWebBRs[brName] = (allWebBRs[brName] || 0) + 1;

        // Only add to our tracking map if it's in our BR list
        if (brPharmacyMap[brName]) {
          const normalizedPharmacyName = pharmacyName.replace(/\s+/g, ' ').trim();
          brPharmacyMap[brName].add(normalizedPharmacyName);
        }
      }
    }

    console.log(`Page ${pageNum} processed`);

    if (pageNum < totalPages) {
      // Resilient next-button handling: wait for the button, ensure it's present and enabled before clicking.
      try {
        const nextBtn = page.locator('button:has-text("→")');
        // Wait up to 5s for the button to appear; if it doesn't, assume we're at the end
        const btnCount = await nextBtn.count();
        if (btnCount === 0) {
          console.log(`Next button not found at page ${pageNum}, stopping pagination.`);
          break;
        }

        // Wait until enabled/visible
        await nextBtn.waitFor({ state: 'visible', timeout: 5000 });

        const isDisabled = await nextBtn.getAttribute('disabled');
        if (isDisabled !== null) {
          console.log(`Next button is disabled at page ${pageNum}, stopping pagination.`);
          break;
        }

        // Click and wait for navigation/network idle
        await Promise.all([
          nextBtn.click(),
          page.waitForLoadState('networkidle'),
        ]);
      } catch (err) {
        console.log(`Failed to click next button at page ${pageNum}:`, err?.message || err);
        break;
      }
    }
  }

  // Compare with CSV and write output
  const outputRows: string[] = ['BR Name,Pharmacy In CSV But Not On Web'];
  const reverseOutputRows: string[] = ['BR Name,Pharmacy On Web But Not In CSV'];

  for (const br of brList) {
    const webSet = brPharmacyMap[br];
    const csvSet = await getPharmaciesFromCSV(br, csvFile);

    const inCsvNotWeb = [...csvSet].filter(pharmacy => !webSet.has(pharmacy));
    const inWebNotCsv = [...webSet].filter(pharmacy => !csvSet.has(pharmacy));

    for (const pharmacy of inCsvNotWeb) {
      outputRows.push(`${br},${pharmacy}`);
    }

    for (const pharmacy of inWebNotCsv) {
      reverseOutputRows.push(`${br},${pharmacy}`);
    }

    console.log(` ${br}: ${webSet.size} on Web | ${csvSet.size} in CSV | Missing from Web: ${inCsvNotWeb.length} | Missing from CSV: ${inWebNotCsv.length}`);
  }

  // Display all BRs found on web
  console.log('\n=== ALL BRs FOUND ON WEB ===');
  const sortedBRs = Object.entries(allWebBRs)
    .sort(([,a], [,b]) => b - a) // Sort by count descending
    .slice(0, 20); // Show top 20

  let totalPharmacies = 0;
  sortedBRs.forEach(([brName, count], index) => {
    console.log(`${index + 1}. ${brName}: ${count} pharmacies`);
    totalPharmacies += count;
  });

  console.log(`\nTotal unique BRs found: ${Object.keys(allWebBRs).length}`);
  console.log(`Total pharmacies processed: ${totalPharmacies} (from top 20 BRs)`);
  console.log(`Grand total all pharmacies: ${Object.values(allWebBRs).reduce((sum, count) => sum + count, 0)}`);

  // Save all BR counts to a file
  const brCountRows: string[] = ['BR Name,Pharmacy Count'];
  Object.entries(allWebBRs)
    .sort(([,a], [,b]) => b - a)
    .forEach(([brName, count]) => {
      brCountRows.push(`"${brName}",${count}`);
    });

  try {
    fs.writeFileSync('all_br_counts.csv', brCountRows.join('\n'), 'utf-8');
    console.log(' All BR counts saved to all_br_counts.csv');
  } catch (error: any) {
    if (error.code === 'EBUSY') {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const brCountFile = `all_br_counts_${timestamp}.csv`;
      fs.writeFileSync(brCountFile, brCountRows.join('\n'), 'utf-8');
      console.log(` Original BR counts file was locked. Output saved to ${brCountFile}`);
    } else {
      throw error;
    }
  }

  // Try to write both files, with fallback if locked
  let outputFile = resultCsv;
  let reverseOutputFile = 'web_not_in_csv.csv';
  
  try {
    fs.writeFileSync(outputFile, outputRows.join('\n'), 'utf-8');
    console.log(` Output saved to ${outputFile}`);
  } catch (error: any) {
    if (error.code === 'EBUSY') {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      outputFile = `csv_not_on_web_${timestamp}.csv`;
      fs.writeFileSync(outputFile, outputRows.join('\n'), 'utf-8');
      console.log(` Original file was locked. Output saved to ${outputFile}`);
    } else {
      throw error;
    }
  }

  try {
    fs.writeFileSync(reverseOutputFile, reverseOutputRows.join('\n'), 'utf-8');
    console.log(` Reverse comparison saved to ${reverseOutputFile}`);
  } catch (error: any) {
    if (error.code === 'EBUSY') {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      reverseOutputFile = `web_not_in_csv_${timestamp}.csv`;
      fs.writeFileSync(reverseOutputFile, reverseOutputRows.join('\n'), 'utf-8');
      console.log(` Original reverse file was locked. Output saved to ${reverseOutputFile}`);
    } else {
      throw error;
    }
  }
});