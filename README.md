# Informe de visitas técnicas — Templaclima

Sistema web para que los técnicos de climatización carguen los informes de
cada visita desde el celular: datos del cliente, fotos, y un **comentario
técnico redactado automáticamente** a partir de lo que cargó el técnico
(con IA si hay una API key de Anthropic configurada, o con una plantilla
automática si todavía no la tenés). Cada visita se puede descargar como
**PDF** con el membrete de Templaclima.

## Qué incluye

- Login por técnico (cada uno ve solo sus visitas; el admin ve todas).
- Formulario de visita: datos del cliente, tipo de equipo, motivo, checklist
  de tareas realizadas, observaciones libres y carga de fotos (multi-foto,
  incluye acceso directo a la cámara del celular).
- Comentario técnico generado automáticamente al guardar la visita.
- Informe en PDF descargable/imprimible, con logo, datos, fotos y comentario.
- Panel de administrador para dar de alta técnicos.

## 1. Correr el sistema en tu computadora (para probarlo)

Necesitás tener [Node.js](https://nodejs.org) instalado (versión 18 o
superior).

```bash
npm install
copy .env.example .env
```

Abrí el archivo `.env` y completá al menos `ADMIN_EMAIL` y `ADMIN_PASSWORD`
(son las credenciales con las que vas a entrar la primera vez). Después:

```bash
npm start
```

Abrí `http://localhost:3000` e ingresá con esas credenciales. Desde el menú
"Técnicos" podés dar de alta al resto del equipo.

> Mientras no configures `ANTHROPIC_API_KEY`, el comentario técnico se arma
> con una plantilla automática (no rompe nada, simplemente es un texto más
> simple). En cuanto cargues la clave, se genera con IA.

## 2. Poner el logo de Templaclima

Cuando tengas el archivo del logo, guardalo como:

```
public/img/logo.png
```

(ideal: PNG con fondo transparente, alto aproximado 150–300px). El sistema
lo va a usar automáticamente en la web y en los PDF. Si no existe ese
archivo, se muestra el nombre "TEMPLACLIMA" como logo de texto.

## 3. Conseguir la API key de Anthropic (para los comentarios con IA)

1. Entrá a [console.anthropic.com](https://console.anthropic.com) y creá una
   cuenta (o iniciá sesión).
2. Cargá un método de pago (el uso de este sistema es muy bajo: son textos
   cortos, el costo estimado es de centavos de dólar por informe).
3. Andá a **API Keys** → **Create Key**, copiá la clave (empieza con
   `sk-ant-...`).
4. Pegala en la variable `ANTHROPIC_API_KEY` (en tu `.env` local, o como
   variable de entorno en Render — ver abajo). No compartas esta clave.

## 4. Desplegar en Render (para que los técnicos accedan desde el celular)

1. Subí esta carpeta a un repositorio de GitHub (podés pedirme ayuda con
   esto si querés).
2. En [render.com](https://render.com), creá cuenta → **New** → **Blueprint**
   → seleccioná el repositorio. Render va a leer el archivo `render.yaml`
   incluido en el proyecto y va a configurar el servicio automáticamente,
   incluyendo un **disco persistente** para que los datos y las fotos no se
   borren en cada actualización.
3. Cuando te pida las variables marcadas como secretas, completá:
   - `ADMIN_PASSWORD`: la contraseña del administrador.
   - `ANTHROPIC_API_KEY`: la clave del paso 3 (o dejala vacía por ahora).
4. Al terminar el despliegue, Render te da una URL pública
   (`https://informe-visitas-templaclima.onrender.com` o similar). Esa es la
   dirección que usan los técnicos desde el celular.
5. Entrá con el email/contraseña de administrador y cargá a los técnicos
   desde "Técnicos".

> Importante: el plan gratuito de Render no admite disco persistente, así
> que los datos se perderían en cada reinicio. El `render.yaml` usa el plan
> `starter` (pago, económico) justamente para poder agregar el disco. Si
> preferís no pagar hosting todavía, puedo ayudarte a evaluar alternativas
> (Railway, un VPS propio, etc.).

## Estructura del proyecto

```
src/
  server.js        punto de entrada
  db.js             base de datos (SQLite) y usuario admin inicial
  routes/           auth.js, visits.js, admin.js
  utils/ai.js        generación del comentario técnico (IA + plantilla)
  utils/pdf.js        generación del informe en PDF
views/               páginas (EJS)
public/               CSS y logo
data/, uploads/       base de datos y fotos (no se suben a git)
```
