import { describe, it, expect } from 'vitest';
import { validateRegistrationPassword } from '../lib/account-validation';
describe('registration preview validation', () => {
 it('rejects a password under eight characters', () => { expect(validateRegistrationPassword('1234567', '1234567')).toBe('A senha precisa ter no mínimo 8 caracteres.'); });
 it('rejects mismatched confirmation', () => { expect(validateRegistrationPassword('abcdefgh', 'abcdefgi')).toBe('As senhas precisam ser iguais.'); });
 it('accepts matching passwords with at least eight characters', () => { expect(validateRegistrationPassword('abcdefgh', 'abcdefgh')).toBe(''); });
});
