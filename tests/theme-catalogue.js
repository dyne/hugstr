const assert = require('node:assert/strict');
const fs = require('node:fs');
const {test} = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync('themes/musicstr/assets/js/scripts.js', 'utf8');

function element() {
  const handlers = new Map();
  const classes = new Set();
  return {
    classList: {
      add(name) { classes.add(name); },
      contains(name) { return classes.has(name); },
      remove(name) { classes.delete(name); }
    },
    children: [],
    style: {},
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    scrollIntoView() {},
    focus() {},
    append(child) { this.children.push(child); },
    replaceChildren(...children) { this.children = children; },
    addEventListener(event, callback) { handlers.set(event, callback); },
    hasListener(event) { return handlers.has(event); },
    fire(event, payload) { handlers.get(event).call(this, payload); }
  };
}

function fixture(events, withPlayer = false, {homePlaylists = [], detailPlaylist} = {}) {
  const musicGrid = element();
  const navigation = element();
  navigation.offsetHeight = 48;
  const elements = {musicGrid};
  for (const id of ['music', 'playlist']) {
    for (const suffix of ['Order','Latest','Shuffle','More']) elements[id + suffix] = element();
  }
  const playlistLinks = homePlaylists.map(tracks => {
    const action = {textContent: 'Play playlist'};
    return {
      ...element(),
      dataset: {playPlaylist: JSON.stringify(tracks)},
      querySelector: () => action,
      action
    };
  });
  if (homePlaylists.length) {
    elements.homePlaylistGrid = element();
    elements.homePlaylistGrid.children = playlistLinks.map((link, index) => ({...element(), link, hidden: index >= 3}));
  }
  if (detailPlaylist) {
    elements.playlistTrackGrid = {
      ...element(),
      dataset: {playlistTracks: JSON.stringify(detailPlaylist)}
    };
    elements.playlistPlayAll = element();
    for (const id of ['playlistRuntime', 'playlistCount', 'playlistGenres', 'playlistTimeline']) {
      elements[id] = element();
    }
  }
  if (withPlayer) {
    for (const id of [
      'musicLightbox', 'musicLightboxBg', 'musicLightboxImage', 'musicLightboxTitle',
      'musicLightboxArtist', 'musicLightboxAlbum', 'musicLightboxDuration',
      'musicLightboxCurrentTime', 'musicPlayIcon2',
      'musicLightboxLyrics', 'musicShareBtn', 'musicLightboxClose',
      'musicLightboxPlayBtn2', 'musicLightboxPrev', 'musicLightboxNext',
      'musicLightboxSeek'
    ]) {
      elements[id] = element();
    }
    elements.musicShareBtn.dataset = {nostrFrontend: 'https://reader.example/app/'};
    elements.musicLightboxImage.parentElement = element();
  }
  const document = element();
  document.body = {...element(), appendChild(child) { elements[child.id] = child; }};
  document.documentElement = {style: {setProperty() {}}};
  document.querySelector = () => navigation;
  document.querySelectorAll = selector => selector === '[data-play-playlist]' ? playlistLinks : [];
  document.getElementById = id => elements[id] || null;
  document.createElement = () => {
    const node = element();
    node.focus = () => { document.activeElement = node; };
    return node;
  };
  if (withPlayer) {
    const dialog = elements.musicLightbox;
    dialog.open = false;
    dialog.appendChild = child => { elements[child.id] = child; };
    dialog.showModal = () => {
      dialog.open = true;
      document.activeElement = elements.musicLightboxClose;
    };
    dialog.close = () => { dialog.open = false; };
  }

  let roll = 0;
  const audio = [];
  const shares = [];
  const context = vm.createContext({
    console: {log() {}}, document, window: {allMusicData: events}, URL,
    ResizeObserver: class { observe() {} },
    navigator: {share(details) { shares.push(details); return Promise.resolve(); }},
    Audio: class {
      constructor(url) {
        Object.assign(this, element());
        this.src = url;
        this.currentTime = 0;
        this.duration = 90;
        this.paused = true;
        audio.push(this);
      }
      play() { this.paused = false; return Promise.resolve(); }
      pause() { this.paused = true; }
      load() {}
    },
    Math: Object.assign(Object.create(Math), {random: () => roll})
  });
  vm.runInContext(source, context);
  document.fire('DOMContentLoaded');
  return {
    context, musicGrid, document, elements, audio, shares, playlistLinks,
    catalogue: () => vm.runInContext('musicCatalogue', context),
    setRoll(value) { roll = value; }
  };
}

