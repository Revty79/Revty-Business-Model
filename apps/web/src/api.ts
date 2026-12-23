export async function api<T = void>(
  path: string,
  data?: unknown,
  method = 'POST',
  headers?: Record<string, string>,
): Promise<T> {
  const response = await fetch(
    '/api/' + path,
    data === undefined
      ? { headers }
      : {
          method,
          body: JSON.stringify(data),
          headers: { 'Content-Type': 'application/json', 'X-Revty': '1', ...headers },
        },
  )
  const result = await response.json()
  if (!response.ok) {
    if (response.status === 401 && path !== 'login') window.dispatchEvent(new Event('session-ended'))
    throw Error(result.error ?? 'Unable to complete this request.')
  }
  return result
}
export function message(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : 'Unable to reach Revty. Check your connection and try again.'
}
