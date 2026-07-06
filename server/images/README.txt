PUT YOUR PUZZLE IMAGES HERE
===========================

Each SUBFOLDER of this directory becomes a CATEGORY in the game.
Each IMAGE FILE inside a subfolder becomes a PUZZLE.

Example:

  server/images/
    My Vacation/          -> category "My Vacation"
      beach.jpg           -> puzzle "Beach"
      sunset-pier.png     -> puzzle "Sunset Pier"
    Art/                  -> category "Art"
      starry_night.jpg    -> puzzle "Starry Night"

Rules:
  - Supported formats: .jpg  .jpeg  .png  .webp
  - Images directly in this folder (not in a subfolder) are ignored.
  - Folder/file names become display names ("sunset-pier" -> "Sunset Pier").
  - Landscape images around 1000-2000 px on the long edge work best.
    Bigger is fine but loads slower on the phone.
  - Add/remove files while the server is running; the app picks up changes
    on its next launch or catalog refresh (pull to refresh not required —
    just reopen the app).

Optional per-category settings — create "_category.json" inside a folder:

  {
    "name": "Fancy Display Name",
    "sortOrder": 2,
    "comingSoon": false,
    "locked": true,
    "coinPrice": 1500,
    "puzzles": {
      "beach.jpg": { "name": "Golden Beach", "locked": true, "coinPrice": 500 }
    }
  }

The "Nature Samples" and "Abstract Samples" folders are generated test
images (npm run seed). Delete them whenever you like.