function track(id, artist, url = `https://example.test/${id}.mp3`) {
  return {
    id: String(id),
    kind: 36787,
    created_at: id,
    tags: [['title', `Track ${id}`], ['artist', artist], ['url', url]]
  };
}

function cardTitles(grid) {
  return grid.children.map(card => card.children[0].children[1].children[0].textContent);
}

test('homepage links navigate normally and detail playback preserves duplicate tracks and wrap', () => {
  const first = {id: 'same', title: 'First', content: 'Verse one', url: 'https://example.test/first.mp3'};
  const duplicate = {...first, title: 'Repeated'};
  const last = {title: 'Last', url: 'https://example.test/last.mp3'};
  const one = {title: 'Solo', url: 'https://example.test/solo.mp3'};
  const unavailable = [{title: 'No URL'}, {url: 'javascript:void(0)'}, {url: 'bad URL'}];
  const {musicGrid, playlistLinks, elements, audio} = fixture(
    [track(1, 'One'), track(2, 'Two'), track(3, 'Three'), track(4, 'Four')], true,
    {homePlaylists: [[one]], detailPlaylist: [...unavailable, first, duplicate, last]}
  );
  const title = () => elements.musicLightboxTitle.textContent;
  assert.equal(playlistLinks[0].hasListener('click'), false);
  elements.playlistPlayAll.fire('click');
  assert.equal(audio.length, 1);
  assert.equal(title(), first.title);
  assert.equal(elements.musicLightboxLyrics.textContent, first.content);
  elements.musicLightboxPrev.fire('click', controlClick);
  assert.equal(title(), last.title);
  assert.equal(elements.musicLightboxLyrics.style.display, 'none');
  elements.musicLightboxNext.fire('click', controlClick);
  assert.equal(title(), first.title);
  audio.at(-1).fire('ended');
  assert.equal(title(), duplicate.title);
  assert.equal(audio.at(-1).src, duplicate.url);
  audio.at(-1).fire('ended');
  assert.equal(title(), last.title);
  audio.at(-1).fire('ended');
  assert.equal(title(), first.title);

  const [sampled] = cardTitles(musicGrid);
  clickCard(musicGrid, sampled);
  assert.equal(title(), sampled);
  const seen = new Set([title()]);
  for (let index = 0; index < 3; index++) {
    audio.at(-1).fire('ended');
    seen.add(title());
  }
  assert.deepEqual([...seen].sort(), ['Track 1', 'Track 2', 'Track 3', 'Track 4']);
});

test('playlist detail uses the same queue and renders track content as text', () => {
  const hostile = '<img src=x onerror=alert(1)>';
  const {elements, audio} = fixture(undefined, true, {detailPlaylist: [
    {title: 'Unavailable'},
    {title: hostile, content: hostile, tags: [hostile], url: 'https://example.test/first.mp3'},
    {title: 'Second', url: 'https://example.test/second.mp3'}
  ]});
  assert.equal(elements.playlistPlayAll.hidden, false);
  assert.deepEqual(cardTitles(elements.playlistTrackGrid), [hostile, 'Second']);
  assert.equal(elements.playlistTimeline.children.length, 0);
  assert.ok(!elements.playlistRuntime.textContent);
  elements.playlistPlayAll.fire('click');
  assert.equal(audio.at(-1).src, 'https://example.test/first.mp3');
  assert.equal(elements.musicLightboxTitle.textContent, hostile);
  assert.equal(elements.musicLightboxLyrics.textContent, hostile);
  clickCard(elements.playlistTrackGrid, 'Second');
  assert.equal(elements.musicLightboxLyrics.textContent, '');
  assert.equal(elements.musicLightboxLyrics.style.display, 'none');
  assert.equal(audio.at(-1).src, 'https://example.test/second.mp3');
  audio.at(-1).fire('ended');
  assert.equal(elements.musicLightboxLyrics.textContent, hostile);
  assert.equal(elements.musicLightboxLyrics.style.display, 'block');
  assert.equal(audio.at(-1).src, 'https://example.test/first.mp3');
});

