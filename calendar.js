import {app,name} from './runtime.js';
import {el,node,action,dateKey,dateFormat,normalizeAccent,occursOn,isRepeating,taskIsDone} from './shared.js';

import {openTaskEditor,taskCheckbox,taskEditButton} from './dashboard.js';
import {remove} from './dialogs.js';

const calendarPreviewLimit = 3;
const monthFormat = new Intl.DateTimeFormat('en-US', {month:'long', year:'numeric'});
let calendarMonth = new Date();
function moveMonth(offset) {
  calendarMonth = offset === 0 ? new Date() :
    new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + offset, 1);
  renderCalendar();
}
el('previousMonth').onclick = () => moveMonth(-1);
el('nextMonth').onclick = () => moveMonth(1);
el('todayMonth').onclick = () => moveMonth(0);

const monthlyEventDialog = el('monthlyEventDialog');
const monthlyEventForm = el('monthlyEventForm');
const eventColorHex = el('eventColorHex');
const eventColorPicker = el('monthlyEventColor');
let eventPalette = [];
function eventPaletteKey() {
  return 'couple-todo-public-event-colors';
}
function readEventPalette() {
  try {
    const saved = JSON.parse(localStorage.getItem(eventPaletteKey()) || '[]');
    return Array.isArray(saved)
      ? [...new Set(saved.filter(value => typeof value === 'string').map(normalizeAccent).filter(Boolean))]
      : [];
  } catch {
    return [];
  }
}
function showColorStatus(message = '') {
  const status = el('eventColorStatus');
  status.textContent = message;
  status.hidden = !message;
}
function applyEventColor(color) {
  eventColorPicker.value = color;
  eventColorHex.value = color;
  eventColorHex.setAttribute('aria-invalid', 'false');
  showColorStatus();
  updateEventPaletteSelection();
}
function updateEventPaletteSelection() {
  const color = normalizeAccent(eventColorHex.value);
  for (const button of el('eventPalette').children) {
    button.setAttribute('aria-pressed', button.dataset.color === color);
  }
  el('removeSavedEventColor').hidden = !eventPalette.includes(color);
}
function renderEventPalette() {
  const palette = el('eventPalette');
  palette.hidden = !eventPalette.length;
  palette.replaceChildren(...eventPalette.map(color => {
    const swatch = action('', () => applyEventColor(color));
    swatch.className = 'event-swatch';
    swatch.dataset.color = color;
    swatch.style.setProperty('--swatch', color);
    swatch.setAttribute('aria-label', 'Use saved color ' + color.toUpperCase());
    swatch.title = color.toUpperCase();
    return swatch;
  }));
  updateEventPaletteSelection();
}
function getEventColor() {
  const color = normalizeAccent(eventColorHex.value);
  if (color) return color;
  eventColorHex.setAttribute('aria-invalid', 'true');
  showColorStatus('Enter a HEX color such as #E65A87.');
  eventColorHex.focus();
  return null;
}
function saveEventPalette(colors, message) {
  try {
    localStorage.setItem(eventPaletteKey(), JSON.stringify(colors));
  } catch {
    showColorStatus('Could not save colors in this browser.');
    return;
  }
  eventPalette = colors;
  renderEventPalette();
  showColorStatus(message);
}
eventColorPicker.oninput = () => applyEventColor(eventColorPicker.value);
eventColorHex.oninput = () => {
  const color = normalizeAccent(eventColorHex.value);
  if (color) eventColorPicker.value = color;
  eventColorHex.setAttribute('aria-invalid', 'false');
  showColorStatus();
  updateEventPaletteSelection();
};
el('saveEventColor').onclick = () => {
  const color = getEventColor();
  if (!color) return;
  applyEventColor(color);
  saveEventPalette([...new Set([...eventPalette, color])], 'Color saved.');
};
el('removeSavedEventColor').onclick = () => {
  const color = getEventColor();
  if (color) saveEventPalette(eventPalette.filter(saved => saved !== color), 'Color removed from saved colors.');
};
let editingMonthlyEvent;
let monthlyOccurrence;
function openMonthlyEvent(item, date) {
  editingMonthlyEvent = item;
  monthlyOccurrence = date || item?.due_date;
  el('monthlyEventTitle').textContent = item ? 'Edit event' : 'Add event';
  el('deleteMonthlyEvent').hidden = !item;
  monthlyEventForm.reset();
  el('monthlyEventName').value = item?.title || '';
  el('monthlyEventDate').value = item?.due_date || date;
  el('monthlyEventRecurrence').value = item?.recurrence || 'none';
  el('monthlyEventSeriesNote').hidden = !item?.recurrence || item.recurrence === 'none';
  eventPalette = readEventPalette();
  applyEventColor(normalizeAccent(item?.color || '') || '#000000');
  renderEventPalette();
  el('monthlyEventStatus').hidden = true;
  monthlyEventDialog.showModal();
}
el('deleteMonthlyEvent').onclick = () => {
  if (!editingMonthlyEvent) return;
  remove(editingMonthlyEvent, () => monthlyEventDialog.close(), monthlyOccurrence);
};
el('cancelMonthlyEvent').onclick = () => monthlyEventDialog.close();
monthlyEventDialog.addEventListener('cancel', event => {
  if (el('saveMonthlyEvent').disabled) event.preventDefault();
});
monthlyEventForm.onsubmit = async event => {
  event.preventDefault();
  const save = el('saveMonthlyEvent');
  if (save.disabled) return;
  const values = new FormData(monthlyEventForm);
  const title = values.get('title').trim();
  const status = el('monthlyEventStatus');
  status.hidden = false;
  if (!title) {
    status.textContent = 'Enter an event name.';
    return;
  }
  const color = getEventColor();
  if (!color) { status.hidden = true; return; }
  const cancel = el('cancelMonthlyEvent');
  const deleteEvent = el('deleteMonthlyEvent');
  save.disabled = cancel.disabled = deleteEvent.disabled = true;
  status.textContent = 'Saving…';
  try {
    const date = values.get('due_date');
    const saved = await app.sync({
      op:editingMonthlyEvent ? 'edit_calendar_event' : 'calendar_event',
      id:editingMonthlyEvent?.id || null,
      title,
      due_date:date,
      color,
      recurrence:values.get('recurrence')
    }, () => {
      if (editingMonthlyEvent?.due_date === date) return;
      const [year, month] = date.split('-').map(Number);
      calendarMonth = new Date(year, month - 1, 1);
    });
    if (saved) monthlyEventDialog.close();
    else status.textContent = 'Could not save the event. Please try again.';
  } finally {
    save.disabled = cancel.disabled = deleteEvent.disabled = false;
  }
};

