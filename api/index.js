export default async function handler(request, response) {
  const { initializeApp } = await import("../server/src/index.js");
  const app = await initializeApp();
  return app(request, response);
}
