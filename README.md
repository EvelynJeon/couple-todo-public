# couple-todo-public

A browser-based app for organizing two people’s tasks, comparing weekly schedules, and keeping lists of places to eat and movies to watch. The app opens directly to the dashboard. Data is stored in the current browser and stays on that device.

## Features

- **Dashboard** shows separate task lists, ordered by due date. Recently completed tasks stay crossed out for three days. Completed tasks without a due date then move to the Archive, grouped by who completed them.
- **Calendar** shows dated tasks and events. Select a date for the full list or use the **+** button to add an item. Tasks and events can repeat weekly, monthly, or yearly.
- **Plans** shows recurring weekly activities. View either person’s schedule, compare both schedules, or use **Find a Time** to see when both people are free.
- **Food Map** organizes places by country. Save notes and photos, mark places as visited, and see countries darken as the visited count grows.
- **Movies** keeps a watchlist with posters and notes. Unwatched movies appear before watched movies.
- **Settings** saves the text highlight, button and map highlight, and background color in the current browser.

## Where the code lives

| Area | Files |
| --- | --- |
| App shell and startup | [`index.html`](index.html), [`bootstrap.js`](bootstrap.js), [`main.js`](main.js) |
| Dashboard | [`dashboard.html`](dashboard.html), [`dashboard.js`](dashboard.js) |
| Calendar | [`calendar.html`](calendar.html), [`calendar.js`](calendar.js) |
| Plans | [`plans.html`](plans.html), [`plans.js`](plans.js) |
| Food Map | [`food.html`](food.html), [`food.js`](food.js) |
| Movies | [`movies.html`](movies.html), [`movies.js`](movies.js) |
| Settings | [`settings.html`](settings.html), [`settings.js`](settings.js) |
| Shared styles, helpers, board state, and dialogs | [`style.css`](style.css), [`shared.js`](shared.js), [`runtime.js`](runtime.js), [`dialogs.html`](dialogs.html), [`dialogs.js`](dialogs.js) |
| Browser storage | [`storage.js`](storage.js) |

## Run locally

From the repository root, start a local web server.

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The Food Map loads its map library and geography from jsDelivr.
