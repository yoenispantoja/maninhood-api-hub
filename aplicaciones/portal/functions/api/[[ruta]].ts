// Pages Function: expone la API bajo el dominio propio (https://hub.manin-hood.com/api/...)
// sin dominio personalizado en el Worker, que exigiría mover el DNS a Cloudflare.
// Reenvía la petición tal cual por un service binding (sin salir a internet) quitando el
// prefijo /api. El Worker sigue validando, limitando y contando como siempre.
interface Entorno {
  API: { fetch: (peticion: Request) => Promise<Response> };
}

export const onRequest = ({ request, env }: { request: Request; env: Entorno }): Promise<Response> => {
  const url = new URL(request.url);
  url.pathname = url.pathname.replace(/^\/api(?=\/|$)/, '') || '/';
  const reenvio = new Request(url, request);
  // Solo para que openapi.json anuncie la dirección pública con su prefijo.
  reenvio.headers.set('X-Prefijo-Publico', '/api');
  // Una petición GET del mismo origen no lleva cabecera Origin, y la clave pública se valida contra
  // ella: el portal propio (Sec-Fetch-Site: same-origin) se identifica con su origen real.
  if (!request.headers.has('Origin') && request.headers.get('Sec-Fetch-Site') === 'same-origin') reenvio.headers.set('Origin', url.origin);
  return env.API.fetch(reenvio);
};
