-- Quando a pessoa aceitou os termos e as regras. Vazio em quem ainda não aceitou: não entra em sala nem escreve.
ALTER TABLE usuarios ADD COLUMN termos_em INTEGER;
