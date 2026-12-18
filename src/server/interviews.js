// Entrevistas técnicas con IA: prompt contextual por fase, intentos, informes y calificaciones.
// La evaluación (entrevista + examen) se valida y recalcula siempre en el servidor.
import { createHash, randomUUID } from 'node:crypto';
import { transaction } from './db.js';
import { fail } from './errors.js';
import { createContent } from './content.js';

export const INTERVIEW_PROMPT_VERSION = '2';

export const INTERVIEW_STATUSES = ['in_progress', 'completed', 'abandoned', 'expired'];
export const EVALUATION_SOURCES = {
  externalAgent: 'external_agent',
  backendAi: 'backend_ai',
  manualReview: 'manual_review',
};
export const EXTERNAL_EVALUATION_SOURCE = EVALUATION_SOURCES.externalAgent;
export const INTERVIEW_TTL_MS = 24 * 60 * 60 * 1000;

export const INTERVIEW_RUBRIC = [
  { key: 'conceptual', label: 'Comprensión conceptual', max: 15, guide: 'Explica con precisión los conceptos del bloque, sus relaciones y límites, sin contradicciones.' },
  { key: 'reasoning', label: 'Capacidad de razonamiento', max: 15, guide: 'Justifica paso a paso, compara alternativas y detecta casos límite o supuestos.' },
  { key: 'application', label: 'Aplicación práctica', max: 15, guide: 'Resuelve situaciones y ejercicios del bloque con una solución correcta o parcialmente correcta y verificable.' },
  { key: 'clarity', label: 'Claridad y profundidad técnica', max: 10, guide: 'Organiza la respuesta y usa terminología técnica con propiedad; no valora acento, velocidad ni elocuencia.' },
  { key: 'justification', label: 'Capacidad de justificar decisiones', max: 5, guide: 'Da razones técnicas concretas para sus decisiones y reconoce compromisos o trade-offs.' },
];
export const INTERVIEW_TOTAL = 60;
export const EXAM_TOTAL = 40;
export const TOTAL_SCORE = 100;

export const READINESS_SCALE = [
  { min: 90, label: 'Dominio excelente', code: 'excelente' },
  { min: 80, label: 'Buen dominio', code: 'bueno' },
  { min: 70, label: 'Dominio aceptable', code: 'aceptable' },
  { min: 60, label: 'Necesita reforzar', code: 'reforzar' },
  { min: 0, label: 'Dominio insuficiente', code: 'insuficiente' },
];

export const readinessFor = (score) => READINESS_SCALE.find((item) => score >= item.min) ?? READINESS_SCALE.at(-1);

const LEVEL_LABEL = { basico: 'Básico', intermedio: 'Intermedio', avanzado: 'Avanzado' };
const LEVEL_RANK = { basico: 1, intermedio: 2, avanzado: 3 };
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const truncate = (text, max) => {
  const value = String(text ?? '').trim();
  return value.length > max ? `${value.slice(0, max).trimEnd()}…` : value;
};
const unique = (values) => [...new Set(values.map((value) => String(value ?? '').trim()).filter(Boolean))];

const decode = (text) => String(text ?? '')
  .replaceAll('&nbsp;', ' ')
  .replaceAll('&lt;', '<')
  .replaceAll('&gt;', '>')
  .replaceAll('&quot;', '"')
  .replaceAll('&#39;', "'")
  .replaceAll('&#x27;', "'")
  .replaceAll('&amp;', '&');

const plainText = (html) => decode(String(html ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(p|li|h[1-6]|tr|div|figcaption)>/gi, '\n')
  .replace(/<[^>]+>/g, ' '))
  .replace(/[ \t]+/g, ' ')
  .replace(/\n\s+/g, '\n')
  .trim();

function termsOf(html) {
  const source = String(html ?? '');
  const headings = [...source.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/gi)].map((match) => plainText(match[1]));
  const codes = [...source.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/gi)]
    .map((match) => plainText(match[1]))
    .filter((term) => term.length > 0 && term.length <= 60);
  return unique([...headings, ...codes]);
}

function planFor(lessons) {
  const count = lessons.length;
  const extra = Math.max(0, count - 4);
  const mainQuestions = clamp(Math.round(8 + extra * 0.75), 8, 12);
  const followUpQuestions = clamp(Math.round(2 + extra * 0.5), 2, 4);
  const examExercises = clamp(Math.round(8 + extra * 0.75), 8, 12);
  const durationMinutes = clamp(Math.round(12 + (mainQuestions + followUpQuestions + examExercises) / 3), 15, 25);
  return { mainQuestions, followUpQuestions, examExercises, durationMinutes };
}

