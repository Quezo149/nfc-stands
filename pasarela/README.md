# Pasarela con contador (prototipo)

Prueba de concepto: una tarjeta NFC, un QR y un enlace llevan a la misma pasarela,
que cuenta cada visita según su origen. Corre en Cloudflare Workers con una base D1.
Es un prototipo: la API es pública y no hay panel privado.

## Estructura

| Ruta | Qué es |
|---|---|
| `wrangler.jsonc` | Configuración del Worker `nfc-pasarela` (assets + base D1 `nfc-contador`) |
| `src/index.js` | Worker: atiende `/api/*`; lo demás lo sirven los archivos de `public/` |
| `public/` | Páginas estáticas (pasarela `/t/`, `/destino/`, `/contador/`) |
| `migrations/` | Esquema de la base D1, aplicado con `wrangler d1 migrations` |

## Comandos

Desde esta carpeta, con `npm install` hecho y la sesión de `npx wrangler login` iniciada:

```
npm run deploy            # publica el Worker y los archivos estáticos
npm run db:migrar         # aplica migraciones pendientes en la base remota
npm run dev               # servidor local (usa una base D1 local)
npm run db:migrar-local   # aplica migraciones en la base local
```

## Estado

Avance según el plan del prototipo:

1. Base en Cloudflare: Worker y base D1 creados. `GET /api/salud` confirma que el Worker llega a la base.
