/** The two parts of Deno, which runs these functions on the server, that they use. */
declare namespace Deno {
  const env: { get: (name: string) => string | undefined }
  function serve(handler: (request: Request) => Response | Promise<Response>): void
}
