// Entrevistas técnicas con IA contra el servidor compilado: páginas, API, permisos, historial e informes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers/server.js';

let server;
let call;
before(async () => {
  server = await startServer(4560);
  call = server.call;
});
after(() => server?.stop());

const password = 'clave-segura-1';
async function signUp(email, name = 'Ana Pérez') {
  const response = await call('/api/auth/register', { body: { name, email, password } });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  return response.cookie.split(';')[0];
}

function reportFor(phase = 'fase-1', full = false) {
  return {
    version: 1,
    phase,
    interview: {
      criteria: full ? { conceptual: 15, reasoning: 15, application: 15, clarity: 10, justification: 5 } : { conceptual: 12, reasoning: 11, application: 10, clarity: 7, justification: 4 },
      questions: [
        {
          question: '¿Cómo modelarías el problema?', type: 'aplicación', answerSummary: 'Con clases y métodos pequeños',
          studentAnswer: 'Usaría una clase base y clases derivadas con métodos pequeños.',
          evidence: 'Menciona herencia y reutilización sin duplicar código.',
          score: 8, maxScore: 10, feedback: 'Correcto', improvement: 'Añadir un ejemplo de validación',
        },
      ],
      followUps: [{
        question: '¿Por qué?', answerSummary: 'Para evitar duplicación',
        studentAnswer: 'Para evitar duplicar código y facilitar el mantenimiento.',
        evidence: 'Justifica la reutilización.', assessment: 'Suficiente', score: 2, maxScore: 2,
      }],
    },
    exam: {
      exercises: Array.from({ length: 8 }, (_, i) => ({
        number: i + 1, type: 'output', prompt: `Ejercicio ${i + 1}`, answerSummary: 'Respuesta',
        studentAnswer: `Respuesta literal del ejercicio ${i + 1}`, evidence: `Evidencia del ejercicio ${i + 1}`,
        correct: true, score: full ? 5 : [5, 4, 4, 4, 3, 4, 3, 3][i], maxScore: 5,
        feedback: 'Evaluación', solution: 'Solución esperada', improvement: 'Mejora sugerida',
      })),
    },
    competencies: [{ name: 'Fundamentos del bloque', score: 80, evidence: 'Explicó el concepto con un ejemplo' }],
    strengths: ['Explica con claridad'],
    weaknesses: ['Profundizar en casos límite'],
    conceptualErrors: ['Confunde algunos términos'],
    recommendations: ['Repasar los conceptos clave'],
    topicsToReview: ['Fundamentos del bloque'],
    improvedAnswers: [{ question: 'Pregunta de ejemplo', improvement: 'Respuesta mejorada de ejemplo' }],
    summary: 'Evaluación de prueba.',
  };
}

let student;
let other;
test('each phase exam links to its own interview section with prompt and instructions', async () => {
  student = await signUp('entrevista@example.com');
  other = await signUp('otra@example.com', 'Beto Ruiz');
  for (let n = 1; n <= 8; n++) {
    const exam = await call(`/fase-${n}/examen`);
    assert.equal(exam.status, 200);
    assert.ok(exam.text.includes('Entrevista técnica con IA'), `fase-${n} examen`);
    assert.ok(exam.text.includes('Pon a prueba tus conocimientos en una entrevista técnica simulada.'), `fase-${n} descripción`);
    assert.ok(exam.text.includes(`/fase-${n}/entrevista`), `fase-${n} enlace`);
    const page = await call(`/fase-${n}/entrevista`, { cookie: student });
    assert.equal(page.status, 200);
    assert.ok(page.text.includes('id="entrevista-prompt"'), `fase-${n} prompt`);
    assert.ok(page.text.includes('data-copy-interview-prompt'), `fase-${n} copiar`);
    assert.ok(page.text.includes('Competencias que se evaluarán'), `fase-${n} competencias`);
    assert.ok(page.text.includes('Duración estimada'), `fase-${n} duración`);
    assert.ok(page.text.includes('Nivel de dificultad'), `fase-${n} dificultad`);
    assert.ok(page.text.includes('Iniciar nueva entrevista'), `fase-${n} iniciar`);
    assert.ok(page.text.includes('resultado autodeclarado (no verificado)'), `fase-${n} aviso de integridad`);
  }
  assert.equal((await call('/fase-1/entrevista')).status, 200);
  assert.match((await call('/fase-1/entrevista')).text, /Inicia sesión/);
  assert.equal((await call('/fase-999/entrevista')).status, 404);
  assert.match((await call('/', { cookie: student })).text, /\/fase-1\/entrevista/);
  assert.match((await call('/progreso', { cookie: student })).text, /Entrevista técnica/);
});

