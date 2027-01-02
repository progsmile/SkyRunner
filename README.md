# Sky Bridge

**Windows:** double-click `start.bat` (nothing to install). The game opens in the browser; close the black window to stop it. Another port: `start.bat 9000`.

**Linux:** run `./start.sh` (needs Python 3), then open http://localhost:8080.

Opening index.html directly does not work: browsers block modules and models on file://.

- Keyboard: WASD or arrows to run, Space to jump, N or the flag button for the next location
- Music: put mp3 (or m4a, ogg, wav) files into `music/`; they play in random order, one fading into the next. M or the speaker button turns all sound off. Volume: `musicVolume` in `CFG`
- Every attempt starts on a unicycle; once he is knocked off it he goes on by foot, a little slower (`foot` in `CFG`)
- Touch: drag to run, tap to jump
- `?round=4` starts at a location (1-11); `?stream` hides the buttons and lets the bot run (it presses the same arrow keys as a player and makes a player's mistakes); `?stream&buttons` does the same but keeps the gift buttons
- Gifts from code: `window.gift({ user: 'Kate', gift: 'rose', count: 5 })`, gift is the TikTok name: `Rose`, `Finger Heart`, `Rosa`, `Donut` or `Corgi`. They throw fish, punch, shake the bridge or send a car the other way; what each one does is in the `GIFTS` table in `game.js`
- Gifts over WebSocket: `?ws=ws://localhost:PORT`, same object as JSON
- Settings: `CFG` at the top of `game.js`

## Licences
- fish.glb: Khronos BarramundiFish, CC0
- hero.glb: readyplayer.me sample from the three.js examples. Check the licence or replace the model before going live.
- lib/: three.js, MIT