test('a playlist detail with no playable URL has an empty state and no Play All action', () => {
  const {elements, audio} = fixture(undefined, true, {detailPlaylist: [{url: 'data:audio/mpeg,x'}]});
  assert.equal(elements.playlistPlayAll.hidden, true);
  assert.equal(elements.playlistTrackGrid.textContent, 'No playable tracks available.');
  assert.equal(audio.length, 0);
});

test('the homepage reports an empty catalogue when no track has a playable audio URL', () => {
  const {catalogue, musicGrid} = fixture([
    {...track(0, 'Unknown'), tags: [['title', 'Without a URL']]},
    track(1, 'Unknown', ' '),
    track(2, 'Unknown', 'javascript:void(0)'),
    {...track(3, 'Unknown'), kind: 1}
  ]);
  assert.equal(musicGrid.children.length, 0);
  assert.equal(musicGrid.textContent, 'No playable tracks available.');
  assert.equal(catalogue().length, 0);
});

test('one playable event renders one card even when its cache entry is repeated', () => {
  const song = track(1, '');
  const {catalogue, musicGrid} = fixture([song, song, track(2, 'Other Artist', '')]);
  assert.deepEqual(cardTitles(musicGrid), ['Track 1']);
  assert.equal(catalogue()[0].artist, 'Unknown Artist');
});

test('three playable tracks from varied artists each appear once', () => {
  const {musicGrid} = fixture([track(1, 'Uno'), track(2, 'Deux'), track(3, 'Tres')]);
  assert.deepEqual(cardTitles(musicGrid).sort(), ['Track 1', 'Track 2', 'Track 3']);
});

test('randomizing changes the sample without changing its full queue or card bindings', () => {
  const {context, musicGrid, elements, catalogue, setRoll} = fixture([
    track(1, 'One'), track(2, 'Two'), track(3, 'Three'),
    track(4, 'Four'), track(5, 'Five'), track(6, 'Six', '')
  ]);
  const originalQueue = catalogue();
  const opened = [];
  context.openMusicLightbox = (index, queue) => {
    assert.equal(queue, originalQueue);
    opened.push(queue[index].title);
  };
  assert.equal(originalQueue.length, 5);
  const initial = cardTitles(musicGrid);
  assert.equal(new Set(initial).size, 3);

  for (const card of musicGrid.children) card.fire('click', {target: {closest: () => null}});
  assert.deepEqual(opened, initial);

  assert.deepEqual(initial, ['Track 5', 'Track 4', 'Track 3']);
  setRoll(0);
  elements.musicShuffle.fire('click');
  const refreshed = cardTitles(musicGrid);
  assert.equal(new Set(refreshed).size, 3);
  assert.notDeepEqual(refreshed, initial);
  assert.equal(catalogue(), originalQueue);
  assert.deepEqual(Array.from(originalQueue, track => track.id), ['5', '4', '3', '2', '1']);

  for (const card of musicGrid.children) card.fire('click', {target: {closest: () => null}});
  assert.deepEqual(opened, [...initial, ...refreshed]);
});

