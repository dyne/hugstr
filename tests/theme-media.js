const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function element() {
  const handlers = new Map();
  return {
    children: [],
    dataset: {},
    style: {setProperty(name, value) { this[name] = value; }},
    open: false,
    setAttribute(name, value) { this[name] = value; },
    contains() { return false; },
    replaceChildren(...children) { this.children = children; },
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.append(child); },
    addEventListener(event, callback) { handlers.set(event, callback); },
    fire(event, payload) { handlers.get(event).call(this, payload); },
    focus() {},
    scrollIntoView() {},
    showModal() { this.open = true; },
    close() { this.open = false; }
  };
}

const elements = Object.fromEntries([
  'customLightbox', 'lightboxClose', 'lightboxPrev', 'lightboxNext',
  'lightboxImage', 'lightboxCaption', 'lightboxMeta', 'lightboxCounter',
  'photoGrid', 'videoGrid'
].map(id => [id, element()]));
const navigation = element();
navigation.offsetHeight = 48;
const document = element();
document.documentElement = {style: {setProperty() {}}};
document.querySelector = () => navigation;
document.querySelectorAll = () => [];
document.getElementById = id => elements[id];
document.createElement = element;
document.createElementNS = element;

const context = vm.createContext({
  console, document, window: {}, URL,
  ResizeObserver: class { observe() {} }
});
vm.runInContext(fs.readFileSync('themes/musicstr/assets/js/scripts.js', 'utf8'), context);
document.fire('DOMContentLoaded');

const photoUrl = 'https://example.test/one.jpg';
const alternateUrl = 'https://example.test/two.jpg';
const photoAlt = 'Photo "with quotes"';
for (const name of ['photoOrder','photoLatest','photoShuffle','photoMore','videoOrder']) elements[name] = element();
context.initPhotoCatalogue([
  {
    created_at: 1700000000,
    tags: [
      ['imeta', `url ${photoUrl}`, `alt ${photoAlt}`],
      ['imeta', `url ${alternateUrl}`, 'alt Alternate image']
    ]
  }
]);
assert.equal(elements.photoGrid.children.length, 2);
assert.equal(elements.photoMore.hidden, true);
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

let copied, shared;
context.navigator = context.window.navigator = {
  clipboard: {writeText(value) { copied = value; }},
  share({url}) { shared = url; }
};
const poster = '/preview/images/videoposter.png';
elements.videoGrid.dataset.poster = poster;
elements.videoGrid.dataset.nostrFrontend = 'https://nostr.test/base/';
const captionText = '<em>Video caption</em> "with quotes"';
for (const name of ['videoLatest','videoShuffle','videoMore','videoPlayer','videoPrev','videoNext',
  'videoLightbox','videoClose','videoStage','videoDetails','videoSwipeHint','videoCounter','videoStatus','musicPlayIcon2']) elements[name] = element();
const player = elements.videoPlayer;
player.pause = () => { player.paused = true; };
player.play = () => { player.paused = false; player.fire('play'); return Promise.resolve(); };
player.load = () => {};
elements.videoGrid.replaceChildren();
context.initVideoCatalogue([
  {
    id: '3a875bae795d9135afabd1ad6a105d4f8e7504b5bec7d31a0c7a4355a8ea8d05',
    created_at: 1700000000,
    tags: [[
      'imeta', 'url https://example.test/video.webm', 'm video/webm',
      'dim 360x640', 'size 4900000', 'blurhash invalid', `alt ${captionText}`
    ]]
  },
  {
    created_at: 1699999999,
    content: '<strong>Literal fallback caption</strong>',
    tags: [['imeta', 'url data:text/plain,video', 'dim <i>unknown</i>']]
  }
]);
const [valid, invalid] = elements.videoGrid.children;
const [frame, details] = valid.children;
assert.equal(valid.style['--video-poster'], 'url("' + poster + '")');
assert.equal(frame.style.aspectRatio, '360 / 640');
frame.fire('click');
assert.equal(elements.videoLightbox.open, true);
const [source] = player.children;
elements.videoClose.fire('click');
assert.equal(player.paused, true);
assert.equal(player.children.length, 0);
assert.equal(source.src, 'https://example.test/video.webm');
assert.equal(source.type, 'video/webm');
assert.equal(details.children[0].textContent, captionText);
assert.equal(details.children[0].children.length, 0);
assert.equal(details.children[1].children[1].textContent, '4.9 MB');
assert.equal(invalid.children.length, 1);
assert.equal(invalid.children[0].children[0].textContent, '<strong>Literal fallback caption</strong>');
assert.equal(invalid.children[0].children[1].children.length, 1);

