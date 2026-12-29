-- Quem quis deixar o e-mail. Sem confirmação: não identifica ninguém e não serve para entrar, por isso pode repetir.
CREATE TABLE cadastros (
  usuario_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  criado_em INTEGER NOT NULL
);
