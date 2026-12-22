let getToken;
let current;
let onSnapshot;
let queue = Promise.resolve();

export async function config() {
  const response = await fetch('./api/board', {cache:'no-store'});
  if (!response.ok) throw new Error('Sign-in is unavailable. Please try again later.');
  return response.json();
}

export function connect(token, listener) {
  getToken = token;
  onSnapshot = listener;
}

async function send(action, args) {
  const token = await getToken();
  if (!token) throw new Error('Sign in to continue.');
  const response = await fetch('./api/board', {
    method:'POST',
    headers:{'Content-Type':'application/json', Authorization:'Bearer ' + token},
    body:JSON.stringify({action, revision:current?.space?.revision, ...args})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not reach the shared space.');
  if ('space' in result) {
    current = result.space ? {space:result.space, state:result.state ?? current?.state} : result;
    onSnapshot(current, Boolean(result.state));
  }
  return result;
}

export function request(action, args = {}) {
  const pending = queue.then(() => send(action, args));
  queue = pending.catch(() => {});
  return pending;
}

export function updateItems(change) {
  return request('change', {resource:'items', change});
}

export async function foodList(change) {
  if (change) await request('change', {resource:'food', change});
  return current.state.food;
}

export async function foodDetails(item, change) {
  const result = change
    ? await request('change', {resource:'foodDetails', item, change})
    : await request('detail', {item});
  return result.details;
}

export async function movieList(change) {
  const result = change ? await request('change', {resource:'movies', change}) : {};
  return {items:current.state.movies, saved_id:result.savedId};
}

export function readTheme() {
  return current?.state?.theme;
}

export function savedPalettes() {
  return current?.state?.palettes;
}

export function saveTheme(button, text, background) {
  return request('change', {resource:'theme', change:{button, text, background}});
}

const images = new Map();

export function loadImage(image, item) {
  if (!images.has(image)) {
    if (images.size >= 25) images.delete(images.keys().next().value);
    const pending = send('image', {image, item}).then(result => result.image).catch(error => {
      images.delete(image);
      throw error;
    });
    images.set(image, pending);
  }
  return images.get(image);
}
