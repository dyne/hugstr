#!/bin/bash

# Configuration
PUBKEY="setto@basspistol.org"
RELAY="wss://tortellino.basspistol.org"
DATA_DIR="data"

PUBKEY="$PUBKEY" RELAY="$RELAY" DATA_DIR="$DATA_DIR" bash "$(dirname "$0")/fetch-blossom.sh" ||
    echo "Blossom refresh failed, keeping previous servers." >&2

# Clean up old JSON files (optional)
# rm -f data/*/*.json

# Define kind mappings
declare -A KINDS
KINDS[0]="profile/profile"
KINDS[30023]="longform/blog"
KINDS[36787]="music/tracks"
KINDS[20]="pictures/photos"
KINDS[22]="videos/videos"

# Fetch each kind
for kind in "${!KINDS[@]}"; do
    output="${KINDS[$kind]}"
    echo "Fetching kind $kind..."

    # Create directory if it doesn't exist
    mkdir -p "$DATA_DIR/$(dirname "$output")"

    # Fetch and convert to JSON
    nak req -k "$kind" -a "$PUBKEY" "$RELAY" | jq -s '.' > "$DATA_DIR/$output.json"

    echo "Saved to $DATA_DIR/$output.json"
done

echo "All data fetched and converted!"
echo "JSONL files have been removed."

echo "Building website"
