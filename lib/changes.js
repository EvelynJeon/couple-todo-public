import {foodDetails, foodList, movieList, saveTheme, updateItems} from './board.js';

const invalid = () => { throw new Error('Check the values and try again.'); };
const string = (value, max, required = true) => (
  typeof value === 'string' && value.length <= max && (!required || value.trim()) ? value : invalid()
);
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max ? value : invalid();
const bool = value => typeof value === 'boolean' ? value : invalid();
const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return invalid();
  const parsed = new Date(value);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value ? value : invalid();
};
const id = value => typeof value === 'string' && /^[a-f\d-]{36}$/i.test(value) ? value : invalid();
const color = value => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value) ? value : invalid();
const image = value => typeof value === 'string' && value.length <= 500000 &&
  /^data:image\/jpeg;base64,[A-Za-z\d+/]+={0,2}$/.test(value) ? value : invalid();

function boardChange(change) {
  const {op} = change;
  switch (op) {
    case 'task':
    case 'edit_task':
    case 'calendar_event':
    case 'edit_calendar_event': {
      const task = op.endsWith('task');
      const recurrence = change.recurrence;
      if (!['none', 'weekly', 'monthly', 'yearly'].includes(recurrence)) return invalid();
      return {op, id:op.startsWith('edit_') ? id(change.id) : null, title:string(change.title, 140),
        due_date:task && change.due_date == null && recurrence === 'none' ? null : date(change.due_date),
        recurrence, ...(task ? {who:integer(change.who, 0, 1)} : {color:color(change.color)})};
    }
    case 'event':
    case 'edit_event': {
      const days = change.repeat_days;
      const start = integer(change.start, 0, 1439);
      if (!Array.isArray(days) || !days.length || days.length > 7) return invalid();
      return {op, id:op === 'edit_event' ? id(change.id) : null, title:string(change.title, 100),
        who:integer(change.who, 0, 1), start, end:integer(change.end, start + 1, 1440),
        repeat_days:[...new Set(days.map(day => integer(day, 0, 6)))]};
    }
    case 'delete':
      return {op, id:id(change.id)};
    case 'done':
      return {op, id:id(change.id), done:bool(change.done)};
    case 'done_occurrence':
      return {op, id:id(change.id), occurrence:date(change.occurrence), done:bool(change.done)};
    case 'delete_occurrence':
      if (!['single', 'following'].includes(change.scope)) return invalid();
      return {op, id:id(change.id), occurrence:date(change.occurrence), scope:change.scope};
    default:
      return invalid();
  }
}

export function applyChange(state, {resource, change, item}, seat) {
  if (!change || typeof change !== 'object') return invalid();
  switch (resource) {
    case 'items':
      return updateItems(state, boardChange(change), seat);
    case 'food': {
      const {op} = change;
      if (op === 'add') {
        return foodList(state, {op, title:string(change.title, 140), country:string(change.country, 100),
          location:string(change.location, 250, false)}, seat);
      }
      if (op === 'delete') return foodList(state, {op, id:id(change.id)}, seat);
      if (op === 'visited') return foodList(state, {op, id:id(change.id), visited:bool(change.visited)}, seat);
      return invalid();
    }
    case 'foodDetails': {
      if (change.op === 'delete_photo') {
        return foodDetails(state, id(item), {op:change.op, id:id(change.id)}, seat);
      }
      const photos = change.images ?? [];
      if (change.op !== 'save' || !Array.isArray(photos) || photos.length > 6) return invalid();
      return foodDetails(state, id(item), {op:change.op, title:string(change.title, 140),
        note:string(change.note, 5000, false), images:photos.map(image)}, seat);
    }
    case 'movies':
      return movieList(state, {id:change.id ? id(change.id) : null, title:string(change.title, 140),
        note:string(change.note, 5000, false), watched:bool(change.watched),
        ...(change.poster ? {poster:image(change.poster)} : {})}).saved_id;
    case 'theme':
      return saveTheme(state, ...['button', 'text', 'background'].map(key => color(change[key])));
    default:
      return invalid();
  }
}
