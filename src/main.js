import '@fontsource/long-cang';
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
let currentGreeting = typeof storedGreeting === 'string' && storedGreeting.trim() ? storedGreeting : defaultGreeting;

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
  $('#greeting-input').value = currentGreeting;
  $('#greeting-character-count').textContent = `${currentGreeting.length} / 60`;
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
  currentGreeting = greeting;
  sceneApi?.setGreeting(greeting);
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
$('#tree-morph-toggle').addEventListener('click', () => {
  if (sceneApi?.morphTree()) showToast('圣诞树正在把祝福写进星光里。');
});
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

// Recorded Christmas piano-led instrumentals, licensed CC BY 3.0 by Kevin MacLeod.
const MUSIC_TRACKS = [
  {
    id: 'jingle-bells-piano',
    title: 'Jingle Bells',
    shortTitle: '铃儿响叮当 · 钢琴版',
    src: 'https://upload.wikimedia.org/wikipedia/commons/4/4d/Jingle_Bells_%28ISRC_USUAN1100187%29.mp3',
  },
  {
    id: 'oh-christmas-tree',
    title: 'Oh, Christmas Tree',
    shortTitle: '圣诞树之歌 · 钢琴版',
    src: 'https://upload.wikimedia.org/wikipedia/commons/9/99/Oh%2C_Christmas_Tree_%28ISRC_USUAN1100366%29.mp3',
  },
  {
    id: 'up-on-a-housetop',
    title: 'Up on a Housetop',
    shortTitle: '屋顶圣诞 · 钢琴版',
    src: 'https://upload.wikimedia.org/wikipedia/commons/3/35/Up_on_a_Housetop_%28ISRC_USUAN1100365%29.mp3',
  },
];

class ChristmasAudio {
  constructor() {
    this.element = new Audio();
    this.element.preload = 'metadata';
    this.element.loop = true;
    this.element.volume = 0.42;
    this.enabled = false;
    this.trackIndex = 0;
    this.element.src = this.track.src;
  }
  get track() { return MUSIC_TRACKS[this.trackIndex]; }
  async start() {
    try {
      await this.element.play();
      this.enabled = true;
    } catch (error) {
      this.enabled = false;
      throw error;
    }
  }
  stop() {
    this.enabled = false;
    this.element.pause();
  }
  async nextTrack() {
    const shouldResume = this.enabled;
    this.stop();
    this.trackIndex = (this.trackIndex + 1) % MUSIC_TRACKS.length;
    this.element.src = this.track.src;
    this.element.load();
    if (shouldResume) await this.start();
    return this.track;
  }
  getState() {
    return {
      mode: 'html-audio',
      enabled: this.enabled,
      trackIndex: this.trackIndex,
      trackId: this.track.id,
      title: this.track.title,
      shortTitle: this.track.shortTitle,
      currentTime: this.element.currentTime,
      duration: Number.isFinite(this.element.duration) ? this.element.duration : null,
      paused: this.element.paused,
      readyState: this.element.readyState,
      networkState: this.element.networkState,
      loop: this.element.loop,
      src: this.element.src,
      error: this.element.error?.code || null,
    };
  }
}
const audio = new ChristmasAudio();
function updateAudioUI() {
  const state = audio.getState();
  const button = $('#sound-toggle');
  button.setAttribute('aria-pressed', String(state.enabled));
  button.setAttribute('aria-label', state.enabled ? `关闭圣诞轻音乐，当前：${audio.track.shortTitle}` : '开启圣诞轻音乐');
  button.innerHTML = `<i data-lucide="${state.enabled ? 'volume-2' : 'volume-x'}" aria-hidden="true"></i><span>${state.enabled ? audio.track.shortTitle : '音乐已关'}</span>`;
  const nextTrack = MUSIC_TRACKS[(audio.trackIndex + 1) % MUSIC_TRACKS.length];
  $('#track-toggle').setAttribute('aria-label', `切换圣诞轻音乐，当前：${audio.track.shortTitle}`);
  $('#track-toggle').title = `下一首：${nextTrack.shortTitle}`;
  refreshIcons();
}
updateAudioUI();
function setAudioBusy(busy) {
  [$('#sound-toggle'), $('#track-toggle')].forEach((button) => {
    button.disabled = busy;
    button.setAttribute('aria-busy', String(busy));
  });
}
$('#sound-toggle').addEventListener('click', async () => {
  if (audio.enabled) {
    audio.stop();
  } else {
    setAudioBusy(true);
    try {
      await audio.start();
    } catch {
      showToast('轻音乐暂时加载失败，请检查网络后重试。');
      updateAudioUI();
      setAudioBusy(false);
      return;
    }
    setAudioBusy(false);
  }
  updateAudioUI();
  showToast(audio.enabled ? `正在播放：${audio.track.shortTitle} · ${audio.track.title}` : '音乐已关闭。');
});
$('#track-toggle').addEventListener('click', async () => {
  setAudioBusy(true);
  try {
    const track = await audio.nextTrack();
    showToast(`已切换：${track.shortTitle}${audio.enabled ? '' : '，点击音乐按钮播放'}`);
  } catch {
    showToast(`已选择${audio.track.shortTitle}，但音频暂时加载失败，请稍后重试。`);
  } finally {
    updateAudioUI();
    setAudioBusy(false);
  }
});

window.__SCENE_READY__ = false;
try {
  sceneApi = createChristmasScene($('#scene-container'), {
    greeting: currentGreeting,
    onReady: () => {
      $('#scene-loading').classList.add('loaded');
      window.__SCENE_READY__ = true;
    },
    onError: (message) => {
      $('#scene-loading').classList.remove('loaded');
      $('#scene-loading').textContent = message;
    },
    onMorphChange: (active, phase) => {
      const button = $('#tree-morph-toggle');
      button.disabled = active;
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-busy', String(active));
      button.setAttribute('aria-label', active ? '圣诞快乐与定制粒子祝福展示中' : '让圣诞树拼出圣诞快乐与定制祝福');
      button.title = active ? '星光祝福展示中' : '圣诞快乐 · 定制粒子祝福';
      if (!active && phase === 'idle') showToast('星光散去，圣诞树已恢复原样。');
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
