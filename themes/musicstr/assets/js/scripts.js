// @license magnet:?xt=urn:btih:1f739d935676111cfff4b4693e3816e664797050&dn=gpl-3.0.txt GPL-3.0
/*! SPDX-License-Identifier: GPL-3.0-or-later */
// ============================================
// 1. UTILITY FUNCTIONS
// ============================================

// Fisher-Yates shuffle
function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// ============================================
// 2. PHOTO LIGHTBOX
// ============================================

let allPicturesArray = [];
let currentPhotoIndex = 0;

function openPhotoLightbox(index) {
  const lightbox = document.getElementById('customLightbox');
  const lightboxImage = document.getElementById('lightboxImage');
  const lightboxCaption = document.getElementById('lightboxCaption');
  const lightboxMeta = document.getElementById('lightboxMeta');
  const lightboxCounter = document.getElementById('lightboxCounter');

  if (!lightbox || !lightboxImage || allPicturesArray.length === 0) return;

  if (index < 0) index = allPicturesArray.length - 1;
  if (index >= allPicturesArray.length) index = 0;
  currentPhotoIndex = index;

  const photo = allPicturesArray[currentPhotoIndex];
  lightboxImage.src = photo.url;
  lightboxImage.alt = photo.alt;
  renderPhotoCaption(lightboxCaption, photo);

  let metaText = '';
  const date = new Date(photo.created_at * 1000);
  const dateStr = date.toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric'
  });
  if (dateStr) metaText += `📅 ${dateStr}`;

  lightboxMeta.textContent = metaText || '📅 No date available';
  lightboxCounter.textContent = `${currentPhotoIndex + 1} / ${allPicturesArray.length}`;

  if (!lightbox.open) lightbox.showModal();
}

function prevPhoto() {
  if (allPicturesArray.length === 0) return;
  openPhotoLightbox(currentPhotoIndex - 1);
}

function nextPhoto() {
  if (allPicturesArray.length === 0) return;
  openPhotoLightbox(currentPhotoIndex + 1);
}

function initPhotoLightbox() {
  const lightbox = document.getElementById('customLightbox');
  if (!lightbox) return;

  document.getElementById('lightboxClose').addEventListener('click', () => lightbox.close());
  document.getElementById('lightboxPrev').addEventListener('click', prevPhoto);
  document.getElementById('lightboxNext').addEventListener('click', nextPhoto);

  lightbox.addEventListener('click', event => {
    if (event.target === lightbox) lightbox.close();
  });

  lightbox.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      prevPhoto();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      nextPhoto();
    }
  });
}

// ============================================
// 3. MUSIC RENDERER (homepage cards)
// ============================================

let musicCatalogue = [];

function httpMediaURL(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    // Missing or malformed sources cannot enter a playback queue.
  }
  return '';
}

function normalizeGenres(genres) {
  return [...new Set(genres.map(value => value.trim().toLowerCase())
    .filter(value => value && value !== 'music'))];
}

function normalizeMusicCatalogue(events) {
  const catalogue = [];
  const eventIds = new Set();

  for (const event of events) {
    if (event?.kind !== 36787 || !Array.isArray(event.tags)) continue;
    if (event.id && eventIds.has(event.id)) continue;

    const fields = new Map();
    const genres = [];
    let url = '';
    for (const tag of event.tags) {
      if (!Array.isArray(tag) || typeof tag[1] !== 'string') continue;
      const [key, value] = tag;
      if (key === 't') genres.push(value);
      fields.set(key, value);
      // A playable event has an absolute HTTP(S) audio URL. No network probe is needed.
      if (key === 'url' && !url) url = httpMediaURL(value);
    }
    if (!url) continue;

    if (event.id) eventIds.add(event.id);
    catalogue.push({
      id: event.id || '',
      title: fields.get('title') || 'Untitled',
      url,
      image: fields.get('image') || '',
      artist: fields.get('artist') || 'Unknown Artist',
      album: fields.get('album') || '',
      duration: parseFloat(fields.get('duration')) || 0,
      created_at: event.created_at || 0,
      infoUrl: event.infoUrl,
      content: typeof event.content === 'string' ? event.content : '',
      released: fields.get('released') || '',
      genres: normalizeGenres(genres)
    });
  }

  return catalogue.sort((a, b) => b.created_at - a.created_at);
}

function normalizePlaylistTracks(tracks) {
  const queue = [];
  for (const track of tracks) {
    const url = httpMediaURL(track?.url);
    if (!url) continue;

    const genres = [];
    if (Array.isArray(track.tags)) {
      for (const tag of track.tags) {
        if (typeof tag === 'string') genres.push(tag);
        else if (Array.isArray(tag) && tag[0] === 't' && typeof tag[1] === 'string') {
          genres.push(tag[1]);
        }
      }
    }

    queue.push({
      id: track.id || '',
      title: track.title || 'Untitled',
      url,
      image: track.image || '',
      artist: track.artist || 'Unknown Artist',
      album: track.album || '',
      duration: parseFloat(track.duration) || 0,
      content: typeof track.content === 'string' ? track.content : '',
      released: typeof track.released === 'string' ? track.released : '',
      genres: normalizeGenres(genres)
    });
  }
  return queue;
}

