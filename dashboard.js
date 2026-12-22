import {app,name,partnerName} from './runtime.js';
import {el,node,action,dateKey,occursOn,isRepeating,nextTaskDate,taskIsDone} from './shared.js';

import {remove} from './dialogs.js';

const dashboardDateFormat = new Intl.DateTimeFormat('en-US', {weekday:'long', month:'long', day:'numeric'});
function greetingFor(hour) {
  const period = hour < 5 || hour >= 22 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  return 'Good ' + period;
}
function renderGreeting(now = new Date()) {
  const date = el('dashboardDate');
  date.dateTime = dateKey(now);
  date.textContent = dashboardDateFormat.format(now);
  el('dashboardGreeting').textContent = greetingFor(now.getHours());
}
el('taskForm').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const dueDate = values.get('due_date');
  const recurrence = values.get('recurrence');
  if (!dueDate && recurrence !== 'none') {
    el('status').hidden = false;
    el('status').textContent = 'Choose a due date for a repeating task.';
    el('taskDueDate').focus();
    return;
  }
  app.sync({
    op:'task',
    title:values.get('title'),
    who:Number(values.get('who')),
    due_date:dueDate || null,
    recurrence
  }, () => {
    form.reset();
    el('taskOptions').open = false;
  });
};
const editTaskDialog = el('editTaskDialog');
const editTaskForm = el('editTaskForm');
let editingTask;
let taskOccurrence;
function showEditStatus(message = '') {
  const status = el('editTaskStatus');
  status.textContent = message;
  status.hidden = !message;
}
function taskEditButton(item, done = item.done, occurrence) {
  const button = action(item.title, () => openTaskEditor(item, occurrence));
  button.className = done ? 'task-title-button done' : 'task-title-button';
  button.setAttribute('aria-label', 'Edit task: ' + item.title);
  return button;
}
function openTaskEditor(item, occurrence) {
  editingTask = item;
  taskOccurrence = occurrence || item?.due_date;
  el('editTaskHeading').textContent = item ? 'Edit task' : 'Add task';
  el('saveEditTask').textContent = item ? 'Save changes' : 'Add task';
  el('deleteEditTask').hidden = !item;
  el('editTaskTitle').value = item?.title || '';
  const seats = [app.data.me, 1 - app.data.me];
  if (item?.who === 2) seats.push(2);
  el('editTaskWho').replaceChildren(...seats.map(seat => new Option(name(seat), seat)));
  el('editTaskWho').value = String(item?.who ?? app.data.me);
  el('editTaskDue').value = item ? item.due_date || '' : occurrence || '';
  el('editTaskRecurrence').value = item?.recurrence || 'none';
  el('editTaskSeriesNote').hidden = !item || !isRepeating(item);
  showEditStatus();
  editTaskDialog.showModal();
}
el('cancelEditTask').onclick = () => editTaskDialog.close();
el('deleteEditTask').onclick = () => {
  if (!editingTask) return;
  remove(editingTask, () => editTaskDialog.close(), taskOccurrence);
};
editTaskDialog.addEventListener('cancel', event => {
  if (el('saveEditTask').disabled) event.preventDefault();
});
editTaskForm.onsubmit = async event => {
  event.preventDefault();
  if (el('saveEditTask').disabled) return;
  const values = new FormData(editTaskForm);
  const title = values.get('title').trim();
  if (!title) {
    showEditStatus('Enter a task title.');
    return;
  }
  const dueDate = values.get('due_date');
  const recurrence = values.get('recurrence');
  if (!dueDate && recurrence !== 'none') {
    showEditStatus('Choose a due date for a repeating task.');
    el('editTaskDue').focus();
    return;
  }
  const save = el('saveEditTask');
  const cancel = el('cancelEditTask');
  const deleteTask = el('deleteEditTask');
  save.disabled = cancel.disabled = deleteTask.disabled = true;
  showEditStatus('Saving…');
  try {
    const updated = await app.sync({
      op:editingTask ? 'edit_task' : 'task',
      id:editingTask?.id || null,
      title,
      who:Number(values.get('who')),
      due_date:dueDate || null,
      recurrence
    });
    if (updated) editTaskDialog.close();
    else showEditStatus('Could not save changes. Please try again.');
  } finally {
    save.disabled = cancel.disabled = deleteTask.disabled = false;
  }
};
function taskCheckbox(item, date) {
  const repeating = isRepeating(item);
  const done = taskIsDone(item, date);
  const check = node('input');
  check.type = 'checkbox';
  check.checked = done;
  check.setAttribute('aria-label', item.title + ' completed' + (repeating ? ' for ' + date : ''));
  check.onchange = async () => {
    const updated = await app.sync(repeating
      ? {op:'done_occurrence', id:item.id, occurrence:date, done:check.checked}
      : {op:'done', id:item.id, done:check.checked});
    if (!updated) check.checked = done;
  };
  return check;
}
function compareTaskDueDates(first, second) {
  if (!first.due_date) return second.due_date ? 1 : 0;
  if (!second.due_date) return -1;
  return first.due_date.localeCompare(second.due_date);
}
function dueCountdown(dueDate, today) {
  if (!dueDate) return {text:'No due date', late:false};
  // Compare calendar dates so a daylight saving time change does not affect the count.
  const daysLeft = (Date.parse(dueDate) - Date.parse(today)) / 86400000;
  if (daysLeft === 0) return {text:'Due today', late:false};
  const days = Math.abs(daysLeft);
  const unit = days === 1 ? 'day' : 'days';
  return {text:days + ' ' + unit + (daysLeft < 0 ? ' overdue' : ' left'), late:daysLeft < 0};
}
const taskArchiveDialog = el('taskArchiveDialog');
const taskArchiveThreshold = 3 * 86400000;
function completionAge(timestamp, now) {
  const completed = Date.parse(timestamp);
  return Number.isFinite(completed) ? Math.max(0, now - completed) : null;
}
function completedUndatedAge(item, now) {
  return item.kind === 'task' && !item.due_date && item.done
    ? completionAge(item.completed_at, now) : null;
}
function visibleDashboardTaskRows(item, today, now) {
  const isRecent = timestamp => {
    const age = completionAge(timestamp, now);
    return age !== null && age < taskArchiveThreshold;
  };
  if (!isRepeating(item)) {
    return !item.done || isRecent(item.completed_at) ? [{item, due_date:item.due_date}] : [];
  }

  const upcoming = nextTaskDate(item, today);
  const rows = upcoming && !taskIsDone(item, upcoming) ? [{item, due_date:upcoming}] : [];
  for (const date of item.completed_dates || []) {
    if (isRecent(item.completed_occurrences?.[date]) && occursOn(item, date)) {
      rows.push({item, due_date:date});
    }
  }
  return rows;
}
function completionOwner(item) {
  if (item.completed_by === app.data.me) return 'me';
  if (item.completed_by === 0 || item.completed_by === 1) return partnerName() || 'the other person';
  return 'unknown';
}
function renderTaskArchive(now = Date.now()) {
  const archived = app.data.items.filter(item => {
    const age = completedUndatedAge(item, now);
    return age !== null && age >= taskArchiveThreshold;
  }).sort((first, second) => Date.parse(second.completed_at) - Date.parse(first.completed_at));
  const list = el('taskArchiveItems');
  list.replaceChildren();
  if (!archived.length) {
    list.append(node('p', 'No archived tasks yet.'));
    return;
  }
  for (const owner of [...new Set(archived.map(completionOwner))].sort((a, b) => Number(b === 'me') - Number(a === 'me'))) {
    const group = node('div', undefined, 'task-archive-group');
    group.append(node('h3', 'Completed by ' + owner));
    for (const item of archived.filter(task => completionOwner(task) === owner)) {
      const row = node('div', undefined, 'row');
      row.append(node('span', item.title, 'task-archive-title done'),
        node('small', dashboardDateFormat.format(new Date(item.completed_at)), 'task-archive-date'));
      group.append(row);
    }
    list.append(group);
  }
}
el('openTaskArchive').onclick = () => {
  renderTaskArchive();
  taskArchiveDialog.showModal();
};
el('closeTaskArchive').onclick = () => taskArchiveDialog.close();

