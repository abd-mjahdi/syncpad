// Same origin as the page. Vite proxies /api and /socket.io to the backend,
// so localhost and a LAN IP both work without a baked-in address.
export function getApiUrl() {
  return "/api";
}

export function getSocketUrl() {
  return undefined;
}