test('interview API requires login, validates reports on the server and preserves history', async () => {
  assert.equal((await call('/api/interviews/start', { body: { phase: 'fase-1' } })).status, 401);
  assert.equal((await call('/api/interviews?phase=fase-1')).status, 401);
  assert.equal((await call('/api/interviews/inventado/report', { body: { report: {} } })).status, 401);

  const progressBefore = (await call('/api/me', { cookie: student })).data.progress;
  const start = await call('/api/interviews/start', { cookie: student, body: { phase: 'fase-1' } });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  assert.equal(start.data.status, 'in_progress');
  assert.ok(start.data.prompt.length > 5000 && start.data.id);
  const again = await call('/api/interviews/start', { cookie: student, body: { phase: 'fase-1' } });
  assert.equal(again.data.id, start.data.id);
  assert.equal((await call('/api/interviews/start', { cookie: student, body: { phase: 'fase-999' } })).status, 404);

  // Otro estudiante no puede ver ni completar el intento ajeno.
  assert.equal((await call(`/api/interviews/${start.data.id}`, { cookie: other })).status, 404);
  assert.equal((await call(`/api/interviews/${start.data.id}/report`, { cookie: other, body: { report: reportFor('fase-1') } })).status, 404);

  assert.equal((await call(`/api/interviews/${start.data.id}/report`, { cookie: student, body: { report: reportFor('fase-2') } })).status, 400);
  const invalid = reportFor('fase-1');
  invalid.interview.criteria.conceptual = 20;
  assert.equal((await call(`/api/interviews/${start.data.id}/report`, { cookie: student, body: { report: invalid } })).status, 400);
  assert.equal((await call(`/api/interviews/${start.data.id}`, { cookie: student })).data.status, 'in_progress');

  const first = await call(`/api/interviews/${start.data.id}/report`, { cookie: student, body: { report: '```json\n' + JSON.stringify(reportFor('fase-1')) + '\n```' } });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.deepEqual([first.data.status, first.data.interviewScore, first.data.examScore, first.data.totalScore, first.data.readiness], ['completed', 44, 30, 74, 'Dominio aceptable']);
  assert.equal(first.data.verified, false);
  assert.equal(first.data.evaluationSource, 'external_agent');
  assert.equal(first.data.report.evaluationSource, 'external_agent');
  assert.equal((await call(`/api/interviews/${start.data.id}/report`, { cookie: student, body: { report: reportFor('fase-1') } })).status, 409);
  // No hay ruta para editar el intento completado.
  assert.notEqual((await call(`/api/interviews/${start.data.id}`, { cookie: student, method: 'PUT', body: { totalScore: 100 } })).status, 200);
  assert.equal((await call(`/api/interviews/${start.data.id}`, { cookie: student })).data.totalScore, 74);

  const second = await call('/api/interviews/start', { cookie: student, body: { phase: 'fase-1' } });
  assert.notEqual(second.data.id, start.data.id);
  const top = await call(`/api/interviews/${second.data.id}/report`, { cookie: student, body: { report: JSON.stringify(reportFor('fase-1', true)) } });
  assert.equal(top.status, 200, JSON.stringify(top.data));
  assert.equal(top.data.totalScore, 100);
  assert.equal(top.data.readiness, 'Dominio excelente');

  const overview = await call('/api/interviews?phase=fase-1', { cookie: student });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.stats.total, 2);
  assert.equal(overview.data.stats.completed, 2);
  assert.equal(overview.data.stats.best.totalScore, 100);
  assert.equal(overview.data.stats.last.totalScore, 100);
  assert.equal(overview.data.history.length, 2);
  assert.equal((await call('/api/interviews?phase=fase-999', { cookie: student })).status, 404);

  const page = await call('/fase-1/entrevista', { cookie: student });
  assert.match(page.text, /100 \/ 100/);
  assert.match(page.text, /74 \/ 100/);
  assert.match(page.text, /Ver informe/);
  const reportPage = await call(`/fase-1/entrevista/${start.data.id}`, { cookie: student });
  assert.equal(reportPage.status, 200);
  for (const expected of ['Informe de entrevista técnica con IA', 'Fase 1', 'Resultado autodeclarado (no verificado)', 'Resultado de la entrevista verbal', 'Evidencia observable', 'Preguntas realizadas', 'Respuesta del estudiante:', 'Evidencia:', 'Resultado del examen técnico', 'Competencias demostradas', 'Fortalezas identificadas', 'Debilidades y conceptos', 'Errores conceptuales', 'Recomendaciones de estudio', 'Ejemplos de respuestas mejoradas', 'Resumen de la evaluación']) {
    assert.ok(reportPage.text.includes(expected), expected);
  }
  assert.equal((await call(`/fase-1/entrevista/${start.data.id}`, { cookie: other })).status, 404);
  assert.equal((await call(`/fase-1/entrevista/${start.data.id}`)).status, 302);
  assert.match((await call('/progreso', { cookie: student })).text, /100\/100/);

  // Estado abandonado: no se puede completar después y queda en el historial.
  const abandonedStart = await call('/api/interviews/start', { cookie: student, body: { phase: 'fase-2' } });
  assert.equal(abandonedStart.status, 200);
  const abandoned = await call(`/api/interviews/${abandonedStart.data.id}/abandon`, { cookie: student, body: {} });
  assert.equal(abandoned.status, 200, JSON.stringify(abandoned.data));
  assert.equal(abandoned.data.status, 'abandoned');
  assert.equal(abandoned.data.verified, false);
  assert.equal((await call(`/api/interviews/${abandonedStart.data.id}/report`, { cookie: student, body: { report: reportFor('fase-2') } })).status, 409);
  assert.equal((await call(`/api/interviews/${abandonedStart.data.id}/abandon`, { cookie: other, body: {} })).status, 404);
  const abandonedOverview = await call('/api/interviews?phase=fase-2', { cookie: student });
  assert.equal(abandonedOverview.data.stats.completed, 0);
  assert.equal(abandonedOverview.data.history[0].status, 'abandoned');

  // La entrevista es complementaria: no cambia el progreso existente.
  assert.deepEqual((await call('/api/me', { cookie: student })).data.progress, progressBefore);
});