function difficultyOf(lessons) {
  const levels = lessons.map((lesson) => (LEVEL_RANK[lesson.level] ? lesson.level : 'basico'));
  const ranks = levels.map((level) => LEVEL_RANK[level]);
  const low = Math.min(...ranks);
  const high = Math.max(...ranks);
  const lowKey = Object.keys(LEVEL_RANK).find((key) => LEVEL_RANK[key] === low) ?? 'basico';
  const highKey = Object.keys(LEVEL_RANK).find((key) => LEVEL_RANK[key] === high) ?? 'basico';
  return {
    code: low === high ? lowKey : 'progresivo',
    label: low === high ? LEVEL_LABEL[lowKey] : `${LEVEL_LABEL[lowKey]} a ${LEVEL_LABEL[highKey].toLowerCase()}`,
    min: lowKey,
    max: highKey,
  };
}

function contextFor(content, slug) {
  for (const course of content.publishedTree()) {
    const module = course.modules.find((item) => item.slug === String(slug));
    if (!module) continue;
    const lessons = module.lessons.map((summary) => {
      const row = content.publishedLesson(summary.key);
      if (!row) return null;
      const exercise = content.publishedQuestions(summary.key, 'exercise')?.[0] ?? null;
      return {
        number: summary.number, key: row.key, title: row.title, short: row.short, level: row.level ?? 'basico',
        objectives: row.objectives ?? [], definition: row.definition ?? '', warning: row.warning ?? '',
        code: row.code ?? '', terms: termsOf(`${row.explanation}\n${row.definition}`).slice(0, 45),
        exercise: exercise ? {
          type: exercise.type,
          prompt: truncate(plainText(exercise.prompt ?? ''), 500),
          code: exercise.code ? truncate(exercise.code, 800) : '',
        } : null,
      };
    }).filter(Boolean);
    const project = module.project ?? null;
    const competencies = unique([
      ...lessons.flatMap((lesson) => lesson.objectives),
      ...(project?.criteria ?? []),
    ]).slice(0, 45);
    const technologies = unique([
      ...(project?.knowledge ?? []),
      ...(project?.technicalRequirements ?? []),
    ]).slice(0, 30);
    const plan = planFor(lessons);
    return { course, module, lessons, project, competencies, technologies, plan, difficulty: difficultyOf(lessons) };
  }
  return null;
}

function projectSection(project) {
  if (!project) return 'Sin proyecto integrador registrado para este bloque.';
  const list = (values) => values?.length ? values.map((item) => `  - ${item}`).join('\n') : '  - (sin elementos)';
  return [
    `- Nombre: ${project.name}`,
    `- Descripción: ${project.description}`,
    `- Objetivo: ${project.objective}`,
    '- Requisitos funcionales:',
    list(project.functionalRequirements),
    '- Requisitos técnicos:',
    list(project.technicalRequirements),
    `- Conocimientos: ${(project.knowledge ?? []).join(', ') || '(sin elementos)'}`,
    '- Criterios de evaluación:',
    list(project.criteria),
    `- Resultado esperado: ${project.expectedResult}`,
  ].join('\n');
}

function lessonSection(lesson) {
  const lines = [
    `### Lección ${lesson.number} — ${lesson.title} (nivel ${LEVEL_LABEL[lesson.level] ?? lesson.level})`,
    `- Objetivos: ${lesson.objectives.join('; ') || '(sin objetivos)'}`,
    `- Definición clave: ${truncate(plainText(lesson.definition), 600) || '(sin definición)'}`,
  ];
  if (lesson.terms.length) lines.push(`- Conceptos y terminología: ${lesson.terms.join(', ')}`);
  if (lesson.warning) lines.push(`- Errores comunes que conviene explorar: ${truncate(plainText(lesson.warning), 450)}`);
  if (lesson.exercise) {
    lines.push(`- Ejercicio práctico relacionado (${lesson.exercise.type}): ${lesson.exercise.prompt}`);
    if (lesson.exercise.code) lines.push(`  Código del ejercicio:\n  \`\`\`csharp\n  ${lesson.exercise.code.replace(/\n/g, '\n  ')}\n  \`\`\``);
  }
  if (lesson.code) {
    lines.push(`- Ejemplo de código visto en la lección:\n\`\`\`csharp\n${truncate(lesson.code, 1400)}\n\`\`\``);
  }
  return lines.join('\n');
}

