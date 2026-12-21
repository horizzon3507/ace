import { cancelAnimation, scheduleAnimation } from "./animation-scheduler";
import { badgeParts, SIZE } from "./feature-art";
import { createRenderer } from "./feature-renderer";
import { duration, type FeatureName } from "./feature-scenes";

let renderer: ReturnType<typeof createRenderer> | undefined;

export function playFeature(canvas: HTMLCanvasElement, name: FeatureName, image: HTMLImageElement) {
  const card = canvas.closest<HTMLElement>(".feature-cell");
  const context = canvas.getContext("2d");
  if (!context || !card) return;
  const scene = renderer ??= createRenderer();
  if (!scene) return;
  const model = scene.upload(name, badgeParts(image, name));
  if (!model) return;
  let start = 0;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    observer.disconnect();
    cancelAnimation(frame);
    model.dispose();
    delete canvas.dataset.ready;
  };
  const paint = (t: number) => {
    context.globalCompositeOperation = "copy";
    context.drawImage(model.render(t), 0, 0, SIZE, SIZE);
  };
  const frame = (now: number) => {
    if (scene.lost() || card.dataset.reveal === "seen") {
      if (scene.lost()) renderer = undefined;
      finish();
      return;
    }
    if (card.dataset.reveal === "pending") {
      scheduleAnimation(frame);
      return;
    }
    if (!start) start = now + (parseFloat(card.style.getPropertyValue("--reveal-delay")) || 0);
    const t = Math.max(0, (now - start) / 1000);
    if (t >= duration[name]) {
      finish();
      return;
    }
    paint(t);
    scheduleAnimation(frame);
  };
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) scheduleAnimation(frame);
    else if (start || entry.boundingClientRect.bottom <= 0) finish();
  });
  paint(0);
  canvas.dataset.ready = "true";
  observer.observe(canvas);
  return finish;
}
