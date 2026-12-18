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
  console, document, window: {},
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
let videoMarkup;
elements.videoGrid.insertAdjacentHTML = (_, html) => { videoMarkup = html; };
context.renderRandomVideos([
  {
    created_at: 1700000000,
    tags: [['imeta', 'url https://example.test/video.mp4 m video/mp4 dim 360x640']]
  }
], 'videoGrid');
assert.match(videoMarkup, /<video controls preload="none" poster="\/preview\/images\/videoposter\.png"/);
assert.match(videoMarkup, /<source src="https:\/\/example\.test\/video\.mp4" type="video\/mp4">/);
assert.match(videoMarkup, /padding-bottom:177\.78%/);
console.log('PASS: native video controls, prefixed poster, and portrait media');

readMore.fire('click');
assert.equal(readMore.nextElementSibling.style.display, 'block');
readMore.fire('click');
assert.equal(readMore.nextElementSibling.style.display, 'none');
console.log('PASS: article read-more toggle');
