-- Partidas terminadas por dia, para saber se o jogo está sendo usado. Só números, sem quem jogou.
CREATE TABLE contagem (
  dia TEXT PRIMARY KEY,
  partidas INTEGER NOT NULL,
  -- Com duas pessoas ou mais no final.
  acompanhadas INTEGER NOT NULL,
  -- As acompanhadas em sala de amigos.
  entre_amigos INTEGER NOT NULL
);
