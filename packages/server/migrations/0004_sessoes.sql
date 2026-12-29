-- Aumentar este número cancela todas as sessões da pessoa. As que já existiam valem como 0.
ALTER TABLE usuarios ADD COLUMN sessao INTEGER NOT NULL DEFAULT 0;
-- Quando a conta Google foi apagada: o vínculo espera a limpeza, para uma denúncia tardia ainda achar o dono.
ALTER TABLE usuarios ADD COLUMN apagada_em INTEGER;

-- Quem jogava sem conta e entrou numa que já existia: denúncia feita ao código antigo vai para o novo.
CREATE TABLE trocas (
  antigo_id TEXT PRIMARY KEY,
  novo_id TEXT NOT NULL,
  criada_em INTEGER NOT NULL
);
