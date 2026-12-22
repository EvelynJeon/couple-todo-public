export function updateItems(state, change, seat) {
  if (!change) return state.items;

  const {op, id, occurrence, done, scope, ...fields} = change;
  const item = state.items.find(row => row.id === id);
  if (id && !item) throw new Error('Item no longer exists.');
  const timestamp = new Date().toISOString();
  switch (op) {
    case 'task':
    case 'event':
    case 'calendar_event':
      state.items.push({id:crypto.randomUUID(), kind:op === 'task' ? 'task' : 'event',
        who:seat, done:false, created_at:timestamp, ...fields});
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
      Object.assign(item, {done, completed_by:done ? seat : null, completed_at:done ? timestamp : null});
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
  return state.items;
}

export function foodList(state, change, seat) {
  if (change) {
    const {op, id, ...fields} = change;
    if (op === 'add') {
      state.food.push({id:crypto.randomUUID(), who:seat, visited:false, note:'', photos:[], ...fields});
    } else if (op === 'delete') {
      state.food = state.food.filter(row => row.id !== id || row.who !== seat);
    } else {
      state.food.find(row => row.id === id).visited = fields.visited;
    }
  }
  return state.food.map(({photos, note, ...item}) => item);
}

export function foodDetails(state, id, change, seat) {
  const item = state.food.find(row => row.id === id);
  if (!item) throw new Error('Place no longer exists.');
  if (change) {
    if (change.op === 'save') {
      item.title = change.title;
      item.note = change.note;
      item.photos.push(...(change.images || []).map(image => ({id:crypto.randomUUID(), who:seat, image})));
    } else {
      item.photos = item.photos.filter(photo => photo.id !== change.id || photo.who !== seat);
    }
  }
  return item;
}

export function movieList(state, change) {
  const id = change && (change.id || crypto.randomUUID());
  if (change) {
    if (change.poster) change.posterKey = crypto.randomUUID();
    const movie = state.movies.find(row => row.id === id);
    if (movie) Object.assign(movie, change);
    else if (change.id) throw new Error('Movie no longer exists.');
    else state.movies.push({...change, id});
  }
  return {items:state.movies, saved_id:id};
}

export function saveTheme(state, button, text, background) {
  state.theme = [button, text, background];
  for (const [key, color] of Object.entries({buttons:button, text, backgrounds:background})) {
    state.palettes[key] = [color, ...(state.palettes[key] || []).filter(value => value !== color)];
  }
}
