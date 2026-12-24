import '@fontsource/ibm-plex-sans-kr/400.css';
import '@fontsource/ibm-plex-sans-kr/700.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './style.css';
import { crib } from './crib';
import { $ } from './dom';
import { enigma } from './enigma';
import { load } from './engine';
import { hero } from './hero';
import { race, statistics } from './machines';
import { menu } from './menu';
import { fullSearch, run } from './run';
import { spread } from './spread';

statistics();
try {
  await load();
  for (const start of [hero, enigma, crib, menu, spread, run, fullSearch, race]) start();
  document.body.classList.add('ready');
} catch (e) {
  console.error(e);
  $('#load-error').hidden = false;
}
