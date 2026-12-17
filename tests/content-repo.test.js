// Contenido en la base de datos: semilla, publicación, edición y saneado del HTML.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/server/db.js';
import { seedContent, createContent } from '../src/server/content.js';
import { createService } from '../src/server/service.js';
import { sanitize } from '../src/server/sanitize.js';
import { COURSE, LESSONS, MODULES } from './helpers/seed.js';

test('sanitising keeps every lesson exactly as it is', () => {
  for (const lesson of LESSONS) {
    for (const field of ['explanation', 'diagram']) assert.equal(sanitize(lesson[field]), lesson[field], `${lesson.key} ${field}`);
  }
});

test('sanitising removes scripts, handlers, frames and dangerous addresses', () => {
  const dirty = [
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<p onclick="x()">hola</p>',
    '<a href="javascript:alert(1)">a</a>', '<a href="jav&#x61;script:alert(1)">a</a>', '<a href=" data:text/html,x">a</a>',
    '<iframe src="https://x"></iframe>', '<svg><script>alert(1)</script><foreignObject><body onload="x()"></foreignObject></svg>',
    '<style>body{}</style>', '<p style="background:url(https://x)">p</p>', '<rect fill="url(https://x/y)"/>',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>', '<!-- <script>x</script> -->', '<<script>script>alert(1)</script>',
    '<form action="/x"><input></form>', '<svg><a xlink:href="javascript:alert(1)">x</a><set attributeName="onmouseover" to="x"/></svg>',
  ];
  for (const html of dirty) {
    const out = sanitize(html);
    assert.ok(!/<(script|iframe|style|form|input|math|set|foreignobject|body|object|embed)/i.test(out), `${html} -> ${out}`);
    assert.ok(!/<[^>]*\s(on\w+|style)=/i.test(out), `${html} -> ${out}`);
    assert.ok(!/<[^>]*(javascript|data):/i.test(out) && !out.includes('url(https'), `${html} -> ${out}`);
  }
  assert.equal(sanitize('<p>a < b y x > 1</p>'), '<p>a &lt; b y x > 1</p>');
  assert.equal(sanitize('<div><p>abierto'), '<div><p>abierto</p></div>');
  assert.equal(sanitize('</div>suelto'), 'suelto');
  assert.equal(sanitize('<a href="/glosario">g</a><img src="/files/x.png" alt="x">'), '<a href="/glosario">g</a><img src="/files/x.png" alt="x">');
});

const setup = () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  return { db, content: createContent(db), service: createService(db, { cooldownMs: 0 }) };
};
const rejects = (action, status) => assert.throws(action, (error) => error.status === status);

test('the seed reproduces the course and runs only once', () => {
  const { db, content } = setup();
  seedContent(db);
  const [course, ...others] = content.publishedTree();
  assert.equal(others.length, 0);
  assert.equal(course.title, COURSE.title);
  assert.deepEqual(course.modules.map((m) => m.lessons.length), MODULES.map((m) => m.lessons.length));
  assert.deepEqual(course.modules.flatMap((m) => m.lessons.map((l) => l.key)), LESSONS.map((l) => l.key));
  assert.equal(course.modules[0].examKey, 'inicio');
  const lesson = content.publishedLesson('fase-1/leccion-1');
  assert.equal(lesson.explanation, LESSONS[0].explanation);
  assert.deepEqual(lesson.objectives, LESSONS[0].objectives);
  assert.equal(lesson.kinds.join(), 'quiz,exercise');
});

