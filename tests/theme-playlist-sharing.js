const assert = require('node:assert/strict');
const fs = require('node:fs');
const {test} = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync('themes/musicstr/assets/js/scripts.js', 'utf8');

function fixture(clipboard) {
  const status = {};
  const feedback = {classList: new Set()};
  feedback.classList.remove = feedback.classList.delete;
  const timers = new Set();
  const fallback = {
    hidden: true,
    focus() { this.focused = true; },
    select() { this.selected = true; }
  };
  const button = {
    dataset: {sharePlaylist: '/preview/playlists/acid-alert/'},
    parentElement: {
      querySelector(selector) {
        return {
          '[role="status"]': status,
          '.playlist-share-url': fallback
        }[selector];
      }
    },
    addEventListener(event, callback) {
      assert.equal(event, 'click');
      this.click = callback;
    }
  };
  const context = vm.createContext({
    URL,
    setTimeout(callback, delay) {
      assert.equal(delay, 2000);
      timers.add(callback);
      return callback;
    },
    clearTimeout(callback) { timers.delete(callback); },
    navigator: {clipboard},
    console: {log() {}},
    window: {location: {href: 'https://example.test/preview/#music'}},
    document: {
      addEventListener() {},
      getElementById(id) {
        assert.equal(id, 'playlistShareFeedback');
        return feedback;
      },
      querySelectorAll(selector) {
        assert.equal(selector, '[data-share-playlist]');
        return [button];
      }
    }
  });
  vm.runInContext(source, context);
  vm.runInContext('initPlaylistSharing()', context);
  return {button, fallback, status, feedback, timers};
}

const expected = 'https://example.test/preview/playlists/acid-alert/';

test('share copies the playlist page URL and leaves playback untouched', async () => {
  let copied;
  const {button, fallback, status, feedback, timers} = fixture({
    async writeText(url) { copied = url; }
  });
  await button.click();
  assert.equal(copied, expected);
  assert.equal(status.textContent, '');
  assert.equal(feedback.textContent, '✅ Copied!');
  assert.ok(feedback.classList.has('visible'));
  await button.click();
  assert.equal(timers.size, 1);
  [...timers][0]();
  assert.ok(!feedback.classList.has('visible'));
  assert.equal(fallback.hidden, true);
});

for (const [label, clipboard] of [
  ['missing', undefined],
  ['denied', {async writeText() { throw new Error('Permission denied'); }}]
]) {
  test(`share provides a selected manual-copy URL when clipboard is ${label}`, async () => {
    const {button, fallback, status, feedback} = fixture(clipboard);
    await button.click();
    assert.ok(!feedback.classList.has('visible'));
    assert.equal(status.textContent, 'Copy the playlist link below.');
    assert.equal(fallback.hidden, false);
    assert.equal(fallback.value, expected);
    assert.equal(fallback.focused, true);
    assert.equal(fallback.selected, true);
  });
}
