const sessionKey = 'afterhours.session';

export async function api(path, { token, method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch('/api' + path, {
      method, signal,
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('We could not reach the server. Check your connection and try again.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const error = new Error(data?.error || 'Something went wrong. Please try again.');
    error.status = response.status;
    if (error.status === 401 && token) window.dispatchEvent(new Event('session-expired'));
    throw error;
  }
  return data;
}

export function readSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(sessionKey));
    return value?.token && value?.user ? value : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
  else sessionStorage.removeItem(sessionKey);
}
