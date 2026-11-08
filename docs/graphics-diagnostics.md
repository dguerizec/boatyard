# Video playback and WebGL diagnostics

## Decoder compatibility

On Linux, Boatyard defaults to software video decoding when the NVIDIA kernel
driver is loaded. Hardware video frame import on this configuration can terminate
Chromium's GPU process. Repeated GPU process failures can prevent subsequent
WebGL 2 context creation until the application is restarted.

This workaround keeps WebGL and compositing accelerated. It increases CPU use
during video playback. Detection is conservative on hybrid systems: a loaded
NVIDIA driver triggers the policy even if another GPU drives the display.
Other platforms and Linux systems without that driver retain Chromium defaults.

`BOATYARD_VIDEO_DECODE=hardware` opts back into Chromium's default decoder
selection. `BOATYARD_VIDEO_DECODE=software` forces software video decoding on any
platform. The default is `auto`; unrecognized values also use automatic detection.
Changes take effect on the next launch. The policy does not restart the app or
recover an already blocked context in an existing process.

## Isolated reproduction

The diagnostic uses the production `WorkspaceWindowRuntime`, webapp preload,
session partition and decoder policy in a separate Electron process with a new
profile. It starts no plugins, terminal sessions or MCP server. It serves a
synthetic MP4 over loopback HTTP and never opens external pages or camera feeds.

Generate a generic H.264 test pattern with FFmpeg, outside the checkout:

```bash
diagnostic_root="$(mktemp -d)"
ffmpeg -f lavfi -i testsrc2=size=1280x720:rate=25 -t 4 \
  -c:v libx264 -pix_fmt yuv420p -movflags +faststart \
  "$diagnostic_root/test.mp4"
npm run diagnose:webgl -- --video "$diagnostic_root/test.mp4" \
  --output-dir "$diagnostic_root/result" --cycles 3 --seconds 3
```

The output directory must not exist. On a development host where Electron's
sandbox cannot start, `--no-sandbox` can be added for this trusted local fixture;
the report records that difference. This is not equivalent to a packaged,
sandboxed application test.

For comparison, `--unmodified-graphics` bypasses the compatibility policy. This
can reproduce GPU process failures in the **diagnostic process** on affected
systems. It does not intentionally crash or terminate the running application.
`--simulate-context-loss` checks the observer using `WEBGL_lose_context`, then
restores the scene; this is a separate instrumentation check, not evidence of
a real GPU failure. F6 adds a checkpoint; F7 or closing the window cancels and
saves partial results with a failure exit code.

Each cycle draws a rotating WebGL 2 triangle during video playback, checks
decoded video frame progress and reads a rendered pixel. After playback, a
fresh WebGL 2 context compiles shaders, draws and reads pixels again. Temporary
probe contexts are explicitly released to avoid exhausting the context limit.

`events.jsonl` and `summary.json` contain checkpoints, media error codes, decoder
properties, context events, GPU feature status and GPU process IDs. A nonzero
exit status means a rendering, playback, observer or timeout check failed.
`chromium.log` adds Chromium diagnostics. Reports and the isolated profile stay
outside the repository. Hardware/driver details and local paths in raw logs are
machine-specific: review them before sharing; do not commit raw reports or
profiles to the public repository.

The fixture covers local HTTP MP4 playback and WebGL interaction. It does not
validate a particular embedded application, live streaming protocol, every GPU,
or recovery of arbitrary third-party applications after context loss.

On a Linux/NVIDIA development setup using Electron 42, the synthetic H.264
baseline selected `VaapiVideoDecoder`, lost the GPU process during playback and
subsequently failed WebGL 2 initialization. With the compatibility policy,
`FFmpegVideoDecoder` completed ten cycles and eleven WebGL rendering checks
without a GPU process exit. This local run used `--no-sandbox`; packaged
sandboxed behavior remains a separate verification step.
