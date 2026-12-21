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
  await page.getByRole('button', { name: /^(Tirer au sort|Refaire un tirage)$/ }).click();
  // Un tirage déjà montré demande confirmation avant d'être refait.
  const confirm = page.getByRole('button', { name: 'Refaire le tirage' });
  if (await confirm.isVisible()) await confirm.click();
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

test('refaire un tirage montré demande confirmation, accessible au clavier', async ({ page }) => {
  await ready(page);
  await drawFor(page);
  await page.getByRole('button', { name: 'Voir le tirage de Alice' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.draw-seen:visible')).toHaveCount(1);
  await page.getByRole('button', { name: 'Refaire un tirage' }).click();
  const dialog = page.getByRole('dialog', { name: 'Refaire le tirage ?' });
  await expect(dialog).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Refaire un tirage' })).toBeFocused();
  await expect(page.locator('.draw-seen:visible')).toHaveCount(1);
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
  await expect(page.getByRole('button', { name: 'QR code de Alice' })).toBeFocused();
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
  await expect(dialog).toContainText(/Alice\s+Tu offres un cadeau à (Bob|Chloé|David)\./);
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
  expect(await page.locator('#results').innerText()).not.toContain('offres un cadeau');

  const receivers = [];
  for (const giver of names) {
    await page.getByRole('button', { name: `Voir le tirage de ${giver}` }).click();
    const text = await page.locator('#reveal-text').textContent();
    const receiver = text.replace('Tu offres un cadeau à ', '').replace('.', '');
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
    await expect(page.locator('#reveal-text')).not.toHaveText('Tu offres un cadeau à Bob.');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Voir le tirage de Bob' }).click();
    await expect(page.locator('#reveal-text')).not.toHaveText('Tu offres un cadeau à Alice.');
    await page.keyboard.press('Escape');
  }
});

// Le lien d'un participant, copié depuis la boîte du QR code (le presse-papiers est autorisé pour ce test).
async function ticketLink(page, giver) {
  await page.getByRole('button', { name: `QR code de ${giver}` }).click();
  await page.getByRole('button', { name: 'Copier le lien' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Lien copié.' })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  await page.keyboard.press('Escape');
  return link;
}

test.describe('QR code par participant', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('le lien de chaque QR code mène au tirage de cette personne, qui voit le même que l’organisateur', async ({ page, context }) => {
    await ready(page);
    // Des noms qui n'apparaissent pas dans les textes de la page (l'aide cite « Alice - Bob »).
    const names = ['Anaïs', 'Basile', 'Chloé', 'Dorian'];
    await drawFor(page, names.join('\n'));
    for (const giver of names) {
      await page.getByRole('button', { name: `Voir le tirage de ${giver}` }).click();
      const shown = (await page.locator('#reveal-text').textContent()).replace('Tu offres un cadeau à ', '').replace('.', '');
      await page.keyboard.press('Escape');

      const link = await ticketLink(page, giver);
      const guest = await context.newPage();
      // Un téléphone par participant : le stockage du contexte est partagé, il ne doit pas inscrire le suivant.
      await guest.addInitScript(() => localStorage.clear());
      await guest.goto(link);
      await expect(guest.getByRole('heading', { name: 'Ton tirage' })).toBeFocused();
      await expect(guest.getByText(`Bonjour ${giver}.`)).toBeVisible();
      await expect(guest.getByRole('textbox')).toHaveCount(0);
      await expect(guest.locator('body')).not.toContainText(shown);
      await guest.getByRole('button', { name: 'Voir mon tirage' }).click();
      await expect(guest.getByText(`Tu offres un cadeau à ${shown}.`)).toBeVisible();
      await guest.getByRole('button', { name: 'Masquer mon tirage' }).click();
      await expect(guest.locator('body')).not.toContainText(shown);
      await guest.close();
    }
  });

  test('le QR code est un vrai QR code nommé, sans texte lisible, retiré à la fermeture', async ({ page }) => {
    await ready(page);
    await drawFor(page);
    await page.getByRole('button', { name: 'QR code de Alice' }).click();
    const qr = page.getByRole('img', { name: 'QR code du tirage de Alice' });
    await expect(qr).toBeVisible();
    const box = await qr.boundingBox();
    expect(Math.abs(box.width - box.height)).toBeLessThan(1);
    expect(box.width).toBeGreaterThan(150);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('img', { name: /QR code/ })).toHaveCount(0);
    expect(await page.content()).not.toContain('#t=');
  });

  test('axe : aucune violation avec la boîte du QR code ouverte', async ({ page }) => {
    await ready(page);
    await drawFor(page);
    await page.getByRole('button', { name: 'QR code de Alice' }).click();
    await expect(page.getByRole('dialog', { name: 'QR code de Alice' })).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });

  test('clavier : la boîte du QR code garde le focus, se ferme avec Échap et le rend', async ({ page }) => {
    await ready(page);
    await drawFor(page);
    const trigger = page.getByRole('button', { name: 'QR code de Alice' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'QR code de Alice' });
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Tab');
      expect(
        await dialog.evaluate((node) => node.contains(document.activeElement) || document.activeElement === document.body),
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test.describe('page d’un participant', () => {
  const link = '/#t=WyJBbGljZSIsIkJvYiJd';

  test('axe : aucune violation, tirage masqué puis révélé', async ({ page }) => {
    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Ton tirage' })).toBeFocused();
    expect(await violations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Voir mon tirage' }).click();
    await expect(page.getByText('Tu offres un cadeau à Bob.')).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });

  test('clavier : le tirage se révèle sans souris, l’état est annoncé', async ({ page }) => {
    await page.goto(link);
    // Le focus part du titre : la touche Tab mène directement au bouton, sans repasser par les préférences.
    await page.keyboard.press('Tab');
    const toggle = page.getByRole('button', { name: 'Voir mon tirage' });
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Masquer mon tirage' })).toHaveAttribute('aria-expanded', 'true');
  });

  test('lien abîmé : message en alerte et moyen de recommencer', async ({ page }) => {
    await page.goto('/#t=abc');
    await expect(page.getByRole('alert')).toContainText('Ce lien est incomplet ou abîmé.');
    await expect(page.getByRole('link', { name: 'Faire un nouveau tirage' })).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    expect(await violations(page)).toEqual([]);
  });

  test('reflow : aucun défilement horizontal à 320 px, texte plus grand compris', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(link);
    await page.getByRole('button', { name: 'Accessibilité' }).click();
    await page.getByRole('checkbox', { name: /Texte plus grand/ }).check();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Voir mon tirage' }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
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
  for (const name of ['Apparence et accessibilité', 'Refaire un tirage', 'Voir le tirage de Alice', 'QR code de Alice']) {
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

// Mode en direct : un faux PeerJS (BroadcastChannel entre onglets du même contexte) remplace le
// service public, pour que le test ne dépende d'aucun réseau.
const FAKE_PEER = () => {
  const bus = new BroadcastChannel('fake-peer');
  const listeners = new Map();
  let counter = 0;
  bus.onmessage = ({ data }) => listeners.get(data.to)?.(data);
  window.peerjs = {
    Peer: class {
      constructor(id) {
        this.id = id ?? `g${Math.random().toString(36).slice(2)}${counter++}`;
        this.handlers = {};
        listeners.set(this.id, (m) => this.receive(m));
        setTimeout(() => this.handlers.open?.(this.id));
      }

      on(type, handler) {
        this.handlers[type] = handler;
      }

      receive(m) {
        if (m.kind === 'connect') {
          const connection = this.link(m.from);
          this.handlers.connection?.(connection);
          bus.postMessage({ to: m.from, from: this.id, kind: 'accepted' });
        } else if (m.kind === 'accepted') {
          this.outgoing.handlers.open?.();
        } else if (m.kind === 'data') {
          this.links?.get(m.from)?.handlers.data?.(m.payload);
        }
      }

      link(remote) {
        this.links ??= new Map();
        const id = this.id;
        const connection = {
          peer: remote,
          handlers: {},
          on(type, handler) {
            connection.handlers[type] = handler;
          },
          send: (payload) => bus.postMessage({ to: remote, from: id, kind: 'data', payload }),
        };
        this.links.set(remote, connection);
        return connection;
      }

      connect(remote) {
        this.outgoing = this.link(remote);
        bus.postMessage({ to: remote, from: this.id, kind: 'connect' });
        return this.outgoing;
      }

      destroy() {}
    },
  };
};

test.describe('mode en direct', () => {
  test('axe : salle ouverte, inscription, puis tirage reçu', async ({ context, page }) => {
    await context.addInitScript(FAKE_PEER);
    await ready(page);
    expect(await violations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Ouvrir une salle' }).click();
    await expect(page.getByRole('heading', { name: 'Salle ouverte' })).toBeFocused();
    expect(await violations(page)).toEqual([]);

    await expect(page.locator('#draw-form')).toBeHidden();
    const code = await page.locator('#live-code').textContent();
    const names = ['Alice', 'Bob', 'Chloé'];
    const guests = [];
    for (const name of names) {
      const guest = await context.newPage();
      // Un téléphone par participant : le stockage du contexte est partagé, il ne doit pas inscrire le suivant.
      await guest.addInitScript(() => localStorage.clear());
      await guest.goto(`/#r=${code}`);
      await guest.bringToFront();
      await expect(guest.getByRole('heading', { name: 'Rejoindre le tirage' })).toBeFocused();
      if (guests.length === 0) expect(await violations(guest)).toEqual([]);
      await guest.getByRole('textbox', { name: 'Ton prénom' }).fill(name);
      await guest.getByRole('button', { name: 'Rejoindre' }).click();
      await expect(guest.locator('#guest-status')).toContainText(`Bonjour ${name}`);
      guests.push(guest);
    }
    await expect(page.locator('#live-people li')).toHaveCount(3);
    expect(await violations(page)).toEqual([]);

    await page.getByRole('button', { name: 'Lancer le tirage' }).click();
    await expect(page.locator('#live-status')).toHaveText('Tirage envoyé à 3 personnes.');
    // Tirage lancé : plus rien à partager ni à régler, et le tirage classique reste replié.
    for (const selector of ['#live-qr', '#live-copy', '#live-exclusions', '#live-start', '#draw-form']) {
      await expect(page.locator(selector)).toBeHidden();
    }
    for (const guest of guests) {
      await guest.bringToFront();
      await expect(guest.getByRole('heading', { name: 'Ton tirage' })).toBeFocused();
      await guest.getByRole('button', { name: 'Voir mon tirage' }).click();
      await expect(guest.getByText(/Tu offres un cadeau à/)).toBeVisible();
    }
    expect(await violations(guests[0])).toEqual([]);
  });

  test('lien de salle abîmé : message en alerte et moyen de recommencer', async ({ page }) => {
    await page.goto('/#r=nope');
    await expect(page.getByRole('alert')).toContainText('Ce lien de salle est incomplet ou abîmé.');
    await expect(page.getByRole('link', { name: 'Faire un nouveau tirage' })).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });

  test('reflow : aucun défilement horizontal à 320 px, salle ouverte', async ({ context, page }) => {
    await context.addInitScript(FAKE_PEER);
    await page.setViewportSize({ width: 320, height: 640 });
    await ready(page);
    await page.getByRole('button', { name: 'Ouvrir une salle' }).click();
    await expect(page.getByRole('heading', { name: 'Salle ouverte' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
