# Sky Bridge

**Windows:** double-click `start.bat` (nothing to install). The game opens in the browser; close the black window to stop it. Another port: `start.bat 9000`.

**Linux:** run `./start.sh` (needs Python 3), then open http://localhost:8080.

Opening index.html directly does not work: browsers block modules and models on file://.

- Keyboard: WASD or arrows to run, Space to jump, N for the next location
- Music: put mp3 (or m4a, ogg, wav) files into `music/`; they play in random order, one fading into the next. M turns all sound off. Volume: `musicVolume` in `CFG`
- Every attempt starts on something with wheels: a unicycle, an electric scooter, a Segway, an electric one-wheeler or a bicycle (`rides.js`), in a random order. Another one waits at every gate. Once he is knocked off he goes on by foot, a little slower (`foot` in `CFG`), until the next gate
- The bot steers a little against fish and punches it sees coming (`brace` in `CFG`: how often, 0 turns it off)
- **Trailer:** `?preview` plays 30 seconds over and over: the title and eight short scenes in eight locations, without buttons, names and the noise of gifts, only music and wind. Scenes, cameras and seeds are in `preview.js`
- Touch: drag to run, tap to jump
- `?round=4` starts at a location (1-11), after that they follow one after the other; `?stream` lets the bot run (it presses the same arrow keys as a player and makes a player's mistakes) and turns the gift buttons into a guide for the viewers; `?stream&buttons` does the same but the buttons can be clicked
- Gifts from code: `window.gift({ user: 'Kate', gift: 'rose', count: 5 })`, gift is the TikTok name: `Rose`, `Finger Heart`, `Rosa`, `Donut` or `Corgi`. They throw fish, punch, shake the bridge or send a car the other way; what each one does is in the `GIFTS` table in `game.js`
- Every gift is greeted with a loud FAAH!, the dearer the longer (`RUDE` in `game.js`, which also knows `fart` and `burp`); `rude: false` in `CFG` turns it off
- Likes and followers: `live.like({ count: 20 })`, every `likesPerGust` likes blow a gust of wind; `live.follow({ user: 'Kate' })` gives him a shield for `shieldTime` seconds. The like and follow buttons do the same for testing
- On screen: runs that made it and falls, top gifters, hunter of the day (who knocked him off most often). `avatar: 'https://...'` in a gift or follow shows the viewer's picture. Fish, glove, car and shake carry a plate with the picture and name of the giver (`tags.js`); there the picture's server must allow use by other sites (CORS), otherwise the first letter of the name is shown
- **TikTok live stream:** double-click `tiktok.bat` and type the name of the account that is live (Node.js 20 or newer is needed; the first start installs the library). It opens `http://localhost:8090/?stream&live`, which goes into the stream as a browser source. `tiktok.bat --test` sends made-up viewers instead. The program (`tiktok/bridge.js`) only listens on this computer and also passes on the pictures of the viewers. It uses tiktok-live-connector (AGPL-3.0), an unofficial library: it needs no password, but asks the server of Euler Stream for access to the stream, and TikTok may break it at any time
- Gaps: in every span a few planks are missing, at a new place every run (`gaps` in `CFG`: how many per span, 0 turns them off; `gapMiss`: how often the bot jumps too late)
- Events over WebSocket: `?ws=ws://localhost:PORT`, as JSON: `{ "event": "gift", "data": {...} }`, also `like` and `follow`. `live.js` reads the field names of tiktok-live-connector (`user.nickname`, `giftDetails.giftName`, `repeatCount`, `repeatEnd`, `likeCount`) and the short form `{ user, gift, count }`. With `?ws` the score of the day survives a reload
- Settings: `CFG` at the top of `game.js`

## Licences
- fish.glb: Khronos BarramundiFish, CC0
- hero.glb: readyplayer.me sample from the three.js examples. Check the licence or replace the model before going live.
- lib/: three.js, MIT