function addMusicElement(parent, tag, className = '', text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function renderPlaylistSummary(queue) {
  const count = document.getElementById('playlistCount');
  count.textContent = String(queue.length).padStart(2, '0') + (queue.length === 1 ? ' track' : ' tracks');

  const frequencies = new Map();
  for (const track of queue) {
    for (const genre of track.genres) frequencies.set(genre, (frequencies.get(genre) || 0) + 1);
  }
  const genres = document.getElementById('playlistGenres');
  for (const [genre] of [...frequencies].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    addMusicElement(genres, 'span', 'tag', genre);
  }

  if (!queue.length || queue.some(track => !Number.isFinite(track.duration) || track.duration <= 0)) return;
  const total = queue.reduce((sum, track) => sum + track.duration, 0);
  const runtime = document.getElementById('playlistRuntime');
  runtime.textContent = 'Runtime // ' + String(Math.floor(total / 3600)).padStart(2, '0')
    + ':' + formatTime(total % 3600).padStart(5, '0');
  runtime.hidden = false;
  const timeline = document.getElementById('playlistTimeline');
  for (const track of queue) {
    const segment = addMusicElement(timeline, 'span');
    segment.style.flexGrow = track.duration;
    segment.title = track.title + ' · ' + formatTime(track.duration);
  }
}

function appendMusicTracks(container, queue, indexes = Array.from(queue.keys()), onSelect) {
  if (indexes.length === 0) {
    container.textContent = 'No playable tracks available.';
    return;
  }

  const frontend = onSelect ? httpMediaURL(container.dataset.nostrFrontend).replace(/\/+$/, '') : '';
  for (const index of indexes) {
    const track = queue[index];
    const card = addMusicElement(container, 'div', 'music-card clickable');
    const inner = addMusicElement(card, 'div', 'music-card-inner');
    const imageWrapper = addMusicElement(inner, 'div', 'music-image-wrapper');
    const playButton = addMusicElement(imageWrapper, 'button', 'photo-trigger');
    playButton.type = 'button';
    playButton.setAttribute('aria-label', `Play ${track.title} by ${track.artist}`);
    if (!onSelect) playButton.setAttribute('aria-haspopup', 'dialog');
    if (track.image) {
      const image = addMusicElement(playButton, 'img', 'music-image');
      image.src = track.image;
      image.alt = '';
      image.loading = 'lazy';
    } else {
      addMusicElement(playButton, 'span', 'music-image');
    }
    const overlay = addMusicElement(playButton, 'span', 'music-play-overlay');
    overlay.setAttribute('aria-hidden', 'true');
    addMusicElement(overlay, 'span', 'music-play-btn', '▶');

    if (container === document.getElementById('playlistTrackGrid')) {
      addMusicElement(imageWrapper, 'span', 'track-position', '#' + String(index + 1).padStart(2, '0'));
    }
    if (track.duration > 0) {
      addMusicElement(imageWrapper, 'span', 'track-duration', formatTime(track.duration).padStart(5, '0'));
    }

    const info = addMusicElement(inner, 'div', 'music-info-header');
    addMusicElement(info, 'h4', '', track.title);
    for (const [label, value] of [['Artist', track.artist], ['Album', track.album]]) {
      if (!value) continue;
      const row = addMusicElement(info, 'p', 'music-' + label.toLowerCase());
      addMusicElement(row, 'span', 'track-label', label);
      addMusicElement(row, 'span', '', value);
    }
    if (track.released) {
      addMusicElement(info, 'p', 'track-release', 'Rel // ' + track.released.replaceAll('-', '.'));
    }

    if (track.genres.length > 0) {
      const tags = addMusicElement(inner, 'div', 'music-tags');
      for (const genre of track.genres) {
        addMusicElement(addMusicElement(tags, 'span', 'tag'), 'span', '', genre);
      }
    }

    appendTrackInfo(inner, track);

    if (onSelect) {
      const actions = addMusicElement(inner, 'div', 'track-actions');
      eventActions(actions, frontend, track.id, {audioUrl: track.url});
    }

    card.addEventListener('click', event => {
      if (event.target.closest('.lyrics-toggle, .lyrics, .track-actions')) return;
      if (onSelect) onSelect(index);
      else openMusicLightbox(index, queue, playButton);
    });
  }
}

function appendTrackInfo(container, track) {
  if (!track.content && !track.infoUrl) return;
  const toggle = addMusicElement(container, 'button', 'lyrics-toggle');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  const label = addMusicElement(toggle, 'span', '', 'Show Info');
  const lyrics = addMusicElement(container, 'div', 'lyrics', track.content);
  lyrics.hidden = true;
  toggle.addEventListener('click', async () => {
    lyrics.hidden = !lyrics.hidden;
    toggle.setAttribute('aria-expanded', String(!lyrics.hidden));
    label.textContent = lyrics.hidden ? 'Show Info' : 'Hide Info';
    if (lyrics.hidden || !track.infoUrl) return;
    lyrics.textContent = 'Loading…';
    try {
      const response = await fetch(track.infoUrl);
      if (!response.ok) throw new Error();
      lyrics.textContent = await response.text();
    } catch {
      lyrics.textContent = 'Track info unavailable. Close and reopen to retry.';
    }
  });
}

// ============================================
// 4. PICTURES RENDERER
// ============================================

function normalizePictures(events) {
  const pictures = [];
  for (const event of events) {
    for (const tag of event.tags || []) {
      if (tag[0] !== 'imeta') continue;
      const fields = tag.filter(value => typeof value === 'string');
      const url = httpMediaURL(fields.find(value => value.startsWith('url '))?.slice(4));
      if (!url) continue;
      const alt = fields.find(value => value.startsWith('alt '))?.slice(4).trim();
      const content = event.content?.trim() || '';
      pictures.push({url, alt: alt || content, caption: content || alt, created_at: event.created_at || 0});
    }
  }
  return pictures.sort((a, b) => b.created_at - a.created_at);
}

function initPhotoCatalogue(events) {
  const grid = document.getElementById('photoGrid');
  if (!grid) return;
  initCatalogue('photo', grid, normalizePictures(events), 6, (batch, order) => {
    allPicturesArray = order;
    appendPictures(grid, batch);
  });
}

function renderPhotoCaption(element, picture) {
  const frontend = httpMediaURL(document.getElementById('photoGrid').dataset.nostrFrontend).replace(/\/+$/, '');
  const text = picture.caption || picture.alt;
  element.textContent = text;
  if (!frontend) return;
  const parts = nostrReferenceParts(normalizeCaptionKeys(text), frontend, true);
  if (parts.length) element.replaceChildren(...parts);
}

function appendPictures(container, pictures) {
  pictures.forEach(picture => {
    const item = document.createElement('div');
    item.className = 'photo-item';

    const date = new Date(picture.created_at * 1000);
    const dateStr = date.toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric'
    });

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'photo-trigger';
    trigger.setAttribute('aria-label', picture.alt ? `View photo: ${picture.alt}` : 'View photo');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', () => openPhotoLightbox(allPicturesArray.indexOf(picture)));

    const image = document.createElement('img');
    image.src = picture.url;
    image.alt = '';
    image.loading = 'lazy';
    trigger.appendChild(image);

    item.append(trigger);
    if (picture.caption) {
      const caption = document.createElement('div');
      caption.className = 'photo-caption';
      renderPhotoCaption(caption, picture);
      item.append(caption);
    }
    const timestamp = document.createElement('div');
    timestamp.className = 'photo-date';
    timestamp.textContent = dateStr;
    item.append(timestamp);
    container.appendChild(item);
  });
}

// ============================================
// 5. VIDEOS RENDERER
// ============================================

// Decode the BlurHash cosine coefficients into a small, locally generated PNG.
function videoPreview(hash, portrait) {
  if (!hash || hash.length < 6 || hash.length > 166) return;
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
  const digits = Array.from(hash, c => alphabet.indexOf(c));
  const nx = digits[0] % 9 + 1;
  const ny = Math.floor(digits[0] / 9) + 1;
  if (digits.includes(-1) || ny > 9 || hash.length !== 4 + 2 * nx * ny) return;

  const dc = digits.slice(2, 6).reduce((n, d) => n * 83 + d, 0);
  if (dc > 0xffffff) return;
  const rgb = [dc >> 16, (dc >> 8) & 255, dc & 255];
  const colors = [rgb.map(channel => {
    const v = channel / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  })];
  const scale = (digits[1] + 1) / 166;
  for (let i = 6; i < digits.length; i += 2) {
    const value = digits[i] * 83 + digits[i + 1];
    if (value >= 19 ** 3) return;
    colors.push([361, 19, 1].map(divisor => {
      const v = (Math.floor(value / divisor) % 19 - 9) / 9;
      return v * Math.abs(v) * scale;
    }));
  }

  const canvas = document.createElement('canvas');
  const width = canvas.width = portrait ? 27 : 48;
  const height = canvas.height = portrait ? 48 : 27;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;
  const pixels = ctx.createImageData(width, height);
  const basis = (length, count) => Array.from({length}, (_, p) =>
    Array.from({length: count}, (_, i) => Math.cos(Math.PI * p * i / length)));
  const xs = basis(width, nx);
  const ys = basis(height, ny);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      for (let i = 0; i < colors.length; i++) {
        const weight = xs[x][i % nx] * ys[y][Math.floor(i / nx)];
        for (let c = 0; c < 3; c++) sum[c] += colors[i][c] * weight;
      }
      const offset = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = sum[c];
        pixels.data[offset + c] = 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
      }
      pixels.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL();
}

