import { describe, expect, it } from 'vitest';
import {
  hashToken,
  signAccess,
  signRefresh,
  signReset,
  verifyAccess,
  verifyRefresh,
  verifyReset,
} from '../src/utils/token.js';
import { isAllowedFile, safeFilename, storedFilename } from '../src/utils/file.js';

describe('token utils', () => {
  it('подписывает и проверяет access-токен', () => {
    const token = signAccess({ id: 'user-1', email: 'a@example.com' });
    const payload = verifyAccess(token);
    expect(payload.sub).toBe('user-1');
    expect(payload.purpose).toBe('access');
  });

  it('подписывает refresh и reset с разными purpose', () => {
    const refresh = signRefresh('user-1');
    expect(verifyRefresh(refresh.token).jti).toBe(refresh.jti);
    const reset = signReset('user-1');
    expect(verifyReset(reset).purpose).toBe('reset');
  });

  it('не принимает токен другой цели', () => {
    const refresh = signRefresh('user-1').token;
    expect(() => verifyAccess(refresh)).toThrow(/Неверный тип токена/);
  });

  it('хеширует токен стабильно', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).not.toBe(hashToken('abd'));
  });
});

describe('file utils', () => {
  it('очищает имя файла от путей и символов', () => {
    expect(safeFilename('../../evil?<file>.png')).toBe('evil__file_.png');
  });

  it('запрещает исполняемые и html-файлы', () => {
    expect(isAllowedFile('application/x-msdownload', 'virus.exe')).toBe(false);
    expect(isAllowedFile('text/html', 'page.html')).toBe(false);
    expect(isAllowedFile('image/png', 'shot.png')).toBe(true);
    expect(isAllowedFile('application/pdf', 'report.pdf')).toBe(true);
  });

  it('генерирует случайное имя с расширением', () => {
    const first = storedFilename('Фото.PNG');
    const second = storedFilename('Фото.PNG');
    expect(first).not.toBe(second);
    expect(first.endsWith('.png')).toBe(true);
  });
});