/** Genera el prompt específico de un bloque a partir de su contenido académico real. */
export function buildInterviewPrompt(context) {
  const { course, module, lessons, project, competencies, technologies, plan, difficulty } = context;
  const rubricRows = INTERVIEW_RUBRIC.map((item) => `| ${item.label} | ${item.max} | ${item.guide} |`).join('\n');
  const lessonLevels = lessons.map((lesson) => `Lección ${lesson.number}: ${LEVEL_LABEL[lesson.level] ?? lesson.level}`).join(' · ');

  return `# Entrevista técnica con IA — ${module.title}

Actúa como un entrevistador técnico profesional especializado en C# y .NET. Vas a evaluar a una persona que acaba de completar el bloque «${module.title}» del curso «${course.title}». La entrevista debe demostrar si comprende los conocimientos del bloque y si sabe aplicarlos en situaciones reales de desarrollo de software. No evalúes el acento, la velocidad al hablar, la elocuencia ni la forma de expresarse: evalúa únicamente el conocimiento técnico y el razonamiento.

Este resultado es formativo y orientativo. En esta versión la plataforma no dispone de un proveedor de IA integrado: el informe que generes se guardará como evaluación externa autodeclarada (no verificada) y no constituye una certificación oficial de dominio.

## Contexto académico real del bloque
- Curso: ${course.title}
- Bloque / fase: ${module.number} — ${module.title}
- Descripción del bloque: ${module.description}
- Nivel esperado: ${difficulty.label}
- Niveles por lección: ${lessonLevels}
- Cobertura: ${lessons.length} lecciones
- Duración estimada total: ${plan.durationMinutes} minutos (orientativo entre 15 y 25 minutos)
- Entrevista verbal: ${plan.mainQuestions} preguntas principales y hasta ${plan.followUpQuestions} preguntas de profundización
- Examen técnico individualizado: ${plan.examExercises} ejercicios

## Lecciones y contenidos que debes evaluar
${lessons.map(lessonSection).join('\n\n')}

## Proyecto integrador del bloque
${projectSection(project)}

## Competencias que el estudiante debería haber adquirido
${competencies.map((item) => `- ${item}`).join('\n') || '- Competencias generales del bloque'}

## Tecnologías, herramientas y conocimientos técnicos estudiados
${technologies.map((item) => `- ${item}`).join('\n') || '- C# y .NET'}

## Cómo debes comportarte como entrevistador
1. Saluda brevemente y explica cómo funcionará la entrevista.
2. Presenta una pregunta a la vez y espera a que el estudiante termine su respuesta antes de continuar.
3. No muestres las respuestas correctas ni des pistas que las revelen. No reveles las preguntas de antemano.
4. No interrumpas innecesariamente al estudiante.
5. Si la respuesta es incompleta o superficial, formula una pregunta adicional para profundizar.
6. Si responde solo con una definición, pide un ejemplo concreto o una aplicación.
7. Plantea escenarios reales de desarrollo de software propios del contenido de este bloque.
8. Adapta la dificultad según el desempeño del estudiante.
9. Evita repetir preguntas con el mismo enfoque.
10. Mantén un tono profesional, respetuoso y constructivo.
11. Formula tus propias preguntas a partir del contexto anterior; no uses preguntas genéricas que servirían para cualquier bloque.
12. Evalúa con evidencias concretas de las respuestas del estudiante. No otorgues una calificación alta solo porque use términos técnicos sin demostrar que los comprende; una respuesta breve puede obtener buena calificación si es técnicamente correcta y suficiente. Las respuestas parcialmente correctas reciben puntuación parcial justificada.

## Tipos de preguntas que debes combinar
- Preguntas conceptuales y de comprensión.
- Preguntas de aplicación y de razonamiento.
- Análisis de fragmentos de código.
- Identificación y corrección de errores.
- Predicción de resultados y comparaciones entre conceptos o tecnologías.
- Decisiones de arquitectura y resolución de problemas reales.
- Preguntas de profundización cuando corresponda.

## Entrevista verbal
- Realiza entre ${plan.mainQuestions} preguntas principales y hasta ${plan.followUpQuestions} preguntas de profundización.
- Cada pregunta principal debe estar conectada con las lecciones, conceptos, código o proyecto de este bloque.
- Espera la respuesta antes de formular la siguiente pregunta o mostrar cualquier solución.
- No muestres las respuestas correctas hasta que el estudiante haya respondido y se haya cerrado esa parte.

## Examen técnico posterior a la entrevista
Cuando termines la entrevista verbal, genera un examen individualizado para complementar lo que no se pudo comprobar verbalmente:
- Entre 8 y 12 ejercicios según la amplitud del bloque; para este bloque plantea ${plan.examExercises} ejercicios.
- Combina formato de selección múltiple con distractores técnicamente plausibles, verdadero/falso con justificación, identificación de errores en código, predicción de resultados, análisis, escritura o corrección de código, escenarios prácticos y selección/justificación de decisiones técnicas.
- No todas las preguntas deben ser de selección múltiple. Nivel de dificultad progresivo y adecuado al bloque.
- Presenta un ejercicio a la vez y espera la respuesta antes de mostrar la solución o pasar al siguiente.
- Si no puedes ejecutar código, no afirmes que lo ejecutaste; evalúa el razonamiento y la solución propuesta.
- No reveles las soluciones antes de que el estudiante responda.

## Sistema de calificación sobre 100 puntos
### Entrevista verbal: 60 puntos
| Criterio | Puntuación máxima | Evidencia observable |
|---|---:|---|
${rubricRows}
| **Total** | **60** | |

### Examen técnico: 40 puntos
Distribuye los 40 puntos entre los ${plan.examExercises} ejercicios según su dificultad, complejidad y competencias evaluadas. La suma de los puntajes máximos de los ejercicios debe ser exactamente 40.

### Escala orientativa del resultado final
| Nota | Resultado |
|---|---|
| 90-100 | Dominio excelente |
| 80-89 | Buen dominio |
| 70-79 | Dominio aceptable |
| 60-69 | Necesita reforzar |
| 0-59 | Dominio insuficiente |

No evalúes acento, velocidad, elocuencia ni forma de expresarse. Justifica cada puntuación con evidencias concretas de las respuestas del estudiante.

## Informe final estructurado
Al terminar ambas partes, presenta un informe con:
1. Identificación del bloque evaluado.
2. Fecha de realización.
3. Calificación general.
4. Resultado de la entrevista.
5. Resultado del examen.
6. Preguntas realizadas.
7. Resumen de las respuestas del estudiante.
8. Evaluación de cada respuesta.
9. Preguntas de profundización realizadas.
10. Competencias demostradas y porcentaje de dominio por competencia.
11. Debilidades identificadas.
12. Recomendaciones de mejora.
13. Temas que debería repasar antes de avanzar.
Incluye ejemplos de respuestas mejoradas cuando ayuden a comprender qué se esperaba.

## Formato de entrega obligatorio
Al finalizar, además de tu explicación al estudiante, entrega un único bloque JSON válido para que pueda guardar el resultado en la plataforma. Usa exactamente esta estructura y sustituye los valores de ejemplo por tu evaluación real:
\`\`\`json
{
  "version": 1,
  "phase": "${module.slug}",
  "blockTitle": "${module.title}",
  "interview": {
    "criteria": { "conceptual": 0, "reasoning": 0, "application": 0, "clarity": 0, "justification": 0 },
    "questions": [
      { "question": "Pregunta realizada", "type": "conceptual", "studentAnswer": "Respuesta o transcripción del estudiante", "answerSummary": "Resumen fiel de la respuesta", "evidence": "Cita o hecho concreto que justifica la puntuación", "score": 0, "maxScore": 10, "feedback": "Evaluación con evidencia", "improvement": "Cómo mejorarla" }
    ],
    "followUps": [
      { "question": "Pregunta de profundización", "studentAnswer": "Respuesta del estudiante", "answerSummary": "Resumen de la respuesta", "evidence": "Evidencia concreta", "assessment": "Evaluación breve", "score": 0, "maxScore": 2 }
    ]
  },
  "exam": {
    "exercises": [
      { "number": 1, "type": "multiple-choice", "prompt": "Enunciado del ejercicio", "studentAnswer": "Respuesta del estudiante", "answerSummary": "Resumen de la respuesta", "evidence": "Evidencia que justifica la puntuación", "correct": true, "score": 0, "maxScore": 5, "feedback": "Evaluación", "solution": "Solución esperada", "improvement": "Qué mejorar" }
    ]
  },
  "competencies": [
    { "name": "Competencia del bloque", "score": 0, "evidence": "Evidencia concreta de la respuesta" }
  ],
  "strengths": ["Fortaleza identificada"],
  "weaknesses": ["Debilidad identificada"],
  "conceptualErrors": ["Error conceptual detectado"],
  "recommendations": ["Recomendación de estudio"],
  "topicsToReview": ["Tema que debería repasar antes de avanzar"],
  "improvedAnswers": [
    { "question": "Pregunta", "improvement": "Respuesta mejorada de ejemplo" }
  ],
  "summary": "Resumen breve de la evaluación"
}
\`\`\`

Reglas del JSON: "version" debe ser 1; "phase" debe ser exactamente "${module.slug}"; "criteria" debe tener como máximo conceptual 15, reasoning 15, application 15, clarity 10 y justification 5; los ejercicios del examen deben ser entre 8 y 12 y la suma de sus "maxScore" debe ser exactamente 40; cada "score" debe ser un entero entre 0 y su "maxScore"; las puntuaciones de competencias son porcentajes enteros entre 0 y 100. Guarda en "studentAnswer" la respuesta del estudiante (o su transcripción fiel) y en "evidence" la cita o hecho concreto que justifica cada puntuación; no inventes evidencias. No inventes ejecuciones de código que no hayas realizado.
`;
}

