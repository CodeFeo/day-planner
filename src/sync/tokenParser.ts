export function extractAccessToken(input: string): string {
  const s = input.trim();
  const idx = s.indexOf('access_token=');
  if (idx === -1) return s;
  const rawVal = s.slice(idx + 'access_token='.length).split('&')[0];
  let val = rawVal;
  try {
    val = decodeURIComponent(rawVal);
  } catch {
    val = rawVal;
  }
  return val.trim();
}

export function buildAuthUrl(clientId: string): string {
  return 'https://oauth.yandex.ru/authorize?response_type=token&client_id='
    + encodeURIComponent(clientId.trim())
    + '&redirect_uri='
    + encodeURIComponent('https://oauth.yandex.ru/verification_code');
}
