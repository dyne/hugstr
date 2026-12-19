"""Offline kind 10063, Hugo and optional Chrome retry regression test."""
import json
import os
import subprocess
import sys
import tempfile
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(SimpleHTTPRequestHandler):
    requests = []

    def do_GET(self):
        self.requests.append(self.path.split('?')[0])
        super().do_GET()

    def log_message(self, *args):
        pass


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    public = root / 'public'
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=public))
    base = f'http://127.0.0.1:{server.server_port}'
    servers = [base + '/first', base + '/second', base + '/last']
    data = root / 'data'
    nak = root / 'nak'
    nak.write_text('#!/bin/sh\ncat "$DATA_DIR/events"\n')
    nak.chmod(0o755)
    data.mkdir()
    events = data / 'events'
    events.write_text(json.dumps(dict(kind=10063, created_at=2, tags=[
        ['client', 'ignored'], ['server', 'javascript:bad'],
        ['server', servers[0] + '/'], *[['server', url] for url in servers]
    ])) + '\n' + json.dumps(dict(kind=10063, created_at=1, tags=[['server', base]])))
    env = dict(os.environ, PATH=tmp + ':' + os.environ['PATH'], DATA_DIR=str(data))
    subprocess.run(['scripts/fetch-blossom.sh'], env=env, check=True)
    events.write_text('')
    assert subprocess.run(['scripts/fetch-blossom.sh'], env=env).returncode
    events.unlink()
    assert json.loads((data / 'blossom.json').read_text()) == servers

    name = 'a' * 64
    old = 'https://old.example/' + name
    article_file = 'b' * 64 + '.svg'
    original = base + '/' + article_file
    for folder, event in {
        'longform': dict(kind=30023, created_at=1700000000, pubkey=name, id=name,
                         tags=[['title', 'Article'], ['d', 'test'], ['image', original]],
                         content=f'![Photo]({original})'),
        'profile': dict(tags=[['banner', old + '.svg?v=1'], ['picture', 'https://other.example/photo.jpg']]),
        'music': dict(kind=36787, tags=[['url', old + '.mp3']]),
        'videos': dict(kind=22, tags=[['imeta', 'url ' + old + '.mp4']]),
        'pictures': dict(kind=20, tags=[['imeta', 'url ' + old + '.jpg']]),
    }.items():
        (data / folder).mkdir()
        (data / folder / 'items.json').write_text(json.dumps([event]))
    (root / 'hugo.toml').write_bytes(Path('hugo.toml').read_bytes())
    subprocess.run(['hugo', '--quiet', '--source', tmp, '--themesDir', str(Path('themes').resolve())], check=True)
    page = public / 'index.html'
    html = page.read_text()
    assert old not in html and 'https://other.example/photo.jpg' in html
    for ext in ['svg?v=1', 'mp3', 'mp4', 'jpg']:
        assert servers[0] + '/' + name + '.' + ext in html
    article = next(public.glob('blog/*/index.html')).read_text()
    for rendered in [html, article]:
        assert rendered.count(f'data-original-src="{original}"') == 2
        assert rendered.count(f'src="{servers[0]}/{article_file}"') == 2
    print('PASS: ordered fetch, cache retention and Hugo media URLs')

    if '--chrome' in sys.argv:
        (public / 'last').mkdir()
        (public / 'last' / (name + '.svg')).write_text('<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17"/>')
        (public / article_file).write_bytes((public / 'last' / (name + '.svg')).read_bytes())
        page.write_text(html.replace('https://other.example/photo.jpg', '/photo.jpg') + """
        <script>
        window.addEventListener('load', () => {
          const banner = document.querySelector('#bannerino');
          const photo = document.querySelector('.blog-full-content img');
          if (photo.naturalWidth === 17 && photo.src === photo.dataset.originalSrc)
            document.body.dataset.article = 'yes';
          const video = document.querySelector('video');
          video.load();
          document.querySelector('#musicGrid button').click();
          if (banner.naturalWidth === 17 && banner.src.includes('/last/') &&
              video.querySelectorAll('source').length === 3 &&
              !blossomAlternates('https://other.example/photo.jpg').length)
            document.body.dataset.passed = 'yes';
        });
        </script>""")
        threading.Thread(target=server.serve_forever, daemon=True).start()
        result = subprocess.run(['google-chrome', '--headless', '--disable-gpu',
            '--virtual-time-budget=3000', '--autoplay-policy=no-user-gesture-required', *sys.argv[2:], '--user-data-dir=' + tmp + '/browser', '--dump-dom', base],
            env=dict(os.environ, HOME=tmp), capture_output=True, timeout=20)
        assert result.returncode == 0, result.stderr[:600]
        server.shutdown()
        assert b'data-passed="yes"' in result.stdout, result.stderr[-500:]
        assert b'data-article="yes"' in result.stdout
        assert '/second/' + article_file not in Handler.requests
        print('PASS: Chrome recovered the blog photo from its original host after a 404')
        for ext in ['svg', 'mp3', 'mp4']:
            paths = [path for path in Handler.requests if path.endswith(name + '.' + ext)]
            assert paths == [f'/{prefix}/{name}.{ext}' for prefix in ['first', 'second', 'last']], paths
        print('PASS: Chrome loaded the third image and tried all audio and video servers in order')
    server.server_close()
