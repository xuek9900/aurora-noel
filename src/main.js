import './style.css';
import {
  createIcons, ArrowUpRight, Check, Maximize, Minimize, Pause, Play,
  PenLine, RotateCcw, RotateCw, Scan, Settings, SkipForward, Sparkle, Sparkles, Stars, Volume2, VolumeX, X,
} from 'lucide';
import { createChristmasScene } from './scene.js';

const iconSet = { ArrowUpRight, Check, Maximize, Minimize, Pause, Play, PenLine, RotateCcw, RotateCw, Scan, Settings, SkipForward, Sparkle, Sparkles, Stars, Volume2, VolumeX, X };
const refreshIcons = () => createIcons({ icons: iconSet, attrs: { 'stroke-width': 1.6 } });
refreshIcons();

const $ = (selector) => document.querySelector(selector);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const WISH_KEY = 'aurora-noel-wishes-v1';
const GREETING_KEY = 'aurora-noel-greeting-v1';
const THEME_KEY = 'aurora-noel-theme-v1';
let toastTimer;
let clearTimer;
let sceneApi;

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* The experience still works when storage is unavailable. */ }
}
function showToast(message) {
  const toast = $('#toast');
  toast.querySelector('span').textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2800);
}
function openDialog(dialog, focusTarget) {
  document.querySelectorAll('dialog[open]').forEach((item) => item.close());
  dialog.showModal();
  requestAnimationFrame(() => focusTarget?.focus());
}
function closeDialog(id) { document.getElementById(id)?.close(); }

document.querySelectorAll('[data-close]').forEach((button) => {
  button.addEventListener('click', () => closeDialog(button.dataset.close));
});
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) dialog.close();
  });
});

const storedWishes = readStorage(WISH_KEY, []);
let wishes = Array.isArray(storedWishes) ? storedWishes.filter((wish) => wish && typeof wish.text === 'string').slice(0, 100) : [];
const defaultGreeting = '愿这个圣诞，有人为你留一盏灯，也有漫天星光回应你的心愿。';
const storedGreeting = readStorage(GREETING_KEY, defaultGreeting);
$('#greeting-text').textContent = typeof storedGreeting === 'string' && storedGreeting.trim() ? storedGreeting : defaultGreeting;

function renderWishes() {
  $('#wish-count').textContent = String(wishes.length);
  const list = $('#wish-list');
  const empty = $('#empty-wishes');
  const clear = $('#clear-wishes');
  list.replaceChildren();
  empty.hidden = wishes.length > 0;
  list.hidden = wishes.length === 0;
  clear.hidden = wishes.length === 0;
  wishes.forEach((wish) => {
    const item = document.createElement('article');
    item.className = 'wish-item';
    const text = document.createElement('p');
    text.textContent = wish.text;
    const footer = document.createElement('footer');
    const name = document.createElement('span');
    name.textContent = wish.name ? `— ${wish.name}` : '— 匿名心愿';
    const date = document.createElement('time');
    const parsedDate = new Date(wish.date);
    date.textContent = Number.isNaN(parsedDate.getTime()) ? '这个圣诞' : parsedDate.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
    footer.append(name, date);
    const icon = document.createElement('i');
    icon.dataset.lucide = 'sparkle';
    icon.setAttribute('aria-hidden', 'true');
    item.append(text, footer, icon);
    list.append(item);
  });
  refreshIcons();
}
renderWishes();

$('#settings-toggle').addEventListener('click', () => {
  openDialog($('#settings-dialog'), $('.settings-modal .theme-dot.selected'));
});
$('#wish-button').addEventListener('click', () => openDialog($('#wish-dialog'), $('#wish-input')));
$('#wish-wall-button').addEventListener('click', () => openDialog($('#wish-wall-dialog')));
$('#empty-wish-button').addEventListener('click', () => openDialog($('#wish-dialog'), $('#wish-input')));
$('#wish-input').addEventListener('input', (event) => {
  $('#wish-character-count').textContent = `${event.target.value.length} / 80`;
  event.target.setCustomValidity('');
});
$('#wish-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('#wish-input').value.trim();
  if (text.length < 2) {
    $('#wish-input').setCustomValidity('请至少写下 2 个字。');
    $('#wish-input').reportValidity();
    return;
  }
  const wish = {
    id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
    text,
    name: $('#wish-name').value.trim().slice(0, 16),
    date: new Date().toISOString(),
  };
  wishes.unshift(wish);
  writeStorage(WISH_KEY, wishes);
  renderWishes();
  sceneApi?.addWish();
  event.target.reset();
  $('#wish-character-count').textContent = '0 / 80';
  closeDialog('wish-dialog');
  showToast('心愿已放进星空，今晚会有一颗星为你亮起。');
});

