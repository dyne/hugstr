const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function element() {
  const handlers = new Map();
  return {
    children: [],
    dataset: {},
    style: {},
    open: false,
    setAttribute(name, value) { this[name] = value; },
    replaceChildren() { this.children = []; },
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.append(child); },
    addEventListener(event, callback) { handlers.set(event, callback); },
    fire(event, payload) { handlers.get(event).call(this, payload); },
    showModal() { this.open = true; },
    close() { this.open = false; }
  };
}

const elements = Object.fromEntries([
  'customLightbox', 'lightboxClose', 'lightboxPrev', 'lightboxNext',
  'lightboxImage', 'lightboxCaption', 'lightboxMeta', 'lightboxCounter',
  'photoGrid', 'videoGrid'
].map(id => [id, element()]));
const readMore = element();
readMore.nextElementSibling = {style: {display: 'none'}};
const navigation = element();
navigation.offsetHeight = 48;
const document = element();
document.documentElement = {style: {setProperty() {}}};
document.querySelector = () => navigation;
document.querySelectorAll = selector => selector === '.read-more-toggle' ? [readMore] : [];
document.getElementById = id => elements[id];
document.createElement = element;

const context = vm.createContext({
  console, document, window: {}, URL,
  ResizeObserver: class { observe() {} }
});
vm.runInContext(fs.readFileSync('themes/musicstr/assets/js/scripts.js', 'utf8'), context);
document.fire('DOMContentLoaded');

const photoUrl = 'https://example.test/one.jpg';
const alternateUrl = 'https://example.test/two.jpg';
const photoAlt = 'Photo "with quotes"';
context.renderRandomPictures([
  {
    created_at: 1700000000,
    tags: [
      ['imeta', `url ${photoUrl}`, `alt ${photoAlt}`],
      ['imeta', `url ${alternateUrl}`, 'alt Alternate image']
    ]
  }
], 'photoGrid');
const trigger = elements.photoGrid.children[0].children[0];
assert.equal(trigger.type, 'button');
assert.equal(trigger['aria-haspopup'], 'dialog');
assert.equal(trigger['aria-label'], 'View photo: ' + photoAlt);
trigger.fire('click');
assert.equal(elements.customLightbox.open, true);
assert.equal(elements.lightboxImage.src, photoUrl);
assert.equal(elements.lightboxCaption.textContent, photoAlt);
elements.customLightbox.fire('keydown', {key: 'ArrowRight', preventDefault() {}});
assert.equal(elements.lightboxImage.src, alternateUrl);
assert.equal(elements.lightboxCounter.textContent, '2 / 2');
elements.lightboxNext.fire('click');
assert.equal(elements.lightboxImage.src, photoUrl);
elements.lightboxClose.fire('click');
assert.equal(elements.customLightbox.open, false);
console.log('PASS: photo button, captions, dialog controls and keyboard navigation callbacks');

const poster = '/preview/images/videoposter.png';
elements.videoGrid.dataset.poster = poster;
const captionText = '<em>Video caption</em> "with quotes"';
context.renderRandomVideos([
  {
    created_at: 1700000000,
    tags: [[
      'imeta', 'url https://example.test/video.webm', 'm video/webm',
      'dim 360x640', `alt ${captionText}`
    ]]
  },
  {
    created_at: 1699999999,
    content: '<strong>Literal fallback caption</strong>',
    tags: [['imeta', 'url data:text/plain,video', 'dim <i>unknown</i>']]
  }
], 'videoGrid');
const [valid, invalid] = elements.videoGrid.children;
const [video, details] = valid.children;
const [source] = video.children;
assert.equal(video.controls, true);
assert.equal(video.preload, 'none');
assert.equal(video.poster, poster);
assert.equal(video.className, 'portrait-video');
assert.equal(source.src, 'https://example.test/video.webm');
assert.equal(source.type, 'video/webm');
assert.equal(details.children[0].textContent, captionText);
assert.equal(details.children[0].children.length, 0);
assert.equal(details.children[1].children[1].textContent, '📐 360x640');
assert.equal(invalid.children.length, 1);
assert.equal(invalid.children[0].children[0].textContent, '<strong>Literal fallback caption</strong>');
assert.equal(invalid.children[0].children[1].children.length, 1);

context.renderRandomVideos([
  {
    created_at: 1700000000,
    tags: [['imeta', 'url https://example.test/video.mp4 m video/mp4 dim 360x640']]
  }
], 'videoGrid');
const legacyVideo = elements.videoGrid.children[0].children[0];
assert.equal(legacyVideo.children[0].src, 'https://example.test/video.mp4');
assert.equal(legacyVideo.children[0].type, 'video/mp4');
assert.equal(legacyVideo.className, 'portrait-video');
console.log('PASS: native video controls, prefixed poster, video metadata, URL policy, and literal captions');

readMore.fire('click');
assert.equal(readMore.nextElementSibling.style.display, 'block');
readMore.fire('click');
assert.equal(readMore.nextElementSibling.style.display, 'none');
console.log('PASS: article read-more toggle');

const slides = element();
slides.append({src: 'https://example.test/banner.jpg'});
Object.defineProperties(slides, {
  firstElementChild: {get: () => slides.children[0]},
  childElementCount: {get: () => slides.children.length}
});
const toggle = element();
toggle.hidden = true;
const hero = {querySelector: selector => selector === '.hero-slides' ? slides : toggle};
const motion = element();
motion.matches = true;
context.window.matchMedia = () => motion;
let tick;
let next;
context.setInterval = callback => (tick = callback);
context.clearInterval = () => { tick = null; };
context.Image = class { constructor() { next = this; } };
context.IntersectionObserver = class {
  constructor(callback) { this.callback = callback; }
  observe() { this.callback([{isIntersecting: true}]); }
};

context.initHeroSlideshow(hero, [photoUrl, photoUrl, alternateUrl].map(url => ({url})));
assert.equal(toggle.hidden, false);
assert.equal(tick, null, 'Reduced motion starts paused');
toggle.fire('click');
tick();
assert.equal(next.src, photoUrl);
assert.equal(slides.children.length, 1, 'Keep the banner while loading');
next.onerror();
tick();
assert.equal(next.src, alternateUrl);
next.onload();
assert.equal(slides.children[1], next);
tick();
assert.equal(next.src, slides.firstElementChild.src, 'Loop back to the banner');
toggle.fire('click');
next.onload();
assert.equal(slides.children[1].src, alternateUrl, 'Pause also blocks in-flight swaps');
assert.equal(tick, null);
console.log('PASS: hero slideshow order, duplicates, failed loads, reduced motion and pause');
