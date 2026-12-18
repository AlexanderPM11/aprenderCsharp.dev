// Retos de programación con pruebas ocultas en el banco del servidor.
// El navegador compila y ejecuta el C# con el worker del playground; las pruebas no se
// incluyen en el HTML de la página y solo se entregan al pulsar "Comprobar".
import { fail } from './errors.js';

const test = (name, check) => ({ name, check });

export const CHALLENGES = [
  {
    id: 'sumar-pares',
    title: 'Sumar números pares',
    phase: 'fase-1',
    lessonKey: 'fase-1/leccion-4',
    level: 'basico',
    difficulty: 'Básico',
    statement: 'Implementa `Retos.SumarPares(int[] numeros)` para devolver la suma de todos los números pares del arreglo. Si el arreglo está vacío o no contiene pares, devuelve 0.',
    starter: `public static class Retos
{
    public static int SumarPares(int[] numeros)
    {
        // Escribe tu solución aquí
        return 0;
    }
}`,
    steps: [
      'Declara una variable acumuladora inicializada en 0.',
      'Recorre el arreglo completo con un bucle o con LINQ.',
      'Comprueba si cada número es par antes de sumarlo.',
      'Devuelve el acumulador al terminar.',
    ],
    hints: [
      'Puedes usar el operador % para saber si un número es divisible entre 2.',
      'Un número negativo también puede ser par: lo importante es que el resto sea 0.',
      'Puedes resolverlo con un bucle foreach o con numeros.Where(...).Sum().',
    ],
    tests: [
      test('Arreglo vacío devuelve 0', 'Retos.SumarPares(Array.Empty<int>()) == 0'),
      test('Suma los pares de 1, 2, 3 y 4', 'Retos.SumarPares(new[] { 1, 2, 3, 4 }) == 6'),
      test('Incluye negativos pares', 'Retos.SumarPares(new[] { -2, 5, 8 }) == 6'),
      test('Sin pares devuelve 0', 'Retos.SumarPares(new[] { 1, 3, 5 }) == 0'),
    ],
    explanation: 'La solución correcta recorre cada número y suma solo los que tienen resto 0 al dividirlos entre 2. Un error común es inicializar el acumulador dentro del bucle o confundir el operador % con la división entera.',
    commonErrors: ['Inicializar el acumulador dentro del bucle', 'Comprobar n / 2 == 0 en lugar de n % 2 == 0'],
  },
  {
    id: 'contar-vocales',
    title: 'Contar vocales en un texto',
    phase: 'fase-2',
    lessonKey: 'fase-2/leccion-2',
    level: 'basico',
    difficulty: 'Básico',
    statement: 'Implementa `Retos.ContarVocales(string texto)` para devolver cuántas vocales (a, e, i, o, u) contiene el texto, sin distinguir mayúsculas de minúsculas. Los textos vacíos o con otros caracteres devuelven 0.',
    starter: `public static class Retos
{
    public static int ContarVocales(string texto)
    {
        // Escribe tu solución aquí
        return 0;
    }
}`,
    steps: [
      'Recorre el texto carácter por carácter.',
      'Normaliza cada carácter a minúscula para no repetir condiciones.',
      'Cuenta solo las vocales a, e, i, o, u.',
      'Devuelve el contador final.',
    ],
    hints: [
      'Convierte el texto con ToLowerInvariant() o cada carácter con char.ToLowerInvariant.',
      'Puedes comprobar si un carácter está en "aeiou" con Contains.',
      'Puedes usar un bucle foreach sobre el string.',
    ],
    tests: [
      test('Texto vacío devuelve 0', 'Retos.ContarVocales("") == 0'),
      test('Cuenta vocales en minúscula', 'Retos.ContarVocales("hola") == 2'),
      test('No distingue mayúsculas', 'Retos.ContarVocales("PROGRAMAR") == 3'),
      test('Sin vocales devuelve 0', 'Retos.ContarVocales("xyz") == 0'),
      test('Cuenta todas las vocales', 'Retos.ContarVocales("aeiou") == 5'),
    ],
    explanation: 'Se recorre el texto y se compara cada carácter convertido a minúscula con las cinco vocales. Si comparas con mayúsculas sin normalizar, perderás respuestas correctas; si cuentas letras repetidas de más, conviene apoyarte en una cadena constante "aeiou".',
    commonErrors: ['Olvidar mayúsculas', 'Contar espacios o consonantes por una condición mal escrita'],
  },
  {
    id: 'tiene-duplicados',
    title: 'Detectar números repetidos',
    phase: 'fase-2',
    lessonKey: 'fase-2/leccion-3',
    level: 'intermedio',
    difficulty: 'Intermedio',
    statement: 'Implementa `Retos.TieneDuplicados(int[] numeros)` para devolver `true` si algún número aparece al menos dos veces y `false` en caso contrario. Un arreglo vacío o con un solo elemento no tiene duplicados.',
    starter: `public static class Retos
{
    public static bool TieneDuplicados(int[] numeros)
    {
        // Escribe tu solución aquí
        return false;
    }
}`,
    steps: [
      'Decide qué estructura usarás para recordar los números ya vistos.',
      'Recorre el arreglo y comprueba si el número actual ya apareció.',
      'Si aparece, devuelve true inmediatamente.',
      'Si terminas el recorrido sin repetidos, devuelve false.',
    ],
    hints: [
      'Un HashSet<int> guarda elementos únicos y responde Contains en tiempo promedio constante.',
      'También puedes usar LINQ: compara numeros.Length con numeros.Distinct().Count().',
      'Piensa en el caso del arreglo vacío: no debe fallar.',
    ],
    tests: [
      test('Arreglo vacío no tiene duplicados', 'Retos.TieneDuplicados(Array.Empty<int>()) == false'),
      test('Un solo elemento no tiene duplicados', 'Retos.TieneDuplicados(new[] { 1 }) == false'),
      test('Elementos distintos devuelve false', 'Retos.TieneDuplicados(new[] { 1, 2, 3 }) == false'),
      test('Detecta un número repetido', 'Retos.TieneDuplicados(new[] { 1, 2, 1 }) == true'),
      test('Detecta duplicados consecutivos y negativos', 'Retos.TieneDuplicados(new[] { 0, -1, -1 }) == true'),
    ],
    explanation: 'La solución eficiente guarda cada número en un HashSet y devuelve true cuando Add no puede insertarlo porque ya existe. Comparar todos los pares con dos bucles funciona, pero cuesta O(n²); con HashSet o Distinct el enfoque es O(n) promedio.',
    commonErrors: ['Usar dos bucles sin detenerte cuando ya encontraste el duplicado', 'Olvidar que el arreglo puede estar vacío', 'Comparar contra el índice en vez del valor'],
  },
  {
    id: 'normalizar-nombres',
    title: 'Normalizar y ordenar nombres con LINQ',
    phase: 'fase-4',
    lessonKey: 'fase-4/leccion-4',
    level: 'intermedio',
    difficulty: 'Intermedio',
    statement: 'Implementa `Retos.NormalizarNombres(IEnumerable<string> nombres)` para devolver una `List<string>` con los nombres sin espacios al inicio ni al final, descartando los vacíos, sin duplicados y ordenados alfabéticamente sin distinguir mayúsculas de minúsculas.',
    starter: `public static class Retos
{
    public static List<string> NormalizarNombres(IEnumerable<string> nombres)
    {
        // Escribe tu solución aquí
        return new List<string>();
    }
}`,
    steps: [
      'Limpia cada nombre con Trim y elimina los que queden vacíos.',
      'Elimina duplicados sin perder el orden de la consulta.',
      'Ordena con StringComparer.OrdinalIgnoreCase.',
      'Materializa el resultado con ToList().',
    ],
    hints: [
      'El orden de los operadores LINQ importa: piensa cuándo conviene Trim y cuándo Distinct.',
      'Para ordenar sin distinguir mayúsculas pasa StringComparer.OrdinalIgnoreCase a OrderBy.',
      'Select, Where, Distinct, OrderBy y ToList se pueden encadenar.',
    ],
    tests: [
      test('Limpia, quita vacíos y duplicados', 'Retos.NormalizarNombres(new[] { " Ana ", "Luis", "", "  ", "Ana" }).SequenceEqual(new[] { "Ana", "Luis" })'),
      test('Ordena sin distinguir mayúsculas', 'Retos.NormalizarNombres(new[] { "Zoe", "ana", "Luis" }).SequenceEqual(new[] { "ana", "Luis", "Zoe" })'),
      test('Entrada vacía devuelve lista vacía', 'Retos.NormalizarNombres(Array.Empty<string>()).Count == 0'),
      test('Conserva el nombre limpio', 'Retos.NormalizarNombres(new[] { "  Marta  " }).Single() == "Marta"'),
    ],
    explanation: 'LINQ permite expresar la transformación como una tubería: Select(Trim), Where(!string.IsNullOrWhiteSpace), Distinct y OrderBy con StringComparer.OrdinalIgnoreCase, y ToList para materializar. Si ordenas antes de limpiar, los espacios pueden alterar el resultado; si olvidas ToList, devuelves una consulta diferida en lugar de la lista pedida.',
    commonErrors: ['Devolver la consulta LINQ sin materializarla', 'Quitar duplicados antes de Trim', 'Ordenar con la comparación sensible a mayúsculas por defecto'],
  },
  {
    id: 'segundo-mayor',
    title: 'Segundo número mayor distinto',
    phase: 'fase-4',
    lessonKey: 'fase-4/leccion-8',
    level: 'avanzado',
    difficulty: 'Avanzado',
    statement: 'Implementa `Retos.SegundoMayor(int[] numeros)` para devolver el segundo valor más grande sin contar duplicados. Si no existe un segundo valor distinto, devuelve -1.',
    starter: `public static class Retos
{
    public static int SegundoMayor(int[] numeros)
    {
        // Escribe tu solución aquí
        return -1;
    }
}`,
    steps: [
      'Elimina duplicados antes de buscar posiciones.',
      'Ordena de mayor a menor o recorre llevando los dos mayores distintos.',
      'Si hay menos de dos valores distintos devuelve -1.',
      'Comprueba también los casos con ceros y negativos.',
    ],
    hints: [
      'Distinct() sobre el arreglo elimina los repetidos sin que tengas que comparar manualmente.',
      'OrderByDescending(n => n).Skip(1).FirstOrDefault() es una opción, pero cuidado con el valor por defecto.',
      'Si usas un centinela, comprueba primero cuántos valores distintos hay.',
    ],
    tests: [
      test('Devuelve el segundo mayor de 1, 2, 3 y 4', 'Retos.SegundoMayor(new[] { 1, 2, 3, 4 }) == 3'),
      test('Ignora duplicados del máximo', 'Retos.SegundoMayor(new[] { 5, 5, 2 }) == 2'),
      test('Un solo elemento devuelve -1', 'Retos.SegundoMayor(new[] { 7 }) == -1'),
      test('Arreglo vacío devuelve -1', 'Retos.SegundoMayor(Array.Empty<int>()) == -1'),
      test('Detecta el segundo mayor distinto', 'Retos.SegundoMayor(new[] { 10, 9, 9, 8 }) == 9'),
      test('Acepta el cero como segundo mayor', 'Retos.SegundoMayor(new[] { 0, 0, 1 }) == 0'),
    ],
    explanation: 'Primero se eliminan los duplicados para que el segundo mayor sea realmente distinto. Después se ordena o se mantienen los dos valores mayores. El error más común es ordenar sin Distinct y devolver el mismo valor máximo; otro es usar 0 como centinela y confundir un segundo mayor legítimo de 0 con ausencia de resultado.',
    commonErrors: ['No eliminar duplicados', 'Usar 0 como valor centinela', 'No comprobar si hay al menos dos valores distintos'],
  },
  {
    id: 'validar-retiro',
    title: 'Validar un retiro bancario',
    phase: 'fase-3',
    lessonKey: 'fase-3/leccion-2',
    level: 'basico',
    difficulty: 'Básico',
    statement: 'Implementa `Retos.PuedeRetirar(decimal saldo, decimal monto)` para devolver `true` solo si el monto es mayor que cero y no supera el saldo disponible. No debe permitir retiros negativos, de cero ni mayores que el saldo.',
    starter: `public static class Retos
{
    public static bool PuedeRetirar(decimal saldo, decimal monto)
    {
        // Escribe tu solución aquí
        return false;
    }
}`,
    steps: [
      'Comprueba primero que el monto sea estrictamente mayor que cero.',
      'Comprueba después que el monto no supere el saldo.',
      'Devuelve true solo si se cumplen ambas condiciones.',
      'Prueba con monto 0, monto negativo y monto igual al saldo.',
    ],
    hints: [
      'Puedes combinar las dos comprobaciones con el operador &&.',
      'Recuerda que monto == saldo sí es un retiro válido: vacía la cuenta.',
      'Usa decimal en las comparaciones; no conviertas a double.',
    ],
    tests: [
      test('Permite un retiro válido', 'Retos.PuedeRetirar(100m, 30m) == true'),
      test('Permite retirar todo el saldo', 'Retos.PuedeRetirar(50m, 50m) == true'),
      test('Rechaza monto cero', 'Retos.PuedeRetirar(100m, 0m) == false'),
      test('Rechaza monto negativo', 'Retos.PuedeRetirar(100m, -10m) == false'),
      test('Rechaza monto mayor que el saldo', 'Retos.PuedeRetirar(40m, 41m) == false'),
    ],
    explanation: 'La regla de negocio se expresa con una condición compuesta: monto > 0 && monto <= saldo. Usar monto < saldo por error rechazaría retiros válidos que vacían la cuenta; aceptar montos negativos aumentaría el saldo en lugar de reducirlo. Validar en un método de la clase mantiene la regla encapsulada y fácil de probar.',
    commonErrors: ['Usar monto < saldo en lugar de monto <= saldo', 'No rechazar montos negativos', 'Validar después de modificar el saldo'],
  },
];

