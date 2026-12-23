/** D830: schaltet die Schrift „Linie“ ein. Ohne `?schrift=linie` bleibt alles wie zuvor, die Datei wird nicht geladen. */
import './schrift.css';

if (typeof document !== 'undefined' && new URLSearchParams(location.search).get('schrift') === 'linie') {
  document.documentElement.classList.add('schrift-linie');
}