$('#clear-wishes').addEventListener('click', () => {
  const button = $('#clear-wishes');
  if (button.dataset.confirm !== 'true') {
    button.dataset.confirm = 'true';
    button.textContent = '再点一次，确认清空';
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      button.dataset.confirm = 'false';
      button.textContent = '清空心愿';
    }, 3500);
    return;
  }
  wishes = [];
  writeStorage(WISH_KEY, wishes);
  sceneApi?.clearWishes();
  renderWishes();
  button.dataset.confirm = 'false';
  button.textContent = '清空心愿';
  closeDialog('wish-wall-dialog');
  showToast('心愿清单已清空，新的星空正在等你。');
});

$('#edit-greeting-button').addEventListener('click', () => {
  $('#greeting-input').value = $('#greeting-text').textContent;
  $('#greeting-character-count').textContent = `${$('#greeting-input').value.length} / 60`;
  openDialog($('#greeting-dialog'), $('#greeting-input'));
});
$('#greeting-input').addEventListener('input', (event) => {
  $('#greeting-character-count').textContent = `${event.target.value.length} / 60`;
  event.target.setCustomValidity('');
});
$('#greeting-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const greeting = $('#greeting-input').value.trim();
  if (greeting.length < 2) {
    $('#greeting-input').setCustomValidity('请至少写下 2 个字。');
    $('#greeting-input').reportValidity();
    return;
  }
  $('#greeting-text').textContent = greeting;
  writeStorage(GREETING_KEY, greeting);
  closeDialog('greeting-dialog');
  showToast('你的圣诞祝福已经保存。');
});

function applyTheme(theme, notify = false) {
  const validTheme = ['aurora', 'berry', 'gold'].includes(theme) ? theme : 'aurora';
  document.body.dataset.theme = validTheme;
  $('meta[name="theme-color"]').content = { aurora: '#071d1e', berry: '#1d1519', gold: '#1d1c16' }[validTheme];
  document.querySelectorAll('[data-theme].theme-dot').forEach((button) => {
    const selected = button.dataset.theme === validTheme;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  sceneApi?.setTheme(validTheme);
  writeStorage(THEME_KEY, validTheme);
  if (notify) showToast('主题色已同步到页面与场景。');
}
document.querySelectorAll('.theme-dot').forEach((button) => button.addEventListener('click', () => applyTheme(button.dataset.theme, true)));
const storedTheme = readStorage(THEME_KEY, 'aurora');
applyTheme(typeof storedTheme === 'string' ? storedTheme : 'aurora');

function updateMotionButton() {
  const enabled = sceneApi?.getMotionEnabled() ?? false;
  const button = $('#motion-toggle');
  button.setAttribute('aria-pressed', String(!enabled));
  button.setAttribute('aria-label', enabled ? '暂停自动旋转' : '开启自动旋转');
  button.title = enabled ? '暂停自动旋转' : '开启自动旋转';
  button.innerHTML = `<i data-lucide="${enabled ? 'pause' : 'play'}" aria-hidden="true"></i>`;
  refreshIcons();
}
$('#motion-toggle').addEventListener('click', () => {
  if (!sceneApi) return;
  const enabled = !sceneApi.getMotionEnabled();
  sceneApi.setMotion(enabled);
  updateMotionButton();
  showToast(enabled ? '小镇开始慢慢旋转。' : '已暂停，好好看看这一刻。');
});
$('#rotate-left').addEventListener('click', () => sceneApi?.rotate(-1));
$('#rotate-right').addEventListener('click', () => sceneApi?.rotate(1));
$('#reset-scene').addEventListener('click', () => {
  sceneApi?.reset();
  showToast('已回到最初的雪景。');
});
$('#scene-nav').addEventListener('click', () => {
  const sceneArea = $('.scene-area');
  if (window.innerWidth <= 760) sceneArea.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
  sceneApi?.reset();
  $('#scene-container canvas')?.focus({ preventScroll: true });
});

$('#fullscreen-toggle').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else showToast('当前浏览器不支持全屏，可以横屏欣赏雪景。');
  } catch {
    showToast('暂时无法进入全屏，当前雪景不受影响。');
  }
});
document.addEventListener('fullscreenchange', () => {
  const button = $('#fullscreen-toggle');
  const full = Boolean(document.fullscreenElement);
  button.innerHTML = `<i data-lucide="${full ? 'minimize' : 'maximize'}" aria-hidden="true"></i>`;
  button.setAttribute('aria-label', full ? '退出全屏' : '进入全屏');
  button.title = full ? '退出全屏' : '进入全屏';
  refreshIcons();
});

