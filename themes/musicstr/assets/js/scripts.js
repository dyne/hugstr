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
  lightboxCaption.textContent = photo.alt;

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
      content: typeof event.content === 'string' ? event.content : '',
      genres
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
      genres: [...new Set(genres.map(value => value.trim().toLowerCase())
        .filter(value => value && value !== 'music'))]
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

function renderMusicTracks(queue, containerId, indexes = Array.from(queue.keys())) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.replaceChildren();
  if (indexes.length === 0) {
    container.textContent = 'No playable tracks available.';
    return;
  }

  for (const index of indexes) {
    const track = queue[index];
    const card = addMusicElement(container, 'div', 'music-card clickable');
    const inner = addMusicElement(card, 'div', 'music-card-inner');
    const imageWrapper = addMusicElement(inner, 'div', 'music-image-wrapper');
    const playButton = addMusicElement(imageWrapper, 'button', 'photo-trigger');
    playButton.type = 'button';
    playButton.setAttribute('aria-label', `Play ${track.title} by ${track.artist}`);
    playButton.setAttribute('aria-haspopup', 'dialog');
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

    const detail = containerId === 'playlistTrackGrid';
    if (detail) {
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
      if (detail) addMusicElement(row, 'span', 'track-label', label);
      addMusicElement(row, 'span', '', value);
    }
    if (detail && track.released) {
      addMusicElement(info, 'p', 'track-release', 'Rel // ' + track.released.replaceAll('-', '.'));
    }

    if (track.genres.length > 0) {
      const tags = addMusicElement(inner, 'div', 'music-tags');
      for (const genre of track.genres) {
        addMusicElement(addMusicElement(tags, 'span', 'tag'), 'span', '', genre);
      }
    }

    if (track.content) {
      const toggle = addMusicElement(inner, 'button', 'lyrics-toggle');
      toggle.type = 'button';
      addMusicElement(toggle, 'span', '', 'Show Info');
      toggle.addEventListener('click', handleLyricsToggle);
      const lyrics = addMusicElement(inner, 'div', 'lyrics', track.content);
      lyrics.style.display = 'none';
    }

    card.addEventListener('click', event => {
      if (event.target.closest('.lyrics-toggle, .lyrics')) return;
      openMusicLightbox(index, queue, playButton);
    });
  }
}

function handleLyricsToggle(e) {
  e.stopPropagation();
  const lyrics = this.nextElementSibling;
  if (lyrics && lyrics.classList.contains('lyrics')) {
    const hidden = lyrics.style.display === 'none';
    lyrics.style.display = hidden ? 'block' : 'none';
    this.innerHTML = `<span>${hidden ? 'Hide Info' : 'Show Info'}</span>`;
  }
}

// ============================================
// 4. PICTURES RENDERER
// ============================================

function renderRandomPictures(picturesData, containerId, randomize = false) {
  const container = document.getElementById(containerId);
  if (!container) return;

  let allPictures = [];
  let allEvents = [];

  picturesData.forEach(event => {
    const imetaTags = event.tags.filter(tag => tag[0] === 'imeta');

    if (imetaTags.length > 0) {
      let firstImage = null;

      imetaTags.forEach(imetaTag => {
        let imageUrl = '';
        let alt = event.content || '';

        imetaTag.forEach(item => {
          if (typeof item === 'string') {
            if (item.startsWith('url ')) imageUrl = item.replace('url ', '').trim();
            if (item.startsWith('alt ')) alt = item.replace('alt ', '').trim();
          }
        });

        if (imageUrl) {
          const pictureData = {
            url: imageUrl, alt,
            created_at: event.created_at,
            pubkey: event.pubkey,
            event_id: event.id
          };
          allPictures.push(pictureData);
          if (!firstImage) firstImage = pictureData;
        }
      });

      if (firstImage) {
        allEvents.push({
          event_id: event.id,
          created_at: event.created_at,
          firstImage
        });
      }
    } else {
      let imageUrl = '', alt = event.content || '';
      event.tags.forEach(tag => {
        if (tag[0] === 'imeta') {
          const imetaStr = tag[1];
          const urlMatch = imetaStr.match(/url ([^\s]+)/);
          if (urlMatch) imageUrl = urlMatch[1];
          const altMatch = imetaStr.match(/alt ([^\s]+)/);
          if (altMatch) alt = altMatch[1];
        }
      });
      if (imageUrl) {
        const pictureData = {
          url: imageUrl, alt,
          created_at: event.created_at,
          pubkey: event.pubkey,
          event_id: event.id
        };
        allPictures.push(pictureData);
        allEvents.push({
          event_id: event.id,
          created_at: event.created_at,
          firstImage: pictureData
        });
      }
    }
  });

  allPicturesArray = allPictures;

  const sortedEvents = [...allEvents].sort((a, b) => b.created_at - a.created_at);
  const displayEvents = randomize
    ? shuffleArray([...sortedEvents]).slice(0, 6)
    : sortedEvents.slice(0, 6);

  container.innerHTML = '';

  displayEvents.forEach(event => {
    const picture = event.firstImage;
    if (!picture) return;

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

    const caption = document.createElement('div');
    caption.className = 'photo-date';
    caption.textContent = dateStr;
    item.append(trigger, caption);
    container.appendChild(item);
  });
}

