const scenes = [
  { key: 'horizon', name: 'Horizon', caption: 'Event horizon', hint: '拖动改变倾角 · 按住加速', accent: '#ffc38d', shader: horizon },
  { key: 'mercury', name: 'Mercury', caption: 'Liquid metal', hint: '拖动旋转 · 按住熔化', accent: '#9fc5ff', shader: mercury },
  { key: 'transit', name: 'Transit', caption: 'Light tunnel', hint: '拖动转向 · 按住穿越', accent: '#96ffe5', shader: transit }
];

function buildProgram(gl, scene) {
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, quadVertex);
  attach(gl.FRAGMENT_SHADER, shared + scene.shader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s)).join(' ');
    gl.deleteProgram(program);
    throw new Error(log);
  }
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

const $ = selector => document.querySelector(selector);
const main = $('main');
const canvas = $('canvas');
const motion = $('#motion');
const settings = $('#settings');
const fullscreen = $('#fullscreen');
const panel = $('#panel');
const { speed, zoom, brightness } = panel.elements;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
const programs = new Map();
let index = 0, active;
let paused = reduced.matches;
let seconds = 0, last = 0, frame = 0;
let yaw = 0, pitch = 0, force = 0, drag = null;

function schedule() {
  if (active && !frame && !document.hidden) frame = requestAnimationFrame(draw);
}

function draw(now) {
  frame = 0;
  if (!active) return;
  const dt = Math.min((now - last) / 1000, .065);
  last = now;
  const ease = 1 - Math.exp(-dt * 7);
  force += ((drag ? 1 : 0) - force) * (paused ? 1 : ease);
  if (!paused) seconds += dt * speed.valueAsNumber * (1 + 4 * force);
  const u = active.uniforms;
  gl.uniform1f(u.zoom, zoom.valueAsNumber);
  gl.uniform1f(u.t, seconds);
  gl.uniform1f(u.force, force);
  gl.uniform1f(u.intensity, brightness.valueAsNumber);
  gl.uniform2f(u.tilt, yaw, pitch);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (!paused) schedule();
}

function resize() {
  if (!active) return;
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  // Limit the cost of per-pixel ray tracing on high-DPI screens.
  const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(1800000 / (w * h)));
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(active.uniforms.resolution, canvas.width, canvas.height);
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
  schedule();
}
function openPanel(open) {
  panel.hidden = !open;
  settings.setAttribute('aria-expanded', String(open));
}
function resetView() {
  yaw = pitch = force = 0;
  drag = null;
  schedule();
}

function show(next) {
  index = (next + scenes.length) % scenes.length;
  const scene = scenes[index];
  openPanel(false);
  seconds = 0;
  panel.reset();
  main.dataset.scene = scene.key;
  main.style.setProperty('--accent', scene.accent);
  $('.counter').textContent = '0' + (index + 1) + ' / ' + scene.caption;
  $('h2').textContent = scene.name;
  document.querySelectorAll('nav a').forEach(a => {
    if (a.hash === '#' + scene.key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  active = null;
  if (gl && !gl.isContextLost()) {
    try {
      if (!programs.has(index)) programs.set(index, buildProgram(gl, scene));
      active = programs.get(index);
      gl.useProgram(active.program);
      canvas.hidden = false;
      resize();
    } catch (error) {
      console.warn(error);
      active = null;
    }
  }
  main.classList.toggle('ready', !!active);
  canvas.hidden = motion.hidden = settings.hidden = $('.help').hidden = !active;
  $('.help span').textContent = scene.hint;
}

function route() {
  show(Math.max(0, scenes.findIndex(scene => location.hash === '#' + scene.key)));
}
function change(step) {
  const next = (index + step + scenes.length) % scenes.length;
  history.replaceState(null, '', '#' + scenes[next].key);
  show(next);
}
settings.addEventListener('click', () => openPanel(panel.hidden));
panel.addEventListener('input', schedule);
panel.addEventListener('reset', resetView);
motion.addEventListener('click', () => setPaused(!paused));
reduced.addEventListener('change', () => setPaused(reduced.matches));
$('#previous').addEventListener('click', () => change(-1));
$('#following').addEventListener('click', () => change(1));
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
  if (event.key === 'ArrowLeft') change(-1);
  if (event.key === 'ArrowRight') change(1);
  if (event.code === 'Space' && !event.target.matches('button')) {
    event.preventDefault();
    if (!event.repeat) setPaused(!paused);
  }
});

canvas.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0) return;
  if (!panel.hidden) return openPanel(false);
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch };
  schedule();
});
canvas.addEventListener('pointermove', e => {
  if (!e.isPrimary) return;
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  yaw = drag.yaw + dx * 2.8 / canvas.clientWidth;
  pitch = drag.pitch + dy * 2.7 / canvas.clientHeight;
  if (scenes[index].key !== 'mercury') pitch = Math.min(1.8, Math.max(-.22, pitch));
  schedule();
});
canvas.addEventListener('lostpointercapture', () => { drag = null; schedule(); });
canvas.addEventListener('wheel', e => {
  if (e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  zoom.value = zoom.valueAsNumber * Math.exp(-e.deltaY * (e.deltaMode === 0 ? .001 : .04));
  schedule();
}, { passive: false });
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  programs.clear();
  show(index);
});
canvas.addEventListener('webglcontextrestored', route);
document.addEventListener('visibilitychange', schedule);
addEventListener('hashchange', route);
new ResizeObserver(resize).observe(main);
setPaused(paused);
route();
$('.tools').hidden = $('footer').hidden = false;
