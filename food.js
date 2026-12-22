import {foodList,foodDetails,loadImage} from './storage.js';
import {app} from './runtime.js';
import {el,node,action,compressPhoto} from './shared.js';

import {confirmDelete} from './dialogs.js';

let foodMapPromise;
let foodCountry = '';
let foodRows = [];
let foodSynced = false;
let foodPending = false;
const foodPaths = new Map();

function openFoodMap() {
  if (!foodMapPromise) {
    const status = el('foodMapStatus');
    status.textContent = 'Loading map…';
    status.hidden = false;
    foodMapPromise = drawFoodMap().then(() => {
      status.hidden = true;
    }).catch(() => {
      status.textContent = 'Could not load the map. Reopen this tab to try again.';
      foodMapPromise = undefined;
    });
  }
  if (!foodSynced) syncFood();
}
async function drawFoodMap() {
  const [geo, topology, response] = await Promise.all([
    import('https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/+esm'),
    import('https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm'),
    fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json')
  ]);
  if (!response.ok) throw new Error('Map unavailable');
  const atlas = await response.json();
  const countries = topology.feature(atlas, atlas.objects.countries).features
    .filter(country => country.properties.name);
  const collection = {type:'FeatureCollection', features:countries};
  const project = geo.geoNaturalEarth1().fitExtent([[12, 12], [988, 498]], collection);
  const path = geo.geoPath(project);
  const map = el('foodWorldMap');
  const countrySelect = el('foodCountry');
  const fragment = document.createDocumentFragment();
  for (const country of countries) {
    const name = country.properties.name;
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    shape.setAttribute('d', path(country));
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.textContent = name;
    shape.append(title);
    shape.addEventListener('click', () => selectFoodCountry(name));
    foodPaths.set(name, shape);
    fragment.append(shape);
  }
  map.replaceChildren(fragment);
  countrySelect.replaceChildren(new Option('Choose a country', ''), ...[...foodPaths.keys()]
    .sort((first, second) => first.localeCompare(second, 'en'))
    .map(name => new Option(name, name)));
  countrySelect.disabled = false;
  shadeVisitedCountries();
}
el('foodCountry').onchange = event => selectFoodCountry(event.currentTarget.value);
function selectFoodCountry(country) {
  foodPaths.get(foodCountry)?.classList.remove('is-selected');
  foodCountry = country;
  el('foodCountry').value = country;
  foodPaths.get(country)?.classList.add('is-selected');
  el('foodCountryTitle').textContent = country;
  el('foodList').hidden = !country;
  renderFoodList();
}
function visitIntensity(count) {
  return count > 0 ? .18 + .72 * count / (count + 4) : 0;
}
function shadeVisitedCountries() {
  const counts = new Map();
  for (const item of foodRows) {
    if (item.visited) counts.set(item.country, (counts.get(item.country) || 0) + 1);
  }
  for (const [country, shape] of foodPaths) {
    shape.style.setProperty('--visit-intensity', visitIntensity(counts.get(country) || 0));
  }
}
function compareFoodVisits(first, second) {
  return Number(Boolean(first.visited)) - Number(Boolean(second.visited));
}
function renderFoodList() {
  const list = el('foodItems');
  const rows = foodRows.filter(item => item.country === foodCountry).sort(compareFoodVisits);
  const visitedCount = rows.filter(item => item.visited).length;
  el('foodVisitCount').textContent = foodSynced ? visitedCount + ' visited' : '';
  list.replaceChildren(...rows.map(item => {
    const row = node('div', undefined, 'row food-row');
    const label = node('p');
    const details = action(item.title, () => openFoodDetail(item));
    details.className = 'food-title-button';
    details.setAttribute('aria-label', 'View details for ' + item.title);
    label.append(details);
    if (item.location) label.append(node('small', item.location));
    row.append(label);
    const visitedLabel = node('label', undefined, 'food-visited');
    const visited = node('input');
    visited.type = 'checkbox';
    visited.checked = Boolean(item.visited);
    visited.setAttribute('aria-label', 'Visited: ' + item.title);
    visited.onchange = async () => {
      const changed = await syncFood({op:'visited', id:item.id, visited:visited.checked});
      if (!changed) visited.checked = Boolean(item.visited);
    };
    visitedLabel.append(visited, node('span', 'Visited'));
    row.append(visitedLabel);
    if (item.who === app.data.me) {
      const trash = action('', () => confirmDelete(() => syncFood({op:'delete', id:item.id}), 'Remove this from the food list?'));
      trash.className = 'trash-button';
      trash.append(el('trashIcon').content.cloneNode(true));
      trash.setAttribute('aria-label', 'Remove ' + item.title);
      row.append(trash);
    }
    return row;
  }));
  if (!rows.length) list.append(node('p', foodSynced ? 'Nothing saved for this country yet.' : 'Loading food list…'));
}
async function syncFood(change = null) {
  if (foodPending) return false;
  foodPending = true;
  const status = el('foodStatus');
  if (change) el('addFood').disabled = true;
  try {
    foodRows = await foodList(change);
    shadeVisitedCountries();
    foodSynced = true;
    status.hidden = true;
    renderFoodList();
    return true;
  } catch (error) {
    status.textContent = 'Could not save or load the food list. Please try again.';
    status.hidden = false;
    if (!foodSynced) el('foodItems').replaceChildren();
    return false;
  } finally {
    foodPending = false;
    el('addFood').disabled = false;
  }
}
el('foodForm').onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const title = values.get('title').trim();
  if (!foodCountry || !title) return;
  if (await syncFood({op:'add', country:foodCountry, title, location:values.get('location').trim()})) form.reset();
};