// ============================================
// 5. VIDEOS RENDERER
// ============================================

function renderRandomVideos(videosData, containerId, randomize = false) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const selected = randomize
    ? shuffleArray(videosData).slice(0, 2)
    : [...videosData].sort((a, b) => b.created_at - a.created_at).slice(0, 2);

  container.replaceChildren();

  selected.forEach(event => {
    const fields = new Map();
    for (const tag of event.tags || []) {
      if (!Array.isArray(tag) || tag[0] !== 'imeta') continue;
      const entries = tag.slice(1).filter(value => typeof value === 'string');
      // Older events may put all the imeta fields in one string.
      const metadata = entries.length === 1
        ? entries[0].split(/\s+(?=(?:url|m|alt|dim)\s)/)
        : entries;
      for (const entry of metadata) {
        const separator = entry.indexOf(' ');
        if (separator > 0) fields.set(entry.slice(0, separator), entry.slice(separator + 1));
      }
    }

    const item = document.createElement('div');
    item.className = 'video-item';

    const url = httpMediaURL(fields.get('url'));
    const dimensions = fields.get('dim')?.match(/^(\d+)x(\d+)$/);
    if (url) {
      const video = document.createElement('video');
      video.controls = true;
      video.preload = 'none';
      video.poster = container.dataset.poster;
      if (dimensions && Number(dimensions[2]) > Number(dimensions[1])) {
        video.className = 'portrait-video';
      }
      // Native source selection tries each mirror before giving up.
      for (const src of [url, ...(window.blossomAlternates?.(url) || [])]) {
        const source = document.createElement('source');
        source.src = src;
        source.type = fields.get('m') || 'video/mp4';
        video.appendChild(source);
      }
      item.appendChild(video);
    }

    const info = document.createElement('div');
    info.className = 'video-info';
    const caption = document.createElement('p');
    caption.className = 'video-caption';
    caption.textContent = fields.get('alt') || event.content || '';
    const meta = document.createElement('div');
    meta.className = 'video-meta';

    const date = document.createElement('span');
    date.className = 'video-date';
    date.textContent = '📅 ' + new Date(event.created_at * 1000).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric'
    });
    meta.appendChild(date);
    if (dimensions) {
      const size = document.createElement('span');
      size.className = 'video-dim';
      size.textContent = '📐 ' + dimensions[0];
      meta.appendChild(size);
    }
    info.append(caption, meta);
    item.appendChild(info);
    container.appendChild(item);
  });
}

// ============================================
// 6. MUSIC LIGHTBOX
// ============================================

let activeMusicQueue = [];
let currentMusicIndex = 0;
let musicPlayer = null;

let musicTrigger = null;

function openMusicLightbox(index, queue, trigger) {
  if (!queue?.length || !Number.isInteger(index)) return;
  const lightbox = document.getElementById('musicLightbox');
  if (!lightbox.open) musicTrigger = trigger || document.activeElement;
  activeMusicQueue = queue;
  playMusicTrack(index);
}

