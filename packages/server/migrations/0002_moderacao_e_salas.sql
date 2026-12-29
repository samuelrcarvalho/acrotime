CREATE TABLE denuncias (
  id TEXT PRIMARY KEY,
  criada_em INTEGER NOT NULL,
  sala TEXT NOT NULL,
  denunciante_id TEXT NOT NULL,
  denunciado_id TEXT NOT NULL,
  denunciado_apelido TEXT NOT NULL,
  motivo TEXT NOT NULL,
  -- JSON com as últimas mensagens da sala naquele momento.
  conversa TEXT NOT NULL,
  resolvida_em INTEGER,
  resolvida_por TEXT
);
CREATE INDEX denuncias_criada_em ON denuncias (criada_em);
-- Repetir a denúncia da mesma pessoa não enche a lista.
CREATE UNIQUE INDEX denuncias_abertas ON denuncias (denunciado_id, denunciante_id) WHERE resolvida_em IS NULL;

CREATE TABLE bloqueios (
  usuario_id TEXT PRIMARY KEY,
  apelido TEXT NOT NULL,
  criado_em INTEGER NOT NULL,
  criado_por TEXT NOT NULL
);

-- Só o que o administrador mudou ou criou; o resto vem do pacote do idioma.
CREATE TABLE salas (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  resumo TEXT NOT NULL,
  texto TEXT NOT NULL,
  -- JSON com um tema por item; o que começa com # está desligado.
  temas TEXT NOT NULL,
  ativa INTEGER NOT NULL,
  versao INTEGER NOT NULL,
  criada_em INTEGER NOT NULL,
  mudada_em INTEGER NOT NULL,
  mudada_por TEXT NOT NULL
);