elements.videoGrid.replaceChildren();
context.initVideoCatalogue([
  {
    created_at: 1700000000,
    tags: [['imeta', 'url https://example.test/video.mp4 m video/mp4 dim 360x640']]
  }
]);
const legacyVideo = elements.videoGrid.children[0].children[0];
legacyVideo.fire('click');
assert.equal(player.children[0].src, 'https://example.test/video.mp4');
assert.equal(player.children[0].type, 'video/mp4');
assert.equal(legacyVideo.style.aspectRatio, '360 / 640');
elements.videoClose.fire('click');
console.log('PASS: native video controls, prefixed poster, video metadata, URL policy, and literal captions');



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
context.setInterval = (callback, delay) => {
  assert.equal(delay, 3000);
  return (tick = callback);
};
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
assert.equal(next.src, photoUrl, 'Loop back to the newest photo');
toggle.fire('click');
next.onload();
assert.equal(slides.children[1].src, alternateUrl, 'Pause also blocks in-flight swaps');
assert.equal(tick, null);
const recent = Array.from({length: 10}, (_, i) => ({
  created_at: i, tags: [['imeta', 'url https://example.test/' + i + '.jpg']]
}));
const ordered = context.normalizePictures(recent);
motion.matches = false;
context.initHeroSlideshow(hero, [ordered[0], ...ordered]);
for (const n of [9, 8, 7, 6, 5, 4, 3, 9]) {
  tick();
  assert.equal(next.src, 'https://example.test/' + n + '.jpg');
  next.onerror();
}
assert.equal(ordered.length, 10);
console.log('PASS: hero slideshow order, duplicates, failed loads, reduced motion and pause');
const [comment, share, download] = details.children[2].children;
const nevent = 'nevent1qqsr4p6m4eu4myf4474artt2zpw5lrn4qj6ma37nrgx85s644r4g6pgjjlu3q';
assert.equal(comment.href, 'https://nostr.test/base/' + nevent);
assert.equal(download.href, source.src);
assert.deepEqual([comment, share, download].map(action => action['aria-label']),
  ['Comment on Nostr', 'Share', 'Download']);
assert.equal(comment.children[0]['aria-hidden'], 'true');
share.fire('click');
const [postLink, reference, direct, nativeShare] = details.children[3].children;
postLink.fire('click');
assert.equal(copied, comment.href);
reference.fire('click');
assert.equal(copied, 'nostr:' + nevent);
direct.fire('click');
assert.equal(copied, source.src);
nativeShare.fire('click');
assert.equal(shared, comment.href);
assert.equal(details.children[3].hidden, false);
assert.equal(details.children[1].children[0].dateTime, '2023-11-14T22:13:20.000Z');
const linked = element();
context.videoCaption(linked, 'See #music nostr:npub1abc https://example.test/watch. <img>', 'https://nostr.test');
assert.deepEqual(linked.children.filter(c => c.href).map(c => c.href), [
  'https://nostr.test/search?t=notes&q=%23music',
  'https://nostr.test/users/npub1abc', 'https://example.test/watch'
]);
console.log('PASS: video links, actions, metadata and malformed BlurHash fallback');
let pixels;
document.createElement = tag => tag === 'canvas' ? {
  getContext: () => ({
    createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}),
    putImageData: image => { pixels = image.data; }
  }),
  toDataURL: () => 'data:image/png;base64,test'
} : element();
elements.videoGrid.replaceChildren();
context.initVideoCatalogue([{
  tags: [['imeta', 'url https://example.test/clip.mp4', 'dim 360x640', 'blurhash 000000']]
}]);
const play = elements.videoGrid.children[0].children[0];
assert.equal(elements.videoGrid.children[0].style['--video-poster'], 'url("data:image/png;base64,test")');
assert.equal(pixels.length, 27 * 48 * 4);
assert.deepEqual([...pixels.slice(0, 4)], [0, 0, 0, 255]);
context.videoPreview('LEHV6nWB2yk8pyo0adR*.7kCMdnj', false);
assert.deepEqual([...pixels.slice(0, 4)], [135, 164, 177, 255]);
play.fire('click');
assert.equal(player.paused, false);
elements.videoClose.fire('click');
console.log('PASS: BlurHash pixels and playback handoff');

