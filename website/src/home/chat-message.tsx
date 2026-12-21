import { useEffect, useRef, useState, type ReactNode } from "react";
import { AceIdleSvg } from "./ace-studio";

export function useChatMotion() {
  const ref = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState<"pending" | "play" | "instant">("pending");

  useEffect(() => {
    const node = ref.current;
    if (!node || motion !== "pending") return;
    if (!("IntersectionObserver" in window)) {
      setMotion("instant");
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setMotion("play");
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [motion]);

  return { ref, motion, selectMotion: (keyboard: boolean) => setMotion(keyboard ? "instant" : "play") };
}

export function ChatMessage({
  author, bot, active = true, index, children,
}: {
  readonly author: string;
  readonly bot?: boolean;
  readonly active?: boolean;
  readonly index: number;
  readonly children: ReactNode;
}) {
  const [blinkAt, setBlinkAt] = useState(0);
  return (
    <div
      className="chat-line"
      style={{ animationDelay: `${index * 400}ms` }}
      onAnimationStart={(event) => {
        if (bot && active && event.animationName === "chat-message-in") setBlinkAt(performance.now());
      }}
    >
      {bot ? (
        <AceIdleSvg size={32} className="chat-avatar" still={!active} blink={active} blinkAt={blinkAt} />
      ) : (
        <span className="chat-avatar chat-initial" data-electric={author === "Lucas" || author === "Marina"} aria-hidden="true">
          {author.charAt(0)}
        </span>
      )}
      <div className="chat-line-main">{children}</div>
    </div>
  );
}
