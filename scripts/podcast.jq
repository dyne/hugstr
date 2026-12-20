# Use the same full addresses and newest revisions as resolve-playlists.html.
def catalogue($kind):
  map(select(.kind == $kind)) | sort_by(.created_at)
  | reduce .[] as $e ({};
      ($e.tags | map(select(.[0]=="d")) | last | .[1]) as $d
      | if $d then .["\($kind):\($e.pubkey):\($d)"] = $e.tags else . end);

($events[0] | catalogue(34139)) as $lists |
($music[0] | catalogue(36787)) as $songs |
if .publisher.pubkey != $author then error("Publisher and profile public keys differ") else . end |
def refs($key):
  ($lists[$key] // error("Missing playlist \($key)")) | map(select(.[0]=="a") | .[1]);

if $address != "" then
  ("legacy:" + $legacy) as $old |
  if $lists[$address] == null then error("Missing playlist \($address)")
  elif .releases[$address] then error("Playlist already registered")
  elif $legacy != "" then
    if (.releases[$old].tracks | sort) != (refs($address) | sort) then
      error("Playlist must contain the same tracks as the legacy feed")
    else
      .releases[$address] = (.releases[$old] | del(.tracks) | .published = true) | del(.releases[$old])
    end
  else
    .releases[$address] = {filename:$filename,guid:$guid,published:true}
  end
else . end |
# Discover the publisher's playlists. Match migrations only by complete membership.
[$lists | keys[] | select(startswith("34139:" + $author + ":")) |
  select(($lists[.] | any(.[0]=="public" and .[1]=="false")) | not) |
  select((refs(.) | length) > 0)] as $active |
reduce $active[] as $key (.;
  if .releases[$key] then .
  else
    (refs($key) | sort) as $members |
    [.releases | to_entries[] | select(.key | startswith("legacy:")) |
      select((.value.tracks | sort) == $members)] as $matches |
    if ($matches | length) == 1 and ([$active[] | select((refs(.) | sort) == $members)] | length) == 1 then
      .releases[$key] = ($matches[0].value | del(.tracks) | .published = true) |
      del(.releases[$matches[0].key])
    else
      ($key | split(":")[2:] | join("-") | ascii_downcase | sub("-[0-9]{13}$";"") |
        gsub("[^a-z0-9]+";"-") | gsub("^-|-$";"") | .[:100] | if length==0 then "playlist" else . end) as $slug |
      [.publisher.filename, .releases[].filename] as $taken |
      (first(range(1; ($taken | length)+2) | (if .==1 then $slug else "\($slug)-\(.)" end) + ".xml" |
        . as $file | select($taken | index($file) | not))) as $file |
      .releases[$key] = {filename:$file,published:true}
    end
  end) |
[.publisher, .releases[]] as $feeds |
if ($feeds | group_by(.filename) + (map(select(.guid)) | group_by(.guid)) | any(length > 1)) then
  error("Duplicate feed filename or GUID")
else . end |
. as $registry |
[.releases | to_entries[] | select(.value.published) |
  select(.key as $key | $active | index($key) != null) |
  refs(.key) as $refs |
  if ($refs | length) == 0 or ($refs | unique | length) != ($refs | length)
  then error("Empty or repeated track in \(.key)") else $refs[] end
] | unique | map(. as $ref |
  ($songs[$ref] // error("Missing track \($ref)") | map(select(.[0]=="url")) | last | .[1]) as $url |
  $registry.tracks[$ref] as $item |
  if ($url | type) != "string" or ($url | test("[[:cntrl:]]")) then error("Invalid URL for \($ref)") else
    {ref:$ref,url:$url,guid:$item.guid,
     payees:[$songs[$ref][] | select(.[0]=="zap" and .[1]!=$author) | .[1]],
     probe:($refresh or $item.url != $url or ($item.size // 0) <= 0 or ($item.mime | not))}
  end
) | {registry:$registry,items:.}
