const vertex = `#version 300 es
precision highp float;
uniform float time, size, glow, zoom;
uniform vec2 tilt, aspect, cursor;
uniform vec3 pulse;
uniform vec4 weights;
uniform int pass;
out vec3 light;
const float TAU = 6.28318530718;

float rand(float n) {
  vec3 p = fract(vec3(n) * vec3(.1031,.1030,.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
mat2 rotate(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}

// Each particle keeps its ID as it moves between surfaces.
vec3 shape(int form, float u, float v, float t, float seed) {
  vec3 p;
  if (form == 0) {
    float phase = 3. * u - t;
    float radius = .48 + .085 * sin(phase + .6);
    vec2 section = vec2(.246 * cos(v), .164 * sin(v));
    section *= 1. + .24 * sin(phase + v + t) + .13 * cos(6. * v + 2. * u + t);
    section = rotate(u * 2. + .5 * sin(t)) * section;
    p = vec3((radius + section.x) * vec2(cos(u), sin(u)), section.y + .24 * cos(phase));
    p.yz = rotate(.91 + .18 * sin(t)) * p.yz;
    p.xy = rotate(.57 + .12 * cos(t)) * p.xy;
  } else if (form == 1) {
    float radius = .57 + .084 * sin(5. * u + t + v * 3.) + .04 * cos(v * 7. - t);
    p = radius * vec3(sin(v) * cos(u), sin(v) * sin(u), cos(v));
    p.xz = rotate(.25 * t) * p.xz;
    p.yz = rotate(.42) * p.yz;
    p.xy = rotate(-.58) * p.xy;
  } else if (form == 2) {
    float r = .43 + .17 * cos(3. * u + t);
    p = vec3(r * vec2(cos(2. * u), sin(2. * u)), .26 * sin(3. * u + t));
    p += vec3(.115 * cos(v) * cos(2. * u), .115 * cos(v) * sin(2. * u), .145 * sin(v));
    p.xy = rotate(t * .4 + .1) * p.xy;
    p.yz = rotate(.48) * p.yz;
  } else {
    float r = .78 * pow(seed, .72);
    float angle = floor(v * 5. / TAU) * TAU / 5. + 6. * r - t + .42 * sin(u * 4.);
    p = vec3(r * vec2(cos(angle), sin(angle)), .09 * sin(v * 9.) * (1. - r));
    p.yz = rotate(.82) * p.yz;
    p.xy = rotate(.48) * p.xy;
  }
  return p;
}

void main() {
  float id = float(gl_VertexID);
  if (pass == 2) {
    // Distant dust drifts more slowly than the sculpture.
    float z = rand(id + 456.);
    vec2 pos = vec2(rand(id + 88.), rand(id + 551.)) * 2.2 - 1.1;
    pos += z * .032 * vec2(sin(time * .13 + id), cos(time * .16 + id)) + cursor * z * .04;
    gl_Position = vec4(pos, 0., 1.);
    gl_PointSize = max(1., (.6 + 2.9 * pow(z, 4.)) * size / 1000.);
    light = vec3(.5,.68,1.) * (.13 + .53 * pow(z, 4.)) * (.8 + .2 * sin(time + id));
    return;
  }

  // Sparse second pass adds a soft optical halo around bright threads.
  if (pass == 1) id = mod(id * 17., 214272.);
  float strand = floor(id / 1152.);
  float u = TAU * (mod(id, 1152.) + rand(strand)) / 1152.;
  float v = TAU * mod(strand, 168.) / 168.;
  float seed = rand(id);
  float t = time * .23;
  u += t * .32 + .08 * sin(v + t);
  v += .18 * t;
  float dust = step(168., strand);
  vec3 noise = vec3(seed, rand(id + 8.), rand(id + 23.)) - .5;
  float dissolve = 1. - dot(weights, weights);
  float scatter = mix(.003, .67 * pow(rand(id + 51.), 3.), dust);
  vec3 p = vec3(0.);
  for (int i = 0; i < 4; ++i) {
    if (weights[i] > .0001) p += weights[i] * shape(i, u, v, t, seed);
  }
  p += noise * (scatter + .95 * dissolve);
  p.xz = rotate(tilt.x + .9 * dissolve) * p.xz;
  p.yz = rotate(tilt.y) * p.yz;
  float depth = smoothstep(-.52, .54, p.z);
  vec2 projected = p.xy * zoom * 2.9 / (2.9 - p.z);
  vec2 delta = projected - pulse.xy;
  float radius = length(delta);
  float wave = 0.;
  if (pulse.z < 1.6) {
    float d = radius - pulse.z * 1.85;
    wave = exp(-34. * d * d) * (1. - smoothstep(.12, 1.6, pulse.z));
    projected += wave * (.18 * delta / max(.001, radius) + .15 * noise.xy);
  }
  gl_Position = vec4(projected * aspect, 0., 1.);
  float intensity = .36 + .64 * pow(.5 + .5 * sin(v * 13. + u * 2. - t * 2.), 2.);
  vec3 pigment = weights.x * vec3(.065,.24,1.) + weights.y * vec3(.35,.08,1.)
               + weights.z * vec3(.02,.64,.9) + weights.w * vec3(1.,.29,.09);
  vec3 color = mix(pigment, vec3(.72,.88,1.), smoothstep(.08,.91,.55 * depth + .45 * cos(u * 2. + v + t)));
  float energy = (.38 + .62 * depth) * intensity * (.47 + seed * .86);
  if (dust > .5) energy = .12 + .52 * seed;
  light = color * energy * (1. + wave * 3.);
  gl_PointSize = max(1., (1.37 + 1.65 * depth + dust * seed) * size / 1040.);
  if (pass == 1) {
    gl_PointSize *= 13.;
    light *= .042 * glow;
  }
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 light;
out vec4 color;
void main() {
  vec2 xy = gl_PointCoord * 2. - 1.;
  float alpha = max(0., 1. - dot(xy,xy));
  color = vec4(light * alpha * alpha, 1.);
}`;

