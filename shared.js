const el = id => document.getElementById(id);
function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function action(label, callback) {
  const button = node('button', label);
  button.type = 'button';
  button.onclick = callback;
  return button;
}
const dateFormat = new Intl.DateTimeFormat('en-US', {dateStyle:'full'});
function dateKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
}
function normalizeAccent(input) {
  const hex = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return '#' + hex;
  if (/^[0-9a-f]{3}$/.test(hex)) return '#' + [...hex].map(char => char.repeat(2)).join('');
  return null;
}
function occursOn(item, date) {
  const anchor = item.due_date;
  if (!anchor || date < anchor || !isOccurrenceVisible(item, date)) return false;
  if (date === anchor) return true;
  switch (item.recurrence) {
    case 'weekly':
      return (Date.parse(date) - Date.parse(anchor)) % (7 * 86400000) === 0;
    case 'monthly':
      return date.slice(8) === anchor.slice(8);
    case 'yearly':
      return date.slice(5) === anchor.slice(5);
    default:
      return false;
  }
}

function isRepeating(item) {
  return Boolean(item.due_date && item.recurrence && item.recurrence !== 'none');
}
function shiftIsoDate(date, days) {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}
function isOccurrenceVisible(item, date) {
  return (!item.stops_before || date < item.stops_before) && !item.skipped_dates?.includes(date);
}
function nextTaskDate(item, today) {
  let date = nextScheduledTaskDate(item, today);
  while (date && isRepeating(item) && !isOccurrenceVisible(item, date)) {
    if (item.stops_before && date >= item.stops_before) return null;
    date = nextScheduledTaskDate(item, shiftIsoDate(date, 1));
  }
  return date;
}
function nextScheduledTaskDate(item, today) {
  if (!isRepeating(item) || item.due_date >= today) return item.due_date;
  if (item.recurrence === 'weekly') {
    const week = 7 * 86400000;
    const start = Date.parse(item.due_date);
    return new Date(start + Math.ceil((Date.parse(today) - start) / week) * week).toISOString().slice(0, 10);
  }
  const date = new Date(today + 'T00:00:00Z');
  date.setUTCDate(1);
  if (item.recurrence === 'yearly') date.setUTCMonth(Number(item.due_date.slice(5, 7)) - 1);
  while (true) {
    const candidate = date.toISOString().slice(0, 8) + item.due_date.slice(8);
    const parsed = new Date(candidate + 'T00:00:00Z');
    if (candidate >= today && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === candidate) return candidate;
    date.setUTCMonth(date.getUTCMonth() + (item.recurrence === 'yearly' ? 12 : 1));
  }
}
function taskIsDone(item, date) {
  return isRepeating(item) ? Boolean(item.completed_dates?.includes(date)) : item.done;
}
async function compressPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', {alpha:false});
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.82, .66, .48, .32, .20]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality);
      if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length <= 500000) return jpeg;
    }
    throw new Error('Photo could not be compressed');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export {el,node,action,dateFormat,dateKey,normalizeAccent,occursOn,isRepeating,shiftIsoDate,isOccurrenceVisible,nextTaskDate,taskIsDone,compressPhoto};
