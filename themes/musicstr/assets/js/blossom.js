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

function retryBlossomImage(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  const [next] = window.blossomAlternates(image.src);
  if (next) {
    event.stopImmediatePropagation();
    image.src = next;
  }
}

document.addEventListener('error', retryBlossomImage, true);