function clickCard(grid, title) {
  const index = cardTitles(grid).indexOf(title);
  assert.notEqual(index, -1, `${title} should be sampled`);
  const card = grid.children[index];
  card.fire('click', {target: {closest: () => null}});
  return card.children[0].children[0].children[0];
}

const controlClick = {stopPropagation() {}};
const keyPress = (key, target) => ({
  key, target, defaultPrevented: false,
  preventDefault() { this.defaultPrevented = true; }
});

for (const [first, roll, expected] of [
  [5, 0.99, [5, 4, 3, 2, 1, 5]],
  [3, 0, [3, 2, 1, 5, 4, 3]],
  [1, 0.2, [1, 5, 4, 3, 2, 1]]
]) {
  test(`opening Track ${first} advances and loops through the entire catalogue`, () => {
    const {context, musicGrid, elements, audio, setRoll} = fixture(
      [1, 2, 3, 4, 5].map(id => track(id, `Artist ${id}`)),
      true
    );
    setRoll(roll);
    elements.musicShuffle.fire('click');
    clickCard(musicGrid, `Track ${first}`);

    expected.forEach((id, index) => {
      if (index > 0) audio.at(-1).fire('ended');
      assert.equal(audio.at(-1).src, `https://example.test/${id}.mp3`);
      assert.equal(elements.musicLightboxTitle.textContent, `Track ${id}`);
      assert.equal(elements.musicLightboxArtist.textContent, `Artist ${id}`);
    });
  });
}

test('controls preserve the selected queue, wrap at both boundaries, and stop on close', () => {
  const {context, musicGrid, elements, audio, setRoll} = fixture(
    [1, 2, 3, 4].map(id => track(id, `Artist ${id}`)),
    true
  );
  setRoll(0.99);
  elements.musicShuffle.fire('click');
  clickCard(musicGrid, 'Track 4');

  const obsolete = audio.at(-1);
  elements.musicLightboxPrev.fire('click', controlClick);
  assert.equal(elements.musicLightboxTitle.textContent, 'Track 1');
  obsolete.fire('ended');
  obsolete.fire('loadedmetadata');
  assert.equal(elements.musicLightboxTitle.textContent, 'Track 1');
  assert.equal(elements.musicLightboxDuration.textContent, '0:00');
  assert.equal(obsolete.paused, true);
  assert.equal(obsolete.src, undefined);

  setRoll(0.2);
  elements.musicShuffle.fire('click');
  elements.musicLightboxNext.fire('click', controlClick);
  assert.equal(elements.musicLightboxTitle.textContent, 'Track 4');
  elements.musicLightbox.fire('keydown', keyPress('ArrowLeft'));
  assert.equal(elements.musicLightboxTitle.textContent, 'Track 1');
  elements.musicLightbox.fire('keydown', keyPress('ArrowRight'));
  assert.equal(elements.musicLightboxTitle.textContent, 'Track 4');

  const last = audio.at(-1);
  const escape = keyPress('Escape');
  elements.musicLightbox.fire('cancel', escape);
  assert.equal(escape.defaultPrevented, true);
  assert.equal(elements.musicLightbox.open, false);
  assert.equal(last.paused, true);
  last.fire('ended');
  elements.musicLightboxNext.fire('click', controlClick);
  assert.equal(audio.at(-1), last);
});

