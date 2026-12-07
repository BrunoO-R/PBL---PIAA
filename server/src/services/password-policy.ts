const MIN_PASSWORD_LENGTH = 10;

/** Subconjunto das senhas mais comuns (PT/EN) para bloqueio local sem dependência externa. */
const COMMON_PASSWORDS = new Set(
  [
    '123456', '1234567', '12345678', '123456789', '1234567890', 'password', 'password1',
    'qwerty', 'qwerty123', 'abc123', '111111', '123123', 'admin', 'admin123', 'welcome',
    'iloveyou', 'monkey', 'dragon', 'master', 'login', 'princess', 'football', 'baseball',
    'senha', 'senha123', 'senha1234', 'senh@123', 'brasil', 'brasil123', 'teste', 'teste123',
    'Teste123', 'professor', 'aluno123', 'mudar123', 'changeme', 'letmein', 'passw0rd',
    'root123456', 'administrador', 'piaa123456', 'univc12345', '12345', '000000', '654321',
    'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'sunshine', 'whatever', 'trustno1', 'access',
    'shadow', 'superman', 'michael', 'jennifer', 'hunter', 'buster', 'soccer', 'batman',
    'tigger', 'robert', 'soccer123', 'charlie', 'aa123456', 'donald', 'password123',
    '1q2w3e4r', 'q1w2e3r4', 'senha@123', 'Semestre2026', 'Univc2026', 'Piaa2026',
  ].map(value => value.toLowerCase()),
);

export type PasswordPolicyResult = { ok: true } | { ok: false; message: string };

export function validatePassword(password: string): PasswordPolicyResult {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, message: `A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.` };
  }
  if (password.length > 100) {
    return { ok: false, message: 'A senha deve ter no máximo 100 caracteres.' };
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return { ok: false, message: 'Escolha uma senha menos óbvia. Essa combinação é muito comum.' };
  }
  return { ok: true };
}

export const PASSWORD_MIN_LENGTH = MIN_PASSWORD_LENGTH;
