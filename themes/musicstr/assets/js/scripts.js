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

function playableAudioURL(value) {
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
      if (key === 'url' && !url) url = playableAudioURL(value);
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
    const url = playableAudioURL(track?.url);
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
      genres
    });
  }
  return queue;
}

function renderMusicTracks(queue, containerId, indexes = Array.from(queue.keys())) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.replaceChildren();
  if (indexes.length === 0) {
    container.textContent = 'No playable tracks available.';
    return;
  }

  function add(parent, tag, className = '', text = '') {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  }

  for (const index of indexes) {
    const track = queue[index];
    const card = add(container, 'div', 'music-card clickable');
    const inner = add(card, 'div', 'music-card-inner');
    const imageWrapper = add(inner, 'div', 'music-image-wrapper');
    const playButton = add(imageWrapper, 'button', 'photo-trigger');
    playButton.type = 'button';
    playButton.setAttribute('aria-label', `Play ${track.title} by ${track.artist}`);
    playButton.setAttribute('aria-haspopup', 'dialog');
    if (track.image) {
      const image = add(playButton, 'img', 'music-image');
      image.src = track.image;
      image.alt = '';
      image.loading = 'lazy';
    } else {
      add(playButton, 'span', 'music-image');
    }
    const overlay = add(playButton, 'span', 'music-play-overlay');
    overlay.setAttribute('aria-hidden', 'true');
    add(overlay, 'span', 'music-play-btn', '▶');

    const info = add(inner, 'div', 'music-info-header');
    add(info, 'h4', '', track.title);
    add(info, 'p', 'music-artist', track.artist);
    if (track.album) add(info, 'p', 'music-album', track.album);

    if (track.genres.length > 0) {
      const tags = add(inner, 'div', 'music-tags');
      for (const genre of track.genres) {
        add(add(tags, 'span', 'tag'), 'span', '', genre);
      }
    }

    if (track.content) {
      const toggle = add(inner, 'button', 'lyrics-toggle');
      toggle.type = 'button';
      add(toggle, 'span', '', 'Show Info');
      toggle.addEventListener('click', handleLyricsToggle);
      const lyrics = add(inner, 'div', 'lyrics', track.content);
      lyrics.style.display = 'none';
    }

    card.addEventListener('click', event => {
      if (event.target.closest('.lyrics-toggle, .lyrics')) return;
      openMusicLightbox(index, queue);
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

  container.innerHTML = '';
  const posterImage = container.dataset.poster;

  selected.forEach(video => {
    let videoUrl = '', mimeType = 'video/mp4', alt = video.content || '', dim = '';
    let isVertical = false;

    if (video.tags) {
      video.tags.forEach(tag => {
        if (tag[0] === 'imeta') {
          const imetaStr = tag[1];
          const urlMatch = imetaStr.match(/url ([^\s]+)/);
          if (urlMatch) videoUrl = urlMatch[1];
          const mimeMatch = imetaStr.match(/m ([^\s]+)/);
          if (mimeMatch) mimeType = mimeMatch[1];
          const altMatch = imetaStr.match(/alt ([^\s]+)/);
          if (altMatch) alt = altMatch[1];
          const dimMatch = imetaStr.match(/dim ([^\s]+)/);
          if (dimMatch) {
            dim = dimMatch[1];
            const [width, height] = dim.split('x').map(Number);
            if (height > width) isVertical = true;
          }
        }
      });
    }

    const date = new Date(video.created_at * 1000);
    const dateStr = date.toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric'
    });

    const wrapperStyle = isVertical
      ? 'style="position:relative;padding-bottom:177.78%;height:0;overflow:hidden;background:var(--bg-primary);"'
      : '';
    const videoStyle = isVertical
      ? 'style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;"'
      : 'style="width:100%;"';

    container.insertAdjacentHTML('beforeend', `
      <div class="video-item">
        ${videoUrl ? `
          <div class="video-wrapper" ${wrapperStyle}>
            <video controls preload="none" poster="${posterImage}" ${videoStyle}>
              <source src="${videoUrl}" type="${mimeType}">
              Your browser does not support the video tag.
            </video>
          </div>
        ` : ''}
        <div class="video-info">
          <p class="video-caption">${alt}</p>
          <div class="video-meta">
            <span class="video-date">📅 ${dateStr}</span>
            ${dim ? `<span class="video-dim">📐 ${dim}</span>` : ''}
          </div>
        </div>
      </div>
    `);
  });
}

