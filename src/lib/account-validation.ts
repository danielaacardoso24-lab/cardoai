export function validateRegistrationPassword(password: string, confirmation: string): string {
 if (password.length < 8) return 'A senha precisa ter no mínimo 8 caracteres.';
 if (password !== confirmation) return 'As senhas precisam ser iguais.';
 return '';
}
