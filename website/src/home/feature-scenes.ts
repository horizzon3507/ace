export type FeatureName = "chat" | "moderation" | "charts" | "roles" | "emoji" | "code";
export type Vector = [number, number, number];
export interface Pose {
  position?: Vector;
  rotation?: Vector;
  opacity?: number;
  height?: number;
  reveal?: number;
}

export const duration = { chat: 1.2, moderation: 1, emoji: 1.1, code: 1.2, charts: 1.36, roles: 1.5 };

function smooth(x: number) {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
}

// @preserve Each pose is relative to the camera and the registration of the source artwork.
export function pose(name: FeatureName, index: number, seconds: number): Pose {
  if (index === 0) return name === "roles" ? { opacity: smooth((seconds - 1.4) / .1) } : {};
  const i = index - 1;
  switch (name) {
    case "roles": {
      const show = smooth((seconds - .16 * i) / .42);
      const offset = i - 1;
      const open = 1 - smooth((seconds - .79 - i * .055) / .60);
      const lift = Math.sin(open * Math.PI);
      return {
        position: [open * (offset * 245 - 20), open * (42 - 57 * i) - 38 * lift + (1-show)*92, -1040*open],
        rotation: [.14 * lift, open * (.32 - offset * .16), .08 * open],
        opacity: show,
      };
    }
    case "charts": {
      if (i === 0) return { reveal: smooth((seconds - .20) / .78) };
      const u = smooth((seconds - .21 - (3-i) * .24) / .67);
      return { height: u, opacity: smooth(u * 4) };
    }
    case "moderation":
      return { reveal: smooth((seconds - .22) / .78) };
    case "emoji":
      return { reveal: smooth((seconds - .16 - i * .22) / .5) };
    case "code": {
      const u = 1 - smooth((seconds - .19 - i * .24) / .53);
      return {
        position: [(i-1) * 62 * u, i === 1 ? -48 * u : 12 * u, 100 * u],
        rotation: [.45 * u, (i-1) * 1.2 * u, i === 1 ? .7 * u : 0],
        opacity: smooth((1-u) * 3),
      };
    }
    case "chat": {
      if (i === 3) {
        const u = smooth((seconds - .36) / .84);
        const arc = Math.sin(u * Math.PI);
        return {
          position: [-44 * (1-u), -53 * arc, 85 * arc],
          rotation: [0, .9 * arc, (u-1) * Math.PI],
          opacity: smooth(u * 4),
        };
      }
      const u = 1 - smooth((seconds - .16 - .13 * i) / .48);
      return { position: [0, -33 * u, 80 * u], rotation: [u * 1.15, 0, 0], opacity: 1 - u };
    }
  }
}
