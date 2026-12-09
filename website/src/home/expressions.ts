export type AceMood = {
  readonly id: string;
  readonly label: string;
  readonly src: string;
  readonly line: string;
};

export const ACE_MOODS: readonly AceMood[] = [
  {
    id: "normal",
    label: "Normal",
    src: "./assets/expressions/ace-01-normal.png",
    line: "Presente. O céu está aberto.",
  },
  {
    id: "feliz",
    label: "Feliz",
    src: "./assets/expressions/ace-02-feliz.png",
    line: "Bom te ver por aqui.",
  },
  {
    id: "piscada",
    label: "Piscada",
    src: "./assets/expressions/ace-03-piscada.png",
    line: "Só foi uma piscada. Continuo aqui.",
  },
  {
    id: "empolgado",
    label: "Empolgado",
    src: "./assets/expressions/ace-09-empolgado.png",
    line: "Bora deixar esse servidor em ordem.",
  },
  {
    id: "pensativo",
    label: "Pensativo",
    src: "./assets/expressions/ace-12-pensativo.png",
    line: "Deixa eu pensar no melhor caminho.",
  },
  {
    id: "encantado",
    label: "Encantado",
    src: "./assets/expressions/ace-13-encantado.png",
    line: "Isso ficou bonito demais.",
  },
  {
    id: "sonolento",
    label: "Sonolento",
    src: "./assets/expressions/ace-04-sonolento.png",
    line: "Cinco minutinhos e eu volto.",
  },
  {
    id: "surpreso",
    label: "Surpreso",
    src: "./assets/expressions/ace-05-surpreso.png",
    line: "Vinte e oito comandos atrás de um a.?",
  },
];

export const DEFAULT_MOOD = ACE_MOODS[0]!;

export function moodById(id: string): AceMood {
  return ACE_MOODS.find((mood) => mood.id === id) ?? DEFAULT_MOOD;
}
