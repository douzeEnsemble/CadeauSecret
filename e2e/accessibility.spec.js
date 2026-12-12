import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Chaque test tourne dans les deux projets (thème clair puis sombre du système, A11Y-05).
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations;
}

async function ready(page) {
  await page.goto('/');
  await expect(page.getByRole('status')).toBeAttached();
}

async function drawFor(page, names = 'Alice\nBob\nChloé\nDavid', exclusions = '') {
  await page.getByRole('textbox', { name: 'Participants' }).fill(names);
  await page.getByRole('textbox', { name: /Paires à éviter/ }).fill(exclusions);
  await page.getByRole('button', { name: 'Tirer au sort' }).click();
}

test('axe : aucune violation sur la page', async ({ page }) => {
  await ready(page);
  expect(await violations(page)).toEqual([]);
});

test('axe : aucune violation avec le résultat affiché et la boîte du tirage ouverte', async ({ page }) => {
  await ready(page);
  await drawFor(page);
  expect(await violations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Voir le tirage de Alice' }).click();
  await expect(page.getByRole('dialog', { name: 'Alice' })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test('axe : aucune violation avec une erreur affichée', async ({ page }) => {
  await ready(page);
  await drawFor(page, 'Alice\nBob');
  await expect(page.getByRole('alert')).toHaveText('Il faut au moins 3 participants.');
  expect(await violations(page)).toEqual([]);
});

test('axe : aucune violation avec le thème forcé clair puis sombre', async ({ page }) => {
  await ready(page);
  await drawFor(page);
  await page.getByRole('button', { name: 'Apparence et accessibilité' }).click();
  await page.getByRole('radio', { name: 'Clair' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await violations(page)).toEqual([]);
  await page.getByRole('radio', { name: 'Sombre' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await violations(page)).toEqual([]);
});

test('axe : aucune violation avec contraste élevé et texte plus grand', async ({ page }) => {
  await ready(page);
  await drawFor(page);
  await page.getByRole('button', { name: 'Apparence et accessibilité' }).click();
  const dialog = page.getByRole('dialog', { name: 'Apparence et accessibilité' });
  await dialog.getByRole('checkbox', { name: /Contraste élevé/ }).check();
  await dialog.getByRole('checkbox', { name: /Texte plus grand/ }).check();
  expect(await violations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  expect(await violations(page)).toEqual([]);
});

test('clavier : le lien d’évitement mène au formulaire', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Aller au formulaire' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Participants' })).toBeInViewport();
});

test('clavier : le tirage se fait sans souris et rend le focus au résultat', async ({ page }) => {
  await ready(page);
  await page.getByRole('textbox', { name: 'Participants' }).focus();
  await page.keyboard.type('Alice');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Bob');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Chloé');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Tirer au sort' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Résultat du tirage' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Voir le tirage de Alice' })).toBeFocused();
});

test('clavier : la boîte du tirage garde le focus, se ferme avec Échap et le rend', async ({ page }) => {
  // Le reste de la page est inerte : le focus reste dans la boîte ou sort vers le navigateur
  // (document.body), jamais sur un contrôle de la page derrière.
  await ready(page);
  await drawFor(page);
  const trigger = page.getByRole('button', { name: 'Voir le tirage de Alice' });
  await trigger.focus();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Alice' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/Alice\s+Alice offre un cadeau à (Bob|Chloé|David)\./);
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Tab');
    expect(
      await dialog.evaluate(
        (node) => node.contains(document.activeElement) || document.activeElement === document.body,
      ),
    ).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('clavier : la boîte d’accessibilité garde le focus, se ferme avec Échap et le rend', async ({ page }) => {
  await ready(page);
  const trigger = page.getByRole('button', { name: 'Apparence et accessibilité' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Apparence et accessibilité' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('clavier : le bouton Fermer et un clic sur le fond ferment la boîte', async ({ page }) => {
  await ready(page);
  const trigger = page.getByRole('button', { name: 'Apparence et accessibilité' });
  const dialog = page.getByRole('dialog', { name: 'Apparence et accessibilité' });
  await trigger.click();
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();
  await trigger.click();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
});

test('tirage : chacun offre à une autre personne, chacun reçoit une fois, aucune fuite dans la page', async ({ page }) => {
  await ready(page);
  const names = ['Alice', 'Bob', 'Chloé', 'David'];
  await drawFor(page, names.join('\n'));
  await expect(page.getByRole('status')).toHaveText('Tirage effectué pour 4 personnes.');
  expect(await page.locator('#results').innerText()).not.toContain('offre un cadeau');

  const receivers = [];
  for (const giver of names) {
    await page.getByRole('button', { name: `Voir le tirage de ${giver}` }).click();
    const text = await page.locator('#reveal-text').innerText();
    const receiver = text.replace(`${giver} offre un cadeau à `, '').replace('.', '');
    expect(receiver).not.toBe(giver);
    receivers.push(receiver);
    await page.keyboard.press('Escape');
    expect(await page.locator('#results').innerText()).not.toContain(receiver + '.');
  }
  expect(receivers.toSorted()).toEqual(names.toSorted());
});

test('tirage : une paire à éviter n’est jamais tirée', async ({ page }) => {
  await ready(page);
  for (let i = 0; i < 6; i += 1) {
    await drawFor(page, 'Alice\nBob\nChloé\nDavid', 'Alice - Bob');
    await page.getByRole('button', { name: 'Voir le tirage de Alice' }).click();
    await expect(page.locator('#reveal-text')).not.toHaveText('Alice offre un cadeau à Bob.');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Voir le tirage de Bob' }).click();
    await expect(page.locator('#reveal-text')).not.toHaveText('Bob offre un cadeau à Alice.');
    await page.keyboard.press('Escape');
  }
});

test('mémoire : la liste saisie survit au rechargement, pas le résultat', async ({ page }) => {
  await ready(page);
  await drawFor(page, 'Alice\nBob\nChloé');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Participants' })).toHaveValue('Alice\nBob\nChloé');
  await expect(page.locator('#results')).toBeHidden();
});

test('erreurs : annoncées, liées au champ, focus sur le champ fautif, saisie conservée', async ({ page }) => {
  await ready(page);
  await expect(page.getByRole('alert')).toBeAttached();
  await drawFor(page, 'Alice\nBob\nChloé', 'Alice - Zoé');
  await expect(page.getByRole('alert')).toContainText('Paires à éviter incomprises : Alice - Zoé.');
  const exclusions = page.getByRole('textbox', { name: /Paires à éviter/ });
  await expect(exclusions).toHaveAttribute('aria-invalid', 'true');
  await expect(exclusions).toBeFocused();
  await expect(exclusions).toHaveValue('Alice - Zoé');
  await expect(page.getByRole('textbox', { name: 'Participants' })).toHaveValue('Alice\nBob\nChloé');
});

test('statut : la région est présente dès le chargement et annonce le tirage', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toBeAttached();
  await drawFor(page);
  await expect(page.getByRole('status')).toHaveText('Tirage effectué pour 4 personnes.');
});

test('reflow : aucun défilement horizontal de la page à 320 px, résultat affiché', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ready(page);
  await drawFor(page, 'Alice\nBob\nChloé\nDavid\nEmma\nFarid\nGabrielle\nHippolyte');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(await violations(page)).toEqual([]);
});

test('reflow : texte plus grand à 320 px, la page ne défile toujours pas en horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ready(page);
  await drawFor(page);
  await page.getByRole('button', { name: 'Apparence et accessibilité' }).click();
  await page.getByRole('checkbox', { name: /Texte plus grand/ }).check();
  await page.keyboard.press('Escape');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('cibles : les boutons principaux font au moins 44 px', async ({ page }) => {
  await ready(page);
  await drawFor(page);
  for (const name of ['Apparence et accessibilité', 'Tirer au sort', 'Voir le tirage de Alice']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});

test('mouvement : « réduire les animations » coupe les transitions', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Apparence et accessibilité' }).click();
  await page.getByRole('checkbox', { name: /Réduire les animations/ }).check();
  await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', '');
  const duration = await page
    .getByRole('button', { name: 'Apparence et accessibilité' })
    .evaluate((node) => getComputedStyle(node).transitionDuration);
  expect(duration).toBe('0s');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('mouvement : prefers-reduced-motion du système est respecté', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('structure : une langue, un titre de page, un seul h1, des repères', async ({ page }) => {
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page).toHaveTitle(/CadeauSecret/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('contentinfo')).toHaveCount(1);
});
