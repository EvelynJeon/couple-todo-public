// Mount all tab markup before the feature modules register their event handlers.
const fragments = [...document.querySelectorAll('template[data-fragment]')];

try {
  const markup = await Promise.all(fragments.map(async placeholder => {
    const response = await fetch(new URL(placeholder.dataset.fragment, import.meta.url));
    if (!response.ok) throw new Error('Could not load ' + placeholder.dataset.fragment);
    return response.text();
  }));

  fragments.forEach((placeholder, index) => {
    const template = document.createElement('template');
    template.innerHTML = markup[index];
    placeholder.replaceWith(template.content);
  });

  await import('./main.js');
} catch (error) {
  const status = document.getElementById('accessStatus');
  status.textContent = 'Could not load the app. Refresh the page to try again.';
  status.hidden = false;
  console.error(error);
}
