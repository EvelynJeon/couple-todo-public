import {copyFile, mkdir} from 'node:fs/promises';

const files = [
  'index.html', 'style.css', 'ae-home-icon.png', 'bootstrap.js', 'main.js', 'auth.js',
  'runtime.js', 'storage.js', 'shared.js',
  ...['dashboard', 'calendar', 'plans', 'food', 'movies', 'settings', 'dialogs']
    .flatMap(tab => [tab + '.html', tab + '.js'])
];
await mkdir('dist', {recursive:true});
await Promise.all(files.map(file => copyFile(file, 'dist/' + file)));