const foodDetailDialog = el('foodDetailDialog');
const foodPhotoInput = el('foodPhotoFiles');
const foodNote = el('foodNote');
let foodDetailItem;
let foodDetailData;
let foodDetailEditing = false;
let foodDetailBusy = false;
function foodDetailStatus(message = '') {
  const status = el('foodDetailStatus');
  status.textContent = message;
  status.hidden = !message;
}
function renderFoodDetail() {
  el('foodDetailTitle').textContent = foodDetailItem.title;
  el('foodNoteView').hidden = foodDetailEditing;
  el('foodNoteText').textContent = foodDetailData?.note || (foodDetailData ? 'No notes yet.' : '');
  el('foodDetailForm').hidden = !foodDetailEditing;
  el('editFoodDetail').hidden = foodDetailEditing;
  el('editFoodDetail').disabled = !foodDetailData || foodDetailBusy;
  el('saveFoodDetail').hidden = !foodDetailEditing;
  el('cancelFoodDetailEdit').hidden = !foodDetailEditing;
  renderFoodPhotos(foodDetailData?.photos || []);
}
function openFoodDetail(item) {
  foodDetailItem = item;
  foodDetailData = undefined;
  foodDetailEditing = false;
  el('foodDetailLocation').textContent = [item.location, item.country].filter(Boolean).join(' · ');
  renderFoodDetail();
  foodDetailDialog.showModal();
  updateFoodDetail();
}
el('closeFoodDetail').onclick = () => {
  if (!foodDetailBusy) foodDetailDialog.close();
};
foodDetailDialog.addEventListener('cancel', event => {
  if (foodDetailBusy) event.preventDefault();
});
el('editFoodDetail').onclick = () => {
  if (!foodDetailData || foodDetailBusy) return;
  foodDetailEditing = true;
  el('foodEditTitle').value = foodDetailItem.title;
  foodNote.value = foodDetailData.note || '';
  foodPhotoInput.value = '';
  foodDetailStatus();
  renderFoodDetail();
  el('foodEditTitle').focus();
};
el('cancelFoodDetailEdit').onclick = () => {
  if (foodDetailBusy) return;
  foodDetailEditing = false;
  foodDetailStatus();
  renderFoodDetail();
  el('editFoodDetail').focus();
};
function renderFoodPhotos(photos) {
  const gallery = el('foodPhotoGallery');
  gallery.replaceChildren(...photos.map((photo, index) => {
    const photoCard = node('figure', undefined, 'food-photo');
    const image = node('img');

    image.alt = 'Photo ' + (index + 1) + ' of ' + foodDetailItem.title;
    image.loading = 'lazy';
    photoCard.append(image);
    const caption = node('figcaption');
    const link = node('a', 'Save photo', 'food-photo-save');
    link.hidden = true;
    link.download = 'food-map-photo-' + (index + 1) + '.jpg';
    link.setAttribute('aria-label', 'Save photo ' + (index + 1));
    caption.append(link);
    loadImage(photo.id, foodDetailItem.id).then(src => {
      image.src = src;
      link.href = src;
      link.hidden = false;
    }).catch(() => { image.replaceWith(node('p', 'Photo unavailable')); });
    photoCard.append(caption);
    if (foodDetailEditing && photo.who === app.data.me) {
      const trash = action('', () => {
        if (!foodDetailBusy) confirmDelete(() => updateFoodDetail({op:'delete_photo', id:photo.id}), 'Remove this photo?');
      });
      trash.className = 'trash-button';
      trash.append(el('trashIcon').content.cloneNode(true));
      trash.setAttribute('aria-label', 'Remove photo ' + (index + 1));
      photoCard.append(trash);
    }
    return photoCard;
  }));
  if (foodDetailData && !photos.length) gallery.append(node('p', 'No photos yet.'));
}
function setFoodDetailBusy(busy) {
  foodDetailBusy = busy;
  for (const id of ['foodEditTitle', 'foodNote', 'foodPhotoFiles', 'saveFoodDetail', 'cancelFoodDetailEdit', 'closeFoodDetail']) {
    el(id).disabled = busy;
  }
  el('editFoodDetail').disabled = busy || !foodDetailData;
}
async function updateFoodDetail(change = null, files = []) {
  if (!foodDetailItem || foodDetailBusy || (change && !foodDetailEditing)) return false;
  setFoodDetailBusy(true);
  foodDetailStatus(files.length ? 'Preparing photos…' : change ? 'Saving…' : 'Loading details…');
  try {
    if (files.length) {
      try {
        change.images = await Promise.all(files.map(compressPhoto));
      } catch {
        foodDetailStatus('Could not prepare the photos. Try JPEG, PNG, or WebP files.');
        return false;
      }
      foodDetailStatus('Saving photos…');
    }
    const data = await foodDetails(foodDetailItem.id, change);
    foodDetailData = data;
    if (typeof data.title === 'string') {
      foodDetailItem = {...foodDetailItem, title:data.title};
      foodRows = foodRows.map(item => item.id === foodDetailItem.id ? {...item, title:data.title} : item);
      renderFoodList();
    }
    if (change?.op === 'save') foodDetailEditing = false;
    renderFoodDetail();
    foodDetailStatus(change?.op === 'save' ? 'Changes saved.' : '');
    return true;
  } catch (error) {
    foodDetailStatus('Could not save or load these details. Please try again.');
    return false;
  } finally {
    setFoodDetailBusy(false);
  }
}
el('foodDetailForm').onsubmit = event => {
  event.preventDefault();
  if (!foodDetailEditing || foodDetailBusy) return;
  const title = el('foodEditTitle').value.trim();
  const files = [...foodPhotoInput.files];
  if (!title) {
    foodDetailStatus('Enter a title.');
    el('foodEditTitle').focus();
    return;
  }
  if (files.length > 4) {
    foodDetailStatus('Choose up to four photos at a time.');
    return;
  }
  updateFoodDetail({op:'save', title, note:foodNote.value}, files);
};

function refreshFoodDetails() {
  if (foodDetailDialog.open && !foodDetailEditing) updateFoodDetail();
}

export {openFoodMap,syncFood,refreshFoodDetails};