function releaseMusicPlayer() {
  if (!musicPlayer) return;
  const previous = musicPlayer;
  musicPlayer = null;
  previous.pause();
  previous.removeAttribute('src');
  previous.load();
}

function playMusicTrack(index) {
  const count = activeMusicQueue.length;
  if (count === 0) return;

  releaseMusicPlayer();
  currentMusicIndex = ((index % count) + count) % count;
  const track = activeMusicQueue[currentMusicIndex];

  const lightbox        = document.getElementById('musicLightbox');
  const bg              = document.getElementById('musicLightboxBg');
  const img             = document.getElementById('musicLightboxImage');
  const title           = document.getElementById('musicLightboxTitle');
  const artist          = document.getElementById('musicLightboxArtist');
  const album           = document.getElementById('musicLightboxAlbum');
  const durationDisplay = document.getElementById('musicLightboxDuration');
  const currentTimeEl   = document.getElementById('musicLightboxCurrentTime');
  const seek            = document.getElementById('musicLightboxSeek');
  const playIcon2       = document.getElementById('musicPlayIcon2');
  const lyricsDisplay   = document.getElementById('musicLightboxLyrics');
  const shareBtn        = document.getElementById('musicShareBtn');

  // --- Share button ---
  const feedbackEl = document.getElementById('shareFeedbackPopout');
  if (shareBtn) {
    shareBtn.onclick = function() {
      if (!track.id) {
        showShareFeedback(feedbackEl, '⚠️ No ID');
        return;
      }
      const frontend = shareBtn.dataset.nostrFrontend.replace(/\/+$/, '');
      const shareUrl = `${frontend}/notes/${track.id}`;

      if (navigator.share) {
        navigator.share({
          title: track.title || 'Music Track',
          text: `Check out "${track.title}" by ${track.artist || 'Unknown Artist'}`,
          url: shareUrl
        }).catch(err => console.log('Share cancelled or failed:', err));
      } else {
        const showCopied = () => showShareFeedback(feedbackEl);
        if (navigator.clipboard) {
          navigator.clipboard.writeText(shareUrl).then(showCopied).catch(() => {
            const ta = document.createElement('textarea');
            ta.value = shareUrl;
            lightbox.appendChild(ta);
            ta.select();
            try { if (document.execCommand('copy')) showCopied(); } catch(e) {}
            lightbox.removeChild(ta);
          });
        }
      }
    };
  }

  // --- Album art + info ---
  img.parentElement.hidden = !track.image;
  if (track.image) img.src = track.image;
  else img.removeAttribute('src');
  bg.style.backgroundImage = track.image ? `url(${track.image})` : '';
  img.onload = () => { bg.style.backgroundImage = `url("${img.src}")`; };
  title.textContent = track.title || 'Untitled';
  artist.textContent = track.artist || 'Unknown Artist';
  album.textContent = track.album || '';

  lyricsDisplay.textContent = track.content || '';
  lyricsDisplay.style.display = track.content ? 'block' : 'none';

  // --- Progress ---
  seek.disabled = true;
  seek.max = 0;
  seek.value = 0;
  seek.setAttribute('aria-valuetext', '0:00');
  currentTimeEl.textContent = '0:00';
  durationDisplay.textContent = track.duration ? formatTime(track.duration) : '0:00';
  playIcon2.textContent = '▶';

  // --- Audio player ---
  const player = new Audio(track.url);
  musicPlayer = player;
  const mirrors = window.blossomAlternates?.(track.url) || [];
  player.addEventListener('error', () => {
    if (musicPlayer !== player || !mirrors.length) return;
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
    if (musicPlayer === player) nextMusicTrack();
  });
  player.addEventListener('timeupdate', () => {
    if (musicPlayer !== player) return;
    if (Number.isFinite(player.duration) && player.duration > 0) {
      seek.value = player.currentTime;
    }
    const currentTime = formatTime(player.currentTime);
    seek.setAttribute('aria-valuetext', currentTime);
    currentTimeEl.textContent = currentTime;
  });

  if (!lightbox.open) lightbox.showModal();
  playMusic();
}

