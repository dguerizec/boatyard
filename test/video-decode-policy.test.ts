import assert from "node:assert/strict";
import test from "node:test";

const { configureVideoDecode } = require(`${process.cwd()}/build/main/videoDecodePolicy`);

function configure(platform: NodeJS.Platform, nvidiaDriverLoaded: boolean, mode = "auto") {
  const switches: string[] = [];
  const result = configureVideoDecode({
    commandLine: { appendSwitch: (name: string) => switches.push(name) },
    platform, nvidiaDriverLoaded, mode
  });
  return { ...result, switches };
}

test("Linux NVIDIA compatibility disables only hardware video decoding", () => {
  assert.deepEqual(configure("linux", true), {
    software: true, mode: "software", switches: ["disable-accelerated-video-decode"]
  });
});

test("unaffected platforms retain Chromium's decoder defaults", () => {
  for (const [platform, driver] of [["linux", false], ["darwin", false], ["win32", true]] as const) {
    assert.deepEqual(configure(platform, driver), { software: false, mode: "hardware-default", switches: [] });
  }
});

test("explicit decoder modes override automatic compatibility without disabling WebGL", () => {
  assert.deepEqual(configure("linux", true, "hardware").switches, []);
  assert.deepEqual(configure("darwin", false, "software").switches, ["disable-accelerated-video-decode"]);
  assert.deepEqual(configure("linux", true, "unknown").switches, ["disable-accelerated-video-decode"]);
});