// ============================================
// 6. MUSIC LIGHTBOX
// ============================================

let activeMusicQueue = [];
let currentMusicIndex = 0;
let musicPlayer = null;

function openMusicLightbox(index, queue) {
  if (!queue?.length || !Number.isInteger(index)) return;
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
  const progressFill    = document.getElementById('musicLightboxProgressFill');
  const playIcon2       = document.getElementById('musicPlayIcon2');
  const lyricsDisplay   = document.getElementById('musicLightboxLyrics');
  const shareBtn        = document.getElementById('musicShareBtn');

  // --- Share button ---
  let feedbackEl = document.getElementById('shareFeedbackPopout');
  if (!feedbackEl) {
    feedbackEl = document.createElement('div');
    feedbackEl.id = 'shareFeedbackPopout';
    feedbackEl.className = 'share-feedback';
    feedbackEl.innerHTML = '<span class="checkmark">✓</span> Copied!';
    document.body.appendChild(feedbackEl);
  }
  if (shareBtn) {
    shareBtn.onclick = function() {
      if (!track.id) {
        feedbackEl.textContent = '⚠️ No ID';
        feedbackEl.classList.add('visible');
        setTimeout(() => feedbackEl.classList.remove('visible'), 2000);
        return;
      }
      const shareUrl = `https://nostr.basspistol.org/notes/${track.id}`;

      if (navigator.share) {
        navigator.share({
          title: track.title || 'Music Track',
          text: `Check out "${track.title}" by ${track.artist || 'Unknown Artist'}`,
          url: shareUrl
        }).catch(err => console.log('Share cancelled or failed:', err));
      } else {
        const showCopied = () => {
          feedbackEl.innerHTML = '<span class="checkmark">✓</span> Copied!';
          feedbackEl.classList.add('visible');
          setTimeout(() => feedbackEl.classList.remove('visible'), 2000);
        };
        if (navigator.clipboard) {
          navigator.clipboard.writeText(shareUrl).then(showCopied).catch(() => {
            const ta = document.createElement('textarea');
            ta.value = shareUrl;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); showCopied(); } catch(e) {}
            document.body.removeChild(ta);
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
  title.textContent = track.title || 'Untitled';
  artist.textContent = track.artist || 'Unknown Artist';
  album.textContent = track.album || '';

  lyricsDisplay.textContent = track.content || '';
  lyricsDisplay.style.display = track.content ? 'block' : 'none';

  // --- Progress ---
  progressFill.style.width = '0%';
  currentTimeEl.textContent = '0:00';
  durationDisplay.textContent = track.duration ? formatTime(track.duration) : '0:00';
  playIcon2.textContent = '▶';

  // --- Audio player ---
  const player = new Audio(track.url);
  musicPlayer = player;
  player.preload = 'metadata';

  player.addEventListener('loadedmetadata', () => {
    if (musicPlayer === player) durationDisplay.textContent = formatTime(player.duration);
  });
  player.addEventListener('ended', () => {
    if (musicPlayer === player) nextMusicTrack();
  });
  player.addEventListener('timeupdate', () => {
    if (musicPlayer !== player) return;
    if (Number.isFinite(player.duration) && player.duration > 0) {
      progressFill.style.width = `${player.currentTime / player.duration * 100}%`;
    }
    currentTimeEl.textContent = formatTime(player.currentTime);
  });

  lightbox.classList.add('active');
  document.body.style.overflow = 'hidden';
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
  if (!lightbox) return;
  releaseMusicPlayer();
  activeMusicQueue = [];
  lightbox.classList.remove('active');
  document.body.style.overflow = '';
}

function initMusicLightbox() {
  const lightbox = document.getElementById('musicLightbox');
  if (!lightbox) return;

  const closeBtn    = document.getElementById('musicLightboxClose');
  const playBtn2    = document.getElementById('musicLightboxPlayBtn2');
  const prevBtn     = document.getElementById('musicLightboxPrev');
  const nextBtn     = document.getElementById('musicLightboxNext');
  const progressBar = document.getElementById('musicLightboxProgressBar');

  const newClose    = closeBtn.cloneNode(true);
  const newPlayBtn2 = playBtn2.cloneNode(true);
  const newPrev     = prevBtn.cloneNode(true);
  const newNext     = nextBtn.cloneNode(true);
  const newProgress = progressBar.cloneNode(true);

  closeBtn.parentNode.replaceChild(newClose, closeBtn);
  playBtn2.parentNode.replaceChild(newPlayBtn2, playBtn2);
  prevBtn.parentNode.replaceChild(newPrev, prevBtn);
  nextBtn.parentNode.replaceChild(newNext, nextBtn);
  progressBar.parentNode.replaceChild(newProgress, progressBar);

  newClose.addEventListener('click', closeMusicLightbox);

  lightbox.addEventListener('click', function(e) {
    if (e.target === lightbox) closeMusicLightbox();
  });

  newPlayBtn2.addEventListener('click', function(e) { e.stopPropagation(); toggleMusic(); });
  newPrev.addEventListener('click',    function(e) { e.stopPropagation(); prevMusicTrack(); });
  newNext.addEventListener('click',    function(e) { e.stopPropagation(); nextMusicTrack(); });

  newProgress.addEventListener('click', function(e) {
    if (!musicPlayer || !Number.isFinite(musicPlayer.duration) || musicPlayer.duration <= 0) return;
    const rect = this.getBoundingClientRect();
    if (rect.width <= 0) return;
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    musicPlayer.currentTime = percent * musicPlayer.duration;
  });

  document.addEventListener('keydown', function(e) {
    const lb = document.getElementById('musicLightbox');
    if (!lb || !lb.classList.contains('active')) return;

    if (e.key === 'Escape') { e.preventDefault(); closeMusicLightbox(); }
    else if (e.key === ' ' || e.key === 'Space') { e.preventDefault(); toggleMusic(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prevMusicTrack(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); nextMusicTrack(); }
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

function refreshPictures() {
  if (window.allPicturesData) renderRandomPictures(window.allPicturesData, 'photoGrid', true);
}

function refreshVideos() {
  if (window.allVideosData) renderRandomVideos(window.allVideosData, 'videoGrid', true);
}

function initPlaylistSharing() {
  document.querySelectorAll('[data-share-playlist]').forEach(button => {
    const status = button.parentElement.querySelector('[role="status"]');
    const fallback = button.parentElement.querySelector('.playlist-share-url');

    button.addEventListener('click', async () => {
      const url = new URL(button.dataset.sharePlaylist, window.location.href).href;
      try {
        await navigator.clipboard.writeText(url);
        fallback.hidden = true;
        status.textContent = 'Playlist link copied.';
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
    link.addEventListener('click', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      openMusicLightbox(0, queue);
    });
  });

  const grid = document.getElementById('playlistTrackGrid');
  if (!grid) return;
  const queue = normalizePlaylistTracks(JSON.parse(grid.dataset.playlistTracks));
  renderMusicTracks(queue, 'playlistTrackGrid');
  const playAll = document.getElementById('playlistPlayAll');
  playAll.hidden = queue.length === 0;
  playAll.addEventListener('click', () => openMusicLightbox(0, queue));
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

  // --- Initialize renderers ---
  if (window.allMusicData) {
    musicCatalogue = normalizeMusicCatalogue(window.allMusicData);
    refreshMusic();
  }
  if (window.allPicturesData && window.allPicturesData.length > 0) {
    renderRandomPictures(window.allPicturesData, 'photoGrid', false);
  }
  if (window.allVideosData && window.allVideosData.length > 0) {
    renderRandomVideos(window.allVideosData, 'videoGrid', false);
  }

  // --- Initialize the music lightbox controls ---
  initMusicLightbox();
});

console.log('✅ Site initialized successfully!');
