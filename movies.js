import {loadImage,movieList} from './storage.js';
import {el,node,action,compressPhoto} from './shared.js';

const movieDialog = el('movieDialog');
const movieEditor = el('movieEditor');
let movies = [];
let moviesLoading = false;
let moviesLoaded = false;
let selectedMovie;
let movieEditing = false;
let movieSaving = false;

function movieMessage(id, message = '') {
  const status = el(id);
  status.textContent = message;
  status.hidden = !message;
}
function moviePoster(movie) {
  const poster = node('span', undefined, 'movie-poster');
  if (!movie?.posterKey) {
    poster.textContent = 'No poster';
  } else {
    const image = node('img');

    image.alt = movie.title + ' poster';
    image.loading = 'lazy';
    poster.append(image);
    loadImage(movie.posterKey).then(src => { image.src = src; }).catch(() => {
      poster.textContent = 'Poster unavailable';
    });
  }
  return poster;
}
function renderMovies() {
  const grid = el('movieGrid');
  const ordered = [...movies].sort((a, b) => Number(a.watched) - Number(b.watched));
  grid.replaceChildren(...ordered.map(movie => {
    const card = node('figure', undefined, 'movie-card');
    const poster = action('', () => openMovie(movie));
    poster.className = 'movie-poster-button';
    poster.setAttribute('aria-label', 'View ' + movie.title);
    poster.append(moviePoster(movie));
    const caption = node('figcaption');
    caption.append(action(movie.title, () => openMovie(movie)));
    if (movie.watched) {
      const label = node('div');
      label.append(node('span', 'Watched', 'movie-status'));
      caption.append(label);
    }
    card.append(poster, caption);
    return card;
  }));
  if (!movies.length && moviesLoaded) grid.append(node('p', 'No movies added yet.'));
}
async function loadMovies() {
  if (moviesLoading || movieSaving) return;
  moviesLoading = true;
  if (!moviesLoaded) movieMessage('moviesStatus', 'Loading movies…');
  try {
    const data = await movieList(null);
    movies = data.items;
    moviesLoaded = true;
    movieMessage('moviesStatus');
    renderMovies();
    if (movieDialog.open && selectedMovie && !movieEditing) {
      selectedMovie = movies.find(movie => movie.id === selectedMovie.id);
      if (selectedMovie) renderMovieDialog();
      else movieDialog.close();
    }
  } catch (error) {
    movieMessage('moviesStatus', 'Could not load movies. Reopen this tab to try again.');
  } finally {
    moviesLoading = false;
  }
}
function renderMovieDialog() {
  el('movieDialogTitle').textContent = selectedMovie?.title || 'Add movie';
  const poster = el('movieDetailPoster');
  poster.hidden = !selectedMovie;
  poster.replaceChildren(moviePoster(selectedMovie));
  el('movieWatchedStatus').textContent = selectedMovie?.watched ? 'Watched' : 'To watch';
  el('movieNotesText').textContent = selectedMovie?.note || 'No notes yet.';
  el('movieView').hidden = movieEditing;
  movieEditor.hidden = !movieEditing;
  el('editMovie').hidden = movieEditing;
  el('saveMovie').hidden = !movieEditing;
  el('cancelMovieEdit').hidden = !movieEditing;
  el('saveMovie').textContent = selectedMovie ? 'Save changes' : 'Save movie';
}
function beginMovieEdit() {
  movieEditing = true;
  el('movieTitleInput').value = selectedMovie?.title || '';
  el('movieNotesInput').value = selectedMovie?.note || '';
  el('moviePosterInput').value = '';
  el('movieWatchedInput').checked = Boolean(selectedMovie?.watched);
  movieMessage('movieDialogStatus');
  renderMovieDialog();
  el('movieTitleInput').focus();
}
function openMovie(movie) {
  selectedMovie = movie;
  movieEditing = false;
  movieMessage('movieDialogStatus');
  renderMovieDialog();
  movieDialog.showModal();
  if (!movie) beginMovieEdit();
}
el('addMovie').onclick = () => openMovie();
window.addEventListener('focus', () => {
  if (!el('movies').hidden && !movieDialog.open) loadMovies();
});
el('editMovie').onclick = beginMovieEdit;
el('closeMovie').onclick = () => {
  if (!movieSaving) movieDialog.close();
};
el('cancelMovieEdit').onclick = () => {
  if (movieSaving) return;
  if (!selectedMovie) {
    movieDialog.close();
    return;
  }
  movieEditing = false;
  movieMessage('movieDialogStatus');
  renderMovieDialog();
  el('editMovie').focus();
};
movieDialog.addEventListener('cancel', event => {
  if (movieSaving) event.preventDefault();
});
function setMovieSaving(saving) {
  movieSaving = saving;
  for (const id of ['movieTitleInput', 'movieNotesInput', 'moviePosterInput', 'movieWatchedInput',
    'saveMovie', 'cancelMovieEdit', 'closeMovie']) el(id).disabled = saving;
}
movieEditor.onsubmit = async event => {
  event.preventDefault();
  if (!movieEditing || movieSaving) return;
  const title = el('movieTitleInput').value.trim();
  if (!title) {
    movieMessage('movieDialogStatus', 'Enter a movie title.');
    el('movieTitleInput').focus();
    return;
  }
  const file = el('moviePosterInput').files[0];
  const change = {id:selectedMovie?.id || null, title, note:el('movieNotesInput').value, watched:el('movieWatchedInput').checked};
  setMovieSaving(true);
  try {
    if (file) {
      movieMessage('movieDialogStatus', 'Preparing poster…');
      try {
        change.poster = await compressPhoto(file);
      } catch {
        movieMessage('movieDialogStatus', 'Could not prepare this poster. Try a JPEG, PNG, or WebP image.');
        return;
      }
    }
    movieMessage('movieDialogStatus', 'Saving…');
    const data = await movieList(change);
    movies = data.items;
    moviesLoaded = true;
    selectedMovie = movies.find(movie => movie.id === data.saved_id);
    movieEditing = false;
    movieMessage('movieDialogStatus');
    movieMessage('moviesStatus');
    renderMovies();
    renderMovieDialog();
    el('editMovie').focus();
  } catch (error) {
    movieMessage('movieDialogStatus', 'Could not save this movie. Please try again.');
  } finally {
    setMovieSaving(false);
  }
};

export {loadMovies};