function videoLink(label, href) {
  const link = document.createElement('a');
  link.href = href;
  link.textContent = label;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function initArticles(root) {
  root.querySelectorAll('.article-interactions').forEach(article => {
    const frontend = httpMediaURL(article.closest('article').dataset.articleFrontend).replace(/\/+$/, '');
    eventActions(article.querySelector('.article-actions'), frontend, article.dataset.id,
      {boost: true, article});
  });
  root.querySelectorAll('[data-article-frontend]').forEach(linkArticleReferences);
}

function initWeblog() {
  const older = document.getElementById('olderPosts');
  if (!older || !('IntersectionObserver' in window)) return;
  const grid = document.querySelector('#weblog .blog-grid');
  const observer = new IntersectionObserver(async entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    const href = older.href;
    older.textContent = 'Loading older posts…';
    try {
      const response = await fetch(href);
      if (!response.ok) throw new Error('Archive request failed');
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const cards = page.querySelectorAll('#weblog .blog-grid > .blog-card');
      if (!cards.length) throw new Error('Missing archive cards');
      initArticles(page);
      grid.append(...cards);
      const next = page.getElementById('olderPosts');
      if (!next) {
        older.parentElement.remove();
        return;
      }
      older.href = new URL(next.getAttribute('href'), response.url).href;
      observer.observe(older);
    } catch {
      // Keep the existing link usable for manual navigation on failure.
    } finally {
      older.textContent = 'Older posts →';
    }
  }, {rootMargin: '0px 0px 400px'});
  observer.observe(older);
}

function articleReferenceURL(token, frontend) {
  if (/^nostr:(?:npub1|nprofile1|nevent1)[a-z0-9]+$/i.test(token)) {
    return frontend + '/' + token.slice(6);
  }
  if (token.startsWith('#')) return frontend + '/search?t=notes&q=' + encodeURIComponent(token);
  return '';
}

function markdownTextNodes(body) {
  // Work on text nodes so Markdown markup, code and existing links stay intact.
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    if (!walker.currentNode.parentElement.closest('a, code, pre, kbd, samp, script, style')) {
      nodes.push(walker.currentNode);
    }
  }
  return nodes;
}

function linkProfileBio(bio) {
  const frontend = httpMediaURL(bio.dataset.frontend).replace(/\/+$/, '');
  if (!frontend) return;
  linkMarkdownCaptions(bio, frontend, {profilesOnly: true});
}

function linkMarkdownCaptions(body, frontend, options) {
  for (const node of markdownTextNodes(body)) {
    if (options?.profilesOnly && !/npub1/i.test(node.data)) continue;
    const fragment = document.createDocumentFragment();
    renderCaption(fragment, node.data, frontend, options);
    node.replaceWith(fragment);
  }
}

function initMarkdownMedia(media) {
  const mirrors = new Set([media.dataset.originalSrc, ...(window.blossomAlternates?.(media.src) || [])]);
  mirrors.delete(media.src);
  const urls = mirrors.values();
  media.addEventListener('error', () => {
    const next = urls.next();
    if (!next.done) media.src = next.value;
  });
}

function linkArticleReferences(section) {
  const frontend = httpMediaURL(section.dataset.articleFrontend).replace(/\/+$/, '');
  for (const body of section.querySelectorAll('.blog-full-content, .blog-description')) {
    body.querySelectorAll('audio, video').forEach(initMarkdownMedia);
    if (frontend) {
      for (const link of body.querySelectorAll('a[href^="nostr:" i]')) {
        const url = articleReferenceURL(link.getAttribute('href'), frontend);
        if (url) link.href = url;
      }
    }
    linkMarkdownCaptions(body, frontend);
  }
}

function nostrReferenceParts(text, frontend, compact = false) {
  const tokens = /https?:\/\/[^\s<>]+|\bnostr:(?:npub1|nevent1)[a-z0-9]+|(?<![\p{L}\p{N}_/#])#[\p{L}\p{M}\p{N}_]+/giu;
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    const token = match[0];
    const url = articleReferenceURL(token, frontend);
    if (!url) continue;
    const link = document.createElement('a');
    link.href = url;
    link.textContent = token;
    if (compact && !token.startsWith('#')) {
      const key = token.slice(6);
      link.title = token;
      link.textContent = key.length > 18 ? key.slice(0, 10) + '…' + key.slice(-5) : key;
    }
    parts.push(text.slice(start, match.index), link);
    start = match.index + token.length;
  }
  if (parts.length) parts.push(text.slice(start));
  return parts;
}

// Let both caption renderers handle bare public keys like explicit Nostr mentions.
// Consume URLs whole so a profile link's path or query is never rewritten.
function normalizeCaptionKeys(text) {
  return text.replace(/https?:\/\/[^\s<>"']+|(?<!nostr:)(?<![\p{L}\p{N}_/#])npub1[023456789acdefghjklmnpqrstuvwxyz]{58}(?![\p{L}\p{N}_])/giu,
    token => /^npub1/i.test(token) ? 'nostr:' + token.toLowerCase() : token);
}

function renderCaption(caption, text, frontend, {profilesOnly = false} = {}) {
  if (frontend) text = normalizeCaptionKeys(text);
  const tokens = /https?:\/\/[^\s<>"']+|nostr:(?:npub1|nprofile1|nevent1)[a-z0-9]+|#[\p{L}\p{N}_]+/gu;
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    const token = match[0].replace(/[.,!?;:)]+$/, '');
    if (profilesOnly && !token.startsWith('nostr:npub1')) continue;
    let label = token;
    let href = httpMediaURL(token);
    if (frontend && token.startsWith('nostr:nevent1')) {
      href = articleReferenceURL(token, frontend);
      label = 'Quoted note ↗';
    } else if (frontend && token.startsWith('nostr:')) {
      const key = token.slice(6);
      href = frontend + '/users/' + key;
      label = '@' + key.slice(0, 10) + '…' + key.slice(-5);
    } else if (frontend && token.startsWith('#')) {
      href = frontend + '/search?t=notes&q=' + encodeURIComponent(token);
    }
    if (!href) continue;
    caption.append(text.slice(start, match.index), videoLink(label, href));
    start = match.index + token.length;
  }
  if (start) caption.append(text.slice(start));
  else caption.textContent = text;
}

// NIP-19 nevent with just the event ID (type 0, 32 bytes), encoded as Bech32.
function encodeNevent(id) {
  if (!/^[a-f0-9]{64}$/i.test(id)) return '';
  const bits = '0000000000100000' + Array.from(id, hex =>
    parseInt(hex, 16).toString(2).padStart(4, '0')).join('') + '000';
  const words = bits.match(/.{5}/g).map(word => parseInt(word, 2));
  const prefix = Array.from('nevent', c => c.charCodeAt(0));
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let check = 1;
  for (const word of [...prefix.map(c => c >> 5), 0, ...prefix.map(c => c & 31), ...words, 0,0,0,0,0,0]) {
    const high = check >> 25;
    check = ((check & 0x1ffffff) << 5) ^ word;
    generators.forEach((g, i) => { if (high & (1 << i)) check ^= g; });
  }
  check ^= 1;
  for (let shift = 25; shift >= 0; shift -= 5) words.push((check >> shift) & 31);
  return 'nevent1' + words.map(n => 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'[n]).join('');
}

function videoActionIcon(control, label, path) {
  control.title = label;
  control.setAttribute('aria-label', label);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(svg.namespaceURI, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  control.append(svg);
  return control;
}

function eventActions(info, frontend, id, {url, audioUrl, boost = false, article} = {}) {
  const nevent = encodeNevent(id);
  const note = frontend && nevent ? frontend + '/' + nevent : '';
  if (!note && !url && !audioUrl && !article) return;
  const actions = document.createElement('div');
  actions.className = 'video-actions';
  if (note) {
    const reply = videoActionIcon(videoLink('', note), article || audioUrl ? 'Reply on Nostr' : 'Comment on Nostr',
      'M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.5-4.5A9 9 0 1 1 21 11.5Z');
    if (article) {
      const group = document.createElement('div');
      reply.className = 'support-button';
      const label = document.createElement('span');
      label.textContent = 'Reply';
      group.append(reply, label);
      article.querySelector('.article-buttons').prepend(group);
      article.querySelector('p').hidden = false;
    } else actions.append(reply);
  }
  if (boost && note) actions.append(videoActionIcon(videoLink('', note), 'Boost on Nostr',
    'M3 11V8a2 2 0 0 1 2-2h15m-4-4 4 4-4 4M21 13v3a2 2 0 0 1-2 2H4m4-4-4 4 4 4'));
  const share = document.createElement('button');
  videoActionIcon(share, 'Share', 'M21 10 13 3v4C6 7 3 12 3 20c2-5 5-7 10-7v4Z');
  share.setAttribute('aria-expanded', 'false');
  actions.append(share);
  if (url) {
    const download = videoActionIcon(videoLink('', url), 'Download',
      'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4');
    const progress = document.createElement('span');
    progress.className = 'video-progress';
    progress.setAttribute('role', 'status');
    download.append(progress);
    download.download = '';
    // Cross-origin media needs a local blob for browsers to honor download.
    download.addEventListener('click', async event => {
      if (!download.hasAttribute('download') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (download.hasAttribute('aria-busy')) return;
      download.setAttribute('aria-busy', 'true');
      progress.textContent = 'Saving…';
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Download failed');
        const blob = await response.blob();
        const local = document.createElement('a');
        local.href = URL.createObjectURL(blob);
        const extension = new URL(url).pathname.match(/\.(mp4|webm|mov|m4v|ogv)$/i)?.[1];
        local.download = (nevent ? id : 'video') + (extension ? '.' + extension : '');
        local.click();
        setTimeout(() => URL.revokeObjectURL(local.href), 60000);
        progress.textContent = '';
      } catch {
        progress.textContent = 'Open video to save';
        download.title = progress.textContent;
        download.setAttribute('aria-label', progress.textContent);
        download.removeAttribute('download');
      } finally {
        download.removeAttribute('aria-busy');
      }
    });
    actions.append(download);
  }
  const options = document.createElement('div');
  options.className = 'video-share';
  options.hidden = true;
  share.addEventListener('click', () => {
    options.hidden = !options.hidden;
    share.setAttribute('aria-expanded', String(!options.hidden));
  });
  info.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !options.hidden) {
      event.preventDefault();
      share.click();
      share.focus();
    }
  });
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  function option(label, click) {
    const button = document.createElement('button');
    button.textContent = label;
    button.addEventListener('click', click);
    options.append(button);
  }
  function copy(label, value) {
    option(label, async () => {
      try {
        await navigator.clipboard.writeText(value);
        status.textContent = 'Copied!';
      } catch {
        window.prompt('Copy this link', value);
      }
    });
  }
  if (article) copy('Copy article link', article.dataset.url);
  if (note) copy('Copy post link', note);
  if (nevent) copy('Copy Nostr reference', 'nostr:' + nevent);
  if (url) copy('Copy video URL', url);
  if (audioUrl) copy('Copy audio URL', audioUrl);
  if (window.navigator?.share) option('Share via…', async () => {
    try { await navigator.share({url: article?.dataset.url || note || audioUrl || url}); }
    catch (error) { if (error.name !== 'AbortError') status.textContent = 'Could not share. Try copying the link.'; }
  });
  options.append(status);
  info.append(actions, options);
  return note;
}

