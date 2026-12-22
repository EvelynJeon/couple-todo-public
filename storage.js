const storageKey = 'couple-todo-public-data';

function read() {
  return JSON.parse(localStorage.getItem(storageKey) || 'null') || {
    items: [], food: [], movies: [], palettes: {}
  };
}

function save(state) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

export function updateItems(change) {
  const state = read();
  if (!change) return state.items;

  const {op, id, occurrence, done, scope, ...fields} = change;
  const item = state.items.find(row => row.id === id);
  const timestamp = new Date().toISOString();
  switch (op) {
    case 'task':
    case 'event':
    case 'calendar_event':
      state.items.push({id:crypto.randomUUID(), kind:op === 'task' ? 'task' : 'event',
        who:0, done:false, created_at:timestamp, ...fields});
      break;
    case 'edit_task':
    case 'edit_event':
    case 'edit_calendar_event':
      Object.assign(item, fields);
      break;
    case 'delete':
      state.items = state.items.filter(row => row.id !== id);
      break;
    case 'delete_occurrence':
      if (scope === 'following') {
        item.stops_before = [item.stops_before, occurrence].filter(Boolean).sort()[0];
      } else {
        item.skipped_dates = [...new Set([...(item.skipped_dates || []), occurrence])];
      }
      break;
    case 'done':
      Object.assign(item, {done, completed_by:done ? 0 : null, completed_at:done ? timestamp : null});
      break;
    case 'done_occurrence': {
      const dates = new Set(item.completed_dates);
      const times = item.completed_occurrences ||= {};
      if (done) {
        dates.add(occurrence);
        times[occurrence] = timestamp;
      } else {
        dates.delete(occurrence);
        delete times[occurrence];
      }
      item.completed_dates = [...dates];
      break;
    }
    default:
      throw new Error('Unknown item operation.');
  }
  save(state);
  return state.items;
}

export function foodList(change) {
  const state = read();
  if (change) {
    const {op, id, ...fields} = change;
    if (op === 'add') {
      state.food.push({id:crypto.randomUUID(), who:0, visited:false, note:'', photos:[], ...fields});
    } else if (op === 'delete') {
      state.food = state.food.filter(row => row.id !== id);
    } else {
      state.food.find(row => row.id === id).visited = fields.visited;
    }
    save(state);
  }
  return state.food.map(({photos, note, ...item}) => item);
}

export function foodDetails(id, change) {
  const state = read();
  const item = state.food.find(row => row.id === id);
  if (change) {
    if (change.op === 'save') {
      item.title = change.title;
      item.note = change.note;
      item.photos.push(...(change.images || []).map(image => ({id:crypto.randomUUID(), who:0, image})));
    } else {
      item.photos = item.photos.filter(photo => photo.id !== change.id);
    }
    save(state);
  }
  return item;
}

export function movieList(change) {
  const state = read();
  const id = change && (change.id || crypto.randomUUID());
  if (change) {
    const movie = state.movies.find(row => row.id === id);
    if (movie) Object.assign(movie, change);
    else state.movies.push({...change, id});
    save(state);
  }
  return {items:state.movies, saved_id:id};
}

export function readTheme() {
  return read().theme;
}

export function savedPalettes() {
  return read().palettes;
}

export function saveTheme(button, text, background) {
  const state = read();
  state.theme = [button, text, background];
  for (const [key, color] of Object.entries({buttons:button, text, backgrounds:background})) {
    state.palettes[key] = [color, ...(state.palettes[key] || []).filter(value => value !== color)];
  }
  save(state);
}
