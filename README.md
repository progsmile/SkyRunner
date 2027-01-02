# Sky Bridge

**Windows:** double-click `start.bat` (nothing to install). The game opens in the browser; close the black window to stop it. Another port: `start.bat 9000`.

**Linux:** run `./start.sh` (needs Python 3), then open http://localhost:8080.

Opening index.html directly does not work: browsers block modules and models on file://.

- Keyboard: WASD or arrows to run, Space to jump, N or the flag button for the next location
- Music: put mp3 (or m4a, ogg, wav) files into `music/`; they play in random order, one fading into the next. M or the speaker button turns all sound off. Volume: `musicVolume` in `CFG`
- Every attempt starts on a unicycle; once he is knocked off it he goes on by foot, a little slower (`foot` in `CFG`)
- Touch: drag to run, tap to jump
- `?round=4` starts at a location (1-11); `?stream` lets the bot run (it presses the same arrow keys as a player and makes a player's mistakes) and turns the gift buttons into a guide for the viewers; `?stream&buttons` does the same but the buttons can be clicked
- Gifts from code: `window.gift({ user: 'Kate', gift: 'rose', count: 5 })`, gift is the TikTok name: `Rose`, `Finger Heart`, `Rosa`, `Donut` or `Corgi`. They throw fish, punch, shake the bridge or send a car the other way; what each one does is in the `GIFTS` table in `game.js`
- Likes and followers: `live.like({ count: 20 })`, every `likesPerGust` likes blow a gust of wind; `live.follow({ user: 'Kate' })` gives him a shield for `shieldTime` seconds. The like and follow buttons do the same for testing
- On screen: runs that made it and falls, top gifters, hunter of the day (who knocked him off most often). `avatar: 'https://...'` in a gift or follow shows the viewer's picture
- Events over WebSocket: `?ws=ws://localhost:PORT`, as JSON: `{ "event": "gift", "data": {...} }`, also `like` and `follow`. `live.js` reads the field names of tiktok-live-connector (`user.nickname`, `giftDetails.giftName`, `repeatCount`, `repeatEnd`, `likeCount`) and the short form `{ user, gift, count }`. With `?ws` the score of the day survives a reload
- Settings: `CFG` at the top of `game.js`

## Licences
- fish.glb: Khronos BarramundiFish, CC0
- hero.glb: readyplayer.me sample from the three.js examples. Check the licence or replace the model before going live.
- lib/: three.js, MIT
