import {readTheme,savedPalettes,saveTheme} from './storage.js';
import {el,action,normalizeAccent} from './shared.js';

const defaultAccent = '#000000';
const defaultBackground = '#ffffff';
function accentText(hex) {
  const channels = hex.slice(1).match(/../g).map(pair => {
    const value = parseInt(pair, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? '#000' : '#fff';
}
let accent = defaultAccent;
let textHighlight = defaultAccent;
let backgroundColor = defaultBackground;
function applyTheme(buttonColor, textColor, background) {
  accent = buttonColor;
  textHighlight = textColor;
  backgroundColor = background;
  const style = document.documentElement.style;
  style.setProperty('--accent', buttonColor);
  style.setProperty('--accent-text', accentText(buttonColor));
  style.setProperty('--text-highlight', textColor);
  style.setProperty('--theme-background', background);
  style.setProperty('--theme-ink', accentText(background) === '#fff' ? '#fff' : '#202020');
}
applyTheme(accent, textHighlight, backgroundColor);
export function refreshTheme() {
  const theme = readTheme() || [defaultAccent, defaultAccent, defaultBackground];
  if (theme[0] !== accent || theme[1] !== textHighlight || theme[2] !== backgroundColor) {
    applyTheme(...theme);
  }
}
const settingsDialog = el('settingsDialog');
const accentInput = el('accentHex');
const textHighlightInput = el('textHighlightHex');
const backgroundInput = el('backgroundHex');
function showThemeError(message = '', invalidField) {
  const error = el('themeError');
  error.textContent = message;
  error.hidden = !message;
  for (const field of [accentInput, textHighlightInput, backgroundInput]) {
    field.setAttribute('aria-invalid', field === invalidField);
  }
}
el('settingsButton').onclick = () => {
  accentInput.value = accent;
  textHighlightInput.value = textHighlight;
  backgroundInput.value = backgroundColor;
  showThemeError();
  settingsDialog.showModal();
  accentInput.focus();
  try { renderSavedHighlights(savedPalettes()); } catch {}
};
el('cancelSettings').onclick = () => settingsDialog.close();
el('resetAccent').onclick = () => {
  accentInput.value = textHighlightInput.value = defaultAccent;
  backgroundInput.value = defaultBackground;
  showThemeError();
  selectHighlightSwatch();
};
accentInput.oninput = () => {
  showThemeError();
  selectHighlightSwatch();
};
textHighlightInput.oninput = backgroundInput.oninput = () => {
  showThemeError();
  selectHighlightSwatch();
};
const themePalettes = [
  {key:'buttons', group:'savedHighlights', swatches:'highlightSwatches', field:accentInput, label:'button and map color'},
  {key:'text', group:'savedTextColors', swatches:'textHighlightHexSwatches', field:textHighlightInput, label:'text highlight'},
  {key:'backgrounds', group:'savedBackgroundColors', swatches:'backgroundHexSwatches', field:backgroundInput, label:'background color'}
];
function selectHighlightSwatch() {
  for (const {swatches, field} of themePalettes) {
    const selected = normalizeAccent(field.value);
    for (const button of el(swatches).children) {
      button.setAttribute('aria-pressed', button.dataset.color === selected);
    }
  }
}
function renderSavedHighlights(palettes = {}) {
  for (const {key, group, swatches, field, label} of themePalettes) {
    const values = Array.isArray(palettes[key]) ? palettes[key] : [];
    const colors = values.filter(value => typeof value === 'string').map(normalizeAccent).filter(Boolean);
    el(swatches).replaceChildren(...colors.map(color => {
      const button = action('', () => {
        field.value = color;
        showThemeError();
        selectHighlightSwatch();
      });
      button.className = 'event-swatch';
      button.dataset.color = color;
      button.style.setProperty('--swatch', color);
      button.setAttribute('aria-label', 'Choose saved ' + label + ' ' + color.toUpperCase());
      button.title = color.toUpperCase();
      return button;
    }));
    el(group).hidden = !colors.length;
  }
  selectHighlightSwatch();
}
el('themeForm').onsubmit = async event => {
  event.preventDefault();
  const fields = [accentInput, textHighlightInput, backgroundInput];
  const labels = ['button & map highlight', 'text highlight', 'background'];
  const colors = fields.map(field => normalizeAccent(field.value));
  const invalid = colors.indexOf(null);
  if (invalid !== -1) {
    showThemeError('Enter a valid HEX color for the ' + labels[invalid] + '.', fields[invalid]);
    fields[invalid].focus();
    return;
  }
  const [button, text, background] = colors;
  try {
    await saveTheme(button, text, background);
    settingsDialog.close();
  } catch {
    showThemeError('Could not save colors. Please try again.');
  }
};