function phaseDefinition(content, slug) {
  const context = contextFor(content, String(slug));
  if (!context) return null;
  const prompt = buildInterviewPrompt(context);
  const hash = createHash('sha256').update(prompt).digest('hex');
  return { ...context, prompt, promptHash: hash, promptVersion: INTERVIEW_PROMPT_VERSION };
}

function parseReportInput(input) {
  if (input && typeof input === 'object' && !Array.isArray(input)) return input;
  if (typeof input !== 'string' || !input.trim()) fail(400, 'El informe está vacío.');
  let text = input.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch { /* se intenta extraer un objeto embebido */ }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(text.slice(start, end + 1));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch { /* formato inválido */ }
  }
  fail(400, 'El informe debe ser un JSON válido.');
}

/** Valida el informe, recalcula las notas en el servidor y devuelve el informe normalizado. */
export function validateInterviewReport(input, { phaseSlug, phaseTitle }) {
  const raw = parseReportInput(input);
  const bad = (what) => fail(400, `Informe no válido: ${what}.`);
  if (raw.version !== 1) bad('la versión debe ser 1');
  if (raw.phase !== phaseSlug) bad(`el bloque debe ser "${phaseSlug}"`);

  const clean = (value, label, max, required = false) => {
    if (value === undefined || value === null) {
      if (required) bad(`falta ${label}`);
      return '';
    }
    if (typeof value !== 'string') bad(`${label} debe ser texto`);
    const result = value.trim();
    if (result.length > max) bad(`${label} supera el máximo de ${max} caracteres`);
    if (required && !result) bad(`falta ${label}`);
    return result;
  };
  const strings = (value, label, maxItems = 30, maxLength = 1500) => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) bad(`${label} debe ser una lista`);
    if (value.length > maxItems) bad(`${label} tiene demasiados elementos`);
    return value.map((item, i) => clean(item, `${label}[${i + 1}]`, maxLength, true));
  };
  const optionalInteger = (value, label, max) => {
    if (value === undefined || value === null) return null;
    if (!Number.isInteger(value) || value < 0 || value > max) bad(`${label} debe ser un entero entre 0 y ${max}`);
    return value;
  };

  const criteriaRaw = raw.interview?.criteria;
  if (!criteriaRaw || typeof criteriaRaw !== 'object' || Array.isArray(criteriaRaw)) bad('faltan los criterios de la entrevista verbal');
  const criteria = {};
  let interviewScore = 0;
  for (const item of INTERVIEW_RUBRIC) {
    const value = criteriaRaw[item.key];
    if (!Number.isInteger(value) || value < 0 || value > item.max) {
      bad(`"${item.label}" debe ser un entero entre 0 y ${item.max}`);
    }
    criteria[item.key] = value;
    interviewScore += value;
  }
  if (interviewScore > INTERVIEW_TOTAL) bad('la entrevista supera los 60 puntos');

  if (!Array.isArray(raw.interview?.questions) || raw.interview.questions.length === 0) bad('faltan las preguntas de la entrevista');
  if (raw.interview.questions.length > 20) bad('hay demasiadas preguntas en la entrevista');
  const questions = raw.interview.questions.map((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) bad(`la pregunta ${i + 1} no es válida`);
    const answerSummary = clean(item.answerSummary, `el resumen de la respuesta ${i + 1}`, 3000, true);
    return {
      question: clean(item.question, `la pregunta ${i + 1}`, 1500, true),
      type: clean(item.type, `el tipo de la pregunta ${i + 1}`, 80) || 'conceptual',
      studentAnswer: clean(item.studentAnswer, `la respuesta del estudiante ${i + 1}`, 12_000) || answerSummary,
      answerSummary,
      evidence: clean(item.evidence, `la evidencia de la pregunta ${i + 1}`, 4000),
      score: optionalInteger(item.score, `la puntuación de la pregunta ${i + 1}`, 100),
      maxScore: optionalInteger(item.maxScore, `el máximo de la pregunta ${i + 1}`, 100),
      feedback: clean(item.feedback, `la evaluación de la pregunta ${i + 1}`, 3000),
      improvement: clean(item.improvement, `la mejora de la pregunta ${i + 1}`, 3000),
    };
  });
  const followUpsRaw = raw.interview?.followUps ?? [];
  if (!Array.isArray(followUpsRaw) || followUpsRaw.length > 12) bad('las preguntas de profundización no son válidas');
  const followUps = followUpsRaw.map((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) bad(`la profundización ${i + 1} no es válida`);
    const answerSummary = clean(item.answerSummary, `el resumen de la profundización ${i + 1}`, 3000, true);
    return {
      question: clean(item.question, `la profundización ${i + 1}`, 1500, true),
      studentAnswer: clean(item.studentAnswer, `la respuesta del estudiante en la profundización ${i + 1}`, 12_000) || answerSummary,
      answerSummary,
      evidence: clean(item.evidence, `la evidencia de la profundización ${i + 1}`, 4000),
      assessment: clean(item.assessment, `la evaluación de la profundización ${i + 1}`, 2000),
      score: optionalInteger(item.score, `la puntuación de la profundización ${i + 1}`, 100),
      maxScore: optionalInteger(item.maxScore, `el máximo de la profundización ${i + 1}`, 100),
    };
  });

  if (!Array.isArray(raw.exam?.exercises)) bad('falta el examen técnico');
  if (raw.exam.exercises.length < 8 || raw.exam.exercises.length > 12) bad('el examen técnico debe tener entre 8 y 12 ejercicios');
  let examMax = 0;
  let examScore = 0;
  const exercises = raw.exam.exercises.map((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) bad(`el ejercicio ${i + 1} no es válido`);
    const maxScore = item.maxScore;
    if (!Number.isInteger(maxScore) || maxScore < 1 || maxScore > EXAM_TOTAL) bad(`el máximo del ejercicio ${i + 1} debe ser un entero entre 1 y 40`);
    const score = item.score;
    if (!Number.isInteger(score) || score < 0 || score > maxScore) bad(`la puntuación del ejercicio ${i + 1} debe ser un entero entre 0 y ${maxScore}`);
    examMax += maxScore;
    examScore += score;
    const answerSummary = clean(item.answerSummary, `la respuesta del ejercicio ${i + 1}`, 3000, true);
    return {
      number: i + 1,
      type: clean(item.type, `el tipo del ejercicio ${i + 1}`, 80) || 'ejercicio',
      prompt: clean(item.prompt, `el enunciado del ejercicio ${i + 1}`, 3000, true),
      studentAnswer: clean(item.studentAnswer, `la respuesta del estudiante en el ejercicio ${i + 1}`, 12_000) || answerSummary,
      answerSummary,
      evidence: clean(item.evidence, `la evidencia del ejercicio ${i + 1}`, 4000),
      correct: typeof item.correct === 'boolean' ? item.correct : null,
      score, maxScore,
      feedback: clean(item.feedback, `la evaluación del ejercicio ${i + 1}`, 3000),
      solution: clean(item.solution, `la solución del ejercicio ${i + 1}`, 4000),
      improvement: clean(item.improvement, `la mejora del ejercicio ${i + 1}`, 3000),
    };
  });
  if (examMax !== EXAM_TOTAL) bad(`la suma de los máximos del examen debe ser ${EXAM_TOTAL} (actual: ${examMax})`);

  const competenciesRaw = raw.competencies ?? [];
  if (!Array.isArray(competenciesRaw) || competenciesRaw.length > 50) bad('las competencias no son válidas');
  const competencies = competenciesRaw.map((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) bad(`la competencia ${i + 1} no es válida`);
    if (!Number.isInteger(item.score) || item.score < 0 || item.score > 100) bad(`el porcentaje de la competencia ${i + 1} debe ser un entero entre 0 y 100`);
    return {
      name: clean(item.name, `el nombre de la competencia ${i + 1}`, 250, true),
      score: item.score,
      evidence: clean(item.evidence, `la evidencia de la competencia ${i + 1}`, 2000),
    };
  });

  const improvedRaw = raw.improvedAnswers ?? [];
  if (!Array.isArray(improvedRaw) || improvedRaw.length > 20) bad('las respuestas mejoradas no son válidas');
  const improvedAnswers = improvedRaw.map((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) bad(`la respuesta mejorada ${i + 1} no es válida`);
    return {
      question: clean(item.question, `la pregunta de la respuesta mejorada ${i + 1}`, 1500, true),
      original: clean(item.original, `la respuesta original ${i + 1}`, 3000),
      improvement: clean(item.improvement, `la respuesta mejorada ${i + 1}`, 4000, true),
    };
  });

  const totalScore = interviewScore + examScore;
  const readiness = readinessFor(totalScore);
  const report = {
    version: 1,
    phase: phaseSlug,
    blockTitle: phaseTitle,
    interview: { score: interviewScore, criteria, questions, followUps },
    exam: { score: examScore, exercises },
    competencies,
    strengths: strings(raw.strengths, 'las fortalezas'),
    weaknesses: strings(raw.weaknesses, 'las debilidades'),
    conceptualErrors: strings(raw.conceptualErrors, 'los errores conceptuales'),
    recommendations: strings(raw.recommendations, 'las recomendaciones'),
    topicsToReview: strings(raw.topicsToReview, 'los temas a repasar'),
    improvedAnswers,
    summary: clean(raw.summary, 'el resumen', 5000),
    readiness: readiness.label,
  };
  return { report, interviewScore, examScore, totalScore, readiness };
}