const calendarDayDialog = el('calendarDayDialog');
let activeCalendarDay;
let dayItemsSignature = '';
function showDayAddOptions(open) {
  el('calendarDayAddOptions').hidden = !open;
  el('calendarDayPlus').setAttribute('aria-expanded', open);
}
function openCalendarDay(date) {
  activeCalendarDay = date;
  const [year, month, day] = date.split('-').map(Number);
  el('calendarDayTitle').textContent = dateFormat.format(new Date(year, month - 1, day));
  showDayAddOptions(false);
  renderCalendarDay();
  calendarDayDialog.showModal();
}
el('closeCalendarDay').onclick = () => calendarDayDialog.close();
el('calendarDayPlus').onclick = () => showDayAddOptions(el('calendarDayAddOptions').hidden);
el('addDayTask').onclick = () => {
  showDayAddOptions(false);
  openTaskEditor(null, activeCalendarDay);
};
el('addDayEvent').onclick = () => {
  showDayAddOptions(false);
  openMonthlyEvent(null, activeCalendarDay);
};
function renderCalendarDay() {
  const items = app.data.items.filter(item => isRepeating(item)
    ? occursOn(item, activeCalendarDay) : item.due_date === activeCalendarDay);
  items.sort(compareCalendarEntries);
  const signature = JSON.stringify([activeCalendarDay, app.data.me, items]);
  if (signature === dayItemsSignature) return;
  dayItemsSignature = signature;
  const list = el('calendarDayItems');
  list.replaceChildren(...items.map(item => calendarEntry(item, activeCalendarDay, true)));
  if (!items.length) list.append(node('p', 'No tasks or events for this day.'));
}
function compareCalendarEntries(first, second) {
  const ownerOrder = item => item.who === app.data.me ? 0 : item.who === 2 ? 1 : 2;
  return ownerOrder(first) - ownerOrder(second) ||
    Number(second.kind === 'event') - Number(first.kind === 'event');
}
function calendarEntry(item, date, detailed = false) {
  const owner = name(item.who);
  if (item.kind === 'event') {
    const description = item.title + ' · ' + owner;
    const editable = detailed && item.who === app.data.me;
    const card = editable ? action('', () => openMonthlyEvent(item, date)) : node('div');
    card.className = 'calendar-task calendar-event';
    if (editable) card.setAttribute('aria-label', 'Edit event: ' + description);
    const marker = node('span', undefined, 'event-color');
    marker.setAttribute('aria-hidden', 'true');
    card.style.setProperty('--event-color', /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : '#000000');
    const label = node('span', item.title);
    if (detailed) label.append(node('small', 'Event · ' + owner));
    card.append(marker, label);
    return card;
  }
  const entry = node('div', undefined, 'calendar-task ' +
    (item.who === 2 ? 'calendar-both' : item.who === app.data.me ? 'calendar-me' : 'calendar-partner'));
  const done = taskIsDone(item, date);
  const details = node('span');
  if (detailed) {
    entry.append(taskCheckbox(item, date));
    details.append(taskEditButton(item, done, date), node('small', 'Task · ' + owner));
  } else {
    const indicator = node('span', done ? '☑' : '☐', 'calendar-task-indicator');
    indicator.setAttribute('role', 'img');
    indicator.setAttribute('aria-label', done ? 'Completed' : 'Not completed');
    entry.append(indicator);
    details.append(node('span', item.title, done ? 'calendar-task-preview-title done' : 'calendar-task-preview-title'));
  }
  entry.append(details);
  return entry;
}

