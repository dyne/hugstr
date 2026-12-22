# SPDX-License-Identifier: GPL-3.0-or-later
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

($hashes | map({key:(.[1] | tojson), value:.[0]}) | from_entries) as $digests |
def fingerprint: $digests[sort | tojson] // error("Missing playlist fingerprint");

# Upgrade previous snapshots without changing feed identities or legacy reservations.
(.releases[] | select(.members != null)) |=
  (.membershipHash = (.members | fingerprint) | del(.members)) |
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
# Only choose a filename on first registration. Mirror Hugo's ASCII playlist slug.
def new_filename($key):
  ([$lists[$key][] | select(.[0]=="title") | .[1]] | last // "" |
    gsub("[^a-zA-Z0-9]+";"-") | ascii_downcase | .[:100] | gsub("^-|-$";"")) as $title |
  (if $title != "" then $title else
    ([$events[0][] | select(.kind == 34139 and .pubkey == $author) |
       select(any(.tags[]; .[0]=="d" and "34139:\($author):\(.[1])" == $key))]
     | max_by(.created_at).id[:12])
   end) as $slug |
  [.publisher.filename, .releases[].filename] as $taken |
  first(range(1; ($taken | length)+2) |
    (if .==1 then $slug else "\($slug)-\(.)" end) + ".xml" |
    . as $file | select($taken | index($file) | not));

# Compare complete address sets independently of playback order. A private or
# empty playlist still exists, so never transfer its identity to another one.
("34139:" + $author + ":") as $prefix |
[$lists | keys[] | select(startswith($prefix)) |
  select(($lists[.] | any(.[0]=="public" and .[1]=="false")) | not) |
  select((refs(.) | length) > 0)] as $active |
[.releases | to_entries[] |
  select((.key | startswith("legacy:")) or
         ((.key | startswith($prefix)) and $lists[.key] == null)) |
  {key, hash:(.value.membershipHash // (.value.tracks | select(. != null) | fingerprint))}] as $missing |
($active | map({key:.,value:(refs(.) | fingerprint)}) | from_entries) as $current |
reduce $active[] as $key (.;
  $current[$key] as $hash |
  (if .releases[$key] then .
   else
     [$missing[] | select(.hash == $hash) | .key] as $matches |
     if ($matches | length) == 1 and
        ([$active[] | select($current[.] == $hash)] | length) == 1 then
       $matches[0] as $old |
       .releases[$key] = (.releases[$old] |
         if ($old | startswith("legacy:")) then del(.tracks) | .published = true else . end) |
       del(.releases[$old])
     else
       .releases[$key] = {filename:new_filename($key),published:true}
     end
   end) |
  .releases[$key].membershipHash = $hash) |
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
