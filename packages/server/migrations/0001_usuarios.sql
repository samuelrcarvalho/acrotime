CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  apelido TEXT,
  criado_em INTEGER NOT NULL
);
