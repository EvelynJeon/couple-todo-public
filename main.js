import {app} from './runtime.js';
import {el} from './shared.js';
import {refreshTheme} from './settings.js';
import {renderCalendar} from './calendar.js';
import {renderDashboard,renderGreeting} from './dashboard.js';
import {openPlans,renderPlans} from './plans.js';
import {openFoodMap,syncFood,refreshFoodDetails} from './food.js';
import {loadMovies} from './movies.js';
import {updateItems} from './storage.js';
import {mountAccess} from './auth.js';

const uiIcons = {
  dashboard:'M3 3h18v18H3z M9 3v18 M9 10h12',
  calendar:'M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1z M4 9h16 M8 3v4 M16 3v4',
  clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',
  person:'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M5 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2',
  partner:'M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M3 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2 M17 9h5 M19.5 6.5v5',
  people:'M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M2 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2 M17 5a4 4 0 0 1 0 7 M22 20v-2a4 4 0 0 0-3-4',
  settings:'M4 7h16 M4 12h16 M4 17h16 M8 5v4 M15 10v4 M10 15v4',
  globe:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c-5 5-5 13 0 18m0-18c5 5 5 13 0 18',
  film:'M3 4h18v16H3z M7 4v16 M17 4v16 M3 9h4 M3 15h4 M17 9h4 M17 15h4'
};
for (const element of document.querySelectorAll('[data-ui-icon]')) {
  const namespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(namespace, 'svg');
  icon.setAttribute('class', 'ui-icon');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '1.6');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  const path = document.createElementNS(namespace, 'path');
  path.setAttribute('d', uiIcons[element.dataset.uiIcon]);
  icon.append(path);
  element.prepend(icon);
}
for (const button of document.querySelectorAll('[data-trash]')) {
  button.append(el('trashIcon').content.cloneNode(true));
}
const appPanels = ['todo', 'calendar', 'plans', 'food', 'movies'];
for (const panel of appPanels) {
  el(panel + 'Tab').onclick = () => {
    for (const id of appPanels) {
      el(id).hidden = id !== panel;
      el(id + 'Tab').setAttribute('aria-pressed', id === panel);
    }
    if (panel === 'food') openFoodMap();
    if (panel === 'movies') loadMovies();
    if (panel === 'plans') openPlans();
  };
}

function render() {
  renderCalendar();
  renderDashboard();
  renderPlans(app.data.items.filter(item => item.kind === 'event'));
}

app.sync = async (change, after) => {
  const status = el('status');
  try {
    await updateItems(change);
  } catch (error) {
    status.textContent = error.message;
    status.hidden = false;
    return false;
  }
  status.hidden = true;
  after?.();
  return true;
};

mountAccess(({space, state}, changed) => {
  if (!space || !state || !changed) return;
  app.data = {me:space.seat, items:state.items};
  refreshTheme();
  render();
  if (!el('food').hidden) {
    syncFood();
    refreshFoodDetails();
  }
  if (!el('movies').hidden) loadMovies();
});

setInterval(() => {
  if (!document.hidden && !el('app').hidden) renderGreeting();
}, 15000);
