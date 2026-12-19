import type { AcePoseId } from "./ace-studio";
import type { Keyframe } from "./studio-timeline";

export type AnimatedExportKind = "gif" | "apng";

export type AnimatedExportInit = {
  readonly type: "init";
  readonly kind: AnimatedExportKind;
  readonly width: number;
  readonly height: number;
  readonly total: number;
  readonly delay: number;
  readonly duration: number;
  readonly keyframes: readonly Keyframe[];
  readonly color: string;
  readonly pose: AcePoseId;
  readonly background: string | null;
};

export type AnimatedExportCommand =
  | AnimatedExportInit
  | { readonly type: "next" }
  | { readonly type: "frame"; readonly data: Uint8ClampedArray };

export type AnimatedExportEvent =
  | { readonly type: "ready"; readonly requiresFrames: boolean; readonly chunk?: Uint8Array }
  | { readonly type: "progress"; readonly done: number; readonly total: number; readonly chunk?: Uint8Array }
  | { readonly type: "complete"; readonly chunk?: Uint8Array }
  | { readonly type: "error"; readonly message: string };
