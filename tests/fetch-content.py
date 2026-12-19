"""Offline checks for independent cache updates and raw playlist builds."""
import html
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    data = root / 'data'
    nak = root / 'nak'
    nak.write_text('''#!/bin/bash
echo "$@" >> "$DATA_DIR/../calls"
shift
while [[ $1 == -k ]]; do
    cat "$DATA_DIR/../$2"
    echo
    shift 2
done
if [[ -n "$FAIL" ]]; then exit 1; fi
''')
    nak.chmod(0o755)
    author = 'a' * 64
    kinds = [0, 20, 22, 30023, 36787, 34139]
    data.mkdir()

    def event(kind, tags, name='test'):
        return dict(kind=kind, id=name, pubkey=author, content='lyrics', tags=tags,
                    created_at=1700000000)

    def fetch(*args, fail='', expected=0):
        calls = root / 'calls'
        calls.write_text('')
        result = subprocess.run(['scripts/fetch-and-convert.sh', *args], capture_output=True,
                                env=dict(os.environ, PATH=tmp + ':' + os.environ['PATH'],
                                         DATA_DIR=str(data), FAIL=fail))
        assert result.returncode == expected, result.stderr
        assert len(calls.read_text().splitlines()) == 1
        assert sorted(map(int, re.findall(r'-k (\d+)', calls.read_text()))) == sorted(kinds)
        assert not list(data.glob('.events.*'))
        assert not list(data.rglob('.fetch.*'))

    for kind in kinds:
        (root / str(kind)).write_text(json.dumps(event(kind, [])))
    tracks = [event(36787, [['d', i], ['url', f'https://example.org/{i}.mp3']], i)
              for i in ('one', 'two')]
    (root / '36787').write_text('\n'.join(map(json.dumps, tracks)))
    refs = [f'36787:{author}:two', '36787:other:one', f'36787:{author}:one', f'36787:{author}:two']
    (root / '34139').write_text(json.dumps(event(34139, [['title', 'Mix']] + [['a', r] for r in refs])))
    fetch()
    saved = {p: p.read_bytes() for p in data.rglob('*.json')}
    assert len(saved) == 6
    (root / '20').write_text('')
    (root / '22').write_text(json.dumps({'kind': 22}))
    (root / '36787').write_text(json.dumps(tracks[0]))
    (root / '0').write_text(json.dumps(event(0, [], 'new')))
    fetch(fail='36787', expected=1)
    assert all(p.read_bytes() == before for p, before in saved.items())
    (root / '36787').write_text('invalid JSON')
    fetch(expected=1)
    assert all(p.read_bytes() == before for p, before in saved.items())
    (root / '36787').write_text(json.dumps(tracks[0] | {'tags': None}))
    fetch(expected=1)
    for path, before in saved.items():
        if path.name == 'profile.json':
            assert json.loads(path.read_text())[0]['id'] == 'new'
        else:
            assert path.read_bytes() == before
    print('PASS: one request for six kinds, independent refresh, empty, malformed and failed responses')

    shutil.copytree('layouts', root / 'layouts')
    shutil.copy('hugo.toml', root)
    subprocess.run(['hugo', '--source', tmp, '--themesDir', str(Path('themes').resolve())],
                   check=True, stdout=subprocess.DEVNULL)
    page = (root / 'public/playlists/mix/index.html').read_text()
    queue = json.loads(html.unescape(re.search(r'data-playlist-tracks="([^"]+)"', page)[1]))
    assert [t['id'] for t in queue] == ['two', 'one', 'two']
    assert queue[0]['content'] == 'lyrics'
    print('PASS: Hugo resolves full track addresses, preserves order, duplicates and lyrics')

    (root / '22').write_text('')
    fetch('--allow-empty', '20', fail='20', expected=1)
    assert json.loads((data / 'pictures/photos.json').read_text())
    fetch('--allow-empty', '20', expected=1)
    assert json.loads((data / 'pictures/photos.json').read_text()) == []
    assert json.loads((data / 'videos/videos.json').read_text())
    print('PASS: explicit empty result is scoped to one kind and requires a successful request')
