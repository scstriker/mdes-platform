type ApiContext = {
  env: { MDES_API: { fetch(request: Request): Promise<Response> } };
  request: Request;
};

export function onRequest({ env, request }: ApiContext): Promise<Response> {
  return env.MDES_API.fetch(request);
}
