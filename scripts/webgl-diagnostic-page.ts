// These self-contained functions are serialized into the inspected page.
// They never read authentication state, page text, stream URLs or video pixels.
export function installGraphicsObserver() {
  const report = (type: string, mediaError: number | null = null) => {
    const binding = (window as unknown as Record<string, (payload: string) => void>).__boatyardGraphicsReport;
    binding(JSON.stringify({ type, mediaError }));
  };
  for (const type of ["webglcontextlost", "webglcontextrestored", "webglcontextcreationerror"]) {
    document.addEventListener(type, (event) => {
      if (!(event.target as HTMLCanvasElement)?.dataset?.diagnosticRelease) report(type);
    }, true);
  }
  for (const type of ["play", "playing", "pause", "error", "waiting", "ended"]) {
    document.addEventListener(type, (event) => {
      if (event.target instanceof HTMLVideoElement) report(type, event.target.error?.code ?? null);
    }, true);
  }
}

export function createDiagnosticScene(gl: WebGL2RenderingContext) {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error("Diagnostic shader compilation failed.");
    return shader;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl.VERTEX_SHADER, `#version 300 es
    in vec2 position;
    uniform float angle;
    void main() {
      mat2 rotation = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
      gl_Position = vec4(rotation * position, 0., 1.);
    }`));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    out vec4 color;
    void main() { color = vec4(0., 1., 0., 1.); }`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Diagnostic shader linking failed.");
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.8, -0.6, 0.8, -0.6, 0, 0.8]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const angle = gl.getUniformLocation(program, "angle");
  return (time: number) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(angle, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

export function probeWebGL(createScene: typeof createDiagnosticScene) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const gl = canvas.getContext("webgl2");
  if (!gl) return { ok: false, reason: "webgl2-initialization-failed" };
  const pixels = new Uint8Array(4);
  createScene(gl)(0);
  gl.readPixels(8, 8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const error = gl.getError();
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const result = {
    ok: !gl.isContextLost() && error === gl.NO_ERROR && pixels[1] === 255 && pixels[3] === 255,
    pixels: [...pixels], error, lost: gl.isContextLost(),
    renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    version: gl.getParameter(gl.VERSION)
  };
  // Release only our temporary probe; avoid accumulating contexts and creating
  // an artificial "too many WebGL contexts" failure during repeated checkpoints.
  canvas.dataset.diagnosticRelease = "true";
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return result;
}

export async function playDiagnosticVideo(seconds: number, simulateContextLoss: boolean, createScene: typeof createDiagnosticScene) {
  const video = document.querySelector("video")!;
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  document.body.append(canvas);
  const gl = canvas.getContext("webgl2");
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  let draw = gl ? createScene(gl) : null;
  let sceneFrames = 0;
  let animation = 0;
  const animate = (time: number) => {
    if (gl && !gl.isContextLost() && draw) { draw(time / 1000); sceneFrames += 1; }
    animation = requestAnimationFrame(animate);
  };
  animation = requestAnimationFrame(animate);
  canvas.addEventListener("webglcontextrestored", () => { if (gl) draw = createScene(gl); });
  try {
    video.src = "/video.mp4";
    video.loop = true;
    video.muted = true;
    await Promise.race([
      video.play(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Playback did not start within 10 seconds.")), 10000))
    ]);
    const before = video.getVideoPlaybackQuality().totalVideoFrames;
    if (simulateContextLoss && gl) {
      const extension = gl.getExtension("WEBGL_lose_context");
      extension?.loseContext();
      await new Promise((accept) => setTimeout(accept, 200));
      extension?.restoreContext();
    }
    await new Promise((accept) => setTimeout(accept, seconds * 1000));
    const frames = video.getVideoPlaybackQuality().totalVideoFrames - before;
    const pixels = new Uint8Array(4);
    if (gl && !gl.isContextLost() && draw) {
      draw(0);
      gl.readPixels(160, 90, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    }
    return { ok: frames > 0 && sceneFrames > 0 && !video.error && !!gl && !gl.isContextLost() && pixels[1] === 255, frames, sceneFrames, pixels: [...pixels], currentTime: video.currentTime, width: video.videoWidth, height: video.videoHeight, contextLost: gl?.isContextLost() ?? null, mediaError: video.error?.code ?? null };
  } finally {
    cancelAnimationFrame(animation);
    video.pause();
    video.removeAttribute("src");
    video.load();
    canvas.dataset.diagnosticRelease = "true";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
  }
}
