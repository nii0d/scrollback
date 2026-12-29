// The flowing heat-map background: a height field, coloured like a thermal map, drawn with WebGL.
// Low ground is black, so words sit in a dark valley while colour glows in from the edges.
// Without WebGL the page falls back to the plain gradients in styles.css.
(function () {
  'use strict';
  // Six stops each, from low ground to high
  const PALETTES = {
    lilac: ['#141414', '#3d2fa3', '#8f8bf7', '#a8d4fc', '#6f8a22', '#d3ebc6'],
    coral: ['#141414', '#a34a45', '#62d56c', '#5a8bf2', '#a9c8fb', '#c8f4fb'],
    lime: ['#141414', '#5a7320', '#d9f07f', '#d8f3f5', '#7fa6f7', '#5a45c4'],
    ice: ['#141414', '#67782a', '#f27c62', '#9d96fb', '#dcf5fb', '#69c5cd']
  };
  // How the contours run
  const SHAPES = { flow: 0, arcs: 1, rays: 2, rings: 3 };
  const HOME = { palette: 'ice', shape: 'flow', lift: .4 };

  const canvas = document.getElementById('flow');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });

  const FRAG = `
precision highp float;
uniform vec2 size; uniform float time, flood, lift, blend, shapeA, shapeB;
uniform vec3 A[6]; uniform vec3 B[6];
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float field(vec2 p, float shape){
  vec2 q = p + .75 * (vec2(noise(p*1.3 + time*.10), noise(p*1.3 + 7.3 - time*.08)) - .5);
  if (shape < .5) return noise(q*vec2(1.1,1.7) + vec2(time*.05, 3.)) * .75 + noise(q*2.3 - time*.07) * .25;
  if (shape < 1.5) return .5 + .5*cos(length(q*vec2(.5,1.))*10. - time*.7);
  if (shape < 2.5) return .5 + .5*sin(atan(q.y, q.x)*8. + noise(q*2.)*2. + time*.35);
  return .5 + .5*sin(length(q - vec2(.7,-1.1))*7. - time*.6);
}
vec3 ramp(vec3 c[6], float h){
  h = clamp(h, 0., 2.); if (h > 1.) h = 2. - h;
  float x = h * 5.; vec3 o = c[0];
  o = mix(o, c[1], smoothstep(0.,1.,x)); o = mix(o, c[2], smoothstep(1.,2.,x)); o = mix(o, c[3], smoothstep(2.,3.,x));
  o = mix(o, c[4], smoothstep(3.,4.,x)); return mix(o, c[5], smoothstep(4.,5.,x));
}
void main(){
  vec2 uv = gl_FragCoord.xy / size * 2. - 1.;
  float wide = size.x / size.y;
  vec2 p = uv * vec2(min(wide, 1.8), 1.);
  float edge = max(abs(uv.y), (1. - (1. - abs(uv.x)) * wide * 2.2) * step(1.1, wide));
  float f = mix(field(p, shapeA), field(p, shapeB), blend);
  float h = f*.7 + smoothstep(.68, 1.08, edge)*1.2 - .74 + flood*.95;
  h = max(h, lift > 0. ? lift + f*.75 : 0.);
  vec3 c = mix(ramp(A, h), ramp(B, h), blend);
  c += (hash(gl_FragCoord.xy + 11.) - .5) * .12;
  gl_FragColor = vec4(c, 1.);
}`;

  let at = null, dead = !gl;
  function setup() {
    const make = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }'));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
    at = {};
    for (const n of ['size', 'time', 'flood', 'lift', 'blend', 'shapeA', 'shapeB', 'A', 'B']) at[n] = gl.getUniformLocation(prog, n);
  }

  const rgb = {};
  for (const k in PALETTES) rgb[k] = new Float32Array(PALETTES[k].flatMap(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)));

  function draw(w, h, o) {
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(at.size, w, h);
    gl.uniform1f(at.time, o.time); gl.uniform1f(at.flood, o.flood); gl.uniform1f(at.lift, o.lift); gl.uniform1f(at.blend, o.blend);
    gl.uniform1f(at.shapeA, SHAPES[o.a.shape]); gl.uniform1f(at.shapeB, SHAPES[o.b.shape]);
    gl.uniform3fv(at.A, rgb[o.a.palette]); gl.uniform3fv(at.B, rgb[o.b.palette]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let scenes = null, box = null, flood = 0, lift = HOME.lift, last = 0, moved = true;

  // Between slides the colour floods the screen, then drains back to the edges once you land
  function frame(now) {
    requestAnimationFrame(frame);
    if (dead || document.hidden || now - last < 30) return;
    if (still.matches && !moved) return;
    const dt = Math.min(.1, (now - last) / 1000); last = now; moved = false;
    let a = HOME, b = HOME, blend = 0, wantFlood = 0;
    if (scenes) {
      const pos = Math.max(0, Math.min(scenes.length - 1, box.scrollTop / (box.clientHeight || 1)));
      const i = Math.floor(pos); blend = pos - i;
      a = scenes[i]; b = scenes[Math.min(scenes.length - 1, i + 1)];
      wantFlood = still.matches ? 0 : Math.sin(blend * Math.PI);
    }
    const wantLift = (a.lift || 0) * (1 - blend) + (b.lift || 0) * blend;
    const ease = (from, to, rate) => still.matches ? to : from + (to - from) * (1 - Math.exp(-dt * rate));
    flood = ease(flood, wantFlood, wantFlood > flood ? 14 : 4.5);
    lift = ease(lift, wantLift, 5);
    draw(Math.round(innerWidth * .7), Math.round(innerHeight * .7), { time: still.matches ? 8 : now / 1000, flood, lift: lift > .02 ? lift : 0, blend, a, b });
  }

  if (gl) {
    try {
      setup();
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; });
      canvas.addEventListener('webglcontextrestored', () => { try { setup(); dead = false; moved = true; } catch (e) { console.error(e); } });
      addEventListener('resize', () => { moved = true; });
      requestAnimationFrame(frame);
    } catch (e) { console.error(e); dead = true; }
  }
  if (dead) canvas.hidden = true;

  window.Flow = {
    story(el, list) { box = el; scenes = list; flood = still.matches ? 0 : 1; moved = true; el.addEventListener('scroll', () => { moved = true; }, { passive: true }); },
    home() { scenes = null; moved = true; },
    // A single frame for the share card, or null when WebGL is missing
    still(w, h, scene) {
      if (dead) return null;
      draw(w, h, { time: 14, flood: 0, lift: 0, blend: 0, a: scene, b: scene });
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(canvas, 0, 0);
      moved = true;
      return c;
    }
  };
})();