const {videoGrid, videoLatest, videoShuffle, videoMore} = elements;
const catalogue = [2, 4, 1, 5, 3].map(created_at => ({created_at, content: String(created_at)}));
const titles = () => videoGrid.children.map(card => card.children[0].children[0].textContent);
videoGrid.replaceChildren();
context.initVideoCatalogue(catalogue);
assert.deepEqual(titles(), ['5', '4']);
const firstCard = videoGrid.children[0];
videoMore.fire('click');
assert.equal(videoGrid.children[0], firstCard);
assert.deepEqual(titles(), ['5', '4', '3', '2']);
assert.equal(videoMore.hidden, false);
videoMore.fire('click');
assert.equal(videoMore.hidden, true);
assert.equal(videoGrid.children.length, 5);
videoShuffle.fire('click');
assert.equal(videoShuffle['aria-pressed'], 'true');
assert.equal(videoGrid.children.length, 2);
videoMore.fire('click');
videoMore.fire('click');
assert.deepEqual(titles().sort(), ['1','2','3','4','5']);
videoLatest.fire('click');
assert.equal(videoLatest['aria-pressed'], 'true');
assert.deepEqual(titles(), ['5', '4']);
assert.equal(videoMore.hidden, false);
console.log('PASS: latest, progressive loading, stable shuffled catalogue and order reset');
videoGrid.replaceChildren();
const clips = [3, 2, 1].map(n => ({
  content: String(n), created_at: n, tags: [['imeta', 'url https://example.test/' + n + '.mp4']]
}));
context.initVideoCatalogue(clips);
vm.runInContext('musicPlayer = {pause() { this.paused = true; }}', context);
videoGrid.children[1].children[0].fire('click');
assert.equal(vm.runInContext('musicPlayer.paused', context), true);
const {videoLightbox, videoCounter} = elements;
assert.equal(videoCounter.textContent, '2 / 3');
videoLightbox.fire('keydown', {key: 'ArrowRight', preventDefault() {}});
assert.equal(videoCounter.textContent, '3 / 3');
assert.equal(player.children.length, 1);
assert.equal(player.children[0].src, 'https://example.test/1.mp4');
videoLightbox.fire('touchstart', {touches: [{clientX: 180, clientY: 20}]});
videoLightbox.fire('touchend', {changedTouches: [{clientX: 40, clientY: 25}], preventDefault() {}});
assert.equal(videoCounter.textContent, '1 / 3');
elements.videoPrev.fire('click');
assert.equal(videoCounter.textContent, '3 / 3');
videoLightbox.fire('keydown', {key: 'k', preventDefault() {}});
assert.equal(player.paused, true);
videoLightbox.fire('cancel', {preventDefault() {}});
assert.equal(videoLightbox.open, false);
assert.equal(player.children.length, 0);
console.log('PASS: modal queue, music pause, keyboard, swipe, wrap and cleanup');

videoGrid.replaceChildren();
context.initVideoCatalogue(clips.map((clip, i) => ({...clip, id: String(i).repeat(64)})));
videoGrid.children[0].children[0].fire('click');
const modalActions = () => elements.videoDetails.children[0].children[2].children;
const swipe = (dy, target) => {
  videoLightbox.fire('touchstart', {target, touches: [{clientX: 120, clientY: 210}]});
  videoLightbox.fire('touchend', {changedTouches: [{clientX: 125, clientY: 210 + dy}], preventDefault() {}});
};
assert.equal(elements.videoSwipeHint.hidden, false);
const original = modalActions()[0].href;
swipe(-100);
assert.equal(videoCounter.textContent, '2 / 3');
const [reply, shareVideo, save] = modalActions();
assert.notEqual(reply.href, original);
assert.equal(reply.href, videoGrid.children[1].children[1].children[2].children[0].href);
assert.equal(save.href, player.children[0].src);
shareVideo.fire('click');
elements.videoDetails.children[0].children[3].children[0].fire('click');
assert.equal(copied, reply.href);
swipe(-100, {closest: () => true});
assert.equal(videoCounter.textContent, '2 / 3');
swipe(100);
assert.equal(modalActions()[0].href, original);
elements.videoClose.fire('click');
videoGrid.replaceChildren();
context.initVideoCatalogue([clips[0]]);
videoGrid.children[0].children[0].fire('click');
assert.equal(elements.videoSwipeHint.hidden, true);
console.log('PASS: vertical swipes, gesture exclusions, current lightbox links and single-video hint');

const reader = 'https://reader.test/app';
assert.equal(context.articleReferenceURL('nostr:npub1abc', reader), reader + '/npub1abc');
assert.equal(context.articleReferenceURL('nostr:nevent1abc', reader), reader + '/nevent1abc');
assert.equal(context.articleReferenceURL('#音楽', reader), reader + '/search?t=notes&q=%23%E9%9F%B3%E6%A5%BD');
assert.equal(context.articleReferenceURL('https://example.test/#skip', reader), '');
assert.equal(context.articleReferenceURL('nostr:npub1abc/other', reader), '');
console.log('PASS: article Nostr paths, Unicode hashtag and URL exclusions');

elements.photoGrid.dataset.nostrFrontend = 'https://reader.test/app/';
context.initPhotoCatalogue([{
  created_at: 1700000000,
  content: 'With nostr:npub1abc, nostr:nevent1xyz #音楽 https://example.test/#skip',
  tags: [['imeta', 'url https://example.test/a.jpg', 'alt A landscape']]
}]);
const [photoButton, photoCaption] = elements.photoGrid.children[0].children;
photoButton.fire('click');
assert.equal(elements.lightboxImage.alt, 'A landscape');
for (const caption of [photoCaption, elements.lightboxCaption]) {
  assert.deepEqual(caption.children.filter(c => c.href).map(c => c.href), [
    reader + '/npub1abc', reader + '/nevent1xyz', reader + '/search?t=notes&q=%23%E9%9F%B3%E6%A5%BD'
  ]);
}
console.log('PASS: photo card and lightbox references, URL fragments and image alt text');