function playMusic() {
  if (!musicPlayer) return;
  const player = musicPlayer;
  player.play()
    .then(() => {
      if (musicPlayer === player && !player.paused) {
        document.getElementById('musicPlayIcon2').textContent = '⏸️';
      }
    })
    .catch(e => console.log('Playback prevented:', e));
}

function pauseMusic() {
  if (!musicPlayer) return;
  musicPlayer.pause();
  document.getElementById('musicPlayIcon2').textContent = '▶️';
}

function toggleMusic() {
  if (!musicPlayer) return;
  musicPlayer.paused ? playMusic() : pauseMusic();
}

function nextMusicTrack() { playMusicTrack(currentMusicIndex + 1); }
function prevMusicTrack() { playMusicTrack(currentMusicIndex - 1); }

function closeMusicLightbox() {
  const lightbox = document.getElementById('musicLightbox');
  if (!lightbox?.open) return;
  releaseMusicPlayer();
  activeMusicQueue = [];
  lightbox.close();
  musicTrigger?.focus();
  musicTrigger = null;
}

function initMusicLightbox() {
  const lightbox = document.getElementById('musicLightbox');
  if (!lightbox) return;

  const close = document.getElementById('musicLightboxClose');
  const play = document.getElementById('musicLightboxPlayBtn2');
  const previous = document.getElementById('musicLightboxPrev');
  const next = document.getElementById('musicLightboxNext');
  const seek = document.getElementById('musicLightboxSeek');

  close.addEventListener('click', closeMusicLightbox);
  lightbox.addEventListener('cancel', event => {
    event.preventDefault();
    closeMusicLightbox();
  });
  lightbox.addEventListener('click', event => {
    if (event.target === lightbox) closeMusicLightbox();
  });

  play.addEventListener('click', toggleMusic);
  previous.addEventListener('click', prevMusicTrack);
  next.addEventListener('click', nextMusicTrack);

  seek.addEventListener('input', () => {
    if (musicPlayer && !seek.disabled) musicPlayer.currentTime = seek.valueAsNumber;
  });

  lightbox.addEventListener('keydown', event => {
    if (event.target === seek) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      prevMusicTrack();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      nextMusicTrack();
    } else if (event.key === ' ' && !event.target.closest('button, a, input, textarea')) {
      event.preventDefault();
      toggleMusic();
    }
  });
}

// ============================================
// 7. REFRESH / RANDOMIZE HELPERS
// ============================================

function refreshMusic() {
  if (window.allMusicData) {
    const sample = shuffleArray(Array.from(musicCatalogue.keys())).slice(0, 3);
    renderMusicTracks(musicCatalogue, 'musicGrid', sample);
  }
}

function initPlaylistRandomizer() {
  const grid = document.getElementById('homePlaylistGrid');
  if (!grid) return;

  // Retain every card and its playback and sharing listeners between draws.
  const cards = Array.from(grid.children);
  const button = document.getElementById('randomizePlaylists');
  function refreshPlaylists() {
    const sample = shuffleArray(cards).slice(0, 3);
    grid.replaceChildren(...sample);
    sample.forEach(card => { card.hidden = false; });
  }

  button.hidden = cards.length < 2;
  button.addEventListener('click', refreshPlaylists);
  refreshPlaylists();
}

function refreshPictures() {
  if (window.allPicturesData) renderRandomPictures(window.allPicturesData, 'photoGrid', true);
}

function refreshVideos() {
  if (window.allVideosData) renderRandomVideos(window.allVideosData, 'videoGrid', true);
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
        status.textContent = 'Copy the playlist link below.';
        fallback.focus();
        fallback.select();
      }
    });
  });
}

