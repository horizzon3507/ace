/* Ace Open Studio — bot real do open-bot-avatar (MIT, © Dominik Scholz) montado
   com a definição redonda do Ace. Nada de reimplementação: usamos o renderer
   oficial do pacote (volume 3D inferido, olhos que morpham, marcas, fitas,
   mood, olhar e reduced motion).
   Definição (contrato v1, viewBox 0 0 100 100): silhueta redonda em ovo suave
   (levemente mais larga embaixo) + olhos Eye White. Círculo perfeito não
   funciona: é invariante à rotação, então o volume implícito não aparece e o
   bot lê como disco chapado. A leve assimetria é o que dá o 3D. */

import { useEffect, useRef } from "react";
import { validateAvatar, type AvatarDefinition, type AvatarState, type AvatarMood } from "open-bot-avatar";
import { mountAvatar, type MountedAvatar } from "open-bot-avatar/dom";

export type AceOpenState = AvatarState;
export type AceOpenMood = AvatarMood;

export const ACE_OPEN_STATES: readonly AceOpenState[] = [
  "idle",
  "thinking",
  "working",
  "waiting",
  "blocked",
  "done",
];

export const ACE_OPEN_STATE_LABEL: Record<AceOpenState, string> = {
  idle: "Idle",
  thinking: "Thinking",
  working: "Working",
  waiting: "Waiting",
  blocked: "Blocked",
  done: "Done",
};

export const ACE_OPEN_STATE_USAGE: Record<AceOpenState, string> = {
  idle: "Calmo: respira, vagueia e pisca",
  thinking: "Três pontos que saltam em turno",
  working: "Trabalhando: fitas varrem o corpo",
  waiting: "Fendas, desvio e suspiro",
  blocked: "O “!” que salta",
  done: "Celebração em voltas",
};

/** O Ace no contrato v1: silhueta redonda em ovo suave e olhos Eye White. */
const roundAce = validateAvatar({
  version: 1,
  id: "ace",
  name: "Ace",
  body: {
    path: "M50 8C67 8 84 31 84 56C84 77 69 91 50 91C31 91 16 77 16 56C16 31 33 8 50 8Z",
  },
  eyes: { x: 50, y: 50, spacing: 16, scale: 1.15 },
});

if (!roundAce.ok) {
  throw new Error(`Definição redonda do Ace inválida: ${roundAce.errors.join("; ")}`);
}

export const ACE_OPEN_DEFINITION: AvatarDefinition = roundAce.value;

export type AceOpenProps = {
  readonly definition?: AvatarDefinition;
  readonly state?: AceOpenState;
  readonly mood?: AceOpenMood;
  readonly color?: string;
  readonly eyeColor?: string;
  readonly size?: number;
  readonly className?: string;
  readonly followPointer?: boolean;
  readonly reducedMotion?: boolean;
  readonly depth?: number;
};

/** Monta o avatar real do open-bot-avatar; o React só atualiza as opções. */
export function AceOpenSvg({
  definition = ACE_OPEN_DEFINITION,
  state = "idle",
  mood = "neutral",
  color = "#648de5",
  eyeColor = "#f1f1f1",
  size = 320,
  className,
  followPointer = false,
  reducedMotion,
  depth = 8,
}: AceOpenProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const avatarRef = useRef<MountedAvatar | null>(null);

  const buildOptions = () => ({
    definition,
    state,
    mood,
    color,
    eyeColor,
    followPointer,
    label: `Ace (open) — ${ACE_OPEN_STATE_LABEL[state]}`,
    ...(reducedMotion !== undefined ? { reducedMotion } : {}),
    ...(depth !== undefined ? { depth } : {}),
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const avatar = mountAvatar(host, buildOptions());
    avatarRef.current = avatar;
    return () => {
      avatar.destroy();
      avatarRef.current = null;
    };
    // Monta uma vez; mudanças entram pelo update abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    avatarRef.current?.update(buildOptions());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [definition, state, mood, color, eyeColor, followPointer, reducedMotion, depth]);

  return (
    <div
      ref={hostRef}
      className={className}
      style={{ width: size, maxWidth: "100%", aspectRatio: "1" }}
    />
  );
}
