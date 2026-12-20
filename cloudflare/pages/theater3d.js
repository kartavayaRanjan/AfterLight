/* Zero-dependency WebGL2 3D Cinema Auditorium Engine
 * INOX City Centre II, Rajarhat, Kolkata
 */
(function () {
  "use strict";

  // ── Minimal Fast Mat4 / Vec3 Helpers ────────────────────────────────────────
  const Mat4 = {
    create() {
      return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    },
    perspective(out, fovy, aspect, near, far) {
      const f = 1.0 / Math.tan(fovy * 0.5);
      const nf = 1 / (near - far);
      out.fill(0);
      out[0] = f / aspect;
      out[5] = f;
      out[10] = (far + near) * nf;
      out[11] = -1;
      out[14] = 2 * far * near * nf;
      return out;
    },
    lookAt(out, eye, center, up) {
      let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
      let len = Math.hypot(zx, zy, zz) || 1;
      zx /= len; zy /= len; zz /= len;

      let xx = up[1] * zz - up[2] * zy;
      let xy = up[2] * zx - up[0] * zz;
      let xz = up[0] * zy - up[1] * zx;
      len = Math.hypot(xx, xy, xz) || 1;
      xx /= len; xy /= len; xz /= len;

      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;

      out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
      out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
      out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
      out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
      out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
      out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
      out[15] = 1;
      return out;
    },
    multiply(out, a, b) {
      for (let i = 0; i < 4; i++) {
        const b0 = b[i*4], b1 = b[i*4+1], b2 = b[i*4+2], b3 = b[i*4+3];
        out[i*4]   = a[0]*b0 + a[4]*b1 + a[8]*b2  + a[12]*b3;
        out[i*4+1] = a[1]*b0 + a[5]*b1 + a[9]*b2  + a[13]*b3;
        out[i*4+2] = a[2]*b0 + a[6]*b1 + a[10]*b2 + a[14]*b3;
        out[i*4+3] = a[3]*b0 + a[7]*b1 + a[11]*b2 + a[15]*b3;
      }
      return out;
    },
    invert(out, m) {
      // Standard 4x4 matrix inversion for exact ray unprojection
      const a00=m[0],a01=m[1],a02=m[2],a03=m[3];
      const a10=m[4],a11=m[5],a12=m[6],a13=m[7];
      const a20=m[8],a21=m[9],a22=m[10],a23=m[11];
      const a30=m[12],a31=m[13],a32=m[14],a33=m[15];
      const b00=a00*a11-a01*a10, b01=a00*a12-a02*a10, b02=a00*a13-a03*a10;
      const b03=a01*a12-a02*a11, b04=a01*a13-a03*a11, b05=a02*a13-a03*a12;
      const b06=a20*a31-a21*a30, b07=a20*a32-a22*a30, b08=a20*a33-a23*a30;
      const b09=a21*a32-a22*a31, b10=a21*a33-a23*a31, b11=a22*a33-a23*a32;
      let det = b00*b11 - b01*b10 + b02*b09 + b03*b08 - b04*b07 + b05*b06;
      if (!det) return null;
      det = 1.0 / det;
      out[0]=(a11*b11-a12*b10+a13*b09)*det;
      out[1]=(a02*b10-a01*b11-a03*b09)*det;
      out[2]=(a31*b05-a32*b04+a33*b03)*det;
      out[3]=(a22*b04-a21*b05-a23*b03)*det;
      out[4]=(a12*b08-a10*b11-a13*b07)*det;
      out[5]=(a00*b11-a02*b08+a03*b07)*det;
      out[6]=(a32*b02-a30*b05-a33*b01)*det;
      out[7]=(a20*b05-a22*b02+a23*b01)*det;
      out[8]=(a10*b10-a11*b08+a13*b06)*det;
      out[9]=(a01*b08-a00*b10-a03*b06)*det;
      out[10]=(a30*b04-a31*b02+a33*b00)*det;
      out[11]=(a21*b02-a20*b04-a23*b00)*det;
      out[12]=(a11*b07-a10*b09-a12*b06)*det;
      out[13]=(a00*b09-a01*b07+a02*b06)*det;
      out[14]=(a31*b01-a30*b03-a32*b00)*det;
      out[15]=(a20*b03-a21*b01+a22*b00)*det;
      return out;
    }
  };

  function vec3Transform(m, v) {
    const x=v[0], y=v[1], z=v[2];
    const w = m[3]*x + m[7]*y + m[11]*z + m[15] || 1;
    return [
      (m[0]*x + m[4]*y + m[8]*z + m[12]) / w,
      (m[1]*x + m[5]*y + m[9]*z + m[13]) / w,
      (m[2]*x + m[6]*y + m[10]*z + m[14]) / w
    ];
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ── Geometry Builder Helpers ────────────────────────────────────────────────
  class MeshBuilder {
    constructor() {
      this.pos = [];
      this.norm = [];
      this.col = [];
      this.rough = []; // 0 = glossy/emissive, 1 = matte fabric
    }

    pushTri(p0, p1, p2, n0, n1, n2, c, r) {
      this.pos.push(...p0, ...p1, ...p2);
      this.norm.push(...n0, ...n1, ...n2);
      this.col.push(...c, ...c, ...c);
      this.rough.push(r, r, r);
    }

    addQuad(p0, p1, p2, p3, n, c, r = 0.85) {
      this.pushTri(p0, p1, p2, n, n, n, c, r);
      this.pushTri(p0, p2, p3, n, n, n, c, r);
    }

    addBox(cx, cy, cz, sx, sy, sz, c, r = 0.85, yaw = 0, pitch = 0) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

      const xform = (vx, vy, vz) => {
        // pitch around X
        const y1 = vy * cosP - vz * sinP;
        const z1 = vy * sinP + vz * cosP;
        // yaw around Y
        const x2 = vx * cosY + z1 * sinY;
        const z2 = -vx * sinY + z1 * cosY;
        return [cx + x2, cy + y1, cz + z2];
      };
      const xformN = (nx, ny, nz) => {
        const y1 = ny * cosP - nz * sinP;
        const z1 = ny * sinP + nz * cosP;
        return [nx * cosY + z1 * sinY, y1, -nx * sinY + z1 * cosY];
      };

      const faces = [
        { p: [[-hx,-hy, hz],[ hx,-hy, hz],[ hx, hy, hz],[-hx, hy, hz]], n: [0,0,1] },
        { p: [[ hx,-hy,-hz],[-hx,-hy,-hz],[-hx, hy,-hz],[ hx, hy,-hz]], n: [0,0,-1] },
        { p: [[ hx,-hy, hz],[ hx,-hy,-hz],[ hx, hy,-hz],[ hx, hy, hz]], n: [1,0,0] },
        { p: [[-hx,-hy,-hz],[-hx,-hy, hz],[-hx, hy, hz],[-hx, hy,-hz]], n: [-1,0,0] },
        { p: [[-hx, hy, hz],[ hx, hy, hz],[ hx, hy,-hz],[-hx, hy,-hz]], n: [0,1,0] },
        { p: [[-hx,-hy,-hz],[ hx,-hy,-hz],[ hx,-hy, hz],[-hx,-hy, hz]], n: [0,-1,0] },
      ];
      for (const f of faces) {
        const q = f.p.map(pt => xform(pt[0], pt[1], pt[2]));
        this.addQuad(q[0], q[1], q[2], q[3], xformN(...f.n), c, r);
      }
    }

    addSphere(cx, cy, cz, rx, ry, rz, c, r = 0.72, segs = 10, rings = 7) {
      for (let i = 0; i < rings; i++) {
        const t0 = (i / rings) * Math.PI;
        const t1 = ((i + 1) / rings) * Math.PI;
        for (let j = 0; j < segs; j++) {
          const p0 = (j / segs) * Math.PI * 2;
          const p1 = ((j + 1) / segs) * Math.PI * 2;
          const v = (t, p) => {
            const nx = Math.sin(t) * Math.cos(p);
            const ny = Math.cos(t);
            const nz = Math.sin(t) * Math.sin(p);
            return {
              pos: [cx + nx * rx, cy + ny * ry, cz + nz * rz],
              nrm: [nx, ny, nz]
            };
          };
          const a = v(t0, p0), b = v(t1, p0), d = v(t1, p1), e = v(t0, p1);
          this.pushTri(a.pos, b.pos, d.pos, a.nrm, b.nrm, d.nrm, c, r);
          this.pushTri(a.pos, d.pos, e.pos, a.nrm, d.nrm, e.nrm, c, r);
        }
      }
    }

    addCylinder(cx, cy, cz, rTop, rBot, h, c, rough = 0.75, segs = 10) {
      const hy = h * 0.5;
      for (let j = 0; j < segs; j++) {
        const a0 = (j / segs) * Math.PI * 2;
        const a1 = ((j + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const p0 = [cx + c0 * rBot, cy - hy, cz + s0 * rBot];
        const p1 = [cx + c1 * rBot, cy - hy, cz + s1 * rBot];
        const p2 = [cx + c1 * rTop, cy + hy, cz + s1 * rTop];
        const p3 = [cx + c0 * rTop, cy + hy, cz + s0 * rTop];
        const n0 = [c0, 0.12, s0];
        const n1 = [c1, 0.12, s1];
        this.pushTri(p0, p1, p2, n0, n1, n1, c, rough);
        this.pushTri(p0, p2, p3, n0, n1, n0, c, rough);
      }
    }
  }

  // ── Shaders ─────────────────────────────────────────────────────────────────
  const MAIN_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aNorm;
  layout(location=2) in vec3 aCol;
  layout(location=3) in float aRough;
  uniform mat4 uVP;
  out vec3 vPos;
  out vec3 vNorm;
  out vec3 vCol;
  out float vRough;
  void main() {
    vPos = aPos;
    vNorm = aNorm;
    vCol = aCol;
    vRough = aRough;
    gl_Position = uVP * vec4(aPos, 1.0);
  }`;

  // Instanced vertex shader for the sculpted STL red cinema armchair (1 draw call for all 308 seats!)
  const INST_CHAIR_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aNorm;
  layout(location=2) in vec3 aInstPos;
  layout(location=3) in vec4 aInstScaleYaw; // sx, sy, sz, yaw
  layout(location=4) in vec3 aInstCol;
  layout(location=5) in float aInstRough;
  uniform mat4 uVP;
  out vec3 vPos;
  out vec3 vNorm;
  out vec3 vCol;
  out float vRough;
  void main() {
    float cy = cos(aInstScaleYaw.w);
    float sy = sin(aInstScaleYaw.w);
    vec3 sp = aPos * aInstScaleYaw.xyz;
    vec3 wp = vec3(
      aInstPos.x + sp.x * cy + sp.z * sy,
      aInstPos.y + sp.y,
      aInstPos.z - sp.x * sy + sp.z * cy
    );
    vec3 sn = normalize(aNorm / max(aInstScaleYaw.xyz, vec3(0.01)));
    vNorm = normalize(vec3(sn.x * cy + sn.z * sy, sn.y, -sn.x * sy + sn.z * cy));
    vPos = wp;
    vCol = aInstCol;
    vRough = aInstRough;
    gl_Position = uVP * vec4(wp, 1.0);
  }`;

  // Instanced vertex shader for faceted low-poly figurines with short-sleeve T-shirts
  const INST_FIG_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aNorm;
  layout(location=2) in vec3 aInstPos;
  layout(location=3) in vec4 aInstScaleYaw; // sx, sy, sz, yaw
  layout(location=4) in vec3 aInstCol;      // T-shirt color per guest
  layout(location=5) in float aInstRough;
  layout(location=6) in float aPart;        // 0=alabaster head/arms, 1=tshirt, 2=trousers
  uniform mat4 uVP;
  out vec3 vPos;
  out vec3 vNorm;
  out vec3 vCol;
  out float vRough;
  void main() {
    float cy = cos(aInstScaleYaw.w);
    float sy = sin(aInstScaleYaw.w);
    vec3 sp = aPos * aInstScaleYaw.xyz;
    vec3 wp = vec3(
      aInstPos.x + sp.x * cy + sp.z * sy,
      aInstPos.y + sp.y,
      aInstPos.z - sp.x * sy + sp.z * cy
    );
    vec3 sn = normalize(aNorm / max(aInstScaleYaw.xyz, vec3(0.01)));
    vNorm = normalize(vec3(sn.x * cy + sn.z * sy, sn.y, -sn.x * sy + sn.z * cy));
    vPos = wp;
    if (aPart < 0.5) {
      vCol = vec3(0.86, 0.82, 0.77); // clean warm alabaster head/neck/forearms
    } else if (aPart < 1.5) {
      vCol = aInstCol;               // varied short-sleeve T-shirt
    } else {
      vCol = vec3(0.24, 0.27, 0.34); // crisp muted slate denim trousers & shoes
    }
    vRough = aInstRough;
    gl_Position = uVP * vec4(wp, 1.0);
  }`;

  const MAIN_FS = `#version 300 es
  precision highp float;
  in vec3 vPos;
  in vec3 vNorm;
  in vec3 vCol;
  in float vRough;
  uniform vec3 uCamPos;
  uniform vec3 uScreenColor;
  uniform float uTime;
  out vec4 outColor;

  void main() {
    vec3 N = normalize(gl_FrontFacing ? vNorm : -vNorm);
    vec3 V = normalize(uCamPos - vPos);

    // Self-emissive LED strips / glowing indicators marked by aRough < -0.5
    if (vRough < -0.5) {
      outColor = vec4(vCol * (1.25 + 0.12 * sin(uTime * 2.0 + vPos.x * 0.2)), 1.0);
      return;
    }

    // Ambient room floor + cool violet cinema fill
    vec3 amb = vec3(0.065, 0.068, 0.095);

    // Overhead subtle dim house light (slightly brighter near center so layout stays crystal clear)
    vec3 housePos = vec3(0.0, 29.0, 44.0);
    vec3 Lh = housePos - vPos;
    float dHouse = length(Lh);
    Lh /= max(dHouse, 0.001);
    float diffHouse = max(dot(N, Lh), 0.0);
    float attHouse = 1.0 / (1.0 + dHouse * dHouse * 0.00055);
    vec3 houseLight = vec3(0.62, 0.65, 0.85) * diffHouse * attHouse * 0.55;

    // Warm wall sconce wash along left & right walls
    float wallGlow = exp(-abs(abs(vPos.x) - 27.0) * 0.25) * 0.16;
    vec3 sconce = vec3(0.95, 0.65, 0.35) * wallGlow * (0.55 + 0.45 * max(N.y, 0.0));

    // Dynamic ray-traced-feel bounce light from the curved cinema screen
    // Sample 3 virtual area-light points across the curved screen (L, C, R)
    vec3 screenLight = vec3(0.0);
    vec3 scrPts[3];
    scrPts[0] = vec3(-15.0, 14.0, 3.2);
    scrPts[1] = vec3(  0.0, 14.0, 1.9);
    scrPts[2] = vec3( 15.0, 14.0, 3.2);
    for (int i = 0; i < 3; i++) {
      vec3 Ls = scrPts[i] - vPos;
      float d = length(Ls);
      Ls /= max(d, 0.001);
      float ndl = max(dot(N, Ls), 0.0);
      // Forward emission lobe from screen face
      float frontFactor = max(-Ls.z, 0.08);
      float att = 1.0 / (1.0 + d * d * 0.0014);
      screenLight += uScreenColor * ndl * frontFactor * att * 0.92;
      // Soft glossy specular sheen (carpet/velvet sheen + armrests + figurine heads)
      vec3 H = normalize(Ls + V);
      float specPow = mix(64.0, 10.0, clamp(vRough, 0.0, 1.0));
      float spec = pow(max(dot(N, H), 0.0), specPow) * (1.0 - vRough * 0.72);
      screenLight += uScreenColor * spec * att * frontFactor * 0.38;
    }

    // Subtle projector rear rim highlight (suppressed on high-roughness matte surfaces so figurines never glow eerily)
    vec3 projDir = normalize(vec3(0.0, 26.8, 81.2) - vPos);
    float rimMask = smoothstep(0.96, 0.45, vRough);
    float rim = pow(max(1.0 - abs(dot(N, V)), 0.0), 3.0) * max(dot(N, projDir), 0.0) * 0.14 * rimMask;
    vec3 rimCol = vec3(0.55, 0.75, 1.0) * rim;

    // Gentle seat edge ambient occlusion near riser base
    vec3 col = vCol * (amb + houseLight + sconce) + vCol * screenLight * 0.95 + screenLight * 0.08 + rimCol;

    // Atmospheric projector haze distance tint
    float camDist = length(uCamPos - vPos);
    float fog = clamp((camDist - 45.0) / 115.0, 0.0, 0.28);
    col = mix(col, vec3(0.045, 0.048, 0.082), fog);

    // Subtle filmic tone mapping
    col = col / (col + vec3(0.85));
    col = pow(max(col, 0.0), vec3(1.0 / 1.9));

    outColor = vec4(col, 1.0);
  }`;

  // Curved screen textured shader
  const SCREEN_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec2 aUv;
  uniform mat4 uVP;
  out vec2 vUv;
  void main() {
    vUv = aUv;
    gl_Position = uVP * vec4(aPos, 1.0);
  }`;

  const SCREEN_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uTex;
  uniform float uTime;
  out vec4 outColor;
  void main() {
    vec3 c = texture(uTex, vUv).rgb;
    // Gentle cinema screen micro-gain & slight vignette
    float vig = 1.0 - 0.16 * dot(vUv - 0.5, vUv - 0.5) * 2.2;
    c *= vig * 1.15;
    outColor = vec4(c, 1.0);
  }`;

  // Volumetric projector beam shader (additive)
  const BEAM_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aNorm;
  layout(location=2) in float aAlong; // 0 at lens, 1 at screen
  uniform mat4 uVP;
  out vec3 vPos;
  out vec3 vNorm;
  out float vAlong;
  void main() {
    vPos = aPos;
    vNorm = aNorm;
    vAlong = aAlong;
    gl_Position = uVP * vec4(aPos, 1.0);
  }`;

  const BEAM_FS = `#version 300 es
  precision highp float;
  in vec3 vPos;
  in vec3 vNorm;
  in float vAlong;
  uniform vec3 uCamPos;
  uniform vec3 uScreenColor;
  uniform float uTime;
  out vec4 outColor;
  void main() {
    vec3 N = normalize(vNorm);
    vec3 V = normalize(uCamPos - vPos);
    // Soften edges strongly so cone looks volumetric, never hard polygons
    float fres = pow(abs(dot(N, V)), 1.65);
    // Stronger right near projector lens, tapering gently toward screen
    float distFade = mix(0.28, 0.045, pow(vAlong, 0.65));
    // Animated subtle light shaft striations
    float ray1 = 0.72 + 0.28 * sin(atan(vPos.y - 16.0, vPos.x) * 14.0 + uTime * 0.45);
    float ray2 = 0.8 + 0.2 * sin(vAlong * 18.0 - uTime * 1.2 + vPos.x * 0.3);
    vec3 beamCol = mix(vec3(0.85, 0.92, 1.0), uScreenColor, clamp(vAlong * 1.15, 0.0, 0.85));
    float alpha = fres * distFade * ray1 * ray2;
    outColor = vec4(beamCol * alpha * 1.15, alpha);
  }`;

  // Simple colored lines / dust motes shader
  const LINE_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec4 aCol;
  uniform mat4 uVP;
  uniform float uPointSize;
  out vec4 vCol;
  void main() {
    vCol = aCol;
    gl_Position = uVP * vec4(aPos, 1.0);
    gl_PointSize = uPointSize;
  }`;

  const LINE_FS = `#version 300 es
  precision highp float;
  in vec4 vCol;
  out vec4 outColor;
  void main() {
    outColor = vCol;
  }`;

  const DUST_FS = `#version 300 es
  precision highp float;
  in vec4 vCol;
  out vec4 outColor;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float soft = pow(1.0 - r, 2.0);
    outColor = vec4(vCol.rgb * soft, vCol.a * soft);
  }`;

  function compileShader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error("Shader compile error:", gl.getShaderInfoLog(s));
    }
    return s;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(p));
    }
    return p;
  }

  // ── Main Engine Class ───────────────────────────────────────────────────────
  class Theater3D {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.cb = callbacks || {};
      this.gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
      if (!this.gl) {
        console.error("WebGL2 not available");
        return;
      }

      this.theater = null;
      this.selectedIds = new Set(["M13"]);
      this.focusedSeatId = "M13";
      this.hoveredSeatId = null;

      // Visual feature toggles
      this.showBeam = true;
      this.showSound = true;
      this.showSightlines = true;
      this.screenMode = "hybrid"; // "hybrid" | "seatview" | "movie"

      // Camera orbit state (spherical around target)
      this.cam = {
        mode: "zone_top",
        target: [0, 3.8, 32.0],
        curTarget: [0, 3.8, 32.0],
        yaw: 0.0,           // 0 = looking from +Z toward screen (-Z)
        curYaw: 0.0,
        pitch: 1.02,        // radians above horizontal
        curPitch: 1.02,
        dist: 24.0,         // distance from target in feet
        curDist: 24.0,
        fov: (56 * Math.PI) / 180
      };

      // Mouse drag state
      this.dragging = false;
      this.dragButton = 0;
      this.dragMoved = false;
      this.lastMouse = [0, 0];
      this.pinchDist = 0;
      this.lastTouchMid = [0, 0];
      this.touchStartPos = [0, 0];
      this.touchMoved = false;
      this.touchCount = 0;

      // Offscreen 2D canvas for live curved cinema screen
      this.screenCanvas = document.createElement("canvas");
      this.screenCanvas.width = 768;
      this.screenCanvas.height = 340;
      this.screenCtx = this.screenCanvas.getContext("2d");
      this.lastScreenDraw = 0;
      this.screenGlowColor = [0.85, 0.56, 0.30];

      this.vpMat = Mat4.create();
      this.invVpMat = Mat4.create();
      this.viewMat = Mat4.create();
      this.projMat = Mat4.create();

      this.initGL();
      this.bindEvents();
      this.paused = true;
      this.startTime = performance.now();
      this.lastFrame = this.startTime;
      this.rafId = null;
    }

    setPaused(paused) {
      this.paused = paused;
      if (paused) {
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
      } else if (this.rafId === null) {
        this.lastFrame = performance.now();
        this.resizeIfNeeded();
        this.rafId = requestAnimationFrame(this.frame.bind(this));
      }
    }

    initGL() {
      const gl = this.gl;
      this.progMain = createProgram(gl, MAIN_VS, MAIN_FS);
      this.progChair = createProgram(gl, INST_CHAIR_VS, MAIN_FS);
      this.progFig = createProgram(gl, INST_FIG_VS, MAIN_FS);
      this.progScreen = createProgram(gl, SCREEN_VS, SCREEN_FS);
      this.progBeam = createProgram(gl, BEAM_VS, BEAM_FS);
      this.progLine = createProgram(gl, LINE_VS, LINE_FS);
      this.progDust = createProgram(gl, LINE_VS, DUST_FS);

      // Uniform locations
      this.uMain = {
        vp: gl.getUniformLocation(this.progMain, "uVP"),
        camPos: gl.getUniformLocation(this.progMain, "uCamPos"),
        screenCol: gl.getUniformLocation(this.progMain, "uScreenColor"),
        time: gl.getUniformLocation(this.progMain, "uTime"),
      };
      this.uChair = {
        vp: gl.getUniformLocation(this.progChair, "uVP"),
        camPos: gl.getUniformLocation(this.progChair, "uCamPos"),
        screenCol: gl.getUniformLocation(this.progChair, "uScreenColor"),
        time: gl.getUniformLocation(this.progChair, "uTime"),
      };
      this.uFig = {
        vp: gl.getUniformLocation(this.progFig, "uVP"),
        camPos: gl.getUniformLocation(this.progFig, "uCamPos"),
        screenCol: gl.getUniformLocation(this.progFig, "uScreenColor"),
        time: gl.getUniformLocation(this.progFig, "uTime"),
      };
      this.uScreen = {
        vp: gl.getUniformLocation(this.progScreen, "uVP"),
        tex: gl.getUniformLocation(this.progScreen, "uTex"),
        time: gl.getUniformLocation(this.progScreen, "uTime"),
      };
      this.uBeam = {
        vp: gl.getUniformLocation(this.progBeam, "uVP"),
        camPos: gl.getUniformLocation(this.progBeam, "uCamPos"),
        screenCol: gl.getUniformLocation(this.progBeam, "uScreenColor"),
        time: gl.getUniformLocation(this.progBeam, "uTime"),
      };
      this.uLine = {
        vp: gl.getUniformLocation(this.progLine, "uVP"),
        pt: gl.getUniformLocation(this.progLine, "uPointSize"),
      };
      this.uDust = {
        vp: gl.getUniformLocation(this.progDust, "uVP"),
        pt: gl.getUniformLocation(this.progDust, "uPointSize"),
      };

      // Screen texture
      this.screenTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      // Dynamic line / wave buffers
      this.dynVao = gl.createVertexArray();
      this.dynPosBuf = gl.createBuffer();
      this.dynColBuf = gl.createBuffer();

      // Dust motes inside projector beam
      this.dustCount = 190;
      this.dustSeeds = [];
      for (let i = 0; i < this.dustCount; i++) {
        this.dustSeeds.push({
          t: Math.random(),
          u: (Math.random() - 0.5) * 1.9,
          v: (Math.random() - 0.5) * 1.9,
          speed: 0.008 + Math.random() * 0.018,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.16 + Math.random() * 0.34,
        });
      }
      this.dustVao = gl.createVertexArray();
      this.dustPosBuf = gl.createBuffer();
      this.dustColBuf = gl.createBuffer();

      this.roomVao = null;
      this.roomCount = 0;
      this.seatsVao = null;
      this.seatsCount = 0;
      this.screenVao = null;
      this.screenIdxCount = 0;
      this.beamVao = null;
      this.beamCount = 0;

      this.initInstancedChairMesh();
      this.initInstancedFigurineMesh();

      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0.03, 0.035, 0.06, 1.0);
    }

    initInstancedFigurineMesh() {
      const mesh = window.CINEMA_FIGURINE_MESH;
      if (!mesh) {
        this.figVao = null;
        return;
      }
      const gl = this.gl;
      this.figVao = gl.createVertexArray();
      gl.bindVertexArray(this.figVao);

      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.pos), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      const nrmBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nrmBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.norm), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

      this.figInstPosBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstPosBuf);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(2, 1);

      this.figInstSYBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstSYBuf);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(3, 1);

      this.figInstColBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstColBuf);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(4, 1);

      this.figInstRoughBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstRoughBuf);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(5, 1);

      const partBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.part), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(6);
      gl.vertexAttribPointer(6, 1, gl.FLOAT, false, 0, 0);

      gl.bindVertexArray(null);
      this.figVertCount = mesh.pos.length / 3;
      this.figInstCount = 0;
    }

    initInstancedChairMesh() {
      const mesh = window.CINEMA_CHAIR_MESH;
      if (!mesh) {
        this.chairVao = null;
        return;
      }
      const gl = this.gl;
      this.chairVao = gl.createVertexArray();
      gl.bindVertexArray(this.chairVao);

      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.pos), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      const nrmBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nrmBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.norm), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

      // Per-instance dynamic attribute buffers
      this.instPosBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instPosBuf);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(2, 1);

      this.instSYBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instSYBuf);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(3, 1);

      this.instColBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instColBuf);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(4, 1);

      this.instRoughBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instRoughBuf);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(5, 1);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.idx), gl.STATIC_DRAW);

      gl.bindVertexArray(null);
      this.chairIdxCount = mesh.idx.length;
      this.chairInstCount = 0;
    }

    uploadMainMesh(builder, existing) {
      const gl = this.gl;
      const vao = existing ? existing.vao : gl.createVertexArray();
      const bufs = existing ? existing.bufs : [gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
      gl.bindVertexArray(vao);

      const upload = (idx, buf, data, size) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(idx);
        gl.vertexAttribPointer(idx, size, gl.FLOAT, false, 0, 0);
      };
      upload(0, bufs[0], builder.pos, 3);
      upload(1, bufs[1], builder.norm, 3);
      upload(2, bufs[2], builder.col, 3);
      upload(3, bufs[3], builder.rough, 1);
      gl.bindVertexArray(null);
      return { vao, bufs, count: builder.pos.length / 3 };
    }

    setTheaterData(theater) {
      this.theater = theater;
      this.buildRoomGeometry();
      this.buildScreenGeometry();
      this.buildBeamGeometry();
      this.rebuildSeatsGeometry();
      this.drawScreenCanvas(0);
    }

    updateSeatsState(selectedIds, focusedSeatId, hoveredSeatId) {
      this.selectedIds = new Set(selectedIds);
      if (focusedSeatId !== undefined) this.focusedSeatId = focusedSeatId;
      if (hoveredSeatId !== undefined) this.hoveredSeatId = hoveredSeatId;
      if (this.theater) this.rebuildSeatsGeometry();
    }

    // ── Static Auditorium Architecture ────────────────────────────────────────
    buildRoomGeometry() {
      const t = this.theater;
      const mb = new MeshBuilder();
      const hw = t.room.width * 0.5; // 28 ft
      const len = t.room.length;     // 82 ft
      const ceilF = t.room.front_ceiling_y;
      const ceilR = t.room.rear_ceiling_y;

      const carpet = [0.095, 0.088, 0.125];
      const riserFace = [0.068, 0.064, 0.092];
      const wallBase = [0.078, 0.074, 0.105];
      const slatCol = [0.16, 0.115, 0.095];
      const ceilingCol = [0.055, 0.056, 0.08];
      const ledAmber = [0.98, 0.65, 0.25];
      const ledBlue = [0.22, 0.62, 1.0];
      const screenFrame = [0.04, 0.04, 0.055];

      // Flat front floor below screen to Row P
      mb.addQuad([-hw, 0, 0], [hw, 0, 0], [hw, 0, 15.0], [-hw, 0, 15.0], [0, 1, 0], carpet, 0.96);

      // Stadium risers for each row P -> A
      const rowsFrontToBack = [...t.rows].reverse();
      for (let i = 0; i < rowsFrontToBack.length; i++) {
        const r = rowsFrontToBack[i];
        const nextR = rowsFrontToBack[i + 1];
        const zStart = r.z - r.depth * 0.5;
        const zEnd = nextR ? nextR.z - nextR.depth * 0.5 : len;
        const prevY = i === 0 ? 0.0 : rowsFrontToBack[i - 1].y;

        // Horizontal tread
        mb.addQuad([-hw, r.y, zStart], [hw, r.y, zStart], [hw, r.y, zEnd], [-hw, r.y, zEnd], [0, 1, 0], carpet, 0.96);

        // Vertical riser step face
        if (r.y > prevY + 0.05) {
          mb.addQuad([-hw, prevY, zStart], [hw, prevY, zStart], [hw, r.y, zStart], [-hw, r.y, zStart], [0, 0, -1], riserFace, 0.92);
          // Warm amber glowing LED step strip across the aisles
          mb.addBox(-14.9, r.y + 0.04, zStart + 0.08, 3.0, 0.08, 0.14, ledAmber, -1.0);
          mb.addBox( 14.9, r.y + 0.04, zStart + 0.08, 3.0, 0.08, 0.14, ledAmber, -1.0);
          // Subtle blue aisle side markers
          mb.addBox(-13.3, r.y + 0.06, r.z, 0.12, 0.12, 0.55, ledBlue, -1.0);
          mb.addBox( 13.3, r.y + 0.06, r.z, 0.12, 0.12, 0.55, ledBlue, -1.0);
        }
      }

      // Cross-aisle subtle safety glow rail behind row I
      mb.addBox(0, 6.45, 44.3, 25.0, 0.12, 0.18, [0.16, 0.17, 0.24], 0.4);
      mb.addBox(0, 6.52, 44.3, 24.4, 0.06, 0.06, [0.25, 0.45, 0.95], -1.0);

      // Left & Right side walls + acoustic wood slats + warm sconces
      mb.addQuad([-hw, 0, 0], [-hw, 0, len], [-hw, ceilR, len], [-hw, ceilF, 0], [1, 0, 0], wallBase, 0.92);
      mb.addQuad([ hw, 0, len], [ hw, 0, 0], [ hw, ceilF, 0], [ hw, ceilR, len], [-1, 0, 0], wallBase, 0.92);

      for (let z = 9; z < len - 3; z += 5.5) {
        const floorApprox = z < 16 ? 0 : clamp((z - 16) / 60 * 14, 0, 14);
        const topY = lerp(ceilF, ceilR, z / len) - 1.5;
        const h = topY - floorApprox - 2.0;
        if (h > 4) {
          mb.addBox(-hw + 0.25, floorApprox + 2.0 + h * 0.5, z, 0.45, h, 2.2, slatCol, 0.85);
          mb.addBox( hw - 0.25, floorApprox + 2.0 + h * 0.5, z, 0.45, h, 2.2, slatCol, 0.85);
        }
        // Subtle architectural wall sconces every other bay
        if (Math.round(z) % 11 < 5 && z > 15 && z < 74) {
          mb.addBox(-hw + 0.5, floorApprox + 11.5, z + 2.7, 0.22, 1.35, 0.42, [0.2, 0.2, 0.26], 0.35);
          mb.addBox(-hw + 0.55, floorApprox + 11.5, z + 2.7, 0.12, 0.72, 0.22, ledAmber, -1.0);
          mb.addBox( hw - 0.5, floorApprox + 11.5, z + 2.7, 0.22, 1.35, 0.42, [0.2, 0.2, 0.26], 0.35);
          mb.addBox( hw - 0.55, floorApprox + 11.5, z + 2.7, 0.12, 0.72, 0.22, ledAmber, -1.0);
        }
      }

      // Front wall & stage platform under screen
      mb.addQuad([-hw, 0, 0], [-hw, ceilF, 0], [hw, ceilF, 0], [hw, 0, 0], [0, 0, 1], screenFrame, 0.96);
      mb.addBox(0, 1.1, 2.2, t.screen.width + 4.0, 2.2, 4.4, [0.06, 0.058, 0.08], 0.9);
      mb.addBox(0, 2.23, 4.35, t.screen.width + 3.2, 0.07, 0.1, [0.46, 0.36, 0.98], -1.0);

      // Masking border around curved screen
      const sTop = t.screen.bottom_y + t.screen.height;
      mb.addBox(0, sTop + 0.55, t.screen.center_z + 0.4, t.screen.width + 1.8, 1.1, 1.1, [0.03, 0.03, 0.045], 0.98);
      mb.addBox(0, t.screen.bottom_y - 0.55, t.screen.center_z + 0.4, t.screen.width + 1.8, 1.1, 1.1, [0.03, 0.03, 0.045], 0.98);
      mb.addBox(-t.screen.width * 0.5 - 0.65, t.screen.bottom_y + t.screen.height * 0.5, t.screen.center_z + t.screen.curve_depth, 1.2, t.screen.height + 2.0, 1.2, [0.03, 0.03, 0.045], 0.98);
      mb.addBox( t.screen.width * 0.5 + 0.65, t.screen.bottom_y + t.screen.height * 0.5, t.screen.center_z + t.screen.curve_depth, 1.2, t.screen.height + 2.0, 1.2, [0.03, 0.03, 0.045], 0.98);

      // Rear wall + Projection booth window + Bright 4K Laser Lens
      mb.addQuad([hw, 0, len], [hw, ceilR, len], [-hw, ceilR, len], [-hw, 0, len], [0, 0, -1], wallBase, 0.95);
      // Projection booth frame
      mb.addBox(t.projector.x, t.projector.y, len - 0.35, 8.2, 4.0, 0.6, [0.04, 0.045, 0.065], 0.3);
      mb.addBox(t.projector.x, t.projector.y, len - 0.62, 6.8, 2.8, 0.14, [0.08, 0.12, 0.2], 0.08);
      // Glowing laser lens
      mb.addSphere(t.projector.x, t.projector.y, t.projector.z - 0.35, 0.58, 0.58, 0.32, [0.95, 0.97, 1.0], -1.0, 12, 8);
      mb.addSphere(t.projector.x, t.projector.y, t.projector.z - 0.2, 0.95, 0.95, 0.2, [0.45, 0.72, 1.0], -1.0, 12, 8);

      // Sloped ceiling + subtle acoustic ceiling ribs
      mb.addQuad([-hw, ceilF, 0], [hw, ceilF, 0], [hw, ceilR, len], [-hw, ceilR, len], [0, -1, 0], ceilingCol, 0.95);
      for (let z = 14; z < len - 6; z += 13) {
        const cy = lerp(ceilF, ceilR, z / len) - 0.35;
        mb.addBox(0, cy, z, t.room.width - 1.0, 0.55, 0.85, [0.08, 0.082, 0.12], 0.88);
      }

      // Dolby Atmos Speaker Cabinets
      for (const spk of t.speakers) {
        if (spk.kind === "screen" || spk.kind === "sub") {
          mb.addBox(spk.x, spk.y, spk.z, 2.2, spk.kind === "sub" ? 2.6 : 3.2, 1.2, [0.16, 0.18, 0.25], 0.45);
          mb.addBox(spk.x, spk.y, spk.z + 0.65, 1.3, 0.32, 0.1, [0.22, 0.78, 1.0], -1.0);
        } else if (spk.kind === "atmos") {
          mb.addBox(spk.x, spk.y, spk.z, 2.1, 0.75, 2.4, [0.14, 0.15, 0.22], 0.42);
          mb.addBox(spk.x, spk.y - 0.4, spk.z, 1.4, 0.1, 1.4, [0.22, 0.82, 1.0], -1.0);
        } else {
          // Side / rear surround angled pods
          const yaw = spk.kind === "rear" ? 0 : (spk.x < 0 ? 1.57 : -1.57);
          mb.addBox(spk.x, spk.y, spk.z, 1.3, 1.75, 0.95, [0.15, 0.16, 0.24], 0.45, yaw, 0.22);
          mb.addBox(spk.x + (spk.x < 0 ? 0.52 : (spk.x > 0 ? -0.52 : 0)), spk.y - 0.2, spk.z + (spk.kind === "rear" ? -0.5 : 0), 0.18, 0.55, 0.18, [0.28, 0.76, 1.0], -1.0);
        }
      }

      // Subtle centerline carpet stripe pointing directly to Seat 13!
      for (const r of rowsFrontToBack) {
        if (r.label === "A") continue;
        mb.addBox(0, r.y + 0.025, r.z - 1.25, 0.22, 0.02, 0.9, [0.48, 0.36, 0.95], -1.0);
      }

      this.roomMesh = this.uploadMainMesh(mb, this.roomMesh);
    }

    // ── Curved Cinema Screen Mesh ─────────────────────────────────────────────
    buildScreenGeometry() {
      const gl = this.gl;
      const s = this.theater.screen;
      const segs = 36;
      const pos = [], uvs = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const nx = (u - 0.5) * 2; // -1..1
        const x = nx * s.width * 0.5;
        const z = s.center_z + s.curve_depth * (nx * nx);
        pos.push(x, s.bottom_y, z);
        uvs.push(u, 1.0);
        pos.push(x, s.bottom_y + s.height, z);
        uvs.push(u, 0.0);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      this.screenVao = gl.createVertexArray();
      gl.bindVertexArray(this.screenVao);

      const pBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

      const iBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

      gl.bindVertexArray(null);
      this.screenIdxCount = idx.length;
    }

    // ── Volumetric Projector Beam Cone ────────────────────────────────────────
    buildBeamGeometry() {
      const gl = this.gl;
      const p = this.theater.projector;
      const s = this.theater.screen;
      const start = [p.x, p.y, p.z - 0.35];
      const rings = [];
      const segs = 28;
      // Target rectangle slightly inside screen border
      const hw = s.width * 0.48;
      const y0 = s.bottom_y + 0.3;
      const y1 = s.bottom_y + s.height - 0.3;
      const yc = (y0 + y1) * 0.5;
      const hh = (y1 - y0) * 0.5;

      const pos = [], norm = [], along = [];
      const makeRing = (t, radiusScale) => {
        const pts = [];
        for (let i = 0; i <= segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          // Rounded-rectangle cross section for authentic cinema lens beam
          const cx = Math.cos(ang), cy = Math.sin(ang);
          const sq = 1.0 / Math.max(Math.abs(cx), Math.abs(cy), 0.72) * 0.78;
          const endX = cx * sq * hw;
          const endY = yc + cy * sq * hh;
          const nx = endX / (s.width * 0.5);
          const endZ = s.center_z + s.curve_depth * (nx * nx) + 0.15;

          const x = lerp(start[0], endX, t);
          const y = lerp(start[1], endY, t);
          const z = lerp(start[2], endZ, t);
          // Normal pointing radially outward
          pts.push({
            pos: [x, y, z],
            nrm: [cx * radiusScale, cy * radiusScale, 0.12]
          });
        }
        return pts;
      };

      const steps = 10;
      for (let k = 0; k <= steps; k++) {
        rings.push(makeRing(Math.max(0.015, k / steps), 1.0));
      }

      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const r0 = rings[k], r1 = rings[k + 1];
        for (let i = 0; i < segs; i++) {
          const a = r0[i], b = r0[i+1], c = r1[i+1], d = r1[i];
          pos.push(...a.pos, ...b.pos, ...c.pos, ...a.pos, ...c.pos, ...d.pos);
          norm.push(...a.nrm, ...b.nrm, ...c.nrm, ...a.nrm, ...c.nrm, ...d.nrm);
          along.push(t0, t0, t1, t0, t1, t1);
        }
      }

      this.beamVao = gl.createVertexArray();
      gl.bindVertexArray(this.beamVao);
      const put = (loc, data, size) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      };
      put(0, pos, 3);
      put(1, norm, 3);
      put(2, along, 1);
      gl.bindVertexArray(null);
      this.beamCount = pos.length / 3;
    }

    // ── Seats + Occupied Human Figurines ──────────────────────────────────────
    rebuildSeatsGeometry() {
      const mb = new MeshBuilder();
      // Friendly, calm architectural-style matte figurines (harmonizes with velvet red chairs, zero uncanny/negative look)
      const figOutfits = [
        [0.46, 0.56, 0.72], // soft slate blue
        [0.72, 0.66, 0.58], // warm oatmeal sand
        [0.42, 0.62, 0.58], // muted sage teal
        [0.58, 0.50, 0.68], // soft dusty lavender
        [0.64, 0.58, 0.56], // warm heather taupe
        [0.44, 0.52, 0.60], // calm steel grey-blue
      ];
      const figHeads = [
        [0.82, 0.76, 0.70], // warm soft ceramic ivory
        [0.78, 0.71, 0.64], // warm bisque
        [0.86, 0.81, 0.76], // soft pearl
        [0.74, 0.66, 0.59], // warm sandstone
      ];
      const figPants = [
        [0.30, 0.34, 0.42],
        [0.34, 0.32, 0.36],
        [0.28, 0.35, 0.38],
      ];

      const instPos = [];
      const instSY = [];
      const instCol = [];
      const instRough = [];
      const figPos = [];
      const figSY = [];
      const figCol = [];
      const figRough = [];
      const useSTL = Boolean(this.chairVao);
      const useFig = Boolean(this.figVao);

      // Cinema-casual T-shirt palette (pops cleanly against velvet red chairs & slate trousers!)
      const figTshirtColors = [
        [0.24, 0.56, 0.50], // sage teal tee
        [0.34, 0.48, 0.72], // denim-navy tee
        [0.86, 0.68, 0.34], // warm mustard tee
        [0.88, 0.89, 0.90], // crisp white tee
        [0.54, 0.44, 0.66], // dusty lavender tee
        [0.44, 0.62, 0.48], // soft olive-mint tee
      ];

      for (const s of this.theater.seats) {
        const isSel = this.selectedIds.has(s.id);
        const isFocus = this.focusedSeatId === s.id;
        const isHov = this.hoveredSeatId === s.id;
        const isSold = s.status === "sold";
        const isBest = s.status === "bestseller";
        const isRec = s.section === "recliner";

        // Rich cinema velvet red from user's red chair reference!
        let cushionCol = [0.76, 0.11, 0.14];
        let trimCol = [0.46, 0.06, 0.09];
        let rough = 0.72;

        if (isRec) cushionCol = [0.68, 0.12, 0.13];
        if (s.section === "picture_perfect") cushionCol = [0.82, 0.13, 0.18];
        if (isBest && !isSel) cushionCol = [0.16, 0.44, 0.88];
        if (isSold) {
          // Slightly deeper crimson on occupied seats so figurines pop clearly
          cushionCol = [0.40, 0.08, 0.10];
          trimCol = [0.22, 0.05, 0.07];
          rough = 0.85;
        }
        if (isSel) {
          cushionCol = [0.08, 0.78, 0.54];
          trimCol = [0.05, 0.45, 0.32];
          rough = 0.50;
        }
        if (isHov && !isSold) {
          cushionCol = [0.98, 0.32, 0.36];
          rough = 0.45;
        }

        const sw = isRec ? 2.02 : 1.56;
        const sd = isRec ? 2.25 : 1.58;
        const yaw = s.yaw || 0;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const localToWorld = (lx, ly, lz) => [
          s.x + lx * cosY + lz * sinY,
          s.y + ly,
          s.z - lx * sinY + lz * cosY
        ];

        const backH = isRec ? 2.45 : 2.15;
        const backY = 1.48 + backH * 0.46;

        if (useSTL) {
          // Scale normalized mesh (width ±0.246, height 0..0.993, depth ±0.365) cleanly to seat pitch
          const scX = isRec ? 4.35 : 3.55;
          const scY = isRec ? 3.85 : 3.52;
          const scZ = isRec ? 3.55 : 2.95;
          instPos.push(s.x, s.y, s.z);
          instSY.push(scX, scY, scZ, yaw);
          instCol.push(cushionCol[0], cushionCol[1], cushionCol[2]);
          instRough.push(rough);
          // Subtle recliner footrest extension for Row A
          if (isRec) {
            mb.addBox(...localToWorld(0, 1.05, -1.35), 1.65, 0.24, 0.90, trimCol, rough, yaw, -0.35);
          }
        } else {
          // Fallback procedural boxy chair
          mb.addBox(...localToWorld(0, 0.62, 0.08), sw * 0.62, 1.24, sd * 0.58, [0.07, 0.07, 0.09], 0.55, yaw);
          mb.addBox(...localToWorld(0, 1.38, -0.10), sw * 0.84, 0.36, sd * 0.84, cushionCol, rough, yaw);
          if (isRec) {
            mb.addBox(...localToWorld(0, 1.05, -1.12), sw * 0.72, 0.28, 0.95, cushionCol, rough, yaw, -0.35);
          }
          mb.addBox(...localToWorld(0, backY, sd * 0.36), sw * 0.84, backH, 0.34, cushionCol, rough, yaw, -0.18);
          mb.addBox(...localToWorld(0, backY + backH * 0.43, sd * 0.48), sw * 0.64, 0.52, 0.32, trimCol, rough, yaw, -0.14);
          const armX = sw * 0.48;
          mb.addBox(...localToWorld(-armX, 1.92, 0.02), 0.19, 0.24, sd * 0.74, [0.10, 0.10, 0.13], 0.45, yaw);
          mb.addBox(...localToWorld( armX, 1.92, 0.02), 0.19, 0.24, sd * 0.74, [0.10, 0.10, 0.13], 0.45, yaw);
        }

        // Luminous floor ring under selected or focused seat (super easy to spot from 360° top view!)
        if (isSel || isFocus) {
          const glowCol = isFocus ? [0.18, 0.92, 1.0] : [0.12, 0.95, 0.62];
          mb.addBox(...localToWorld(0, 0.06, 0), sw + 0.36, 0.09, sd + 0.34, glowCol, -1.0, yaw);
        }

        // Small glowing headrest pip for Center Seat 13 row line
        if (s.number === 13 && s.row !== "A") {
          mb.addBox(...localToWorld(0, backY + backH * 0.69, sd * 0.52), 0.42, 0.06, 0.08, [0.68, 0.54, 1.0], -1.0, yaw);
        }

        // Crisp low-poly faceted architectural sitting figurine on Sold / Occupied seats!
        if (isSold) {
          const v = s.figurine_variant || 0;
          const hScale = 0.94 + (v % 3) * 0.045;
          if (useFig) {
            const wc = figTshirtColors[v % figTshirtColors.length];
            const slightYaw = yaw + ((v % 3) - 1) * 0.045; // tiny organic pose variation
            figPos.push(s.x, s.y + 0.04, s.z);
            figSY.push(1.0, hScale, 1.0, slightYaw);
            figCol.push(wc[0], wc[1], wc[2]);
            figRough.push(0.95);
          } else {
            const jc = figOutfits[v % figOutfits.length];
            const sc = figHeads[v % figHeads.length];
            const pc = figPants[v % figPants.length];
            const fRough = 0.95;
            mb.addSphere(...localToWorld(0, 1.72, 0.05), 0.44, 0.28, 0.36, pc, fRough, 10, 6);
            mb.addSphere(...localToWorld(0, 2.38 * hScale, 0.12), 0.47, 0.66 * hScale, 0.30, jc, fRough, 12, 8);
            mb.addSphere(...localToWorld(0, 3.46 * hScale, 0.10), 0.33, 0.37, 0.34, sc, fRough, 14, 10);
          }
        }
      }

      this.seatsMesh = this.uploadMainMesh(mb, this.seatsMesh);

      if (useSTL) {
        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instPosBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instPos), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instSYBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instSY), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instColBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instCol), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instRoughBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instRough), gl.DYNAMIC_DRAW);
        this.chairInstCount = this.theater.seats.length;
      }

      if (useFig) {
        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstPosBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(figPos), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstSYBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(figSY), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstColBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(figCol), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstRoughBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(figRough), gl.DYNAMIC_DRAW);
        this.figInstCount = figPos.length / 3;
      }
    }

    // ── Live Curved Cinema Screen Canvas (Dune Vista + Seat-View PiP) ─────────
    drawScreenCanvas(tSec) {
      const ctx = this.screenCtx;
      const W = this.screenCanvas.width;
      const H = this.screenCanvas.height;

      const drawMovie = () => {
        // Epic Dune: Part Three Arrakis desert vista (warm amber sky, twin suns, rolling dunes)
        const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
        sky.addColorStop(0.0, "#121024");
        sky.addColorStop(0.32, "#46233c");
        sky.addColorStop(0.68, "#b95a33");
        sky.addColorStop(1.0, "#f5be6f");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Twin Suns gently glowing
        const sunPulse = 0.96 + 0.04 * Math.sin(tSec * 1.4);
        const drawSun = (x, y, r, alpha) => {
          const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 2.8 * sunPulse);
          g.addColorStop(0, `rgba(255,248,220,${alpha})`);
          g.addColorStop(0.35, `rgba(255,190,102,${alpha * 0.65})`);
          g.addColorStop(1, "rgba(255,120,40,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, r * 2.8 * sunPulse, 0, Math.PI * 2);
          ctx.fill();
        };
        drawSun(W * 0.5, H * 0.42, 42, 0.95);
        drawSun(W * 0.62, H * 0.28, 17, 0.65);

        // Layered desert dunes
        const dune = (baseY, amp, freq, shift, col) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(0, H);
          for (let x = 0; x <= W; x += 12) {
            const y = baseY + Math.sin(x * freq + shift) * amp + Math.cos(x * freq * 0.45 - shift * 0.5) * (amp * 0.45);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(W, H);
          ctx.closePath();
          ctx.fill();
        };
        dune(H * 0.58, 18, 0.008, 0.6, "#8a3f28");
        dune(H * 0.69, 26, 0.0065, 2.2, "#59261b");
        dune(H * 0.82, 22, 0.009, 4.1, "#2a120f");

        // Drifting golden spice motes
        ctx.fillStyle = "rgba(255,220,145,0.45)";
        for (let i = 0; i < 42; i++) {
          const sx = ((i * 73 + tSec * (14 + (i % 7) * 4)) % (W + 40)) - 20;
          const sy = H * 0.3 + ((i * 41) % Math.floor(H * 0.55));
          ctx.fillRect(sx, sy, 2.2, 1.4);
        }

        // Subtle cinema title typography
        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255,244,218,0.92)";
        ctx.font = "300 44px Georgia, serif";
        ctx.fillText("D U N E", W * 0.5, H * 0.54);
        ctx.font = "600 13px -apple-system, sans-serif";
        ctx.fillStyle = "rgba(255,214,150,0.85)";
        ctx.fillText("P A R T   T H R E E  ·  I N O X   C C 2   4 K   L A S E R", W * 0.5, H * 0.61);
        ctx.restore();

        // Scope black letterbox bars
        ctx.fillStyle = "#08060b";
        ctx.fillRect(0, 0, W, 22);
        ctx.fillRect(0, H - 22, W, 22);

        this.screenGlowColor = [0.92, 0.56, 0.30];
      };

      const drawSeatViewOverlay = (x, y, w, h, fullMode) => {
        const seat = this.theater && this.theater.seats.find(s => s.id === this.focusedSeatId);
        if (!seat) return;

        ctx.save();
        ctx.fillStyle = fullMode ? "#0a101d" : "rgba(8, 12, 22, 0.86)";
        ctx.strokeStyle = fullMode ? "rgba(36,209,230,0.35)" : "rgba(36,209,230,0.75)";
        ctx.lineWidth = fullMode ? 2 : 1.5;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);

        // Mini schematic of theater seats inside screen
        const pad = fullMode ? 36 : 12;
        const mapX = x + pad;
        const mapY = y + (fullMode ? 54 : 26);
        const mapW = w - pad * 2;
        const mapH = h - (fullMode ? 120 : 54);

        // Screen bar at top of mini map
        ctx.fillStyle = "#8b5cf6";
        ctx.fillRect(mapX + mapW * 0.14, mapY, mapW * 0.72, fullMode ? 6 : 3);

        // Draw every seat dot
        for (const s of this.theater.seats) {
          const sx = mapX + ((s.x + 26) / 52) * mapW;
          const sy = mapY + ((s.z - 10) / 72) * mapH;
          if (s.id === seat.id) {
            // Sightline cone from chosen seat to curved screen!
            ctx.fillStyle = "rgba(36,209,230,0.18)";
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(mapX + mapW * 0.14, mapY + 4);
            ctx.lineTo(mapX + mapW * 0.86, mapY + 4);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "#22d3ee";
            ctx.beginPath();
            ctx.arc(sx, sy, fullMode ? 7 : 3.6, 0, Math.PI * 2);
            ctx.fill();
          } else if (this.selectedIds.has(s.id)) {
            ctx.fillStyle = "#10b981";
            ctx.fillRect(sx - 1.5, sy - 1.5, fullMode ? 5 : 2.5, fullMode ? 5 : 2.5);
          } else if (s.status === "sold") {
            ctx.fillStyle = "rgba(148,163,184,0.32)";
            ctx.fillRect(sx - 1, sy - 1, fullMode ? 3.5 : 1.8, fullMode ? 3.5 : 1.8);
          } else {
            ctx.fillStyle = "rgba(255,255,255,0.6)";
            ctx.fillRect(sx - 1, sy - 1, fullMode ? 3.5 : 1.8, fullMode ? 3.5 : 1.8);
          }
        }

        // Labels
        ctx.fillStyle = "#22d3ee";
        ctx.font = fullMode ? "800 22px -apple-system, sans-serif" : "800 11px -apple-system, sans-serif";
        ctx.fillText(`SEAT ${seat.id} · ${seat.section_label}`, x + pad, y + (fullMode ? 32 : 16));

        ctx.fillStyle = "#e2e8f0";
        ctx.font = fullMode ? "600 16px -apple-system, sans-serif" : "600 10px -apple-system, sans-serif";
        const info = `${seat.distance_ft} ft  |  Offset ${seat.offset_deg > 0 ? "+" : ""}${seat.offset_deg}°  |  FOV ${seat.hfov_deg}°  |  Score ${seat.score}/100`;
        ctx.fillText(info, x + pad, y + h - (fullMode ? 24 : 10));

        ctx.restore();
      };

      if (this.screenMode === "movie") {
        drawMovie();
      } else if (this.screenMode === "seatview") {
        drawSeatViewOverlay(0, 0, W, H, true);
        this.screenGlowColor = [0.22, 0.72, 0.92];
      } else {
        // Hybrid: Dune movie + Live Seat View PiP on the theater screen!
        drawMovie();
        drawSeatViewOverlay(W - 224, 32, 204, 134, false);
        // Subtle chosen seat pill on bottom-left of theater screen
        const seat = this.theater && this.theater.seats.find(s => s.id === this.focusedSeatId);
        if (seat) {
          ctx.fillStyle = "rgba(8,12,22,0.78)";
          ctx.fillRect(20, H - 64, 198, 32);
          ctx.strokeStyle = "rgba(36,209,230,0.7)";
          ctx.strokeRect(20, H - 64, 198, 32);
          ctx.fillStyle = "#fff";
          ctx.font = "700 12px -apple-system, sans-serif";
          ctx.fillText(`VIEWING FROM: ${seat.id} (${seat.offset_deg === 0 ? "CENTER" : seat.offset_deg + "°"})`, 30, H - 43);
        }
      }

      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.screenCanvas);
    }

    // ── Camera Presets ────────────────────────────────────────────────────────
    setZoneTopView(zone) {
      if (!this.theater) return;
      this.cam.mode = "zone_top";
      let target = [0, 3.8, 33.0], pitch = 1.05, dist = 23.0, yaw = 0.0;
      switch (zone) {
        case "recliner":
          target = [0, 15.2, 75.0]; pitch = 1.02; dist = 16.0; yaw = 0.0; break;
        case "prime_plus":
          target = [0, 12.2, 63.6]; pitch = 1.06; dist = 21.0; yaw = 0.0; break;
        case "picture_perfect":
          target = [0, 8.8, 50.4]; pitch = 1.02; dist = 19.0; yaw = 0.0; break;
        case "prime":
          target = [0, 4.2, 32.5]; pitch = 1.04; dist = 22.0; yaw = 0.0; break;
        case "classic":
          target = [0, 1.4, 18.2]; pitch = 1.02; dist = 16.0; yaw = 0.0; break;
        case "left_side":
          target = [-20.8, 8.5, 52.0]; pitch = 0.72; dist = 18.0; yaw = -0.78; break;
        case "right_side":
          target = [ 20.8, 8.5, 52.0]; pitch = 0.72; dist = 18.0; yaw =  0.78; break;
      }
      this.cam.target = target;
      this.cam.pitch = pitch;
      this.cam.dist = dist;
      this.cam.yaw = yaw;
      this.emitZoom();
    }

    setFullHallView() {
      this.cam.mode = "full_hall";
      this.cam.target = [0, 10.5, 22.0];
      this.cam.yaw = 0.06;
      this.cam.pitch = 0.24;
      this.cam.dist = 56.0;
      this.emitZoom();
    }

    setSideView(side) {
      this.cam.mode = side === "left" ? "side_left" : "side_right";
      const sgn = side === "left" ? -1 : 1;
      this.cam.target = [sgn * 20.5, 7.5, 48.0];
      this.cam.yaw = sgn * 0.85;
      this.cam.pitch = 0.68;
      this.cam.dist = 18.0;
      this.emitZoom();
    }

    /**
     * Pan directly to an empty seat:
     * Default per user request: ~6 ft above seat floor and ~4 ft behind/away
     * so user can see neighboring seats AND screen framing; zoom slider goes 2 ft..6 ft+!
     */
    panToSeat(seatId, distanceFt = 4.0) {
      if (!this.theater) return;
      const seat = this.theater.seats.find(s => s.id === seatId);
      if (!seat) return;
      this.focusedSeatId = seat.id;
      this.cam.mode = "seat_pan";
      // Aim from seat slightly up & forward toward the screen center
      this.cam.target = [seat.x * 0.96, seat.y + 3.25, seat.z];
      // Yaw faces slightly inward toward screen center just like turning your head naturally
      this.cam.yaw = Math.atan2(seat.x, Math.max(seat.z - 2.0, 4.0)) * 0.72;
      // At 4 ft back, 6 ft above -> pitch ~ atan2(6 - 3.25, 4) ≈ 0.58 rad; closer (2 ft) lowers toward eye-level!
      this.cam.dist = clamp(distanceFt, 1.5, 42.0);
      this.cam.pitch = distanceFt <= 2.3 ? 0.14 : (distanceFt <= 4.6 ? 0.52 : 0.72);
      this.emitZoom();
    }

    setSeatEyeView(seatId) {
      this.panToSeat(seatId || this.focusedSeatId, 2.0);
    }

    setZoomDistance(ft) {
      const d = clamp(ft, 1.5, 42.0);
      this.cam.dist = d;
      if (this.cam.mode === "seat_pan") {
        // Dynamically adjust elevation as user zooms between 2 ft (eye level) and 6 ft (context above seat)
        const t = clamp((d - 2.0) / 4.0, 0.0, 1.0);
        this.cam.pitch = lerp(0.14, 0.68, t);
      }
      this.emitZoom();
    }

    emitZoom() {
      if (this.cb.onZoomChange) this.cb.onZoomChange(this.cam.dist);
    }

    // ── Input & 3D Ray-OBB Seat Picking ───────────────────────────────────────
    bindEvents() {
      const c = this.canvas;
      c.addEventListener("contextmenu", e => e.preventDefault());

      c.addEventListener("mousedown", e => {
        this.dragging = true;
        this.dragButton = e.button;
        this.dragMoved = false;
        this.lastMouse = [e.clientX, e.clientY];
      });

      window.addEventListener("mousemove", e => {
        if (this.dragging) {
          const dx = e.clientX - this.lastMouse[0];
          const dy = e.clientY - this.lastMouse[1];
          this.lastMouse = [e.clientX, e.clientY];
          if (Math.hypot(dx, dy) > 1.5) this.dragMoved = true;

          if (this.dragButton === 2 || e.shiftKey) {
            // Pan target parallel to camera ground plane
            const scale = Math.max(0.025, this.cam.curDist * 0.0022);
            const rightX = Math.cos(this.cam.curYaw);
            const rightZ = -Math.sin(this.cam.curYaw);
            this.cam.target[0] = clamp(this.cam.target[0] - dx * rightX * scale, -25, 25);
            this.cam.target[2] = clamp(this.cam.target[2] - dx * rightZ * scale, 12, 78);
            this.cam.target[1] = clamp(this.cam.target[1] + dy * scale * 0.8, 0.5, 24);
          } else {
            // Full 360° orbit!
            this.cam.yaw -= dx * 0.0075;
            this.cam.pitch = clamp(this.cam.pitch + dy * 0.0065, -0.18, 1.46);
          }
          return;
        }

        // Subtle hover picking when mouse moves over canvas
        const hit = this.pickSeat(e.clientX, e.clientY);
        const newId = hit ? hit.id : null;
        if (newId !== this.hoveredSeatId) {
          this.hoveredSeatId = newId;
          c.style.cursor = hit ? (hit.status === "sold" ? "not-allowed" : "pointer") : "grab";
          if (this.theater) this.rebuildSeatsGeometry();
        }
      });

      window.addEventListener("mouseup", e => {
        if (!this.dragging) return;
        const wasClick = !this.dragMoved && this.dragButton === 0;
        this.dragging = false;
        if (wasClick) {
          const hit = this.pickSeat(e.clientX, e.clientY);
          if (hit && this.cb.onSeatClick) {
            this.cb.onSeatClick(hit);
          }
        }
      });

      c.addEventListener("wheel", e => {
        e.preventDefault();
        const delta = Math.sign(e.deltaY) * (this.cam.dist < 8 ? 0.65 : 2.2);
        this.setZoomDistance(this.cam.dist + delta);
      }, { passive: false });

      // ── Native Mobile Touch Controls: 1-finger orbit/tap, 2-finger pinch/pan ──
      const touchDist = (t0, t1) => Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const touchMid = (t0, t1) => [(t0.clientX + t1.clientX) * 0.5, (t0.clientY + t1.clientY) * 0.5];

      c.addEventListener("touchstart", e => {
        if (e.touches.length === 1) {
          const t = e.touches[0];
          this.touchCount = 1;
          this.touchMoved = false;
          this.touchStartPos = [t.clientX, t.clientY];
          this.lastMouse = [t.clientX, t.clientY];
        } else if (e.touches.length >= 2) {
          e.preventDefault();
          this.touchCount = 2;
          this.touchMoved = true;
          this.pinchDist = touchDist(e.touches[0], e.touches[1]);
          this.lastTouchMid = touchMid(e.touches[0], e.touches[1]);
        }
      }, { passive: false });

      c.addEventListener("touchmove", e => {
        if (e.touches.length === 1 && this.touchCount === 1) {
          e.preventDefault();
          const t = e.touches[0];
          const dx = t.clientX - this.lastMouse[0];
          const dy = t.clientY - this.lastMouse[1];
          this.lastMouse = [t.clientX, t.clientY];
          if (Math.hypot(t.clientX - this.touchStartPos[0], t.clientY - this.touchStartPos[1]) > 8) {
            this.touchMoved = true;
          }
          // Smooth 360° touch orbit
          this.cam.yaw -= dx * 0.0085;
          this.cam.pitch = clamp(this.cam.pitch + dy * 0.0072, -0.18, 1.46);
        } else if (e.touches.length >= 2) {
          e.preventDefault();
          const d = touchDist(e.touches[0], e.touches[1]);
          const mid = touchMid(e.touches[0], e.touches[1]);
          if (this.pinchDist > 10) {
            const scale = this.pinchDist / Math.max(d, 10);
            this.setZoomDistance(this.cam.dist * scale);
          }
          const dx = mid[0] - this.lastTouchMid[0];
          const dy = mid[1] - this.lastTouchMid[1];
          const panScale = Math.max(0.028, this.cam.curDist * 0.0024);
          const rightX = Math.cos(this.cam.curYaw);
          const rightZ = -Math.sin(this.cam.curYaw);
          this.cam.target[0] = clamp(this.cam.target[0] - dx * rightX * panScale, -25, 25);
          this.cam.target[2] = clamp(this.cam.target[2] - dx * rightZ * panScale, 12, 78);
          this.cam.target[1] = clamp(this.cam.target[1] + dy * panScale * 0.8, 0.5, 24);
          this.pinchDist = d;
          this.lastTouchMid = mid;
          this.touchMoved = true;
        }
      }, { passive: false });

      c.addEventListener("touchend", e => {
        if (this.touchCount === 1 && !this.touchMoved && e.changedTouches.length === 1) {
          const t = e.changedTouches[0];
          const hit = this.pickSeat(t.clientX, t.clientY);
          if (hit && this.cb.onSeatClick) {
            this.cb.onSeatClick(hit);
          }
        }
        if (e.touches.length === 0) {
          this.touchCount = 0;
          this.pinchDist = 0;
        } else if (e.touches.length === 1) {
          this.touchCount = 1;
          this.lastMouse = [e.touches[0].clientX, e.touches[0].clientY];
        }
      });

      c.addEventListener("touchcancel", () => {
        this.touchCount = 0;
        this.pinchDist = 0;
      });
    }

    pickSeat(clientX, clientY) {
      if (!this.theater) return null;
      const rect = this.canvas.getBoundingClientRect();
      if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;

      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

      if (!Mat4.invert(this.invVpMat, this.vpMat)) return null;
      const near = vec3Transform(this.invVpMat, [ndcX, ndcY, -1]);
      const far  = vec3Transform(this.invVpMat, [ndcX, ndcY,  1]);
      let dx = far[0] - near[0], dy = far[1] - near[1], dz = far[2] - near[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;

      let best = null;
      let bestT = Infinity;

      for (const s of this.theater.seats) {
        const halfW = s.width * 0.5;
        const halfD = s.depth * 0.5;
        const minX = s.x - halfW, maxX = s.x + halfW;
        const minY = s.y,         maxY = s.y + (s.status === "sold" ? 4.35 : 3.65);
        const minZ = s.z - halfD, maxZ = s.z + halfD;

        const tx1 = (minX - near[0]) / (dx || 1e-6);
        const tx2 = (maxX - near[0]) / (dx || 1e-6);
        let tmin = Math.min(tx1, tx2), tmax = Math.max(tx1, tx2);

        const ty1 = (minY - near[1]) / (dy || 1e-6);
        const ty2 = (maxY - near[1]) / (dy || 1e-6);
        tmin = Math.max(tmin, Math.min(ty1, ty2));
        tmax = Math.min(tmax, Math.max(ty1, ty2));

        const tz1 = (minZ - near[2]) / (dz || 1e-6);
        const tz2 = (maxZ - near[2]) / (dz || 1e-6);
        tmin = Math.max(tmin, Math.min(tz1, tz2));
        tmax = Math.min(tmax, Math.max(tz1, tz2));

        if (tmax >= Math.max(tmin, 0.2) && tmin < bestT) {
          bestT = tmin;
          best = s;
        }
      }
      return best;
    }

    // ── Dynamic Sound Waves, Sightlines & Beam Dust ───────────────────────────
    renderDynamicOverlays(tSec) {
      const gl = this.gl;
      const seat = this.theater.seats.find(s => s.id === this.focusedSeatId);
      const pos = [];
      const col = [];

      const pushLine = (a, b, rgba) => {
        pos.push(...a, ...b);
        col.push(...rgba, ...rgba);
      };

      // Sightline rays from chosen seat's eyes to curved screen corners
      if (this.showSightlines && seat) {
        const s = this.theater.screen;
        const eye = [seat.x, seat.eye_y, seat.z];
        const hw = s.width * 0.5;
        const edgeZ = s.center_z + s.curve_depth;
        const corners = [
          [-hw, s.bottom_y, edgeZ],
          [ hw, s.bottom_y, edgeZ],
          [ hw, s.bottom_y + s.height, edgeZ],
          [-hw, s.bottom_y + s.height, edgeZ],
        ];
        const rayCol = [0.22, 0.90, 1.0, 0.45];
        for (const cr of corners) pushLine(eye, cr, rayCol);
        // Centerline ray (seat to exact screen center)
        pushLine(eye, [0, s.bottom_y + s.height * 0.5, s.center_z], [1.0, 0.80, 0.28, 0.62]);
        // Screen rectangle highlight
        for (let i = 0; i < 4; i++) pushLine(corners[i], corners[(i + 1) % 4], [0.22, 0.90, 1.0, 0.28]);
      }

      // Dolby Atmos Sound Rays & Traveling Wavefront Rings toward chosen seat
      if (this.showSound && seat) {
        const ear = [seat.x, seat.eye_y, seat.z];
        for (let si = 0; si < this.theater.speakers.length; si++) {
          const spk = this.theater.speakers[si];
          const src = [spk.x, spk.y, spk.z];
          const baseCol = spk.kind === "atmos"
            ? [0.68, 0.45, 1.0, 0.28]
            : (spk.kind === "screen" ? [0.98, 0.72, 0.28, 0.30] : [0.18, 0.85, 0.95, 0.22]);

          // Faint acoustic vector from speaker to seat
          pushLine(src, ear, [baseCol[0], baseCol[1], baseCol[2], 0.14]);

          // Animated pulsing wavefront ring traveling from speaker toward seat
          const phase = (tSec * 0.42 + si * 0.17) % 1.0;
          const fade = Math.sin(phase * Math.PI);
          const cx = lerp(src[0], ear[0], phase);
          const cy = lerp(src[1], ear[1], phase);
          const cz = lerp(src[2], ear[2], phase);
          const r = 0.5 + phase * 1.45;
          const segs = 12;
          const ringCol = [baseCol[0], baseCol[1], baseCol[2], fade * 0.68];
          for (let j = 0; j < segs; j++) {
            const a0 = (j / segs) * Math.PI * 2;
            const a1 = ((j + 1) / segs) * Math.PI * 2;
            pushLine(
              [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r * 0.5, cz],
              [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r * 0.5, cz],
              ringCol
            );
          }
        }
      }

      if (pos.length > 0) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        gl.useProgram(this.progLine);
        gl.uniformMatrix4fv(this.uLine.vp, false, this.vpMat);
        gl.uniform1f(this.uLine.pt, 1.0);

        gl.bindVertexArray(this.dynVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPosBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynColBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(col), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);

        gl.drawArrays(gl.LINES, 0, pos.length / 3);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      // Dust motes floating inside volumetric projector beam
      if (this.showBeam) {
        const p = this.theater.projector;
        const s = this.theater.screen;
        const dPos = [], dCol = [];
        for (const d of this.dustSeeds) {
          const tt = (d.t + tSec * d.speed) % 1.0;
          const beamHalfW = lerp(0.55, s.width * 0.44, tt);
          const beamHalfH = lerp(0.35, s.height * 0.42, tt);
          const z = lerp(p.z - 1.5, s.center_z + 3.0, tt);
          const x = d.u * beamHalfW + Math.sin(tSec * 0.35 + d.phase) * 0.4;
          const y = lerp(p.y, s.bottom_y + s.height * 0.5, tt) + d.v * beamHalfH + Math.cos(tSec * 0.3 + d.phase) * 0.35;
          dPos.push(x, y, z);
          const tw = 0.65 + 0.35 * Math.sin(tSec * 2.2 + d.phase);
          dCol.push(
            lerp(0.9, this.screenGlowColor[0], tt),
            lerp(0.95, this.screenGlowColor[1], tt),
            lerp(1.0, this.screenGlowColor[2], tt),
            d.alpha * tw * (0.4 + 0.6 * (1.0 - tt))
          );
        }

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        gl.useProgram(this.progDust);
        gl.uniformMatrix4fv(this.uDust.vp, false, this.vpMat);
        gl.uniform1f(this.uDust.pt, 4.2);

        gl.bindVertexArray(this.dustVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dustPosBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dPos), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.dustColBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dCol), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);

        gl.drawArrays(gl.POINTS, 0, this.dustCount);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }

    // ── Main Render Loop ──────────────────────────────────────────────────────
    resizeIfNeeded() {
      const isNarrow = this.canvas.clientWidth < 700;
      const dpr = Math.min(window.devicePixelRatio || 1, isNarrow ? 1.5 : 2);
      const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    frame(now) {
      if (this.paused) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(this.frame.bind(this));
      if (!this.theater) return;

      const dt = Math.min((now - this.lastFrame) / 1000, 0.05);
      this.lastFrame = now;
      const tSec = (now - this.startTime) / 1000;

      // Smooth damped camera fly-to
      const k = 1 - Math.exp(-6.5 * dt);
      for (let i = 0; i < 3; i++) this.cam.curTarget[i] = lerp(this.cam.curTarget[i], this.cam.target[i], k);
      this.cam.curYaw = lerp(this.cam.curYaw, this.cam.yaw, k);
      this.cam.curPitch = lerp(this.cam.curPitch, this.cam.pitch, k);
      this.cam.curDist = lerp(this.cam.curDist, this.cam.dist, k);

      const cp = Math.cos(this.cam.curPitch), sp = Math.sin(this.cam.curPitch);
      const cy = Math.cos(this.cam.curYaw),   sy = Math.sin(this.cam.curYaw);
      const eye = [
        this.cam.curTarget[0] + sy * cp * this.cam.curDist,
        this.cam.curTarget[1] + sp * this.cam.curDist,
        this.cam.curTarget[2] + cy * cp * this.cam.curDist,
      ];
      // Keep camera cleanly inside room walls
      eye[0] = clamp(eye[0], -26.8, 26.8);
      eye[1] = clamp(eye[1], 1.2, 30.8);
      eye[2] = clamp(eye[2], 3.0, 80.5);

      this.resizeIfNeeded();
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const aspect = this.canvas.width / Math.max(1, this.canvas.height);
      Mat4.perspective(this.projMat, this.cam.fov, aspect, 0.4, 220.0);
      Mat4.lookAt(this.viewMat, eye, this.cam.curTarget, [0, 1, 0]);
      Mat4.multiply(this.vpMat, this.projMat, this.viewMat);

      // Update live screen texture ~15 FPS (low CPU/memory footprint)
      if (now - this.lastScreenDraw > 65) {
        this.drawScreenCanvas(tSec);
        this.lastScreenDraw = now;
      }

      // 1. Opaque Room & Seats (with figurines + screen ray bounce lighting)
      gl.useProgram(this.progMain);
      gl.uniformMatrix4fv(this.uMain.vp, false, this.vpMat);
      gl.uniform3fv(this.uMain.camPos, eye);
      gl.uniform3fv(this.uMain.screenCol, this.screenGlowColor);
      gl.uniform1f(this.uMain.time, tSec);

      if (this.roomMesh) {
        gl.bindVertexArray(this.roomMesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.roomMesh.count);
      }
      if (this.seatsMesh) {
        gl.bindVertexArray(this.seatsMesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.seatsMesh.count);
      }

      // 1b. Instanced Sculpted Red STL Cinema Armchairs (ALL 308 seats in 1 draw call!)
      if (this.chairVao && this.chairInstCount > 0) {
        gl.useProgram(this.progChair);
        gl.uniformMatrix4fv(this.uChair.vp, false, this.vpMat);
        gl.uniform3fv(this.uChair.camPos, eye);
        gl.uniform3fv(this.uChair.screenCol, this.screenGlowColor);
        gl.uniform1f(this.uChair.time, tSec);
        gl.bindVertexArray(this.chairVao);
        gl.drawElementsInstanced(gl.TRIANGLES, this.chairIdxCount, gl.UNSIGNED_SHORT, 0, this.chairInstCount);
      }

      // 1c. Instanced Faceted Low-Poly Sitting Figurines with T-shirts (1 draw call!)
      if (this.figVao && this.figInstCount > 0) {
        gl.useProgram(this.progFig);
        gl.uniformMatrix4fv(this.uFig.vp, false, this.vpMat);
        gl.uniform3fv(this.uFig.camPos, eye);
        gl.uniform3fv(this.uFig.screenCol, this.screenGlowColor);
        gl.uniform1f(this.uFig.time, tSec);
        gl.bindVertexArray(this.figVao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, this.figVertCount, this.figInstCount);
      }

      // 2. Curved Cinema Screen
      if (this.screenVao) {
        gl.useProgram(this.progScreen);
        gl.uniformMatrix4fv(this.uScreen.vp, false, this.vpMat);
        gl.uniform1f(this.uScreen.time, tSec);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
        gl.uniform1i(this.uScreen.tex, 0);
        gl.bindVertexArray(this.screenVao);
        gl.drawElements(gl.TRIANGLES, this.screenIdxCount, gl.UNSIGNED_SHORT, 0);
      }

      // 3. Dynamic Sightline Rays & Dolby Atmos Sound Waves + Dust Motes
      this.renderDynamicOverlays(tSec);

      // 4. Volumetric Projector Light Beam (additive translucent cone)
      if (this.showBeam && this.beamVao) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        gl.useProgram(this.progBeam);
        gl.uniformMatrix4fv(this.uBeam.vp, false, this.vpMat);
        gl.uniform3fv(this.uBeam.camPos, eye);
        gl.uniform3fv(this.uBeam.screenCol, this.screenGlowColor);
        gl.uniform1f(this.uBeam.time, tSec);
        gl.bindVertexArray(this.beamVao);
        gl.drawArrays(gl.TRIANGLES, 0, this.beamCount);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }
  }

  window.Theater3D = Theater3D;
})();