function buildProgram(gl) {
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, vertex);
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  return name => gl.getUniformLocation(program, name);
}


function gallery(canvas, gl) {
  const uniform = buildProgram(gl);
  const locations = {};
  for (const name of ['size', 'time', 'tilt', 'aspect', 'weights', 'cursor', 'pulse', 'glow', 'zoom', 'pass']) {
    locations[name] = uniform(name);
  }
  const $ = selector => document.querySelector(selector);
  const motion = $('#motion');
  const settings = $('#settings');
  const fullscreen = $('#fullscreen');
  const panel = $('#panel');
  const { speed, zoom, glow } = panel.elements;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const names = ['Flux', 'Orbit', 'Knot', 'Spiral'];
  const weights = new Float32Array([1, 0, 0, 0]);
  const pulse = [0, 0, 2];
  let origin = weights.slice();
  let index = 0, progress = 1;
  let paused = reduced.matches;
  let seconds = 0, last = 0, frame = 0;
  let yaw = 0, pitch = 0, x = 0, y = 0, mouseX = 0, mouseY = 0;
  let span, drag;
  let pixelRatio;

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    if (!paused) {
      seconds += dt * speed.valueAsNumber;
      x += (mouseX - x) * dt * 5;
      y += (mouseY - y) * dt * 5;
    }
    if (progress < 1) {
      progress = Math.min(1, progress + dt / 1.25);
      const mix = progress * progress * (3 - 2 * progress);
      for (let i = 0; i < weights.length; i++) {
        weights[i] = (1 - mix) * origin[i] + (index === i ? mix : 0);
      }
    }
    pulse[2] += dt;
    gl.uniform1f(locations.time, seconds);
    gl.uniform1f(locations.zoom, zoom.valueAsNumber);
    gl.uniform1f(locations.glow, glow.valueAsNumber);
    gl.uniform2f(locations.tilt, yaw + x * .18, pitch + y * .18);
    gl.uniform2f(locations.cursor, x, y);
    gl.uniform3fv(locations.pulse, pulse);
    gl.uniform4fv(locations.weights, weights);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1i(locations.pass, 2);
    gl.drawArrays(gl.POINTS, 0, 1800);
    gl.uniform1i(locations.pass, 0);
    gl.drawArrays(gl.POINTS, 0, 1152 * 186);
    if (glow.valueAsNumber > 0) {
      gl.uniform1i(locations.pass, 1);
      gl.drawArrays(gl.POINTS, 0, 12604);
    }
    if (!paused || pulse[2] < 1.6 || progress < 1) schedule();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    pixelRatio = Math.min(devicePixelRatio, 2, 2560 / Math.max(w, h));
    canvas.width = Math.round(w * pixelRatio);
    canvas.height = Math.round(h * pixelRatio);
    span = Math.min(w * 1.04, h * 1.06);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(locations.aspect, span / w, span / h);
    gl.uniform1f(locations.size, Math.max(560, span * pixelRatio));
    schedule();
  }
  function show(step) {
    index = (index + step + names.length) % names.length;
    $('#number').textContent = String(index + 1).padStart(2, '0');
    $('.track').style.setProperty('--offset', index * 100 + '%');
    $('h2').textContent = names[index];
    origin = weights.slice();
    progress = 0;
    if (paused) {
      weights.fill(0);
      weights[index] = 1;
      progress = 1;
    }
    schedule();
  }
  function setLabel(button, label) {
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  function setPaused(value) {
    paused = value;
    setLabel(motion, paused ? '播放动画' : '暂停动画');
    motion.classList.toggle('paused', paused);
    if (paused) {
      weights.fill(0);
      weights[index] = 1;
      progress = 1;
      pulse[2] = 2;
    }
    schedule();
  }
  function openPanel(open) {
    panel.hidden = !open;
    settings.setAttribute('aria-expanded', String(open));
  }
  settings.addEventListener('click', () => openPanel(panel.hidden));
  panel.addEventListener('input', schedule);
  panel.addEventListener('reset', () => {
    yaw = pitch = x = y = mouseX = mouseY = 0;
    schedule();
  });
  motion.addEventListener('click', () => setPaused(!paused));
  reduced.addEventListener('change', () => setPaused(reduced.matches));
  $('#previous').addEventListener('click', () => show(-1));
  $('#following').addEventListener('click', () => show(1));
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      fullscreen.hidden = true;
    }
  });
  document.addEventListener('fullscreenchange', () => {
    setLabel(fullscreen, document.fullscreenElement ? '退出全屏' : '进入全屏');
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      openPanel(false);
      settings.focus();
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.matches('input')) return;
    if (event.key === 'ArrowLeft') show(-1);
    if (event.key === 'ArrowRight') show(1);
    if (event.code === 'Space' && !event.target.matches('button')) {
      event.preventDefault();
      if (!event.repeat) setPaused(!paused);
    }
  });

  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    if (!panel.hidden) return openPanel(false);
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, moved: false };
  });
  canvas.addEventListener('pointermove', e => {
    if (!e.isPrimary) return;
    mouseX = e.clientX * 2 / canvas.clientWidth - 1;
    mouseY = e.clientY * 2 / canvas.clientHeight - 1;
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      yaw = drag.yaw - dx * 5 / span;
      pitch = drag.pitch + dy * 5 / span;
      schedule();
    }
  });
  canvas.addEventListener('pointerleave', () => { mouseX = mouseY = 0; });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved) {
      pulse[0] = (2 * e.clientX - canvas.clientWidth) / span;
      pulse[1] = (canvas.clientHeight - 2 * e.clientY) / span;
      pulse[2] = 0;
      schedule();
    }
    drag = null;
  });
  canvas.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const scale = e.deltaMode === 0 ? .001 : .04;
    zoom.value = zoom.valueAsNumber * Math.exp(-e.deltaY * scale);
    schedule();
  }, { passive: false });

  document.addEventListener('visibilitychange', schedule);
  new ResizeObserver(resize).observe(canvas);
  resize();
  setPaused(paused);
  $('main').classList.add('ready');
  $('.tools').hidden = $('footer').hidden = false;
}

const canvas = document.querySelector('canvas');
try {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (gl) gallery(canvas, gl);
} catch (error) {
  console.warn(error);
}