function videoEntry(event) {
  const fields = new Map();
  for (const tag of event.tags || []) {
    if (!Array.isArray(tag) || tag[0] !== 'imeta') continue;
    const entries = tag.slice(1).filter(value => typeof value === 'string');
    // Older events may put all the imeta fields in one string.
    const metadata = entries.length === 1
      ? entries[0].split(/\s+(?=(?:url|m|alt|dim|blurhash|size|x)\s)/)
      : entries;
    for (const entry of metadata) {
      const separator = entry.indexOf(' ');
      if (separator > 0) fields.set(entry.slice(0, separator), entry.slice(separator + 1));
    }
  }
  const dimensions = fields.get('dim')?.match(/^(\d+)x(\d+)$/);
  return {
    event, fields,
    width: Number(dimensions?.[1]),
    height: Number(dimensions?.[2]),
    url: httpMediaURL(fields.get('url')),
    type: fields.get('m') || 'video/mp4',
    caption: String(fields.get('alt') || event.content || '')
  };
}

function initVideoLightbox(grid) {
  const dialog = document.getElementById('videoLightbox');
  const player = document.getElementById('videoPlayer');
  const previous = document.getElementById('videoPrev');
  const next = document.getElementById('videoNext');
  const stage = document.getElementById('videoStage');
  const details = document.getElementById('videoDetails');
  const hint = document.getElementById('videoSwipeHint');
  const counter = document.getElementById('videoCounter');
  const status = document.getElementById('videoStatus');
  let queue = [];
  let index = 0;
  let trigger;
  let touch;

  function stop() {
    player.pause();
    player.replaceChildren();
    player.load();
    touch = null;
  }

  function play() {
    player.play().catch(error => {
      if (error.name === 'NotAllowedError') status.textContent = 'Press play to start.';
    });
  }

  function show(position) {
    index = (position + queue.length) % queue.length;
    const clip = queue[index];
    player.pause();
    player.replaceChildren();
    status.textContent = '';
    stage.dataset.portrait = String(clip.height > clip.width);
    setVideoPoster(stage, clip, grid.dataset.poster);
    if (details.contains(document.activeElement)) player.focus();
    details.replaceChildren(videoInfo(clip, grid, true));
    counter.textContent = (index + 1) + ' / ' + queue.length;
    hint.hidden = previous.hidden = next.hidden = queue.length < 2;
    const urls = [clip.url, ...(window.blossomAlternates?.(clip.url) || [])];
    for (const url of urls) {
      const source = document.createElement('source');
      source.src = url;
      source.type = clip.type;
      player.append(source);
      if (url === urls.at(-1)) source.addEventListener('error', () => {
        if (source.parentNode === player) status.textContent = 'Video unavailable.';
      });
    }
    player.load();
    if (!dialog.open) dialog.showModal();
    play();
  }

  function close() {
    stop();
    dialog.close();
    trigger?.focus({preventScroll: true});
  }

  player.addEventListener('loadedmetadata', () => {
    stage.dataset.portrait = String(player.videoHeight > player.videoWidth);
  });
  player.addEventListener('play', pauseMusic);
  player.addEventListener('error', () => { status.textContent = 'Video unavailable.'; });
  previous.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  document.getElementById('videoClose').addEventListener('click', close);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open && player.children.length) stop();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || document.fullscreenElement) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (queue.length > 1) show(index + (event.key === 'ArrowLeft' ? -1 : 1));
    } else if (event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (!event.repeat) player.paused ? play() : player.pause();
    }
  });

  dialog.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? event.touches[0] : null;
    if (event.target?.closest('button, a, .video-caption, .video-share')) touch = null;
    // Leave the native transport bar available for seeking and volume.
    if (touch && event.target === player && touch.clientY > player.getBoundingClientRect().bottom - 64) touch = null;
  }, {passive: true});
  dialog.addEventListener('touchcancel', () => { touch = null; });
  dialog.addEventListener('touchend', event => {
    if (!touch || queue.length < 2) return;
    const dx = event.changedTouches[0].clientX - touch.clientX;
    const dy = event.changedTouches[0].clientY - touch.clientY;
    touch = null;
    const vertical = Math.abs(dy) > Math.abs(dx);
    const distance = vertical ? dy : dx;
    if (Math.abs(distance) < 60 || Math.abs(distance) < 1.5 * Math.abs(vertical ? dx : dy)) return;
    event.preventDefault();
    show(index + (distance < 0 ? 1 : -1));
  }, {passive: false});

  return (order, clip, button) => {
    queue = order.filter(entry => entry.url);
    trigger = button;
    show(queue.indexOf(clip));
  };
}

