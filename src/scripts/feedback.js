// Muestra si la respuesta fue correcta y explica por qué la correcta lo es.
export function showFeedback(fieldset) {
  const picked = fieldset.querySelector('input:checked');
  if (!picked) return;
  const answer = Number(fieldset.dataset.answer);
  const ok = Number(picked.value) === answer;
  const feedback = fieldset.querySelector('.feedback');
  const correct = fieldset.querySelectorAll('label')[answer].textContent.trim();
  feedback.className = `feedback ${ok ? 'ok' : 'bad'}`;
  feedback.textContent = `${ok ? '✓ Correcto.' : `✗ No es correcto. La respuesta es: ${correct}.`} ${feedback.dataset.why}`;
}
