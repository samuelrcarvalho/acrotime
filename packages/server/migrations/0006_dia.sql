-- Acrotime do dia: a mesma sigla e o mesmo tema para todo mundo. O dia é o de Brasília.
CREATE TABLE dias (
  dia TEXT PRIMARY KEY,
  sigla TEXT NOT NULL,
  tema TEXT NOT NULL,
  universo TEXT
);

-- O nome não fica aqui: vem de usuarios.
CREATE TABLE frases_do_dia (
  id TEXT PRIMARY KEY,
  dia TEXT NOT NULL,
  autor_id TEXT NOT NULL,
  texto TEXT NOT NULL,
  criada_em INTEGER NOT NULL,
  -- Quantas votações com ela terminaram, e quantas ela venceu.
  exibicoes INTEGER NOT NULL DEFAULT 0,
  votos INTEGER NOT NULL DEFAULT 0,
  -- Da administração: 'liberada' ou 'removida'. Sem decisão, vale a contagem de denúncias.
  decisao TEXT,
  UNIQUE (dia, autor_id)
);
CREATE INDEX frases_do_dia_autor ON frases_do_dia (autor_id);

CREATE TABLE votacoes_do_dia (
  id TEXT PRIMARY KEY,
  dia TEXT NOT NULL,
  eleitor_id TEXT NOT NULL,
  numero INTEGER NOT NULL,
  -- Lista em JSON dos códigos mostrados.
  frases TEXT NOT NULL,
  -- Só se já votou. Qual foi a escolhida não é guardado.
  votada_em INTEGER,
  UNIQUE (dia, eleitor_id, numero)
);

CREATE TABLE denuncias_do_dia (
  frase_id TEXT NOT NULL,
  denunciante_id TEXT NOT NULL,
  criada_em INTEGER NOT NULL,
  PRIMARY KEY (frase_id, denunciante_id)
);
