// Página /playground: coloca en el editor el código que viene en la dirección (#code=…).
const editor = document.querySelector('#codigo');
const match = location.hash.match(/^#code=(.+)$/);
if (match) {
  try {
    editor.value = decodeURIComponent(match[1]);
  } catch {
    // Dirección dañada: se queda el código de ejemplo.
  }
}

// La pista desaparece cuando hay un resultado.
const result = document.querySelector('[data-run-result]');
new MutationObserver(() => { document.querySelector('[data-run-hint]').hidden = !result.hidden; })
  .observe(result, { attributes: true });

const fullscreen = document.querySelector('[data-fullscreen]');
fullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});
