import { draw } from './draw.js';
import { parseExclusions, parseNames, validateNames } from './participants.js';
import {
  A11Y_KEYS,
  applyA11y,
  applyTheme,
  nextTheme,
  readA11y,
  readTheme,
  saveA11y,
  saveTheme,
  themeLabel,
} from './preferences.js';
import { readState, writeState } from './store.js';

// Point d'entrée testable : tout ce qui touche au navigateur (document, stockage, hasard)
// arrive en paramètre.
export function init(doc, { storage, random }) {
  const $ = (id) => doc.getElementById(id);
  initPreferences(doc, doc.documentElement, storage);

  const names = $('names');
  const exclusions = $('exclusions');
  const alert = $('alert');
  const results = $('results');
  const list = $('draws');
  const reveal = $('reveal-dialog');
  // Le tirage n'existe que dans les écouteurs des boutons : ni dans le stockage, ni en attribut.
  const state = readState(storage);
  names.value = state.names;
  exclusions.value = state.exclusions;

  const fail = (message, field) => {
    results.hidden = true;
    alert.textContent = message;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  };

  $('draw-form').addEventListener('submit', (event) => {
    event.preventDefault();
    writeState(storage, { names: names.value, exclusions: exclusions.value });
    alert.textContent = '';
    names.removeAttribute('aria-invalid');
    exclusions.removeAttribute('aria-invalid');

    const people = parseNames(names.value);
    const problem = validateNames(people);
    if (problem !== null) return fail(problem, names);

    const parsed = parseExclusions(exclusions.value, people);
    if (parsed.invalid.length > 0) {
      return fail(
        `Paires à éviter incomprises : ${parsed.invalid.join(' ; ')}. Écrivez « Prénom - Prénom », avec deux participants de la liste.`,
        exclusions,
      );
    }

    const result = draw(people, parsed.pairs, random);
    if (result === null) {
      return fail('Aucun tirage possible avec ces paires à éviter : retirez-en une.', exclusions);
    }

    list.replaceChildren(
      ...result.map(([giver, receiver]) => {
        const item = doc.createElement('li');
        const button = doc.createElement('button');
        button.type = 'button';
        button.className = 'btn';
        button.textContent = `Voir le tirage de ${giver}`;
        button.addEventListener('click', () => {
          $('reveal-title').textContent = giver;
          $('reveal-text').textContent = `${giver} offre un cadeau à ${receiver}.`;
          reveal.showModal();
        });
        item.append(button);
        return item;
      }),
    );
    results.hidden = false;
    $('status').textContent = `Tirage effectué pour ${result.length} personnes.`;
    $('results-title').focus();
  });

  reveal.addEventListener('click', (event) => {
    if (event.target === reveal) reveal.close();
  });
}

function initPreferences(doc, root, storage) {
  const $ = (id) => doc.getElementById(id);

  let theme = readTheme(storage);
  const themeButton = $('theme');
  const showTheme = () => {
    applyTheme(root, theme);
    themeButton.setAttribute('aria-label', `Thème : ${themeLabel(theme)}`);
    themeButton.dataset.theme = theme;
  };
  showTheme();
  themeButton.addEventListener('click', () => {
    theme = nextTheme(theme);
    saveTheme(storage, theme);
    showTheme();
  });

  const pref = readA11y(storage);
  applyA11y(root, pref);
  const dialog = $('a11y-dialog');
  for (const key of A11Y_KEYS) {
    const box = dialog.querySelector(`[data-pref="${key}"]`);
    box.checked = pref[key];
    box.addEventListener('change', () => {
      pref[key] = box.checked;
      saveA11y(storage, pref);
      applyA11y(root, pref);
    });
  }
  $('a11y').addEventListener('click', () => dialog.showModal());
  // Un clic sur le fond (hors de la boîte) ferme le dialogue, comme Échap.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}
