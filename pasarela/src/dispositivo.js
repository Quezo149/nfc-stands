// Clasifica el User-Agent en una de las categorías de la tabla visitas.
// Solo se guarda la categoría, nunca el User-Agent completo.

export function tipoDispositivo(userAgent) {
  const ua = userAgent || '';
  // Android va primero: su User-Agent también dice "Linux".
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipod/i.test(ua)) return 'iphone';
  if (/windows|macintosh|mac os x|cros|x11|linux/i.test(ua)) return 'computador';
  return 'otro';
}
