import {app,name} from './runtime.js';
import {el,node,action,dateKey,shiftIsoDate,isOccurrenceVisible} from './shared.js';

import {remove} from './dialogs.js';

const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
days.forEach((day, index) => {
  const label = document.createElement('label');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.name = 'repeat_days';
  checkbox.value = index;
  checkbox.setAttribute('aria-label', day);
  label.append(checkbox, day.slice(0, 3));
  el('repeatDays').append(label);
});
function activityDays(item) {
  return item.repeat_days?.length ? item.repeat_days : [item.day];
}
function minutes(time) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}
function time(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}
el('eventForm').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const repeatDays = values.getAll('repeat_days').map(Number);
  if (!repeatDays.length) {
    el('status').hidden = false;
    el('status').textContent = 'Select at least one repeat day.';
    form.querySelector('input[name="repeat_days"]').focus();
    return;
  }
  const start = minutes(values.get('start'));
  const end = values.get('end') === '23:59' ? 1440 : minutes(values.get('end'));
  if (start >= end) {
    el('status').hidden = false;
    el('status').textContent = 'The end time must be later than the start time.';
    return;
  }
  const title = values.get('title').trim();
  if (!title) {
    el('status').hidden = false;
    el('status').textContent = 'Enter an activity name.';
    return;
  }
  app.sync({
    op:editingPlan ? 'edit_event' : 'event',
    id:editingPlan?.id || null,
    title,
    who:Number(values.get('who')),
    repeat_days:repeatDays,
    start,
    end
  }, () => setPlanEditor(false));
};
const planDayOrder = [6, 0, 1, 2, 3, 4, 5];
let planMode = 'mine';
let planScrollReady = false;
let lastPlanRender = '';
const dayMinutes = 1440;

