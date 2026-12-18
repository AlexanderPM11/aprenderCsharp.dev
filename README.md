# Backend con C# y .NET, de cero a profesional

Curso web en español, hecho con Astro. Requiere Node.js 22.23.4 o superior y, para el ejecutor de C#, el SDK de .NET 10.

```bash
npm install
npm run build:playground   # una vez: compilador de C# para el navegador (unos 33 MB, no va a git)
npm run build
npm run preview            # http://localhost:4400
npm test                   # después de build
npm run check:links        # después de build
```

`npm run dev` sirve para desarrollar. En un servidor real: `npm run build` y `npm start`.

## Documentación técnica

- Arquitectura, base de datos, evaluaciones, entrevistas con IA, seguridad y despliegue: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
- Guía operativa para agentes y desarrolladores: [`AGENTS.md`](AGENTS.md).
- Formato de contenido y banco: [`odd/content-guide.md`](odd/content-guide.md) y [`odd/bank-guide.md`](odd/bank-guide.md).

## Cuentas, evaluaciones y certificado

- Las páginas, la API (`src/pages/api`) y las reglas (`src/server`) se ejecutan en el servidor:
  **hace falta un hosting con Node**, no solo archivos.
- Los datos y el contenido viven en SQLite (`data/course.db`). Haz copias de ese archivo.
  Una base anterior se actualiza sola al arrancar, sin perder cuentas ni avance.
- Una lección se completa al aprobar su evaluación (4 de 5) y resolver su ejercicio. El examen de fase
  se abre con todas sus lecciones (aprobado: 70%). El certificado se emite solo al completar todo.
- Las preguntas y respuestas viven en la base de datos (semilla en `src/server/seed/`) y nunca se envían al navegador antes de aprobar.

| Variable | Uso | Por defecto |
| --- | --- | --- |
| `DATA_DIR` | carpeta de datos (base y archivos subidos) | `data` |
| `DATABASE_PATH` | archivo de la base de datos | `<DATA_DIR>/course.db` |
| `QUIZ_COOLDOWN_SECONDS` | espera tras un intento fallido | `30` |
| `PUBLIC_URL` | dirección pública, p. ej. `https://curso.midominio.com` (sale en el PDF) | la de la petición |
| `BACKUP_KEY` | clave de cifrado de las copias de seguridad; si falta, se genera `DATA_DIR/backup.key` (guárdala fuera del servidor: sin ella no se restaura) | generada |
| `NOTIFY_WEBHOOK_URL` | aviso opcional al terminar o fallar una copia | ninguno |
| `TRUST_PROXY` | número de proxies de confianza delante del sitio (1 en Dokploy/Traefik): de ahí sale la IP real para límites y auditoría | `0` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_ADDRESS`, `SMTP_FROM_NAME`, `SMTP_USE_SSL`, `CONTACT_RECIPIENT_EMAIL` | correo saliente para "Reportar un error" y para recuperar la contraseña; pueden ir en un archivo `.env` (ignorado por git) | sin correo |
| `PORT`, `HOST` | dónde escucha `npm start` | Astro |

Al publicar: define `PUBLIC_URL` y usa HTTPS. Si hay un proxy delante, define `TRUST_PROXY` con el número de proxies
(1 si solo está Traefik): la IP real se toma de `X-Forwarded-For` contando desde la derecha, nunca la primera.

No hay verificación de correo. La recuperación de contraseña la pide la propia persona en `/olvide` y llega solo si
el correo saliente está configurado; el enlace vale una vez y una hora.

## Panel de administración

Está en `/admin`. La primera cuenta se crea en `/cuenta` y después se convierte en superadministradora:

```bash
npm run admin:create -- correo@ejemplo.com
```

Con `DATABASE_PATH` o `DATA_DIR` distintos, usa los mismos valores al ejecutarlo. Los roles son
`student`, `admin` y `superadmin`; los permisos de cada uno están en `src/server/permissions.js`.
Las acciones de administración quedan en un registro de auditoría que no se puede editar.

## Dónde va el contenido

El contenido está en la base de datos. `src/server/seed/` llena una base **vacía** y, al arrancar,
actualiza una base anterior con el contenido v1 (5 fases) al formato v2 (8 fases y 47 lecciones).
La actualización renumera fases y lecciones conservando el avance, los intentos y los certificados
ya emitidos, y deja el mapeo en la tabla `content_migrations`; también puede revertirse con
`downgradeContent`. El formato actual del banco está en `src/server/seed/fase-1.json`…`fase-8.json`
y en `odd/bank-guide.md` (tipos `choice`, `case`, `multi`, `truefalse`, `bug`, `analysis`, `output`,
`order`, `problem` y `code`). Los proyectos integradores de cada fase viven en `modules.project` y
se muestran en `/proyectos`; el glosario sigue en `src/data/`.

Al final de cada fase hay una **Entrevista técnica con IA** opcional y complementaria: genera un
prompt contextualizado para usar con un agente externo, guarda intentos/evidencias y muestra un
informe. En esta etapa los resultados externos se guardan como **autodeclarados (no verificados)** y
no afectan al progreso ni al certificado. Detalles en `docs/ARCHITECTURE.md`.

## Licencia

MIT. Consulta el archivo LICENSE.

## Despliegue con Docker y Dokploy

Páginas y API son **un solo servicio** (un servidor Node), así que hay una imagen y un contenedor. El `docker-compose.yml`
no publica ningún puerto: Dokploy (Traefik) entra por la red de Docker y solo queda abierto el dominio.

1. En Dokploy crea una **aplicación** (buildType `dockerfile`, `Dockerfile` en la raíz) o un servicio Compose con
   este repositorio y la rama `main`. Si es aplicación, añade un montaje de volumen llamado `course-data` en
   `/data` y define `TRUST_PROXY=1` (ya viene por defecto en el compose).
2. En **Domains** añade `aprendecsharp.apolanco.com`, puerto `4400`, HTTPS con Let's Encrypt. El dominio debe
   apuntar al servidor de Dokploy antes de activar el certificado.
3. En **Environment** define `PUBLIC_URL=https://aprendecsharp.apolanco.com`, una `BACKUP_KEY` larga y aleatoria
   (guárdala fuera del servidor) y, si quieres correo, las variables `SMTP_*` y `CONTACT_RECIPIENT_EMAIL`.
4. Para el primer arranque de una base vacía puedes definir también `ADMIN_BOOTSTRAP_EMAIL` y
   `ADMIN_BOOTSTRAP_PASSWORD`: al iniciar crea (o asciende) esa cuenta a superadministradora. Entra, cambia la
   contraseña y borra esas dos variables del entorno; la cuenta queda en el volumen `/data`.
5. Despliega. Los datos (base, archivos y copias) viven en el volumen `course-data`, montado en `/data`.
   Alternativa por consola en el contenedor: crear la cuenta en `/cuenta` y ejecutar
   `docker exec <contenedor> npm run admin:create -- tu@correo.com`.

Las copias de seguridad se guardan por defecto en el mismo volumen: descárgalas desde el panel o define una carpeta
de destino en otro volumen para que sobrevivan a un fallo del disco.