export const CHALLENGE_MAP = new Map(CHALLENGES.map((challenge) => [challenge.id, challenge]));

export function publicChallenge(challenge) {
  return {
    id: challenge.id, title: challenge.title, phase: challenge.phase, lessonKey: challenge.lessonKey,
    level: challenge.level, difficulty: challenge.difficulty, statement: challenge.statement,
    starter: challenge.starter, steps: challenge.steps, hints: challenge.hints,
    explanation: challenge.explanation, commonErrors: challenge.commonErrors,
    testCount: challenge.tests.length,
  };
}

export function getChallenge(id) {
  return CHALLENGE_MAP.get(String(id)) ?? null;
}

const escapeCSharp = (value) => String(value)
  .replaceAll('\\', '\\\\')
  .replaceAll('"', '\\"')
  .replaceAll('\r', '')
  .replaceAll('\n', '\\n');

export function buildChallengeCode(challenge, userCode) {
  if (typeof userCode !== 'string' || userCode.trim().length < 10) fail(400, 'Escribe tu solución en C# antes de comprobar.');
  if (userCode.length > 30_000) fail(400, 'La solución es demasiado grande.');
  const usingLines = [...userCode.matchAll(/^\s*using\s+[\w.]+\s*;\s*$/gm)].map((match) => match[0].trim());
  const body = userCode.replace(/^\s*using\s+[\w.]+\s*;\s*$/gm, '').trim();
  if (!body) fail(400, 'Escribe tu solución en C# antes de comprobar.');
  const harness = [
    'int __passed = 0;',
    'int __total = 0;',
    'void __test(string name, Func<bool> body)',
    '{',
    '    __total++;',
    '    try',
    '    {',
    '        if (body()) { __passed++; Console.WriteLine($"__TEST__|OK|{name}"); }',
    '        else { Console.WriteLine($"__TEST__|FAIL|{name}|El resultado no coincide con el esperado."); }',
    '    }',
    '    catch (Exception ex)',
    '    {',
    '        Console.WriteLine($"__TEST__|FAIL|{name}|{ex.GetType().Name}: {ex.Message}");',
    '    }',
    '}',
    ...challenge.tests.map((item) => `__test("${escapeCSharp(item.name)}", () => ${item.check});`),
    'Console.WriteLine($"__SUMMARY__|{__passed}|{__total}");',
  ].join('\n');
  return `${[...usingLines, harness, '', body].filter(Boolean).join('\n')}\n`;
}
