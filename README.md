# Sky Bridge

**Windows:** double-click `start.bat` (nothing to install). The game opens in the browser; close the black window to stop it. Another port: `start.bat 9000`.

**Linux:** run `./start.sh` (needs Python 3), then open http://localhost:8080.

Opening index.html directly does not work: browsers block modules and models on file://.

- Keyboard: WASD or arrows to run, Space to jump, N or the Next round button for the next location
- Touch: drag to run, tap to jump
- `?round=4` starts at a location (1-11); `?stream` hides the buttons and lets the bot run (it presses the same arrow keys as a player); `?stream&buttons` does the same but keeps the Rose and Donut buttons
- Gifts from code: `window.gift({ user: 'Kate', gift: 'rose', count: 5 })`, gift is `rose` (a school of 10 fish) or `donut` (a boxing hook, twice as strong as a rose)
- Gifts over WebSocket: `?ws=ws://localhost:PORT`, same object as JSON
- Settings: `CFG` at the top of `game.js`

## Licences
- fish.glb: Khronos BarramundiFish, CC0
- hero.glb: readyplayer.me sample from the three.js examples. Check the licence or replace the model before going live.
- lib/: three.js, MIT