// Traditional public-domain carols, arranged as gentle Web Audio instrumentals.
const CHORDS = {
  C: [48, 52, 55], F: [53, 57, 60], G: [55, 59, 62],
  Am: [57, 60, 64], Dm: [50, 53, 57],
};
const MUSIC_TRACKS = [
  {
    id: 'jingle-bells', title: 'Jingle Bells', shortTitle: '铃儿响叮当', tempo: 126, beatsPerBar: 4,
    notes: [
      [76, 1, 'C'], [76, 1], [76, 2],
      [76, 1, 'C'], [76, 1], [76, 2],
      [76, 1, 'C'], [79, 1], [72, 1.5], [74, 0.5], [76, 4, 'C'],
      [77, 1, 'F'], [77, 1], [77, 1.5], [77, 0.5],
      [77, 1, 'C'], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
      [76, 1, 'G'], [74, 1], [74, 1], [76, 1], [74, 2, 'G'], [79, 2],
      [77, 1, 'F'], [77, 1], [77, 1.5], [77, 0.5],
      [77, 1, 'C'], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
      [79, 1, 'G'], [79, 1], [77, 1], [74, 1], [72, 4, 'C'],
    ],
  },
  {
    id: 'we-wish-you', title: 'We Wish You a Merry Christmas', shortTitle: '祝你圣诞快乐', tempo: 112, beatsPerBar: 3,
    notes: [
      [67, 1],
      [72, 1, 'C'], [72, 0.5], [74, 0.5], [71, 1],
      [72, 1, 'Am'], [69, 1], [69, 1],
      [74, 1, 'Dm'], [74, 0.5], [76, 0.5], [72, 1],
      [74, 1, 'G'], [71, 1], [67, 1],
      [76, 1, 'C'], [76, 0.5], [77, 0.5], [74, 1],
      [76, 1, 'Am'], [72, 1], [69, 1],
      [74, 1, 'G'], [67, 0.5], [67, 0.5], [69, 1],
      [74, 1, 'G'], [71, 1], [72, 1], [72, 3, 'C'],
      [72, 1, 'C'], [72, 1], [72, 1],
      [72, 1, 'F'], [71, 1], [71, 1],
      [69, 1, 'Am'], [69, 0.5], [69, 0.5], [67, 1],
      [67, 1, 'G'], [69, 1], [74, 1],
      [71, 1, 'G'], [71, 1], [72, 1], [72, 3, 'C'],
    ],
  },
  {
    id: 'deck-the-halls', title: 'Deck the Halls', shortTitle: 'Deck the Halls', tempo: 116, beatsPerBar: 4,
    notes: [
      [77, 0.75, 'C'], [76, 0.25], [77, 0.5], [79, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [72, 0.5],
      [74, 0.5, 'G'], [76, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [74, 1],
      [76, 0.5, 'C'], [77, 0.5], [79, 0.5], [76, 0.5], [77, 0.5], [79, 0.5], [81, 1],
      [79, 0.5, 'G'], [77, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [74, 0.5], [72, 1, 'C'],
      [77, 0.75, 'F'], [76, 0.25], [77, 0.5], [79, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [72, 0.5],
      [74, 0.5, 'G'], [72, 0.5], [74, 0.5], [76, 0.5], [77, 0.5], [76, 0.5], [74, 1],
      [76, 0.5, 'C'], [77, 0.5], [79, 0.5], [76, 0.5], [77, 0.5], [79, 0.5], [81, 1],
      [79, 0.5, 'G'], [77, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [74, 0.5], [72, 1, 'C'],
    ],
  },
];

class ChristmasAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.timer = null;
    this.enabled = false;
    this.trackIndex = 0;
    this.noteIndex = 0;
    this.nextNoteTime = 0;
    this.activeNodes = new Set();
    this.scheduledNotes = 0;
  }
  get track() { return MUSIC_TRACKS[this.trackIndex]; }
  async initialize() {
    if (this.context) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) throw new Error('Web Audio unavailable');
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3600;
    this.master.connect(filter);
    filter.connect(this.context.destination);
  }
  async start() {
    await this.initialize();
    await this.context.resume();
    this.enabled = true;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.setTargetAtTime(0.36, this.context.currentTime, 0.18);
    this.restartSequence();
  }
  restartSequence() {
    this.stopVoices();
    clearInterval(this.timer);
    this.noteIndex = 0;
    this.nextNoteTime = this.context.currentTime + 0.08;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 90);
  }
  schedule() {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    if (this.nextNoteTime < now - 0.25) {
      this.noteIndex = 0;
      this.nextNoteTime = now + 0.06;
    }
    const secondsPerBeat = 60 / this.track.tempo;
    while (this.nextNoteTime < now + 0.45) {
      const [midi, beats, chordName] = this.track.notes[this.noteIndex];
      const duration = beats * secondsPerBeat;
      if (chordName) this.scheduleChord(CHORDS[chordName], this.nextNoteTime, this.track.beatsPerBar * secondsPerBeat);
      this.scheduleTone(midi, this.nextNoteTime, duration * 0.9, 'triangle', 0.14);
      this.scheduleTone(midi + 12, this.nextNoteTime, duration * 0.72, 'sine', 0.035);
      this.scheduledNotes += 1;
      this.nextNoteTime += duration;
      this.noteIndex = (this.noteIndex + 1) % this.track.notes.length;
    }
  }
  scheduleTone(midi, start, duration, type, volume) {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const end = start + Math.max(0.1, duration);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(440 * (2 ** ((midi - 69) / 12)), start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(start);
    oscillator.stop(end + 0.04);
    this.activeNodes.add(oscillator);
    oscillator.onended = () => {
      this.activeNodes.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
  }
  scheduleChord(chord, start, duration) {
    chord.forEach((midi, index) => {
      this.scheduleTone(midi + 12, start, duration * 0.92, 'sine', index === 0 ? 0.045 : 0.024);
    });
  }
  stopVoices() {
    this.activeNodes.forEach((node) => { try { node.stop(); } catch { /* Already ended. */ } });
    this.activeNodes.clear();
  }
  stop() {
    this.enabled = false;
    clearInterval(this.timer);
    this.stopVoices();
    if (this.master && this.context) this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.08);
  }
  nextTrack() {
    this.trackIndex = (this.trackIndex + 1) % MUSIC_TRACKS.length;
    if (this.enabled && this.context) this.restartSequence();
    return this.track;
  }
  getState() {
    return {
      enabled: this.enabled,
      trackIndex: this.trackIndex,
      trackId: this.track.id,
      title: this.track.title,
      scheduledNotes: this.scheduledNotes,
      contextState: this.context?.state || 'not-created',
    };
  }
}
const audio = new ChristmasAudio();
function updateAudioUI() {
  const state = audio.getState();
  const button = $('#sound-toggle');
  button.setAttribute('aria-pressed', String(state.enabled));
  button.setAttribute('aria-label', state.enabled ? `关闭圣诞音乐，当前：${audio.track.shortTitle}` : '开启圣诞音乐');
  button.innerHTML = `<i data-lucide="${state.enabled ? 'volume-2' : 'volume-x'}" aria-hidden="true"></i><span>${state.enabled ? audio.track.shortTitle : '音乐已关'}</span>`;
  const nextTrack = MUSIC_TRACKS[(audio.trackIndex + 1) % MUSIC_TRACKS.length];
  $('#track-toggle').setAttribute('aria-label', `切换圣诞音乐，当前：${audio.track.shortTitle}`);
  $('#track-toggle').title = `下一首：${nextTrack.shortTitle}`;
  refreshIcons();
}
$('#sound-toggle').addEventListener('click', async () => {
  if (audio.enabled) {
    audio.stop();
  } else {
    try { await audio.start(); } catch { showToast('当前浏览器无法播放音乐。'); return; }
  }
  updateAudioUI();
  showToast(audio.enabled ? `正在播放：${audio.track.shortTitle} · ${audio.track.title}` : '音乐已关闭。');
});
$('#track-toggle').addEventListener('click', () => {
  const track = audio.nextTrack();
  updateAudioUI();
  showToast(`已切换：${track.shortTitle}${audio.enabled ? '' : '，点击音乐按钮播放'}`);
});

window.__SCENE_READY__ = false;
try {
  sceneApi = createChristmasScene($('#scene-container'), {
    onReady: () => {
      $('#scene-loading').classList.add('loaded');
      window.__SCENE_READY__ = true;
    },
    onError: (message) => {
      $('#scene-loading').classList.remove('loaded');
      $('#scene-loading').textContent = message;
    },
  });
  sceneApi.setTheme(document.body.dataset.theme);
  sceneApi.restoreWishes(wishes.length);
  updateMotionButton();
} catch (error) {
  $('#scene-loading').innerHTML = '<span></span> 当前设备未能开启 3D 雪景，仍可写下并保存心愿。';
  $('#scene-loading').classList.remove('loaded');
  document.querySelectorAll('.scene-buttons button').forEach((button) => { button.disabled = true; });
}

window.__CHRISTMAS_APP__ = {
  get wishes() { return wishes; },
  getStats: () => sceneApi?.getStats() || null,
  getAudioState: () => audio.getState(),
  addWish: () => sceneApi?.addWish(),
  setTheme: applyTheme,
};
