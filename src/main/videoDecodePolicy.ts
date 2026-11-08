import { existsSync } from "node:fs";
import type { CommandLine } from "electron";

type VideoDecodePolicyOptions = {
  commandLine: Pick<CommandLine, "appendSwitch">;
  platform?: NodeJS.Platform;
  nvidiaDriverLoaded?: boolean;
  mode?: string;
};

/** Apply before app readiness so Chromium starts with the decoder policy. */
export function configureVideoDecode({
  commandLine,
  platform = process.platform,
  nvidiaDriverLoaded = platform === "linux" && existsSync("/sys/module/nvidia"),
  mode = process.env.BOATYARD_VIDEO_DECODE || "auto"
}: VideoDecodePolicyOptions) {
  // A loaded driver is deliberately conservative on hybrid systems: video can
  // use a different GPU from WebGL, so the primary display GPU is insufficient.
  const software = mode === "software" || (mode !== "hardware" && platform === "linux" && nvidiaDriverLoaded);
  if (software) {
    // Hardware video frame import can crash the GPU process and eventually
    // block WebGL initialization. Keep compositing and WebGL GPU-accelerated.
    commandLine.appendSwitch("disable-accelerated-video-decode");
  }
  return { software, mode: software ? "software" : "hardware-default" };
}