test('one playable track loops and controls use its exact info, seek state and share identity', async () => {
  const song = {...track(1, 'One'), content: 'First line\nSecond line'};
  song.id = '3a875bae795d9135afabd1ad6a105d4f8e7504b5bec7d31a0c7a4355a8ea8d05';
  song.tags.push(['image', 'https://example.test/art.jpg']);
  const {context, musicGrid, elements, audio, shares} = fixture([song], true);
  clickCard(musicGrid, 'Track 1');
  assert.equal(elements.musicLightboxImage.parentElement.hidden, false);
  assert.equal(elements.musicLightboxLyrics.textContent, song.content);
  assert.equal(elements.musicLightboxLyrics.style.display, 'block');

  audio.at(-1).fire('ended');
  const player = audio.at(-1);
  assert.equal(player.src, 'https://example.test/1.mp3');
  await Promise.resolve();
  assert.equal(elements.musicPlayIcon2.textContent, '⏸️');
  elements.musicLightboxPlayBtn2.fire('click', controlClick);
  assert.equal(player.paused, true);
  elements.musicLightboxPlayBtn2.fire('click');
  assert.equal(player.paused, false);

  player.fire('loadedmetadata');
  const seek = elements.musicLightboxSeek;
  assert.equal(seek.disabled, false);
  assert.equal(seek.max, 90);
  seek.valueAsNumber = 45;
  seek.fire('input');
  player.fire('timeupdate');
  assert.equal(player.currentTime, 45);
  assert.equal(seek.value, 45);
  assert.equal(seek['aria-valuetext'], '0:45');
  assert.equal(elements.musicLightboxCurrentTime.textContent, '0:45');
  assert.equal(elements.musicLightboxDuration.textContent, '1:30');
  elements.musicShareBtn.onclick();
  assert.equal(shares.at(-1).url, 'https://reader.example/app/nevent1qqsr4p6m4eu4myf4474artt2zpw5lrn4qj6ma37nrgx85s644r4g6pgjjlu3q');

  const title = 'A long alternate title that uses the same audio URL';
  const alternate = {id: 'a'.repeat(64), title, url: player.src, content: ''};
  context.openMusicLightbox(0, [alternate]);
  assert.equal(elements.musicLightboxTitle.textContent, title);
  assert.equal(elements.musicLightboxImage.parentElement.hidden, true);
  assert.equal(elements.musicLightboxImage.src, undefined);
  assert.equal(elements.musicLightboxLyrics.textContent, '');
  assert.equal(elements.musicLightboxLyrics.style.display, 'none');
  elements.musicLightboxNext.fire('click', controlClick);
  assert.equal(elements.musicLightboxTitle.textContent, title);
  elements.musicShareBtn.onclick();
  assert.equal(shares.at(-1).url, 'https://reader.example/app/nevent1qqs242424242424242424242424242424242424242424242424242s7c3tw2');
});

test('player uses modal focus, preserves native buttons and seek keys, and restores its opener', () => {
  const {document, musicGrid, elements, audio} = fixture([track(1, 'One')], true);
  const opener = clickCard(musicGrid, 'Track 1');
  const dialog = elements.musicLightbox;
  assert.equal(dialog.open, true);
  assert.equal(document.activeElement, elements.musicLightboxClose);

  const closeButton = elements.musicLightboxClose;
  closeButton.closest = selector => selector.includes('button') ? closeButton : null;
  const spaceOnButton = keyPress(' ', closeButton);
  dialog.fire('keydown', spaceOnButton);
  assert.equal(spaceOnButton.defaultPrevented, false);
  assert.equal(audio.at(-1).paused, false);

  const seek = elements.musicLightboxSeek;
  assert.equal(seek.disabled, true);
  audio.at(-1).fire('loadedmetadata');
  const arrowOnSeek = keyPress('ArrowRight', seek);
  dialog.fire('keydown', arrowOnSeek);
  assert.equal(arrowOnSeek.defaultPrevented, false);
  assert.equal(audio.length, 1);
  seek.valueAsNumber = 20;
  seek.fire('input');
  assert.equal(audio.at(-1).currentTime, 20);

  closeButton.fire('click');
  assert.equal(document.activeElement, opener);
  assert.equal(dialog.open, false);
  assert.equal(audio.at(-1).paused, true);
});