function initVideoCatalogue(events) {
  const grid = document.getElementById('videoGrid');
  if (!grid) return;
  const newest = [...events].sort((a, b) => b.created_at - a.created_at).map(videoEntry);
  const open = initVideoLightbox(grid);
  initCatalogue('video', grid, newest, 2, (batch, order) => {
    appendVideoCards(grid, batch, (clip, button) => open(order, clip, button));
  });
}

function setVideoPoster(item, clip, fallback) {
  if (!clip.poster) {
    try {
      clip.poster = videoPreview(clip.fields.get('blurhash'), clip.height > clip.width);
    } catch {
      // Privacy settings can block canvas export. Keep the static poster.
    }
  }
  item.style.setProperty('--video-poster', 'url("' + (clip.poster || fallback) + '")');
}

function videoInfo(clip, container, inDialog = false) {
  const {event, fields, url} = clip;
  const frontend = httpMediaURL(container.dataset.nostrFrontend).replace(/\/+$/, '');
  const info = document.createElement('div');
  info.className = 'video-info';
  const caption = document.createElement('p');
  caption.className = 'video-caption';
  if (inDialog) caption.id = 'videoCaption';
  renderCaption(caption, clip.caption, frontend);
  const meta = document.createElement('div');
  meta.className = 'video-meta';

  const published = new Date(event.created_at * 1000);
  if (Number.isFinite(published.getTime())) {
    const date = document.createElement('time');
    date.dateTime = published.toISOString();
    date.title = published.toLocaleString();
    const seconds = (published - Date.now()) / 1000;
    const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
    const [unit, duration] = units.find(([, n]) => Math.abs(seconds) >= n) || ['second', 1];
    date.textContent = new Intl.RelativeTimeFormat('en', {numeric: 'auto'}).format(Math.trunc(seconds / duration), unit);
    meta.append(date);
  }
  const bytes = Number(fields.get('size'));
  if (Number.isSafeInteger(bytes) && bytes > 0) {
    const size = document.createElement('span');
    size.textContent = bytes >= 1e6 ? (bytes / 1e6).toFixed(1) + ' MB' : Math.ceil(bytes / 1000) + ' KB';
    meta.append(size);
  }
  info.append(caption, meta);
  eventActions(info, frontend, event.id, {url});
  return info;
}

function appendVideoCards(container, selected, open) {
  selected.forEach(clip => {
    const {width, height, url} = clip;
    const item = document.createElement('div');
    item.className = 'video-item';

    if (url) {
      const play = document.createElement('button');
      play.className = 'video-play';
      play.setAttribute('aria-label', clip.caption ? 'Play video: ' + clip.caption : 'Play video');
      play.setAttribute('aria-haspopup', 'dialog');
      if (width && height) play.style.aspectRatio = width + ' / ' + height;
      setVideoPoster(item, clip, container.dataset.poster);
      play.addEventListener('click', () => open(clip, play));
      item.append(play);
    }

    item.appendChild(videoInfo(clip, container));
    container.appendChild(item);
  });
}

// ============================================
// 6. MUSIC LIGHTBOX
// ============================================

let musicPlayer = null;
let homePlayer;
let musicTrigger;

function openMusicLightbox(index, queue, trigger) {
  const dialog = document.getElementById('musicLightbox');
  musicTrigger = trigger || document.activeElement;
  dialog.showModal();
  // Build text rows once, on first use. Reuse the catalogue behind the cards.
  homePlayer ??= createPlaylistPlayer(queue);
  homePlayer.start(index);
}

function releaseMusicPlayer() {
  if (!musicPlayer) return;
  const previous = musicPlayer;
  musicPlayer = null;
  previous.pause();
  previous.removeAttribute('src');
  previous.load();
}

function resetProgress(track, seek, currentTimeEl, durationDisplay) {
  seek.disabled = true;
  seek.max = 0;
  seek.value = 0;
  seek.setAttribute('aria-valuetext', '0:00');
  currentTimeEl.textContent = '0:00';
  durationDisplay.textContent = track.duration ? formatTime(track.duration) : '0:00';
}

function startTrackAudio(track, seek, currentTimeEl, durationDisplay, onEnded, onError) {
  resetProgress(track, seek, currentTimeEl, durationDisplay);

  const player = new Audio(track.url);
  musicPlayer = player;
  const mirrors = window.blossomAlternates?.(track.url) || [];
  player.addEventListener('error', () => {
    if (musicPlayer !== player) return;
    if (!mirrors.length) {
      onError?.();
      return;
    }
    player.src = mirrors.shift();
    playMusic();
  });
  player.preload = 'metadata';

  player.addEventListener('loadedmetadata', () => {
    if (musicPlayer !== player) return;
    durationDisplay.textContent = formatTime(player.duration);
    if (Number.isFinite(player.duration) && player.duration > 0) {
      seek.max = player.duration;
      seek.disabled = false;
    }
  });
  player.addEventListener('ended', () => {
    if (musicPlayer === player) onEnded();
  });
  player.addEventListener('timeupdate', () => {
    if (musicPlayer !== player) return;
    if (Number.isFinite(player.duration) && player.duration > 0) {
      seek.value = player.currentTime;
      seek.style.setProperty('--played', (player.currentTime / player.duration) * 100 + '%');
    }
    const currentTime = formatTime(player.currentTime);
    seek.setAttribute('aria-valuetext', currentTime);
    currentTimeEl.textContent = currentTime;
  });

  playMusic();
  return player;
}

function playMusic() {
  musicPlayer?.play().catch(e => console.log('Playback prevented:', e));
}

function pauseMusic() {
  musicPlayer?.pause();
}

function toggleMusic() {
  if (!musicPlayer) return;
  musicPlayer.paused ? playMusic() : pauseMusic();
}

function closeMusicLightbox() {
  const lightbox = document.getElementById('musicLightbox');
  if (!lightbox?.open) return;
  releaseMusicPlayer();
  homePlayer.stop();
  lightbox.close();
  musicTrigger?.focus();
  musicTrigger = null;
}

function initMusicLightbox() {
  const lightbox = document.getElementById('musicLightbox');
  if (!lightbox) return;

  const close = document.getElementById('musicLightboxClose');
  const seek = document.getElementById('playlistSeek');

  close.addEventListener('click', closeMusicLightbox);
  lightbox.addEventListener('cancel', event => {
    event.preventDefault();
    closeMusicLightbox();
  });
  lightbox.addEventListener('click', event => {
    if (event.target === lightbox) closeMusicLightbox();
  });

  lightbox.addEventListener('keydown', event => {
    if (event.target === seek) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      homePlayer.previous();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      homePlayer.next();
    } else if (event.key === ' ' && !event.target.closest('button, a, input, textarea')) {
      event.preventDefault();
      toggleMusic();
    }
  });
}

// ============================================
// 7. HOMEPAGE CATALOGUES
// ============================================

function initCatalogue(id, grid, newest, batchSize, appendBatch) {
  const controls = document.getElementById(id + 'Order');
  const latest = document.getElementById(id + 'Latest');
  const shuffle = document.getElementById(id + 'Shuffle');
  const more = document.getElementById(id + 'More');
  let order = newest;
  let shown = 0;

  function showNext() {
    const start = shown;
    const batch = order.slice(start, start + batchSize);
    appendBatch(batch, order);
    shown += batch.length;
    more.hidden = shown >= order.length;
    if (start && batch.length) {
      const first = grid.children[start];
      first.tabIndex = -1;
      first.focus({preventScroll: true});
      first.scrollIntoView({block: 'start'});
    }
  }

  function changeOrder(randomize) {
    order = randomize ? shuffleArray(newest) : newest;
    shown = 0;
    latest.setAttribute('aria-pressed', String(!randomize));
    shuffle.setAttribute('aria-pressed', String(randomize));
    grid.replaceChildren();
    showNext();
  }

  controls.hidden = newest.length < 2;
  latest.addEventListener('click', () => changeOrder(false));
  shuffle.addEventListener('click', () => changeOrder(true));
  more.addEventListener('click', showNext);
  changeOrder(false);
}

