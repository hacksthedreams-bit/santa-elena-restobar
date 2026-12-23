# Lanzamiento público de Santa Elena Restobar

Hoy https://santaelenarestobar.cl está publicada **en modo revisión**: no la indexan los buscadores (`noindex`) y el pie dice "Demostración estática". Este documento lista lo que falta para abrirla al público.

Para ver el estado en cualquier momento:

```sh
npm run prelaunch
```

## 1. Lo que debe entregar o aprobar el restaurante

| Punto | Por qué importa |
|---|---|
| **Horarios de atención** | Hoy la página dice "Horario por confirmar". Con horarios reales, el reloj indica "Abierto ahora / Cerrado" y Google puede mostrarlos. |
| **Aprobación de los textos nuevos** | Hero, "Quiénes somos", "Cómo pedir", reservas y las descripciones redactadas para los productos sin descripción de origen. |
| **Número de WhatsApp** | +56 9 6711 9121 recibe pedidos y reservas. Confirmar que es el que atiende. |
| **Cuenta de Instagram** | La página enlaza a `@santaelena_restobar`. No se pudo verificar sin iniciar sesión. |
| **Pastel De Jaiba** | No tiene precio publicado en la carta de origen. Confirmar el precio o retirarlo. |
| **Fotos reales** | Muchas imágenes están rotuladas "ilustrativa" o "de referencia". Cuando haya fotos propias, se reemplazan y el rótulo desaparece. |

## 2. Cumplimiento legal en Chile

### Ya incorporado en el sitio

- **Advertencia de alcohol** (Ley 19.925 y su reglamento de advertencias): recuadro negro "ADVERTENCIA" en cada categoría con alcohol, en la ficha, en el pedido y en el pie.
- **Mayoría de edad**: un pedido con alcohol no se puede enviar sin declarar ser mayor de 18.
- **Piezas promocionales sin alcohol**: el hero, la galería y la imagen para redes muestran comida y jugos.
- **Política de privacidad** y **términos y condiciones** (Ley 19.628, preparados para la Ley 21.719; Ley 19.496 y comercio electrónico), con enlace a SERNAC.
- **Mapa de Google** solo si la persona lo pide.
- **Fotos generadas con IA** rotuladas.

### Lo que falta para dar el sitio por "en regla"

| Punto | Dónde |
|---|---|
| Razón social, RUT, domicilio legal, representante legal y correo | `negocio.json`, luego `npm run legal` |
| Confirmar que los precios incluyen IVA | `negocio.json` → `"preciosIncluyenIva": true` |
| Medios de pago y plazo de conservación de mensajes (opcional) | `negocio.json` |
| Aprobar la condición de cancelación y la exclusión de retracto | `terminos.html`, punto 7 |
| Revisión de un abogado, incluida la advertencia: el reglamento exige en piezas publicitarias un recuadro de al menos 15% con logo del MINSAL; aquí se trató la carta como información de precios, no como publicidad | — |
| Patente de alcoholes vigente, aviso en el local y carta física además del QR | En el local |
| Derecho a usar las fotos de marcas y las generadas con IA | Revisar cada origen |
| Dos fotos de tablas de la carta muestran botellas de vino con marca, y algunos platos un schop | Decidir si se cambian |

La versión pública (`npm run build:pages:publico`) no se genera mientras falten los datos de `negocio.json`.

## 3. Lo que ya está listo

- Búsqueda, filtros por categoría y precio, orden, favoritos y vista compacta.
- Pedido por WhatsApp con total referencial y solicitud de reserva con mensaje prellenado.
- Datos estructurados (JSON-LD de restaurante), imagen para compartir (`og-image.jpg`), `robots.txt` y `sitemap.xml` (los genera el build público).
- Revisión automática de calidad y accesibilidad (`npm run quality`).

## 4. Abrir al público (cuando todo lo anterior esté aprobado)

1. Cargar los horarios reales. Hoy salen del panel del Worker, que GitHub Pages no ejecuta, así que la versión estática necesita un pequeño cambio de código; se hace cuando el restaurante los entregue.
2. Generar la versión pública:

   ```sh
   npm run build:pages:publico
   ```

3. Probar `pages-dist/` en local y publicar en la rama `gh-pages` (el `CNAME` debe conservarse).
4. Después de publicar:
   - Dar de alta el sitio en **Google Search Console** y enviar `https://santaelenarestobar.cl/sitemap.xml`.
   - Reclamar o actualizar la **ficha de Google Business Profile** con la misma dirección, teléfono y enlace a la carta.
   - Poner el enlace de la carta en la biografía de Instagram.

## 5. Pendiente de infraestructura (recomendado)

Los términos de GitHub Pages indican que no está pensado para negocios ni transacciones comerciales. Para un sitio de negocio conviene migrar a **Cloudflare Pages** conectado al mismo repositorio. Es gratis, mantiene el dominio y no cambia el código.
