// Por que uma frase, um nome ou um e-mail foi recusado.

export const MOTIVOS = {
  vazia: 'Escreva uma frase.',
  longa: 'Frase longa demais: o limite é 120 caracteres.',
  bloqueada: 'Essa frase tem uma palavra que não é aceita.',
  nao_comeca_com_letra: 'Toda palavra precisa começar com letra.',
  ignoradas_demais: 'Tem palavrinhas demais ("de", "o", "que"...).',
  iniciais: 'As iniciais não formam a sigla.',
  tamanho: 'O nome precisa ter de 3 a 16 caracteres.',
  bloqueado: 'Esse nome não é aceito.',
  termos: 'Aceite os termos para escrever. Recarregue a página.',
  email: 'Esse e-mail parece incompleto. Confira ou deixe em branco.',
}