function initPlaylistCatalogue() {
  const grid = document.getElementById('homePlaylistGrid');
  if (!grid) return;
  // Reuse the date-sorted Hugo cards and their sharing listeners.
  initCatalogue('playlist', grid, Array.from(grid.children), 3, batch => {
    for (const card of batch) {
      card.hidden = false;
      grid.append(card);
    }
  });
}

function showShareFeedback(element, message = '✅ Copied!') {
  clearTimeout(element.hideTimer);
  element.textContent = message;
  element.classList.add('visible');
  element.hideTimer = setTimeout(() => element.classList.remove('visible'), 2000);
}

function initPlaylistSharing() {
  const feedback = document.getElementById('playlistShareFeedback');
  document.querySelectorAll('[data-share-playlist]').forEach(button => {
    const status = button.parentElement.querySelector('[role="status"]');
    const fallback = button.parentElement.querySelector('.playlist-share-url');

    button.addEventListener('click', async () => {
      const url = new URL(button.dataset.sharePlaylist, window.location.href).href;
      try {
        await navigator.clipboard.writeText(url);
        fallback.hidden = true;
        status.textContent = '';
        showShareFeedback(feedback);
      } catch {
        fallback.value = url;
        fallback.hidden = false;
        status.textContent = 'Copy the release link below.';
        fallback.focus();
        fallback.select();
      }
    });
  });
}

function initPlaylistPlayback() {
  const grid = document.getElementById('playlistTrackGrid');
  if (!grid) return;
  const queue = normalizePlaylistTracks(JSON.parse(grid.dataset.playlistTracks));
  createPlaylistPlayer(queue, grid);
}

function createPlaylistPlayer(queue, grid) {
  renderPlaylistSummary(queue);
  const deck = document.getElementById('playlistDeck');
  if (grid) appendMusicTracks(grid, queue, undefined, select);
  if (!queue.length) return;

  const stage = document.getElementById('playlistStage');
  const disc = document.getElementById('playlistDisc');
  const actions = document.getElementById('playlistActions');
  const frontend = httpMediaURL(actions.dataset.nostrFrontend).replace(/\/+$/, '');
  // The sticky deck can be at either edge of the viewport.
  actions.addEventListener('click', () => {
    const menu = actions.querySelector('.video-share');
    if (!menu.hidden) {
      const bounds = actions.getBoundingClientRect();
      menu.classList.toggle('open-above', bounds.top > window.innerHeight - bounds.bottom);
    }
  });
  const list = document.getElementById('playlistQueue');
  const timeline = document.getElementById('playlistTimeline');
  const toggle = document.getElementById('playlistToggle');
  const seek = document.getElementById('playlistSeek');
  const elapsed = document.getElementById('playlistElapsed');
  const duration = document.getElementById('playlistDuration');
  const error = document.getElementById('playlistError');
  let current = 0;
  let playing = false;
  const rows = queue.map((track, index) => {
    const row = addMusicElement(list, 'button', 'queue-row');
    row.type = 'button';
    row.setAttribute('aria-label', 'Play ' + track.title + ' by ' + track.artist);
    addMusicElement(row, 'span', 'queue-number', String(index + 1).padStart(2, '0'));
    addMusicElement(row, 'span', 'queue-title', track.title);
    addMusicElement(row, 'span', 'queue-time', formatTime(track.duration));
    row.addEventListener('click', () => select(index));
    return row;
  });

  function updateEntry(index, active, playing) {
    const track = queue[index];
    const card = grid?.children[index];
    for (const target of [rows[index], card, timeline.children[index]]) {
      if (target) target.setAttribute('aria-current', String(active));
    }
    const label = (playing ? 'Pause ' : 'Play ') + track.title + ' by ' + track.artist;
    rows[index].setAttribute('aria-label', label);
    if (!card) return;
    card.querySelector('.photo-trigger').setAttribute('aria-label', label);
    card.querySelector('.music-play-btn').textContent = playing ? 'Ⅱ' : '▶';
  }

  function showState(active) {
    playing = active;
    stage.setAttribute('data-playing', String(playing));
    toggle.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    updateEntry(current, true, playing);
  }

  function showTrack() {
    const track = queue[current];
    document.getElementById('playlistTitle').textContent = track.title;
    document.getElementById('playlistArtist').textContent = track.artist;
    // Replace the keyboard handler along with the previous song's links.
    actions.replaceChildren();
    const host = addMusicElement(actions, 'div', 'deck-actions');
    eventActions(host, frontend, track.id, {audioUrl: track.url});
    // Keep the disc spinning while the next song buffers.
    showState(playing);
    // Keep the queue in view without pulling a reader away from the cards.
    const row = rows[current];
    const top = row.offsetTop;
    if (top < list.scrollTop || top + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top;
    }
  }

  function start(index) {
    if (!grid && !document.getElementById('musicLightbox').open) return;
    releaseMusicPlayer();
    updateEntry(current, false, false);
    current = (index + queue.length) % queue.length;
    error.textContent = '';
    showTrack();
    const track = queue[current];
    disc.replaceChildren();
    if (track.image) {
      const cover = addMusicElement(disc, 'img', 'track-cover');
      cover.alt = track.title + ' by ' + track.artist;
      cover.addEventListener('load', () => cover.classList.add('loaded'));
      cover.addEventListener('error', () => cover.remove());
      cover.src = track.image;
    }
    if (!grid) {
      document.getElementById('musicLightboxTitle').textContent = track.title;
      document.getElementById('musicAlbum').textContent = track.album;
      const info = document.getElementById('musicInfo');
      info.replaceChildren();
      appendTrackInfo(info, track);
      const backdrop = document.getElementById('musicLightboxBg');
      backdrop.replaceChildren();
      if (track.image) {
        const image = addMusicElement(backdrop, 'img');
        image.alt = '';
        image.src = track.image;
      }
    }
    const player = startTrackAudio(track, seek, elapsed, duration, next, () => {
      error.textContent = 'Audio unavailable. Try again or skip.';
      showState(false);
    });
    seek.style.setProperty('--played', '0%');
    for (const event of ['playing', 'pause']) {
      player.addEventListener(event, () => {
        if (musicPlayer !== player || player.ended) return;
        if (!player.paused) disc.firstElementChild?.classList.add('started');
        showState(!player.paused);
      });
    }
  }

  function select(index) {
    if (index === current && musicPlayer && !musicPlayer.error) toggleMusic();
    else start(index);
  }

  function next() { start(current + 1); }
  function previous() { start(current - 1); }
  document.getElementById('playlistPrev').addEventListener('click', previous);
  document.getElementById('playlistNext').addEventListener('click', next);
  toggle.addEventListener('click', () => select(current));
  seek.addEventListener('input', () => {
    if (!musicPlayer || seek.disabled) return;
    musicPlayer.currentTime = seek.valueAsNumber;
    seek.style.setProperty('--played', (seek.valueAsNumber / seek.max) * 100 + '%');
  });
  deck.hidden = false;
  if (grid) {
    const measureDeck = () => document.documentElement.style.setProperty('--deck-height', deck.offsetHeight + 'px');
    measureDeck();
    new ResizeObserver(measureDeck).observe(deck);
    resetProgress(queue[0], seek, elapsed, duration);
    showTrack();
  }
  return {start, previous, next, stop: () => showState(false)};
}