function hourLabel(minutes) {
  if (minutes === dayMinutes) return 'Midnight';
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return (hour % 12 || 12) + (minute ? ':' + String(minute).padStart(2, '0') : '') + (hour < 12 ? ' AM' : ' PM');
}
function planRange(start, end) {
  return hourLabel(start) + ' – ' + hourLabel(end);
}
function sharedFreeTime(items) {
  const free = [];
  let cursor = 0;
  for (const item of items) {
    if (item.start > cursor) free.push([cursor, item.start]);
    cursor = Math.max(cursor, item.end);
  }
  if (cursor < dayMinutes) free.push([cursor, dayMinutes]);
  return free;
}
let editingPlan;
let planOccurrence;
function setPlanEditor(open, day, start, item, occurrence) {
  editingPlan = open ? item : undefined;
  planOccurrence = editingPlan ? occurrence : undefined;
  el('planEditorTitle').textContent = editingPlan ? 'Edit activity' : 'Add activity';
  el('deletePlan').hidden = !editingPlan;
  el('planEditor').hidden = !open;
  el('addPlan').setAttribute('aria-expanded', open);
  if (!open) return;
  const form = el('eventForm');
  form.reset();
  const fields = form.elements;
  fields.who.replaceChildren(new Option('My Week', app.data.me), new Option('Partner’s Week', 1 - app.data.me));
  fields.who.value = item?.who ?? (planMode === 'partner' ? 1 - app.data.me : app.data.me);
  if (item) {
    fields.title.value = item.title;
    fields.start.value = time(item.start);
    fields.end.value = time(Math.min(item.end, 1439));
  } else if (day !== undefined) {
    fields.start.value = time(start);
    fields.end.value = time(Math.min(start + 60, 1439));
  }
  const selectedDays = item ? activityDays(item) : day === undefined ? [] : [day];
  for (const checkbox of form.querySelectorAll('input[name="repeat_days"]')) {
    checkbox.checked = selectedDays.includes(Number(checkbox.value));
  }
  fields.title.focus();
}
el('addPlan').onclick = () => setPlanEditor(el('planEditor').hidden || Boolean(editingPlan));
el('deletePlan').onclick = () => {
  if (!editingPlan) return;
  remove(editingPlan, () => setPlanEditor(false), planOccurrence);
};
el('cancelPlan').onclick = () => setPlanEditor(false);
for (const button of document.querySelectorAll('[data-plan-mode]')) {
  button.onclick = () => {
    planMode = button.dataset.planMode;
    for (const option of document.querySelectorAll('[data-plan-mode]')) {
      option.setAttribute('aria-pressed', option === button);
    }
    renderPlans(app.data.items);
  };
}
function planBlock(tag, style, start, end, text) {
  const block = node(tag, undefined, 'plan-block ' + style);
  block.style.top = (100 * start / dayMinutes) + '%';
  block.style.height = (100 * (end - start) / dayMinutes) + '%';
  block.title = text;
  return block;
}
function placeActivities(column, items, occurrence) {
  const laneEnds = [];
  const placements = items.map(item => {
    let lane = laneEnds.findIndex(end => end <= item.start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = item.end;
    return {item, lane};
  });
  for (const {item, lane} of placements) {
    const own = item.who === app.data.me;
    const range = planRange(item.start, item.end);
    const label = item.title + ' · ' + name(item.who) + ' · ' + range;
    const block = planBlock('button', own ? 'plan-own' : 'plan-partner', item.start, item.end, label);
    block.style.left = (2 + 96 * lane / laneEnds.length) + '%';
    block.style.width = (96 / laneEnds.length) + '%';
    block.append(node('strong', item.title), node('small', name(item.who) + ' · ' + range));
    block.type = 'button';
    block.setAttribute('aria-label', 'Edit activity: ' + label);
    block.onclick = () => setPlanEditor(true, undefined, undefined, item, occurrence);
    column.append(block);
  }
}
function renderPlans(records) {
  const events = records.filter(item => item.kind === 'event' && !item.due_date);
  const now = new Date();
  const viewKey = JSON.stringify([planMode, app.data.me, dateKey(now), events]);
  if (viewKey === lastPlanRender) return;
  lastPlanRender = viewKey;
  const grid = el('week');
  const finding = planMode === 'free';
  const partnerOnly = planMode === 'partner';
  el('planMyKey').hidden = finding || partnerOnly;
  el('planPartnerKey').hidden = planMode !== 'both' && !partnerOnly;
  el('addPlan').hidden = partnerOnly;
  if (partnerOnly) setPlanEditor(false);
  el('planHint').hidden = !finding;
  el('planFreeKey').hidden = !finding;
  el('planHint').textContent = finding
    ? 'Highlighted blocks show when both schedules are open.'
    : '';
  grid.replaceChildren(node('div', undefined, 'plan-heading'));
  for (const day of planDayOrder) {
    grid.append(node('div', days[day], 'plan-heading'));
  }
  const hours = node('div', undefined, 'plan-times');
  for (let hour = 0; hour < 24; hour++) hours.append(node('div', hourLabel(hour * 60), 'plan-hour-label'));
  grid.append(hours);

  const summary = el('planFreeSummary');
  summary.hidden = !finding;
  summary.replaceChildren();
  for (const day of planDayOrder) {
    const offset = (day - (now.getDay() + 6) % 7 + 7) % 7;
    const occurrence = shiftIsoDate(dateKey(now), offset);
    const items = events.filter(item => activityDays(item).includes(day) && isOccurrenceVisible(item, occurrence))
      .sort((a, b) => a.start - b.start);
    const column = node('div', undefined, 'plan-day');
    if (!finding) {
      for (let hour = 0; !partnerOnly && hour < 24; hour++) {
        const start = hour * 60;
        const button = action('', () => setPlanEditor(true, day, start));
        button.className = 'plan-slot';
        button.setAttribute('aria-label', 'Add activity on ' + days[day] + ' at ' + hourLabel(start));
        column.append(button);
      }
      const visibleItems = planMode === 'both' ? items : items.filter(item =>
        item.who === (partnerOnly ? 1 - app.data.me : app.data.me));
      placeActivities(column, visibleItems, occurrence);
    } else {
      const ranges = sharedFreeTime(items);
      for (const [start, end] of ranges) {
        const range = planRange(start, end);
        const block = planBlock('div', 'plan-free', start, end, range);
        block.append(node('span', range));
        column.append(block);
      }
      const detail = node('p');
      detail.append(node('strong', days[day]), node('span', ranges.length === 1 && ranges[0][1] - ranges[0][0] === dayMinutes
        ? 'Free all day' : ranges.map(([start, end]) => planRange(start, end)).join(' · ') || 'No shared free time'));
      summary.append(detail);
    }
    grid.append(column);
  }
}

function openPlans() {
  if (planScrollReady) return;
  el('planScroll').scrollTop = el('week').querySelectorAll('.plan-hour-label')[8]?.offsetTop || 0;
  planScrollReady = true;
}

function invalidatePlans() {
  lastPlanRender = '';
}


export {renderPlans,openPlans,invalidatePlans};
