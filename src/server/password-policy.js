// Política de contraseñas: longitud, nada de repeticiones, ni datos de la persona, ni claves comunes.
// Se aplica siempre en el servidor (registro, restablecimiento y cambio de contraseña).
import { fail } from './errors.js';

const plain = (value) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// Las más habituales (comparadas en minúsculas). No es una lista exhaustiva: solo corta lo obvio.
const COMMON = new Set([
  '1234567890', '12345678910', '123456789123', '0123456789', '1234554321', '0987654321', '1122334455',
  '1020304050', '1111111111', '0000000000', '123123123123', 'qwertyuiop', 'qwerty12345', 'qwertyuiop12',
  'qazwsxedc123', '1q2w3e4r5t', '1qaz2wsx3edc', '123qweasdzxc', 'asdfghjkl1', 'zxcvbnm123', 'qazwsx1234',
  'password12', 'password123', 'password1234', 'password12345', 'passw0rd12', 'p@ssw0rd12', 'passw0rd123',
  'password00', 'passw0rd1234', 'contraseña', 'contrasena', 'contraseña1', 'contrasena1', 'contraseña123',
  'contrasena123', 'contrasena12', 'micontraseña', 'mipassword', 'admin12345', 'administrador',
  'administrator', 'administrador1', 'root123456', 'letmein123', 'welcome123', 'changeme123', 'bienvenido',
  'bienvenido1', 'bienvenida1', 'holamundo1', 'hola123456', 'hello12345', 'monkey1234', 'dragon1234',
  'football12', 'baseball12', 'soccer1234', 'superman12', 'batman1234', 'starwars12', 'princess12',
  'sunshine12', 'iloveyou12', 'iloveyou123', 'trustno1xx', 'whatever12', 'freedom123', 'master1234',
  'shadow1234', 'michael123', 'jennifer12', 'jordan1234', 'hunter1234', 'buster1234', 'harley1234',
  'andrew1234', 'tigger1234', 'summer1234', 'robert1234', 'access1234', 'flower1234', 'secret1234',
  'computer12', 'internet12', 'samsung123', 'google1234', 'facebook12', 'whatsapp12', 'instagram1',
  'telefono12', 'correo1234', 'usuario123', 'clave12345', 'abcdefghij', 'abc1234567', 'abcdef1234',
  'a123456789', '123456789a', '1234567890a', 'aa12345678', 'abcdef123456', 'aprendecsharp',
  'aprendercsharp', 'csharp1234', 'programacion', 'informatica', 'universidad', 'navidad123',
  'navidad2024', 'navidad2025', 'navidad2026', 'viernes123', 'lunes12345', 'mexico1234', 'colombia12',
  'ecuador123', 'peru123456', 'argentina1', 'espana1234', 'españa1234', 'carlos1234', 'daniel1234',
  'juan123456', 'maria12345', 'pedro12345', 'laura12345', 'carmen1234', 'isabel1234', 'pablo12345',
]);

/**
 * Comprueba la contraseña nueva. email y name son los de la cuenta: la contraseña no puede
 * contenerlos (si son de 4 letras o más). Devuelve la misma contraseña si pasa.
 */
export function checkPassword(password, { email = '', name = '' } = {}) {
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    fail(400, 'La contraseña necesita entre 10 y 128 caracteres.');
  }
  if (new Set(password).size === 1) fail(400, 'La contraseña no puede ser el mismo carácter repetido.');
  const lower = plain(password);
  if (COMMON.has(lower)) fail(400, 'Esa contraseña es demasiado común. Elige una más difícil de adivinar.');
  const local = plain(email).split('@')[0];
  const tokens = plain(name).split(/\s+/).filter((token) => token.length >= 4);
  if ((local.length >= 4 && lower.includes(local)) || tokens.some((token) => lower.includes(token))) {
    fail(400, 'La contraseña no puede contener tu correo ni tu nombre.');
  }
  return password;
}