function renderDashboard() {
  const select = el('taskForm').elements.who;
  const mine = String(app.data.me);
  const partner = String(1 - app.data.me);
  if (select.options[0]?.value !== mine) {
    select.replaceChildren(new Option('Me', mine), new Option(name(Number(partner)), partner));
  }
  const now = new Date();
  const today = dateKey(now);
  const tasks = app.data.items.filter(item => item.kind === 'task')
    .flatMap(item => visibleDashboardTaskRows(item, today, now.getTime()))
    .sort((first, second) =>
      Number(Boolean(taskIsDone(first.item, first.due_date))) - Number(Boolean(taskIsDone(second.item, second.due_date))) ||
      compareTaskDueDates(first, second));
  const groups = [
    {who:app.data.me, list:'myTasks', count:'myTaskCount'},
    {who:1 - app.data.me, list:'partnerTasks', count:'partnerTaskCount'}
  ];
  for (const group of groups) {
    const assigned = tasks.filter(({item}) => item.who === group.who || item.who === 2);
    el(group.count).textContent = assigned.length + (assigned.length === 1 ? ' task' : ' tasks');
    el(group.list).replaceChildren(...assigned.map(({item, due_date}) => {
      const row = node('div', undefined, 'row');
      const check = taskCheckbox(item, due_date);
      const details = node('div', undefined, 'task-details');
      details.append(taskEditButton(item, check.checked, due_date));
      if (due_date) details.append(node('small', due_date));
      if (item.who === 2) details.append(node('small', 'Both of us'));
      const due = dueCountdown(due_date, today);
      const status = check.checked
        ? (isRepeating(item) ? 'Completed' : 'Completed by ' + completionOwner(item))
        : due.text;
      const countdown = node('small', status, due.late ? 'task-countdown is-late' : 'task-countdown');
      row.append(check, details, countdown);
      return row;
    }));
    if (!assigned.length) el(group.list).append(node('p', 'No tasks yet.', 'task-empty'));
  }
  if (taskArchiveDialog.open) renderTaskArchive(now.getTime());
}


export {renderGreeting,renderDashboard,editTaskDialog,openTaskEditor,taskEditButton,taskCheckbox};