// Use the browser's line breaks and font runs to mask the moving backdrop.
function maskHeroTitle(title) {
  if (!CSS.supports('backdrop-filter', 'blur(1px)') || !CSS.supports('mask-image', 'url("")')) return;
  title.classList.remove('glass-title');
  title.style.removeProperty('mask-image');
  const box = title.getBoundingClientRect();
  if (!box.width || !box.height) return;

  const canvas = document.createElement('canvas');
  const scale = Math.min(window.devicePixelRatio, 2);
  canvas.width = Math.ceil(box.width * scale);
  canvas.height = Math.ceil(box.height * scale);
  const ctx = canvas.getContext?.('2d');
  if (!ctx || !('fontBoundingBoxAscent' in ctx.measureText('M'))) return;
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineWidth = parseFloat(getComputedStyle(title).webkitTextStrokeWidth);
  const nodes = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    const style = getComputedStyle(node.parentElement);
    ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    let offset = 0;
    for (const glyph of node.data) {
      range.setStart(node, offset);
      offset += glyph.length;
      if (!glyph.trim()) continue;
      range.setEnd(node, offset);
      const rect = range.getBoundingClientRect();
      const metrics = ctx.measureText(glyph);
      const x = rect.left - box.left;
      const y = rect.top - box.top + (rect.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
      ctx.strokeText(glyph, x, y);
      ctx.fillText(glyph, x, y);
    }
  }
  const mask = canvas.toDataURL();
  if (!mask.startsWith('data:image/png')) return;
  title.style.maskImage = 'url(' + mask + ')';
  title.classList.add('glass-title');
}

function initHeroSlideshow(hero, pictures) {
  const slides = hero.querySelector('.hero-slides');
  const toggle = hero.querySelector('.hero-toggle');
  const banner = slides.firstElementChild;
  // Sample once per page load without changing gallery or lightbox order.
  const unique = new Set(pictures.map(photo => httpMediaURL(photo.url)).filter(Boolean));
  const urls = shuffleArray(unique).slice(0, 7);

  if (!urls.length) return;
  if (banner && banner.src === urls[0]) {
    if (urls.length === 1) return;
    urls.push(urls.shift());
  }
  if (!banner) {
    const first = new Image();
    first.alt = '';
    first.src = urls[0];
    slides.append(first);
    if (urls.length === 1) return;
  }

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rotating = urls.length > 1;
  let scrolled = window.scrollY > 0;
  let paused = rotating && motion.matches;
  let visible = false;
  let timer;
  let index = banner ? -1 : 0;
  let pending;

  function active() {
    return !paused && visible && !document.hidden;
  }

  function advance() {
    clearTimeout(timer);
    if (pending || !active()) return;
    const nextIndex = (index + 1) % urls.length;
    const next = new Image();
    pending = next;
    next.alt = '';
    next.onload = () => {
      pending = null;
      if (!active()) return;
      index = nextIndex;
      // Keep the previous photo underneath until the incoming photo has faded in.
      if (slides.childElementCount > 1) slides.firstElementChild.remove();
      slides.append(next);
      schedule();
    };
    // This preload is detached, so its errors never reach document.
    if (window.blossomAlternates) next.addEventListener('error', retryBlossomImage);
    next.onerror = () => {
      pending = null;
      index = nextIndex;
      schedule();
    };
    next.src = urls[nextIndex];
  }

  function schedule() {
    clearTimeout(timer);
    if (pending || !active() || (!rotating && index !== -1)) return;
    // Scroll can bring forward the banner transition only.
    if (index === -1 && scrolled) advance();
    else timer = setTimeout(advance, 3000);
  }

  function update() {
    schedule();
    toggle.textContent = paused ? 'Play slideshow' : 'Pause slideshow';
  }

  if (banner && !scrolled) {
    document.addEventListener('scroll', () => {
      scrolled = true;
      if (index === -1) schedule();
    }, {once: true});
  }
  if (rotating) {
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      paused = !paused;
      update();
    });
    motion.addEventListener('change', () => {
      if (motion.matches) paused = true;
      update();
    });
  }
  document.addEventListener('visibilitychange', update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(hero);
  update();
}

// ============================================
// 8. INIT
// ============================================

// Check the BOLT11 amount before handing the invoice to the wallet for validation.
function matchesInvoiceAmount(invoice, sats) {
  if (typeof invoice !== 'string' || invoice.length > 8192) return false;
  const match = /^lnbc([1-9][0-9]{0,19})([munp]?)1[02-9ac-hj-np-z]{117,}$/.exec(invoice);
  if (!match) return false;
  const picoBTC = {'': 1000000000000, m: 1000000000, u: 1000000, n: 1000, p: 1};
  return BigInt(match[1]) * BigInt(picoBTC[match[2]]) === BigInt(sats) * BigInt(10000);
}

async function supportRequest(url, signal, discovery = false) {
  const response = await fetch(url, {
    signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    redirect: discovery ? 'follow' : 'error'
  });
  if (response.redirected && new URL(response.url).protocol !== 'https:') {
    throw new Error('Insecure Lightning provider redirect');
  }
  if (!response.ok) throw new Error('Lightning request failed');
  const data = await response.json();
  if (data.status === 'ERROR') throw new Error('Lightning request declined');
  return data;
}

function supportMessages(dialog, address) {
  const panel = dialog.querySelector('.support-message');
  const notice = dialog.querySelector('.support-discovery');
  const form = panel.querySelector('form');
  const {sats, comment} = form.elements;
  const submit = form.querySelector('button');
  const wallet = form.querySelector('.support-invoice');
  const error = form.querySelector('[role="alert"]');
  let callback;
  let request;

  function resetInvoice() {
    request?.abort();
    request = null;
    wallet.hidden = true;
    wallet.removeAttribute('href');
    submit.disabled = false;
    submit.hidden = false;
    submit.textContent = 'Create invoice';
    error.textContent = '';
  }

  function resetDialog() {
    resetInvoice();
    notice.textContent = '';
    callback = null;
    panel.hidden = true;
    panel.open = false;
    form.reset();
  }

  dialog.addEventListener('close', resetDialog);
  form.addEventListener('input', resetInvoice);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!callback || submit.disabled || submit.hidden || !form.reportValidity()) return;
    const amount = sats.valueAsNumber;
    const url = new URL(callback);
    url.searchParams.set('amount', String(amount * 1000));
    url.searchParams.delete('comment');
    if (comment.value) url.searchParams.set('comment', comment.value);

    const pending = new AbortController();
    request = pending;
    const timeout = setTimeout(() => pending.abort(), 12000);
    submit.disabled = true;
    submit.textContent = 'Creating invoice…';
    error.textContent = '';
    try {
      const {pr} = await supportRequest(url, pending.signal);
      if (request !== pending) return;
      if (!matchesInvoiceAmount(pr, amount)) throw new Error('Invalid invoice amount');
      wallet.href = 'lightning:' + pr;
      wallet.textContent = 'Open ' + amount + ' sat invoice in wallet';
      wallet.hidden = false;
      submit.hidden = true;
      wallet.focus();
    } catch {
      if (request !== pending) return;
      resetInvoice();
      error.textContent = 'Could not get a matching invoice. Retry or use the address below.';
    } finally {
      clearTimeout(timeout);
    }
  });

  // Discover LUD-12 only on user interaction. The address and QR work independently.
  return async function discover() {
    resetDialog();
    const parts = /^([a-z0-9._+-]+)@([a-z0-9.-]+)$/i.exec(address);
    if (!parts) {
      notice.textContent = 'This address does not support a message lookup.';
      return;
    }
    notice.textContent = 'Checking message support…';
    const pending = new AbortController();
    request = pending;
    const timeout = setTimeout(() => pending.abort(), 6000);
    try {
      const endpoint = new URL('https://' + parts[2] + '/.well-known/lnurlp/' + parts[1]);
      const data = await supportRequest(endpoint, pending.signal, true);
      if (request !== pending || !dialog.open) return;
      if (data.tag !== 'payRequest') throw new Error('Expected LNURL-pay metadata');
      const integer = value => typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
      const commentAllowed = integer(data.commentAllowed ?? 0);
      if (commentAllowed === 0) {
        notice.textContent = 'This provider does not accept messages.';
        return;
      }
      const minSendable = integer(data.minSendable);
      const maxSendable = integer(data.maxSendable);
      if (![minSendable, maxSendable, commentAllowed].every(Number.isSafeInteger)
          || minSendable < 1 || commentAllowed < 1 || commentAllowed > 2147483647) {
        throw new Error('Invalid LNURL-pay limits');
      }
      const min = Math.ceil(minSendable / 1000);
      const max = Math.floor(maxSendable / 1000);
      const target = new URL(data.callback);
      if (min > max || target.protocol !== 'https:' || target.username || target.password) {
        throw new Error('Unsupported payment range or callback');
      }

      callback = target;
      sats.min = min;
      sats.max = max;
      sats.placeholder = min === max ? String(min) : min + ' – ' + max;
      if (min === max) sats.value = min;
      comment.maxLength = commentAllowed;
      const context = dialog.dataset.context;
      const track = document.getElementById('playlistTitle')?.textContent;
      const message = context ? 'Supporting ' + context + (track ? ' — ' + track : '') : '';
      comment.value = message.slice(0, commentAllowed).replace(/[\uD800-\uDBFF]$/, '');
      form.querySelector('.support-provider').textContent = target.host;
      notice.textContent = '';
      panel.hidden = false;
    } catch (reason) {
      if (request !== pending) return;
      notice.textContent = pending.signal.aborted
        ? 'Message lookup timed out. Reopen to retry.'
        : 'Could not check message support. You can still pay directly.';
      console.warn('Lightning message lookup failed:', reason.message);
    } finally {
      clearTimeout(timeout);
    }
  };
}