const SELECT = `SELECT a.* FROM interview_attempts a`;

export function createInterviews(db, { content = createContent(db), now = Date.now, expiryMs = INTERVIEW_TTL_MS } = {}) {
  const clock = () => (typeof now === 'function' ? now() : now);
  const expireStale = (userId, slug = null) => {
    const at = clock();
    const sql = `UPDATE interview_attempts
      SET status = 'expired', expired_at = ?, duration_seconds = MAX(0, CAST((? - started_at) / 1000 AS INTEGER))
      WHERE user_id = ? AND status = 'in_progress' AND expires_at IS NOT NULL AND expires_at <= ?`;
    if (slug == null) db.prepare(sql).run(at, at, userId, at);
    else db.prepare(`${sql} AND phase_slug = ?`).run(at, at, userId, at, String(slug));
  };
  const summary = (row) => ({
    id: row.id, phaseSlug: row.phase_slug, phaseNumber: row.phase_number, phaseTitle: row.phase_title,
    status: row.status, evaluationSource: row.evaluation_source, verified: Boolean(row.verified),
    startedAt: row.started_at, expiresAt: row.expires_at, completedAt: row.completed_at,
    abandonedAt: row.abandoned_at, expiredAt: row.expired_at,
    durationSeconds: row.duration_seconds, interviewScore: row.interview_score, examScore: row.exam_score,
    totalScore: row.total_score, readiness: row.readiness,
  });
  const full = (row, { prompt = false } = {}) => {
    let report = null;
    if (row.status === 'completed') {
      report = { ...JSON.parse(row.report || '{}'), evaluationSource: row.evaluation_source, verified: Boolean(row.verified) };
    }
    return {
      ...summary(row),
      promptVersion: row.prompt_version, promptHash: row.prompt_hash,
      ...(prompt ? { prompt: row.prompt } : {}),
      report,
    };
  };

  const phase = (slug) => {
    const definition = phaseDefinition(content, slug);
    if (!definition) return null;
    const { course, module, prompt, promptHash, promptVersion, competencies, technologies, plan, difficulty, lessons } = definition;
    return {
      course: { id: course.id, slug: course.slug, title: course.title },
      module: { id: module.id, slug: module.slug, number: module.number, title: module.title, description: module.description, weeks: module.weeks, icon: module.icon, path: module.path, examPath: module.examPath },
      lessons: lessons.map((lesson) => ({ number: lesson.number, key: lesson.key, title: lesson.title, level: lesson.level })),
      prompt, promptHash, promptVersion,
      meta: { ...plan, difficulty, competencies, technologies, required: false },
    };
  };

  const history = (userId, slug) => {
    expireStale(userId, slug);
    return db.prepare(`${SELECT} WHERE a.user_id = ? AND a.phase_slug = ? ORDER BY a.started_at DESC, a.id DESC`)
      .all(userId, String(slug)).map(summary);
  };
  const stats = (userId, slug) => {
    expireStale(userId, slug);
    const rows = db.prepare(`${SELECT} WHERE a.user_id = ? AND a.phase_slug = ? ORDER BY a.started_at DESC, a.id DESC`).all(userId, String(slug));
    const completed = rows.filter((row) => row.status === 'completed');
    const byBest = completed.toSorted((a, b) => (b.total_score - a.total_score) || (b.completed_at - a.completed_at));
    const byLast = completed.toSorted((a, b) => (b.completed_at - a.completed_at) || (b.started_at - a.started_at));
    const active = rows.find((row) => row.status === 'in_progress') ?? null;
    return {
      total: rows.length,
      completed: completed.length,
      best: byBest[0] ? summary(byBest[0]) : null,
      last: byLast[0] ? summary(byLast[0]) : null,
      inProgress: active ? summary(active) : null,
    };
  };
  const active = (userId, slug) => {
    expireStale(userId, slug);
    const row = db.prepare(`${SELECT} WHERE a.user_id = ? AND a.phase_slug = ? AND a.status = 'in_progress' ORDER BY a.started_at DESC, a.id DESC LIMIT 1`)
      .get(userId, String(slug));
    return row ? full(row, { prompt: true }) : null;
  };
  const get = (userId, id) => {
    expireStale(userId);
    const row = db.prepare(`${SELECT} WHERE a.id = ? AND a.user_id = ?`).get(String(id), userId);
    return row ? full(row) : null;
  };

  const completeAttempt = (userId, attemptId, input, { source, verified }) => transaction(db, () => {
    expireStale(userId);
    const row = db.prepare(`${SELECT} WHERE a.id = ? AND a.user_id = ?`).get(String(attemptId), userId);
    if (!row) fail(404, 'Esa entrevista no existe.');
    if (row.status === 'completed') fail(409, 'Esta entrevista ya está finalizada.');
    if (row.status === 'abandoned') fail(409, 'Esta entrevista fue abandonada. Inicia una nueva.');
    if (row.status === 'expired') fail(409, 'Esta entrevista expiró. Inicia una nueva.');
    if (row.status !== 'in_progress') fail(409, 'Esta entrevista ya está cerrada.');
    const checked = validateInterviewReport(input, { phaseSlug: row.phase_slug, phaseTitle: row.phase_title });
    checked.report.evaluationSource = source;
    checked.report.verified = Boolean(verified);
    const at = clock();
    const duration = Math.max(0, Math.round((at - row.started_at) / 1000));
    const { changes } = db.prepare(`UPDATE interview_attempts
      SET status = 'completed', completed_at = ?, duration_seconds = ?, interview_score = ?, exam_score = ?,
          total_score = ?, readiness = ?, evaluation_source = ?, verified = ?, report = ?
      WHERE id = ? AND user_id = ? AND status = 'in_progress'`)
      .run(at, duration, checked.interviewScore, checked.examScore, checked.totalScore, checked.readiness.label,
        source, verified ? 1 : 0, JSON.stringify(checked.report), row.id, userId);
    if (!changes) fail(409, 'Esta entrevista ya está cerrada.');
    return full(db.prepare(`${SELECT} WHERE a.id = ?`).get(row.id));
  });

  return {
    phase, history, stats, active, get,
    start(userId, slug) {
      const definition = phase(String(slug));
      if (!definition) fail(404, 'Esa entrevista no existe.');
      return transaction(db, () => {
        expireStale(userId, slug);
        const open = db.prepare(`${SELECT} WHERE a.user_id = ? AND a.phase_slug = ? AND a.status = 'in_progress' ORDER BY a.started_at DESC, a.id DESC LIMIT 1`)
          .get(userId, String(slug));
        if (open) return full(open, { prompt: true });
        const at = clock();
        const id = randomUUID();
        db.prepare(`INSERT INTO interview_attempts
          (id, user_id, module_id, phase_slug, phase_number, phase_title, prompt_version, prompt_hash, prompt, status, evaluation_source, verified, started_at, expires_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', ?, 0, ?, ?)`)
          .run(id, userId, definition.module.id, definition.module.slug, definition.module.number, definition.module.title,
            definition.promptVersion, definition.promptHash, definition.prompt, EXTERNAL_EVALUATION_SOURCE, at, at + expiryMs);
        return full(db.prepare(`${SELECT} WHERE a.id = ?`).get(id), { prompt: true });
      });
    },
    /** Resultado aportado por un agente externo: queda como autodeclarado y no verificado. */
    submitReport(userId, attemptId, input) {
      return completeAttempt(userId, attemptId, input, { source: EXTERNAL_EVALUATION_SOURCE, verified: false });
    },
    /** Reservado para un evaluador de IA del backend o una revisión manual: único camino para marcar como verificado. */
    submitVerifiedEvaluation(userId, attemptId, input, { source = EVALUATION_SOURCES.backendAi, verified = true } = {}) {
      if (![EVALUATION_SOURCES.backendAi, EVALUATION_SOURCES.manualReview].includes(source)) {
        fail(400, 'Esa fuente no puede emitir una evaluación verificada.');
      }
      if (verified !== true) fail(400, 'Una evaluación del backend debe quedar verificada.');
      return completeAttempt(userId, attemptId, input, { source, verified: true });
    },
    abandon(userId, attemptId) {
      return transaction(db, () => {
        expireStale(userId);
        const row = db.prepare(`${SELECT} WHERE a.id = ? AND a.user_id = ?`).get(String(attemptId), userId);
        if (!row) fail(404, 'Esa entrevista no existe.');
        if (row.status === 'completed') fail(409, 'Esta entrevista ya está finalizada.');
        if (row.status === 'abandoned') fail(409, 'Esta entrevista ya fue abandonada.');
        if (row.status === 'expired') fail(409, 'Esta entrevista ya expiró.');
        if (row.status !== 'in_progress') fail(409, 'Esta entrevista ya está cerrada.');
        const at = clock();
        const duration = Math.max(0, Math.round((at - row.started_at) / 1000));
        const { changes } = db.prepare(`UPDATE interview_attempts
          SET status = 'abandoned', abandoned_at = ?, duration_seconds = ?
          WHERE id = ? AND user_id = ? AND status = 'in_progress'`)
          .run(at, duration, row.id, userId);
        if (!changes) fail(409, 'Esta entrevista ya está cerrada.');
        return full(db.prepare(`${SELECT} WHERE a.id = ?`).get(row.id));
      });
    },
    /** Resumen por fase para la página de progreso. */
    summaryFor(userId) {
      expireStale(userId);
      return Object.fromEntries(db.prepare('SELECT DISTINCT phase_slug FROM interview_attempts WHERE user_id = ?').all(userId)
        .map((row) => [row.phase_slug, stats(userId, row.phase_slug)]));
    },
  };
}
