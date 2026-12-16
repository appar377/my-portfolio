// A perspective view down a fluted glass bore. Intersect each view ray with
// the wall of a cylinder, then evaluate twisted ridges in world coordinates.
// The transmitted center is transparent: it contains the actual next page.
const vertex = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
out vec4 outputColor;
uniform vec4 frame;     // viewport in CSS pixels, scale to backing storage
uniform vec4 lens;      // center, radius, face-on aspect
uniform vec4 travel;    // camera progress, track number, outer extent, opacity

float sq(float x) { return x*x; }
float line(float d, float width) { return 1. / (1. + sq(d/width)); }
float ribbon(float t, float width) { return line(1. - cos(t),width); }
void main() {
  vec2 xy = gl_FragCoord.xy / frame.zw;
  vec2 v = (vec2(xy.x,frame.y-xy.y) - lens.xy) / min(frame.x,frame.y);
  v.x /= lens.w;
  float r = max(0.0001,length(v));
  float throat = lens.z;
  float edge = travel.z;
  if (r < throat*.96 || r > edge) { outputColor = vec4(0.); return; }
  vec2 dir = v/r;
  float a = atan(dir.y,dir.x);
  float t = travel.x;
  float route = travel.y;
  float hand = mod(route,2.) < 0.5 ? 1. : -1.;
  float z = .355 / (r+.065);
  float path = 3.3*t + .32*sin(3.14159*(t-.5));
  float station = z+path;
  float twist = hand*(.38*station+.25*sin(station*.78));
  float theta = a+twist+route*.64;
  float inflation = smoothstep(0., .17, r-throat);
  float oval = .098*sin(theta*2.+.48*station)+.042*sin(3.*theta-1.8*station);
  z *= 1. + inflation*oval;
  station = z+path;
  float face = theta+.45*sin(.91*station)+.08*sin(2.*theta+station);
  float band = 7.4*station+1.05*sin(2.*face-.59*station)+.36*cos(3.*face);
  float track = 11.*band+.54*sin(4.*face)+.29*sin(3.7*station);
  // Filtering the edges of the caustics prevents sparkling near the horizon.
  float frequency = fwidth(track);
  float finesse = 1.-smoothstep(.55,3.4,frequency);
  float flutes = sin(track)*finesse;
  float slope = .35*sin(band)+.048*flutes+.16*cos(band*2.);
  vec3 normal = normalize(vec3(-dir.x+.17*oval,-dir.y-.09*sin(theta),slope));
  vec3 view = normalize(vec3(v,.62));
  vec3 reflected = reflect(view,normal);
  float grazing = pow(1.-abs(dot(normal,view)),4.);
  float windowA = ribbon(2.*face-1.52+.32*sin(band),.08);
  float windowB = ribbon(face*3.+.42*station+1.25,.10);
  float pool = .15+.68*windowA+.66*windowB;
  float lip = ribbon(band-.25,.032);
  float thin = ribbon(band-.91,.006);
  float cut = ribbon(band+2.17,.028);
  float groove = ribbon(track,.105)*finesse;
  float rim = (r-throat) / max(.06,throat);
  float core = line(rim-.042,.03);
  float spark = line(reflected.z-.59,.056)*pool;
  float beam = ribbon(3.*theta-.71*station+.35*reflected.z,.014);
  float warm = ribbon(face*2.+.37*station+1.37,.035);
  vec3 blue = vec3(.072,.29,.69);
  vec3 milk = vec3(.70,.87,1.);
  vec3 sun = mix(vec3(.8,.93,1.),vec3(1.,.86,.69),warm);
  float daylight = (route > .5 && route < 2.5) ? 1. : 0.;
  if (route > 2.5) blue = vec3(.035,.19,.91);
  vec3 base = mix(vec3(.018,.055,.125),vec3(.165,.254,.385),daylight);
  vec3 glass = base + blue*(.06+.17*pool+.15*cut+.13*grazing+.04*flutes);
  glass += mix(blue,milk,.56)*(.1+.34*pool)*(.44+.56*cos(band-1.8));
  glass += milk*(.094*daylight+.12*beam+.26*groove*(pool+.27)+.21*spark);
  glass += sun*(.76*lip+.54*thin+.11+.69*spark+.28*beam+.29*core)*pool;
  glass += sun*(.88*core+.20*line(rim-.11,.015));
  glass += blue*.24*line(rim,.41);
  // Preserve a faint warm-white studio reflection on the daylight passes.
  glass = mix(glass,vec3(dot(glass,vec3(.28,.59,.13))),.43*daylight);
  glass = glass / (vec3(1.) + .12 * max(glass-.35,vec3(0.)));
  float nearLip = smoothstep(0.,.26,(edge-r)/max(.12,edge));
  float border = smoothstep(-.034,.031,rim);
  float alpha = nearLip*border*travel.w;
  outputColor = vec4(glass * alpha,alpha);
}`;

export interface Passage {
  x: number;
  y: number;
  radius: number;
  ratio: number;
  edge: number;
  progress: number;
  opacity: number;
  scene: number;
}

function opticalProgram(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    antialias: false, alpha: true, depth: false, stencil: false,
    // A stationary scroll can hold a single frame for a long time. WebKit
    // may discard the very first draw while compositing a previously hidden canvas.
    preserveDrawingBuffer: true, premultipliedAlpha: true, powerPreference: "low-power",
  });
  if (!gl) return null;
  // An early LINK_STATUS query can force the browser to wait for the
  // shader compiler. Start linking now and validate on the first draw.
  const compiler = gl.getExtension("KHR_parallel_shader_compile");
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  gl.flush();
  let locations: {
    frame: WebGLUniformLocation | null;
    lens: WebGLUniformLocation | null;
    travel: WebGLUniformLocation | null;
  } | undefined;
  let backingWidth = 0, backingHeight = 0;
  return {
    linked() {
      return !compiler || gl.getProgramParameter(program, compiler.COMPLETION_STATUS_KHR);
    },
    draw(p: Passage, w: number, h: number) {
      if (!locations) {
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
        gl.useProgram(program);
        locations = {
          frame: gl.getUniformLocation(program, "frame"),
          lens: gl.getUniformLocation(program, "lens"),
          travel: gl.getUniformLocation(program, "travel"),
        };
      }
      const { frame, lens, travel } = locations;
      // Bound the shading cost independently of devicePixelRatio, including
      // high-density phones. There is no animation loop while scroll is idle.
      // The wide caustics are deliberately soft. Keep a fixed budget for
      // their shader. The opening and all type stay at CSS resolution.
      const budget = w < 701 ? 184000 : 224000;
      // A mobile toolbar can change innerHeight on every scroll frame.
      // Reuse the texture across these small height changes. The uniforms
      // below always correct both axes to the actual viewport.
      if (w !== backingWidth || w >= 701 || Math.abs(h - backingHeight) > backingHeight * .2) {
        backingWidth = w;
        backingHeight = h;
      }
      const factor = Math.min(1, devicePixelRatio, Math.sqrt(budget / (w * backingHeight)));
      const width = Math.round(w * factor);
      const height = Math.round(backingHeight * factor);
      if (canvas.width !== width || canvas.height !== height) {
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      const size = Math.min(w, h);
      gl.uniform4f(frame, w, h, width / w, height / h);
      gl.uniform4f(lens, p.x, p.y, p.radius / size, p.ratio);
      gl.uniform4f(travel, p.progress, p.scene, p.edge / size, p.opacity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    dispose() {
      // The same canvas is reused across routes. Release the backing surface
      // when leaving a chapter, including on reduced motion.
      gl.useProgram(null);
      gl.deleteProgram(program);
      canvas.width = 1;
      canvas.height = 1;
    },
  };
}

export function createPassage(surface: HTMLElement) {
  const canvas = surface.querySelector("canvas")!;
  let engine: ReturnType<typeof opticalProgram> = null;
  let prepared = false;
  let last = "";
  const prepare = () => {
    if (prepared) return;
    prepared = true;
    engine = opticalProgram(canvas);
    surface.dataset.optics = engine ? "glass" : "light";
  };
  // Link, allocate and exercise the GPU pipeline while idle. No surface is
  // shown, and a real frame always replaces the warm-up before display.
  const warm = (w: number, h: number) => {
    prepare();
    if (!engine || last || !surface.hidden || !engine.linked()) return;
    engine.draw({ x: w / 2, y: h / 2, radius: 1, ratio: 1, edge: 16,
      progress: .001, opacity: 0, scene: 0 }, w, h);
  };
  const lose = (event: Event) => {
    event.preventDefault();
    engine = null;
    last = "";
    surface.dataset.optics = "light";
    window.dispatchEvent(new Event("resize"));
  };
  const restore = () => {
    prepared = false;
    last = "";
    window.dispatchEvent(new Event("resize"));
  };
  canvas.addEventListener("webglcontextlost", lose);
  canvas.addEventListener("webglcontextrestored", restore);
  return {
    prepare,
    warm,
    suspend() {
      engine?.dispose();
      engine = null;
      prepared = false;
      last = "";
      surface.hidden = true;
    },
    project(p: Passage | undefined, w: number, h: number) {
      if (!p || p.opacity < 0.001) {
        if (!surface.hidden) surface.hidden = true;
        last = "";
        return;
      }
      if (surface.hidden) surface.hidden = false;
      prepare();
      const key = [w, h, p.x, p.y, p.scene, p.progress].join();
      if (last === key) return;
      last = key;
      if (surface.dataset.scene !== String(p.scene)) surface.dataset.scene = String(p.scene);
      // The same camera drives the CSS fallback when WebGL is unavailable.
      surface.style.setProperty("--x", p.x + "px");
      surface.style.setProperty("--y", p.y + "px");
      surface.style.setProperty("--r", p.radius + "px");
      if (engine && !engine.draw(p, w, h)) {
        engine.dispose();
        engine = null;
        surface.dataset.optics = "light";
      }
      if (!engine) {
        // Use one fixed-size reflected texture on the compositor. Painting
        // an enormous gradient at a new size on each frame is expensive.
        const scale = Math.min(p.edge, Math.hypot(w, h) * .97) / 256;
        surface.style.setProperty("--sx", String(scale * p.ratio));
        surface.style.setProperty("--sy", String(scale));
        surface.style.setProperty("--gate", String(p.opacity));
        surface.style.setProperty("--phase", p.progress * 112 + "deg");
        const rx = p.radius * p.ratio;
        const ry = p.radius;
        const arc = `A ${rx} ${ry} 0 1 0 `;
        const hole = `M ${p.x-rx} ${p.y} ${arc}${p.x+rx} ${p.y} ${arc}${p.x-rx} ${p.y} Z`;
        surface.style.setProperty("--mouth", `path(evenodd,"M0 0H${w}V${h}H0Z ${hole}")`);
      }
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", restore);
      engine?.dispose();
      surface.hidden = true;
    },
  };
}
