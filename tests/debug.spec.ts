import { test } from '@playwright/test';

test('Debug Web Data Structure', async ({ page }) => {
  test.setTimeout(60000);

  // Login
  await page.goto('https://br.haleonrewards.com/adminlogin');
  await page.getByRole('textbox', { name: 'Admin ID' }).fill('HaleonBrAdmin');
  await page.getByRole('textbox', { name: 'Enter your password' }).fill('Abcd123456');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('link', { name: 'Pharmacy' }).click();

  // Wait for the page to load
  await page.waitForSelector('div.p-3.text-center >> p');
  
  // Get first page data for debugging
  const allCells = await page.locator('div.p-3.text-center >> p').all();
  console.log(`Total cells found: ${allCells.length}`);
  
  // Print first few rows to understand the structure
  for (let i = 0; i < Math.min(48, allCells.length); i++) { // First 3 rows (16 columns each)
    const cellText = await allCells[i].textContent();
    console.log(`Cell ${i} (col ${i % 16}): "${cellText?.trim()}"`);
  }
});