function initPlaylistPlayback() {
  document.querySelectorAll('[data-play-playlist]').forEach(link => {
    const queue = normalizePlaylistTracks(JSON.parse(link.dataset.playPlaylist));
    if (!queue.length) {
      link.querySelector('.home-playlist-action').textContent = 'View playlist';
      return;
    }
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      openMusicLightbox(0, queue, link);
    });
  });

  const grid = document.getElementById('playlistTrackGrid');
  if (!grid) return;
  const queue = normalizePlaylistTracks(JSON.parse(grid.dataset.playlistTracks));
  renderPlaylistSummary(queue);
  renderMusicTracks(queue, 'playlistTrackGrid');
  const playAll = document.getElementById('playlistPlayAll');
  playAll.hidden = queue.length === 0;
  playAll.addEventListener('click', () => openMusicLightbox(0, queue, playAll));
}

function initHeroSlideshow(hero, pictures) {
  const slides = hero.querySelector('.hero-slides');
  const toggle = hero.querySelector('.hero-toggle');
  const banner = slides.firstElementChild;
  const urls = [...new Set([banner?.src, ...pictures.map(photo => httpMediaURL(photo.url))].filter(Boolean))];

  if (!banner && urls.length) {
    const first = new Image();
    first.alt = '';
    first.src = urls[0];
    slides.append(first);
  }
  if (urls.length < 2) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = motion.matches;
  let visible = false;
  let timer;
  let index = 0;
  let pending;

  function advance() {
    if (pending) return;
    index = (index + 1) % urls.length;
    const next = new Image();
    pending = next;
    next.alt = '';
    next.onload = () => {
      pending = null;
      if (!timer) return;
      // Keep the previous photo underneath until the incoming photo has faded in.
      if (slides.childElementCount > 1) slides.firstElementChild.remove();
      slides.append(next);
    };
    // This preload is detached, so its errors never reach document.
    if (window.blossomAlternates) next.addEventListener('error', retryBlossomImage);
    next.onerror = () => { pending = null; };
    next.src = urls[index];
  }

  function update() {
    clearInterval(timer);
    timer = !paused && visible && !document.hidden ? setInterval(advance, 6000) : null;
    toggle.textContent = paused ? 'Play slideshow' : 'Pause slideshow';
  }

  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    paused = !paused;
    update();
  });
  motion.addEventListener('change', () => {
    if (motion.matches) paused = true;
    update();
  });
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

document.addEventListener('DOMContentLoaded', function() {
  const navigation = document.querySelector('.site-nav');
  const updateScrollPadding = () => {
    document.documentElement.style.setProperty('--nav-height', navigation.offsetHeight + 'px');
  };
  updateScrollPadding();
  new ResizeObserver(updateScrollPadding).observe(navigation);

  const hero = document.getElementById('top');
  if (hero) {
    const updateNavigation = () => navigation.classList.toggle('scrolled', window.scrollY > 0);
    updateNavigation();
    window.addEventListener('scroll', updateNavigation, { passive: true });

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
    };
    new ResizeObserver(fitName).observe(hero);
    document.fonts.ready.then(fitName);
  }

  // --- Read more toggles ---
  document.querySelectorAll('.read-more-toggle').forEach(button => {
    button.addEventListener('click', function() {
      const content = this.nextElementSibling;
      if (content.style.display === 'none') {
        content.style.display = 'block';
        this.innerHTML = '<span>Read Less</span>';
      } else {
        content.style.display = 'none';
        this.innerHTML = '<span>Read More</span>';
      }
    });
  });

  initPhotoLightbox();
  initPlaylistSharing();
  initPlaylistPlayback();
  initPlaylistRandomizer();

  // --- Initialize renderers ---
  if (window.allMusicData) {
    musicCatalogue = normalizeMusicCatalogue(window.allMusicData);
    refreshMusic();
  }
  if (window.allPicturesData && window.allPicturesData.length > 0) {
    renderRandomPictures(window.allPicturesData, 'photoGrid', false);
    if (hero) initHeroSlideshow(hero, allPicturesArray);
  }
  if (window.allVideosData && window.allVideosData.length > 0) {
    renderRandomVideos(window.allVideosData, 'videoGrid', false);
  }

  // --- Initialize the music lightbox controls ---
  initMusicLightbox();
});

console.log('✅ Site initialized successfully!');
