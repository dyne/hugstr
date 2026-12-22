# SPDX-License-Identifier: GPL-3.0-or-later
# Resolve events in the same revision order as podcast.jq.
def catalogue($kind):
  map(select(.kind == $kind)) | sort_by(.created_at)
  | reduce .[] as $e ({};
      ($e.tags | map(select(.[0]=="d")) | last | .[1]) as $d
      | if $d then .["\($kind):\($e.pubkey):\($d)"] = $e.tags else . end);
def tags($name): map(select(.[0] == $name) | .[1]);
def required: (. // "" | gsub("^[[:space:]]+|[[:space:]]+$"; "")) | if . == "" then error("Missing GUID") else . end;
def unique_values($field):
  if group_by(.[$field]) | any(length > 1) then error("Duplicate \($field)") else . end;

# Use reciprocal links first because the local files may have been renamed.
def filename($feed):
  [$feeds[].links[] | select(.[0] == $feed.guid and .[1]) | .[1]
    | split("?")[0] | split("#")[0] | split("/")[-1]] | unique
  | if length > 1 then error("Conflicting URLs for \($feed.file)") else
      (.[0] // ($feed.file | split("/")[-1])) end
  | if test("^[a-z0-9][a-z0-9_-]*\\.xml$") then . else error("Invalid filename \(.)") end;

. as $original |
if .publisher.pubkey != $author then error("Publisher and profile differ") else . end |
($music[0] | catalogue(36787) | to_entries |
  map({ref:.key, url:(.value | tags("url") | last)})) as $songs |
($lists[0] | catalogue(34139) | to_entries |
  map(select(.key | startswith("34139:\($author):")) |
      select((.value | tags("public") | last) != "false") |
      {key, members:(.value | tags("a") | sort)})) as $playlists |

def resolve_item:
  .url as $oldUrl | ($urlMap[0][$oldUrl] // $oldUrl) as $url | (.guid | required) as $guid |
  ([$songs[] | select($url and .url == $url) | .ref] +
   [$original.tracks | to_entries[] | select(.value.guid == $guid) | .key] | unique) as $refs |
  if ($refs | length) != 1 then error("\($refs | length) track matches for \($url) (\($guid))")
  else {ref:$refs[0], guid:$guid} end;

def destination($feed; $members):
  if $feed.medium == "publisher" then "publisher"
  elif ($members | length) == 0 then error("Empty feed \($feed.file)")
  else
    [$playlists[] | select(.members == ($members | sort)) | .key] |
    if length > 1 then error("Ambiguous playlist \($feed.file)")
    elif length == 1 then .[0]
    else ([$original.releases | to_entries[] | select(.value.guid == $feed.guid) | .key][0]
          // "legacy:\($feed.guid)") end
  end;

reduce ($feeds | map(.guid |= required) | unique_values("guid") | .[]) as $feed
  ({registry:., items:{}, seen:{}, report:[], changes:0};
    filename($feed) as $name |
    (if $feed.medium == "publisher" then [] else
       $feed.items | map(resolve_item) | unique_values("ref") end) as $items |
    ($items | map(.ref)) as $members |
    destination($feed; $members) as $key |
    if .seen[$key] then error("Multiple feeds match \($key)") else .seen[$key] = true end |
    .report += ["\($feed.file) -> \($key) (\($name), \($feed.guid))"] |
    (if $key == "publisher" then ["registry","publisher"]
     else ["registry","releases",$key] end) as $path |
    getpath($path) as $old |
    if $old == null and ($key | startswith("legacy:") | not) then error("Run scripts/podcast.sh first")
    elif $old.tracks and (($old.tracks | sort) != ($members | sort)) then error("Reservation membership differs")
    elif $old.guid != $feed.guid or $old.filename != $name then
      .changes += 1 | setpath($path; ($old // {published:false, tracks:$members}) +
        {guid:$feed.guid,filename:$name})
    else . end |
    reduce $items[] as $item (.;
      $item.ref as $ref |
      if .items[$ref] and .items[$ref] != $item.guid then error("Conflicting GUIDs for \($ref)")
      else .items[$ref] = $item.guid end |
      if .registry.tracks[$ref].guid != $item.guid then
        .report += ["\($ref) -> \($item.guid)"] |
        .changes += 1 | .registry.tracks[$ref].guid = $item.guid
      else . end)) |
([.registry.publisher, .registry.releases[]] | unique_values("filename") | unique_values("guid")) as $checked |
([.registry.tracks[]] | unique_values("guid")) as $checked_tracks |
.