test('unpublished content is invisible and cannot be attempted or completed', () => {
  const { db, content, service } = setup();
  const user = service.register({ name: 'Ana Pérez', email: 'a@b.co', password: 'clave-segura-1' }).user.id;
  const lesson = content.getCourse(1).modules[0].lessons[0];
  content.setLessonStatus(lesson.id, 'draft');
  assert.equal(content.publishedLesson(lesson.key), null);
  assert.ok(!content.publishedTree()[0].modules[0].lessons.some((l) => l.key === lesson.key));
  rejects(() => service.startAttempt(user, 'quiz', lesson.key), 404);
  rejects(() => service.completeLesson(user, lesson.key), 404);
  content.setLessonStatus(lesson.id, 'published');
  content.setCourseStatus(1, 'draft');
  assert.deepEqual(content.publishedTree(), []);
  assert.equal(content.publishedLesson(lesson.key), null);
  rejects(() => service.startAttempt(user, 'quiz', lesson.key), 404);
  rejects(() => service.startAttempt(user, 'exam', '1'), 404);
  content.setCourseStatus(1, 'archived');
  assert.deepEqual(content.publishedTree(), []);
  rejects(() => content.setCourseStatus(1, 'otro'), 400);
  db.close();
});

test('a new course can be built, edited and published; bad input is refused', () => {
  const { content, service } = setup();
  const course = content.createCourse({ title: 'Otro curso', slug: 'otro', description: 'd' });
  const module = content.createModule(course, { slug: 'intro', title: 'Intro', weeks: 'Semana 1', icon: 'braces', description: '' });
  const id = content.createLesson(module, {
    slug: 'leccion-1', title: 'Hola', short: 'Hola', objectives: ['a', 'b', 'c'],
    explanation: '<p onclick="x()">texto</p><script>x</script>',
  });
  assert.equal(content.getLesson(id).key, 'intro/leccion-1');
  assert.equal(content.getLesson(id).status, 'draft');
  assert.equal(content.getLesson(id).explanation, '<p>texto</p>');
  content.updateLesson(id, { title: 'Hola de nuevo', diagram: '<svg viewBox="0 0 1 1"><rect x="0" onload="y"/></svg>' });
  assert.equal(content.getLesson(id).diagram, '<svg viewBox="0 0 1 1"><rect x="0"/></svg>');
  assert.equal(content.getLesson(id).title, 'Hola de nuevo');
  assert.equal(content.publishedTree().length, 1);
  content.setLessonStatus(id, 'published');
  content.setCourseStatus(course, 'published');
  assert.equal(content.publishedTree().length, 2);
  // Sin preguntas no hay requisitos ni examen.
  const user = service.register({ name: 'Ana Pérez', email: 'a@b.co', password: 'clave-segura-1' }).user.id;
  service.completeLesson(user, 'intro/leccion-1');
  const certificate = service.progress(user).certificates[course];
  assert.equal(certificate.course, 'Otro curso');
  assert.equal(service.progress(user).certificate, null);

  rejects(() => content.createCourse({ title: '', slug: 'x' }), 400);
  rejects(() => content.createCourse({ title: 'x', slug: 'otro' }), 409);
  rejects(() => content.createModule(course, { slug: 'admin', title: 'x' }), 400);
  rejects(() => content.createModule(course, { slug: 'fase-1', title: 'x' }), 409);
  rejects(() => content.createLesson(module, { slug: 'examen', title: 'x', short: 'x' }), 400);
  rejects(() => content.createLesson(module, { slug: 'leccion-1', title: 'x', short: 'x' }), 409);
  rejects(() => content.setQuestions('quiz', id, [{ type: 'choice', q: 'mal' }]), 400);
  content.setQuestions('quiz', id, [MODULES[0].lessons[0].quiz[0]]);
  assert.equal(content.getLesson(id).quiz.length, 1);
  content.deleteLesson(id);
  rejects(() => content.getLesson(id), 404);
});

test('an attempt over questions that changed afterwards is not graded', () => {
  const { content, service } = setup();
  const user = service.register({ name: 'Ana Pérez', email: 'a@b.co', password: 'clave-segura-1' }).user.id;
  const attempt = service.startAttempt(user, 'quiz', 'fase-1/leccion-1');
  const lesson = content.getCourse(1).modules[0].lessons[0];
  content.setQuestions('quiz', lesson.id, MODULES[0].lessons[0].quiz);
  rejects(() => service.submit(user, attempt.attemptId, attempt.questions.map(() => 0)), 409);
});