test('homepage playlist randomizer draws three distinct cards independently of tracks', () => {
  const {elements, playlistLinks, musicGrid, setRoll} = fixture([track(1, 'Artist')], false, {
    homePlaylists: Array.from({length: 5}, () => [])
  });
  const {homePlaylistGrid, playlistShuffle, playlistMore, playlistLatest} = elements;
  const visible = () => homePlaylistGrid.children.filter(card => !card.hidden).map(card => card.link);
  const music = [...musicGrid.children];
  assert.deepEqual(visible(), playlistLinks.slice(0, 3));
  assert.equal(elements.playlistOrder.hidden, false);
  setRoll(0);
  playlistShuffle.fire('click');
  assert.deepEqual(visible(), playlistLinks.slice(1, 4));
  playlistMore.fire('click');
  assert.equal(new Set(visible()).size, 5);
  assert.equal(playlistMore.hidden, true);
  playlistLatest.fire('click');
  assert.deepEqual(visible(), playlistLinks.slice(0, 3));
  assert.deepEqual(musicGrid.children, music);
});

test('playlist runtime, proportional segments, genre ranking and track credits', () => {
  const {elements} = fixture(undefined, true, {detailPlaylist: [
    {url: 'https://example.test/a', duration: '233', tags: ['music', 'dub', 'house'],
     artist: 'A', album: 'B', released: '2025-09-30'},
    {url: 'https://example.test/b', duration: 3400, tags: ['house']}
  ]});
  assert.equal(elements.playlistRuntime.textContent, 'Runtime // 01:00:33');
  assert.deepEqual(elements.playlistTimeline.children.map(s => s.style.flexGrow), [233, 3400]);
  assert.deepEqual(elements.playlistGenres.children.map(s => s.textContent), ['house', 'dub']);
  const [image, info] = elements.playlistTrackGrid.children[0].children[0].children;
  assert.equal(image.children[1].textContent, '#01');
  assert.equal(image.children[2].textContent, '03:53');
  assert.deepEqual(info.children[1].children.map(s => s.textContent), ['Artist', 'A']);
  assert.deepEqual(info.children[2].children.map(s => s.textContent), ['Album', 'B']);
  assert.equal(info.children[3].textContent, 'Rel // 2025.09.30');
});

test('homepage track shows playlist metadata and keeps the artwork play button', () => {
  const song = track(1, 'Artist A');
  song.tags.push(['album', 'Album B'], ['duration', '233'], ['released', '2025-09-30'],
    ['image', 'https://example.test/cover.jpg'], ['t', 'music'], ['t', 'Dub'], ['t', 'dub']);
  const {musicGrid} = fixture([song]);
  const [image, info, tags] = musicGrid.children[0].children[0].children;
  const [button, duration] = image.children;
  assert.equal(button.children[0].src, 'https://example.test/cover.jpg');
  assert.equal(button.children[1].children[0].textContent, '▶');
  assert.equal(duration.textContent, '03:53');
  assert.deepEqual(info.children[1].children.map(s => s.textContent), ['Artist', 'Artist A']);
  assert.deepEqual(info.children[2].children.map(s => s.textContent), ['Album', 'Album B']);
  assert.equal(info.children[3].textContent, 'Rel // 2025.09.30');
  assert.deepEqual(tags.children.map(s => s.children[0].textContent), ['dub']);
});

test('music pagination appends without repeats, and Latest restores the first batch', () => {
  const {musicGrid, elements} = fixture(Array.from({length: 7}, (_, i) => track(i + 1, 'Artist')));
  const first = musicGrid.children[0];
  elements.musicMore.fire('click');
  assert.equal(musicGrid.children[0], first);
  assert.equal(musicGrid.children.length, 6);
  elements.musicMore.fire('click');
  assert.equal(elements.musicMore.hidden, true);
  elements.musicShuffle.fire('click');
  assert.equal(elements.musicMore.hidden, false);
  elements.musicMore.fire('click');
  elements.musicMore.fire('click');
  assert.equal(new Set(cardTitles(musicGrid)).size, 7);
  elements.musicLatest.fire('click');
  assert.deepEqual(cardTitles(musicGrid), ['Track 7','Track 6','Track 5']);
});
