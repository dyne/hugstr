// @license magnet:?xt=urn:btih:1f739d935676111cfff4b4693e3816e664797050&dn=gpl-3.0.txt GPL-3.0
/*! SPDX-License-Identifier: GPL-3.0-or-later */
// Install before the first image is parsed, including on cached page loads.
const blossomBases = [...new Set(window.blossomServers.map(server =>
  new URL(server).href.replace(/\/$/, '')
))];

window.blossomAlternates = function (url) {
  const match = url.match(/^(https?:\/\/[^?#]+)(\/[a-f0-9]{64}(?:\.[a-z0-9_-]+)?(?:[?#].*)?)$/i);
  if (!match) return [];
  const index = blossomBases.indexOf(match[1]);
  if (index < 0) return [];
  return blossomBases.slice(index + 1).map(server => server + match[2]);
};

// A hash filename alone does not guarantee that the author mirrored the file.
const imageRetries = new WeakMap();

function retryBlossomImage(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  let retry = imageRetries.get(image);
  if (!retry || retry.current !== image.src) {
    // Article covers start at the published URL, then try the full mirror list.
    const mirror = image.dataset.blossomSrc;
    const urls = mirror && mirror !== image.src
      ? [mirror, ...window.blossomAlternates(mirror)].filter(url => url !== image.src)
      : window.blossomAlternates(image.src);
    const original = image.dataset.originalSrc || window.photoOriginals?.[image.src];
    if (original && original !== image.src && !urls.includes(original)) urls.unshift(original);
    retry = { urls };
  }
  const next = retry.urls.shift();
  if (next) {
    event.stopImmediatePropagation();
    image.src = next;
    retry.current = image.src;
    imageRetries.set(image, retry);
  }
}

document.addEventListener('error', retryBlossomImage, true);
// @license-end
