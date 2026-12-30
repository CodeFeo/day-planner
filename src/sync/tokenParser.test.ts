import { describe, it, expect } from 'vitest';
import { extractAccessToken, buildAuthUrl } from './tokenParser';

describe('tokenParser', () => {
  it('принимает чистый токен и обрезает пробелы', () => {
    expect(extractAccessToken('  y0_AgAAAA_test-token  ')).toBe('y0_AgAAAA_test-token');
  });

  it('извлекает токен из URL с фрагментом access_token', () => {
    const url = 'https://oauth.yandex.ru/verification_code#access_token=abc%2Ddef123&token_type=bearer&expires_in=31536000';
    expect(extractAccessToken(url)).toBe('abc-def123');
  });

  it('извлекает токен из query-параметра и обрабатывает кривой %-код без падения', () => {
    expect(extractAccessToken('https://oauth.yandex.ru/verification_code?access_token=tok99&state=1')).toBe('tok99');
    expect(extractAccessToken('abc%ZZdef')).toBe('abc%ZZdef');
  });

  it('buildAuthUrl содержит client_id, response_type=token и verification_code', () => {
    const u = buildAuthUrl('my client/1');
    expect(u).toContain('https://oauth.yandex.ru/authorize?');
    expect(u).toContain('response_type=token');
    expect(u).toContain('client_id=my%20client%2F1');
    expect(u).toContain('redirect_uri=https%3A%2F%2Foauth.yandex.ru%2Fverification_code');
  });
});