function renderCalendar() {
  if (calendarDayDialog.open) renderCalendarDay();
  const grid = el('calendarGrid');
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const first = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0);
  const count = Math.ceil((first.getDay() + end.getDate()) / 7) * 7;
  const today = dateKey(new Date());
  const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const byDate = new Map();
  const repeatingItems = [];
  for (const item of app.data.items) {
    if (!item.due_date) continue;
    if (isRepeating(item)) {
      repeatingItems.push(item);
      continue;
    }
    if (!byDate.has(item.due_date)) byDate.set(item.due_date, []);
    byDate.get(item.due_date).push(item);
  }
  el('legacyCalendarLegend').hidden = ![...byDate.values()].some(items => items.some(item => item.who === 2));
  el('monthLabel').textContent = monthFormat.format(first);
  grid.replaceChildren(...weekdayLabels.map(day => node('div', day, 'calendar-weekday')));
  for (let index = 0; index < count; index++) {
    const date = new Date(year, month, index - first.getDay() + 1);
    const key = dateKey(date);
    const cell = node('div', undefined, date.getMonth() === month ? 'calendar-day' : 'calendar-day outside');
    const dayButton = action(String(date.getDate()), () => openCalendarDay(key));
    dayButton.className = 'day-add';
    dayButton.setAttribute('aria-label', 'View tasks and events for ' + dateFormat.format(date));
    if (key === today) dayButton.setAttribute('aria-current', 'date');
    cell.append(dayButton);
    const dayItems = [...(byDate.get(key) || []), ...repeatingItems.filter(item => occursOn(item, key))];
    dayItems.sort((first, second) =>
      Number(second.kind === 'event') - Number(first.kind === 'event') ||
      compareCalendarEntries(first, second));
    const hiddenCount = dayItems.length - calendarPreviewLimit;
    cell.append(...dayItems.slice(0, calendarPreviewLimit).map(item => calendarEntry(item, key)));
    if (hiddenCount > 0) {
      const more = node('span', '+' + hiddenCount + ' more', 'calendar-more');
      more.setAttribute('aria-hidden', 'true');
      dayButton.setAttribute('aria-label', dayButton.getAttribute('aria-label') + ', ' + dayItems.length + ' items');
      cell.append(more);
    }
    grid.append(cell);
  }
}

export {renderCalendar,monthlyEventDialog};