function initSupport() {
  const dialog = document.getElementById('support-dialog');
  if (!dialog) return;
  const address = dialog.querySelector('.support-address').textContent;
  const status = dialog.querySelector('[role="status"]');
  const discover = supportMessages(dialog, address);
  document.querySelector('[aria-controls="support-dialog"]').addEventListener('click', () => {
    status.textContent = '';
    dialog.showModal();
    discover();
  });
  dialog.querySelector('.support-address').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(address);
      status.textContent = 'Address copied!';
    } catch {
      window.prompt('Copy Lightning address', address);
    }
  });
}

document.addEventListener('DOMContentLoaded', function() {
  initSupport();
  const navigation = document.querySelector('.site-nav');
  const updateScrollPadding = () => {
    document.documentElement.style.setProperty('--nav-height', navigation.offsetHeight + 'px');
  };
  updateScrollPadding();
  new ResizeObserver(updateScrollPadding).observe(navigation);

  const hero = document.getElementById('top');
  if (hero || document.getElementById('article-body')) {
    const updateNavigation = () => navigation.classList.toggle('scrolled', window.scrollY > 0);
    updateNavigation();
    window.addEventListener('scroll', updateNavigation, { passive: true });
  }

  if (hero) {
    // Measure real line breaks, including mixed Latin and Japanese glyphs.
    const name = hero.querySelector('h1');
    const fitName = () => {
      const styles = getComputedStyle(hero);
      const height = hero.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom);
      let low = 1;
      let high = height;
      while (high - low > 1) {
        const size = (low + high) / 2;
        name.style.fontSize = size + 'px';
        if (name.offsetHeight <= height && name.scrollWidth <= name.clientWidth) {
          low = size;
        } else {
          high = size;
        }
      }
      name.style.fontSize = low + 'px';
      maskHeroTitle(name);
    };
    new ResizeObserver(fitName).observe(hero);
    document.fonts.ready.then(fitName);
  }

  initArticles(document);
  initWeblog();
  initPhotoLightbox();
  initPlaylistSharing();
  initPlaylistPlayback();
  initPlaylistCatalogue();

  // --- Initialize renderers ---
  if (window.allMusicData) {
    musicCatalogue = normalizeMusicCatalogue(window.allMusicData);
    delete window.allMusicData;
    const musicCount = document.getElementById('musicCount');
    if (musicCount) musicCount.textContent = musicCatalogue.length;
    const grid = document.getElementById('musicGrid');
    if (grid) {
      // Shuffle the cards without changing the full playback queue.
      initCatalogue('music', grid, Array.from(musicCatalogue.keys()), 3, indexes => {
        appendMusicTracks(grid, musicCatalogue, indexes);
      });
    }
  }
  if (window.allPicturesData && window.allPicturesData.length > 0) {
    initPhotoCatalogue(window.allPicturesData);
    const photoCount = document.getElementById('photoCount');
    if (photoCount) photoCount.textContent = allPicturesArray.length;
    if (hero) initHeroSlideshow(hero, allPicturesArray);
  }
  if (window.allVideosData && window.allVideosData.length > 0) {
    initVideoCatalogue(window.allVideosData);
  }

  // --- Initialize the music lightbox controls ---
  initMusicLightbox();
});

console.log('✅ Site initialized successfully!');

// Keep the first note readable without JavaScript.
function initMeanwhile(panel) {
  const notes = panel.querySelectorAll('article');
  const frontend = httpMediaURL(panel.dataset.frontend).replace(/\/+$/, '');
  for (const note of notes) {
    linkMarkdownCaptions(note.querySelector('.note-text'), frontend);
    const href = eventActions(note.querySelector('footer'), frontend, note.dataset.id, {boost: true});
    if (href) {
      const date = note.querySelector('time');
      const link = videoLink('', href);
      date.replaceWith(link);
      link.append(date, ' ↗');
    }
    const media = note.querySelector('audio, video');
    if (media) initMarkdownMedia(media);
  }

  if (notes.length < 2) return;
  const toggle = panel.querySelector('[data-rotation]');
  const position = panel.querySelector('[data-position]');
  const pages = panel.querySelector('.note-pages');
  let current = 0;
  let timer;
  let rotating = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function schedule() {
    clearTimeout(timer);
    const reading = panel.matches(':hover, :focus-within') && document.activeElement !== toggle;
    const active = rotating && !document.hidden && !reading;
    pages.setAttribute('aria-live', active ? 'off' : 'polite');
    if (active) timer = setTimeout(() => advance(1), 12000);
  }

  function setRotation(enabled) {
    rotating = enabled;
    toggle.textContent = enabled ? 'Ⅱ' : '▶';
    toggle.title = enabled ? 'Pause notes' : 'Play notes';
    toggle.setAttribute('aria-label', toggle.title);
    schedule();
  }

  function advance(step) {
    const previous = notes[current];
    previous.querySelector('audio, video')?.pause();
    previous.querySelector('[aria-expanded="true"]')?.click();
    previous.hidden = true;
    current = (current + step + notes.length) % notes.length;
    notes[current].hidden = false;
    position.textContent = (current + 1) + ' / ' + notes.length;
    schedule();
  }

  toggle.parentElement.hidden = false;
  position.hidden = false;
  position.textContent = '1 / ' + notes.length;
  for (const button of panel.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => advance(Number(button.dataset.step)));
  }
  toggle.addEventListener('click', () => setRotation(!rotating));
  panel.addEventListener('play', () => setRotation(false), true);
  for (const event of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) {
    panel.addEventListener(event, () => queueMicrotask(schedule));
  }
  document.addEventListener('visibilitychange', schedule);
  setRotation(rotating);
}

document.querySelectorAll('[data-profile-bio]').forEach(linkProfileBio);
document.querySelectorAll('.meanwhile').forEach(initMeanwhile);
// @license-end
