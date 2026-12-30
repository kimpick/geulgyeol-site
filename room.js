// 소개 페이지의 방: 책상, 벽과 열린 창, 창밖 갈대, 밤하늘을 한 카메라로 그린다 (WebGL2, 라이브러리 없음).
// 공책과 편지처럼 글자가 있는 것은 film.js가 같은 카메라로 DOM에 얹는다. 앱의 app/lib/ui/sky/room_scene.dart, night_sky.dart를 옮긴 것.
// 좌표: x 오른쪽, y 위(책상이 0), z 보는 사람 쪽. pitch는 내려다보는 각도(라디안, 90도면 바로 위에서 책상을 본다).

const CAMERA = `
uniform vec4 uCam; uniform vec3 uView;
vec4 project(vec3 p) {
  vec3 d = p - uCam.xyz; float s = sin(uCam.w), c = cos(uCam.w);
  return vec4(d.x * uView.z * 2. / uView.x, dot(d, vec3(0., c, -s)) * uView.z * 2. / uView.y, 0., dot(d, vec3(0., -s, -c)));
}`;
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return v; }`;

const SKY = [`#version 300 es
in vec2 a; out vec2 v; void main() { v = a; gl_Position = vec4(a, 0., 1.); }`, `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform vec4 uCam; uniform vec3 uView, uTint; uniform float uTime, uPan;
${NOISE}
void main() {
  float s = sin(uCam.w), c = cos(uCam.w);
  vec3 d = normalize(vec3(0., -s, -c) * uView.z + vec3(1., 0., 0.) * v.x * uView.x * .5 + vec3(0., c, -s) * v.y * uView.y * .5);
  float up = asin(clamp(d.y, -1., 1.)); float side = atan(d.x, -d.z) + uPan;
  vec3 col = mix(vec3(.21, .20, .40), vec3(.094, .125, .294), smoothstep(-.02, .16, up));
  col = mix(col, vec3(.051, .078, .20), smoothstep(.12, .42, up));
  col = mix(col, vec3(.018, .027, .075), smoothstep(.38, .95, up));
  vec2 q = vec2(side * 1.5, up * 1.8);
  float cloud = fbm(q * 1.7 + vec2(uTime * .004, 0.));
  col += vec3(.20, .16, .42) * .28 * smoothstep(.45, .85, cloud);
  // 은하수: 비스듬히 굽이치는 띠, 가운데에 어두운 먼지 결
  float mid = .60 + .30 * side + .07 * sin(side * 2.6 + .9);
  float away = (up - mid) / .21;
  float dust = fbm(q * 4.2 + 7.);
  float band = exp(-away * away * 1.6) * (.45 + .9 * fbm(q * 3. + 2.));
  band *= 1. - .75 * smoothstep(.48, .74, dust) * exp(-away * away * 6.);
  col += mix(vec3(.62, .66, 1.), uTint, .4) * band * .30;
  col = mix(col, vec3(.012, .014, .03), smoothstep(.0, -.10, up));
  o = vec4(col + (hash(gl_FragCoord.xy) - .5) / 160., 1.);
}`];

const STARS = [`#version 300 es
in vec4 a; in vec3 b; out vec4 c; uniform vec4 uCam; uniform vec3 uView; uniform float uTime, uPan, uRatio, uFly;
void main() {
  vec4 q; float far = 1.;
  if (b.z < .5) {
    float side = a.x - uPan; vec3 d = vec3(sin(side) * cos(a.y), sin(a.y), -cos(side) * cos(a.y));
    float s = sin(uCam.w), k = cos(uCam.w);
    q = vec4(d.x * uView.z * 2. / uView.x, dot(d, vec3(0., k, -s)) * uView.z * 2. / uView.y, 0., dot(d, vec3(0., -s, -k)));
    if (abs(side) > 1.5) q = vec4(9., 9., 9., 1.);
  } else {
    // 창을 지나 하늘로 들어가는 동안 곁을 스치는 별
    float z = mod(a.z * 30. - uFly * 14., 30.); far = smoothstep(30., 20., z) * smoothstep(0., 3., z) * sin(clamp(uFly, 0., 1.) * 3.1416);
    q = vec4((a.x) * 9., (a.y - .7) * 14., 0., z + .3);
  }
  gl_Position = q;
  float twinkle = 1. - b.y * (.5 + .5 * sin(uTime * (.5 + b.x * 3.) + b.x * 40.));
  gl_PointSize = (a.w * (b.z < .5 ? 1. : 2.2)) * uRatio;
  vec3 tint = b.x < .16 ? vec3(1., .9, .78) : b.x < .4 ? vec3(.81, .86, 1.) : vec3(.95, .945, 1.);
  c = vec4(tint, twinkle * far);
}`, `#version 300 es
precision mediump float; in vec4 c; out vec4 o; uniform float uAlpha;
void main() { float d = length(gl_PointCoord - .5) * 2.; float k = exp(-d * d * 5.) * smoothstep(1., .7, d); o = vec4(c.rgb * k * c.a * uAlpha, 0.); }`];

const REEDS = [`#version 300 es
in vec4 a; in vec4 b; out vec3 c; ${CAMERA} uniform float uTime, uGust;
void main() {
  // a: 뿌리 x, z, 키, 폭 / b: 높이 비율, 좌우, 흔들림 씨앗, 겹(0 멀리 ~ 1 가까이)
  float t = b.x, wind = sin(uTime * .8 + a.x * .0016 + b.z) * .5 + sin(uTime * 1.9 + a.x * .004 + b.z * 2.) * .18;
  float bend = (.10 + .13 * fract(b.z * 3.7)) + (wind + uGust) * .11;
  float plume = smoothstep(.70, .80, t) * smoothstep(1.02, .84, t);
  float w = a.w * ((1. - t * .55) + plume * 4.2);
  vec3 p = vec3(a.x + bend * a.z * t * t + b.y * w, a.z * t * (1. - .1 * bend * t) - 260., a.y);
  gl_Position = project(p);
  vec3 far = vec3(.17, .185, .34), near = vec3(.022, .024, .045);
  c = mix(far, near, b.w) + vec3(.19, .19, .27) * plume * (1. - .55 * b.w) * (.7 + .3 * b.y);
  c *= .5 + .5 * t;
}`, `#version 300 es
precision mediump float; in vec3 c; out vec4 o; void main() { o = vec4(c, 1.); }`];

const ROOM = [`#version 300 es
in vec3 a; in vec3 b; out vec3 p; flat out float kind; out vec2 uv; ${CAMERA}
void main() { p = a; uv = b.xy; kind = b.z; gl_Position = project(a); }`, `#version 300 es
precision highp float; in vec3 p; flat in float kind; in vec2 uv; out vec4 o;
uniform sampler2D uWood; uniform vec4 uWin, uShadow[3]; uniform vec3 uLight; uniform vec4 uCam; uniform float uGrain, uReach, uLift[3], uWallZ;
${NOISE}
const vec3 LAMP = vec3(1., .80, .52);
float edge(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
void main() {
  float on = uLight.z; vec3 col;
  if (kind < .5) {
    vec3 wood = texture(uWood, p.xz / vec2(uGrain, uGrain * .667) + vec2(.36, .55)).rgb;
    vec2 d = (p.xz - uLight.xy) / uReach;
    float pool = exp(-dot(d, d) * 1.15);
    wood = mix(vec3(dot(wood, vec3(.3, .55, .15))) * vec3(1.12, .97, .82), wood, .62);
    float light = .12 + 1.28 * pool * on;
    for (int i = 0; i < 3; i++) {
      float blur = 10. + uLift[i] * 26.; vec2 off = vec2(.5, .6) * (6. + uLift[i] * 20.); vec4 r = uShadow[i];
      if (r.z > r.x) light *= 1. - .78 * edge(p.x - off.x, r.x, r.z, blur) * edge(p.z - off.y, r.y, r.w, blur);
    }
    col = wood * mix(vec3(.55, .62, .95), LAMP * 1.12, clamp(.25 + pool * on, 0., 1.)) * light;
    col += LAMP * wood * wood * pool * on * .28;
    // 창에서 드는 달빛이 책상 끝에 비친다
    vec2 m = (p.xz - vec2(uWin.x, uWallZ)) / vec2(uWin.y * 1.2, uWin.y * 1.5);
    col += wood * vec3(.24, .30, .60) * exp(-dot(m, m) * 1.4) * .8;
    col *= smoothstep(uWallZ, uWallZ + 130., p.z) * .75 + .25;
  } else if (kind < 1.5) {
    vec2 w = vec2(abs(p.x - uWin.x) - uWin.y, max(uWin.z - p.y, p.y - uWin.w));
    float out_ = max(w.x, w.y); if (out_ < 0.) discard;
    float casing = uWin.y * .15;
    float rough = fbm(p.xy / 90.) * .5 + fbm(p.xy / 14.) * .28;
    vec2 g = (p.xy - vec2(uLight.x, 40.)) / vec2(uReach * 1.1, uReach * 1.7);
    float glow = exp(-dot(g, g)) * on;
    col = vec3(.085, .070, .062) * (.65 + rough) + LAMP * vec3(.30, .25, .22) * glow * (.55 + rough * .7);
    if (out_ < casing) {
      vec3 wood = texture(uWood, (w.x > w.y ? p.yx : p.xy) / (uGrain * .7)).rgb;
      float bevel = smoothstep(0., .16, out_ / casing) * smoothstep(1., .84, out_ / casing);
      col = wood * (vec3(.20, .22, .34) + LAMP * glow * 1.5) * (.55 + .6 * bevel);
      col += vec3(.20, .24, .46) * smoothstep(.10, 0., out_ / casing) * .5;
    } else col *= 1. - .55 * exp(-(out_ - casing) / 26.);
    col *= .35 + .65 * smoothstep(0., 150., p.y);
  } else if (kind < 2.5) {
    vec3 wood = texture(uWood, uv * .5).rgb; col = wood * mix(vec3(.10, .12, .24), vec3(.42, .50, .95), uv.y) * 1.15;
  } else {
    // 바깥으로 열어 둔 창짝
    vec2 g = fract(uv * vec2(2., 3.)); vec2 e = min(g, 1. - g) * vec2(.5, .333); float bar = min(e.x * .55, e.y); float rim = min(min(uv.x, 1. - uv.x) * .55, min(uv.y, 1. - uv.y));
    bool glass = bar > .014 && rim > .04;
    vec3 wood = texture(uWood, uv).rgb;
    o = glass ? vec4(vec3(.16, .19, .36) * .22, .22) : vec4(wood * vec3(.26, .30, .56), 1.);
    return;
  }
  o = vec4(col + (hash(gl_FragCoord.xy) - .5) / 140., 1.);
}`];

const MOTES = [`#version 300 es
in vec4 a; out float k; ${CAMERA} uniform float uTime, uRatio; uniform vec3 uAt, uBox;
void main() {
  vec3 p = fract(a.xyz + vec3(sin(uTime * .07 + a.w * 9.) * .04, uTime * .008 * (.4 + a.w), cos(uTime * .05 + a.w * 20.) * .04));
  vec4 q = project(uAt + (p - vec3(.5, 0., .5)) * uBox); gl_Position = q;
  gl_PointSize = min(26., (2. + a.w * 5.) * uView.z / max(q.w, 60.)) * uRatio;
  vec3 e = abs(p - .5) * 2.; k = (1. - e.x * e.x) * (1. - e.y * e.y) * (1. - e.z * e.z) * (.35 + .65 * sin(uTime * (.5 + a.w) + a.w * 60.));
}`, `#version 300 es
precision mediump float; in float k; out vec4 o; uniform vec4 uTone;
void main() { float d = length(gl_PointCoord - .5) * 2.; o = vec4(uTone.rgb * exp(-d * d * 4.) * smoothstep(1., .6, d) * max(k, 0.) * uTone.a, 0.); }`];

/** 볼 때마다 같은 자리에 뜨게 정해진 씨앗으로 뿌린다 */
export function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function createRoom(canvas, woodUrl) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  function program([vs, fs], names) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
    }
    names.forEach((name, i) => gl.bindAttribLocation(p, i, name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      at[name] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  }
  /** 꼭짓점 묶음. sizes는 속성마다 숫자 몇 개인지 */
  function mesh(data, sizes) {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    const stride = sizes.reduce((a, b) => a + b);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, offset * 4);
      offset += size;
    });
    return { vao, buffer, count: data.length / stride };
  }
  const drop = (m) => m && (gl.deleteVertexArray(m.vao), gl.deleteBuffer(m.buffer));

  const sky = program(SKY, ['a']);
  const stars = program(STARS, ['a', 'b']);
  const reeds = program(REEDS, ['a', 'b']);
  const room = program(ROOM, ['a', 'b']);
  const motes = program(MOTES, ['a']);

  const full = mesh([-1, -1, 3, -1, -1, 3], [2]);
  const starData = [];
  const r = seeded(7);
  for (let i = 0; i < 2600; i++) {
    const side = (r() * 2 - 1) * 1.7;
    // 절반 가까이는 은하수 띠를 따라 모인다
    const up = r() < 0.45 ? 0.6 + 0.3 * side + 0.07 * Math.sin(side * 2.6 + 0.9) + (r() + r() + r() - 1.5) * 0.2 : r() * 1.5;
    const size = 1.5 + r() ** 5 * 5.5;
    starData.push(side, up, 0, size * 1.5, r(), 0.15 + r() * 0.6, 0);
  }
  for (let i = 0; i < 260; i++) starData.push(r() * 2 - 1, r() * 1.4, r(), 2 + r() * 3, r(), 0, 1);
  const starMesh = mesh(starData, [4, 3]);
  const moteData = [];
  for (let i = 0; i < 70; i++) moteData.push(r(), r(), r(), r());
  const moteMesh = mesh(moteData, [4]);

  const wood = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, wood);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([58, 40, 28, 255]));
  const image = new Image();
  image.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, wood);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    const more = gl.getExtension('EXT_texture_filter_anisotropic');
    if (more) gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  };
  image.src = woodUrl;

  let set = null;
  let deskMesh, outsideMesh, wallMesh, reedMesh;

  /** 방의 크기를 정한다. win: { x, half, sill, head }, wallZ, focal, width, height, ratio */
  function resize(next) {
    set = next;
    canvas.width = Math.round(set.width * set.ratio);
    canvas.height = Math.round(set.height * set.ratio);
    const { win, wallZ } = set;
    const big = 9000;
    const quad = (a, b, c, d, kind, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]) =>
      [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]].flatMap(([p, i]) => [...p, ...uvs[i], kind]);
    [deskMesh, outsideMesh, wallMesh, reedMesh].forEach(drop);
    deskMesh = mesh(quad([-big, 0, wallZ], [big, 0, wallZ], [big, 0, big], [-big, 0, big], 0), [3, 3]);
    wallMesh = mesh(quad([-big, 0, wallZ], [big, 0, wallZ], [big, big, wallZ], [-big, big, wallZ], 1), [3, 3]);
    const l = win.x - win.half, e = win.x + win.half, back = wallZ - win.half * 0.3, swing = win.half * 0.9;
    const lit = [[0, 0], [1, 0], [1, 1], [0, 1]], dim = [[0, 0], [1, 0], [1, 0.25], [0, 0.25]];
    outsideMesh = mesh([
      ...quad([l, win.sill, back], [l + swing * 0.16, win.sill, back - swing], [l + swing * 0.16, win.head, back - swing], [l, win.head, back], 3),
      ...quad([e, win.sill, back], [e - swing * 0.16, win.sill, back - swing], [e - swing * 0.16, win.head, back - swing], [e, win.head, back], 3),
      ...quad([l, win.sill, wallZ], [e, win.sill, wallZ], [e, win.sill, back], [l, win.sill, back], 2, lit),
      ...quad([l, win.head, wallZ], [e, win.head, wallZ], [e, win.head, back], [l, win.head, back], 2, dim),
      ...quad([l, win.sill, wallZ], [l, win.head, wallZ], [l, win.head, back], [l, win.sill, back], 2, lit),
      ...quad([e, win.sill, wallZ], [e, win.head, wallZ], [e, win.head, back], [e, win.sill, back], 2, dim),
    ], [3, 3]);
    const n = seeded(41);
    const data = [];
    const steps = [0, 0.3, 0.55, 0.7, 0.78, 0.86, 0.94, 1];
    for (const [layer, out, spacing] of [[0, 5.2, 34], [0.5, 2.6, 27], [1, 1.15, 24]]) {
      const z = wallZ - out * set.focal;
      const reach = win.half * 1.6 + (set.focal * 2.6 + out * set.focal) * 0.75;
      for (let x = win.x - reach; x < win.x + reach; x += spacing * (0.5 + n())) {
        const tall = 260 + win.sill + (win.head - win.sill) * (0.20 + 0.10 * (1 - layer)) * (0.7 + n() * 0.6);
        const width = (1.1 + n() * 1.3) * (0.7 + 0.5 * out / 2);
        const phase = n() * 40, zz = z - n() * 300;
        for (let i = 0; i < steps.length - 1; i++) {
          for (const [k, sideways] of [[i, -1], [i, 1], [i + 1, 1], [i, -1], [i + 1, 1], [i + 1, -1]]) data.push(x, zz, tall, width, steps[k], sideways, phase, layer);
        }
      }
    }
    reedMesh = mesh(data, [4, 4]);
  }

  function use(prog, s) {
    gl.useProgram(prog.p);
    const { at } = prog;
    if (at.uCam) gl.uniform4f(at.uCam, s.cam.x, s.cam.y, s.cam.z, s.cam.pitch);
    if (at.uView) gl.uniform3f(at.uView, set.width, set.height, set.focal);
    if (at.uTime) gl.uniform1f(at.uTime, s.time);
    if (at.uPan) gl.uniform1f(at.uPan, s.pan);
    if (at.uRatio) gl.uniform1f(at.uRatio, set.ratio);
    return at;
  }
  function draw(m, mode = gl.TRIANGLES) {
    gl.bindVertexArray(m.vao);
    gl.drawArrays(mode, 0, m.count);
  }

  function render(s) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    const inside = s.cam.z > set.wallZ + 4;
    // 화면 맨 위가 벽에 닿기 전에 책상에 닿으면 창밖은 그리지 않아도 된다
    const top = s.cam.pitch - Math.atan(set.height / 2 / set.focal);
    const deskOnly = inside && top > 0.02 && s.cam.z - s.cam.y / Math.tan(top) > set.wallZ;
    if (!deskOnly) {
      gl.disable(gl.BLEND);
      let at = use(sky, s);
      gl.uniform3f(at.uTint, ...s.tint);
      draw(full);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      at = use(stars, s);
      gl.uniform1f(at.uFly, s.fly);
      gl.uniform1f(at.uAlpha, 0.95);
      draw(starMesh, gl.POINTS);
      gl.disable(gl.BLEND);
      at = use(reeds, s);
      gl.uniform1f(at.uGust, s.gust);
      draw(reedMesh);
      gl.enable(gl.BLEND);
      at = use(motes, s);
      gl.uniform3f(at.uAt, set.win.x, set.win.sill - 120, set.wallZ - set.focal * 1.6);
      gl.uniform3f(at.uBox, set.win.half * 7, 520, set.focal * 2.4);
      gl.uniform4f(at.uTone, 0.95, 0.85, 0.42, 0.75);
      draw(moteMesh, gl.POINTS);
    }
    if (!inside) return;
    const at = use(room, s);
    gl.bindTexture(gl.TEXTURE_2D, wood);
    gl.uniform4f(at.uWin, set.win.x, set.win.half, set.win.sill, set.win.head);
    gl.uniform1f(at.uWallZ, set.wallZ);
    gl.uniform3f(at.uLight, s.light.x, s.light.z, s.light.on);
    gl.uniform1f(at.uReach, set.reach);
    // 거울처럼 이어 붙인 나무 한 폭. 결은 가로로 흐른다
    gl.uniform1f(at.uGrain, set.grain);
    gl.uniform4fv(at.uShadow, s.shadows.flatMap((x) => x.box));
    gl.uniform1fv(at.uLift, s.shadows.map((x) => x.lift));
    if (!deskOnly) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      draw(outsideMesh);
      gl.disable(gl.BLEND);
      draw(wallMesh);
    }
    gl.disable(gl.BLEND);
    draw(deskMesh);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const m = use(motes, s);
    gl.uniform3f(m.uAt, s.light.x + set.reach * 0.35, 30, s.light.z + set.reach * 0.2);
    gl.uniform3f(m.uBox, set.reach * 2.4, set.focal * 0.7, set.reach * 1.8);
    gl.uniform4f(m.uTone, 1, 0.8, 0.5, 0.32 * s.light.on);
    draw(moteMesh, gl.POINTS);
  }

  // 휴대폰이 그림 기억을 거둬 가면(오래 뒤로 보낸 탭) 돌려받을 때 새로 연다
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  return { resize, render };
}
