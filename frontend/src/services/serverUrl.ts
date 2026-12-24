// A second device must reach the development machine, not its own localhost.
const endpoint = process.env.REACT_APP_API_URL || 'http://localhost:3001';
export function serverUrl() {
  if (process.env.NODE_ENV !== 'development' || !endpoint.startsWith('http://localhost:')) return endpoint;
  const url = new URL(endpoint);
  url.hostname = window.location.hostname;
  return url.origin;
}
