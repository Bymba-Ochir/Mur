import { test, expect } from './fixtures';

for (const theme of ['light', 'dark']) {
  test(`feedback text and field outlines remain readable in ${theme} mode`, async ({ page }) => {
    await page.addInitScript(value => {
      localStorage.setItem('mur-theme', value);
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
    }, theme);
    await page.goto('/privacy');
    await page.locator('.legal-footer').getByRole('button', { name: 'Санал хүсэлт', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(dialog.locator('#feedback-message-hint')).toBeVisible();
    // Do not measure the hover or focus style of the initial field.
    await page.mouse.move(0, 0);
    await dialog.locator('button[type="submit"]').focus();
    const ratios = await dialog.evaluate(async root => {
      await Promise.all(root.getAnimations({ subtree: true }).map(animation => animation.finished));
      const color = (value: string) => {
        const rgb = value.match(/[\d.]+/g)?.map(Number);
        if (!rgb || rgb.length !== 3 || !value.startsWith('rgb(')) throw new Error('Expected opaque RGB: ' + value);
        return rgb;
      };
      const luminance = (value: string) => {
        const [r, g, b] = color(value).map(x => x / 255).map(x =>
          x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
        return r * 0.2126 + g * 0.7152 + b * 0.0722;
      };
      const contrast = (fg: string, bg: string) => {
        const a = luminance(fg), b = luminance(bg);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      };
      const hint = root.querySelector('#feedback-message-hint')!;
      const surface = getComputedStyle(root).backgroundColor;
      const borders = ['#feedback-message', '#feedback-category'].map(selector => {
        const field = getComputedStyle(root.querySelector(selector)!);
        return Math.min(contrast(field.borderTopColor, field.backgroundColor), contrast(field.borderTopColor, surface));
      });
      return { hint: contrast(getComputedStyle(hint).color, surface), borders };
    });
    expect(ratios.hint).toBeGreaterThanOrEqual(4.5);
    for (const ratio of ratios.borders) expect(ratio).toBeGreaterThanOrEqual(3);
  });
}
