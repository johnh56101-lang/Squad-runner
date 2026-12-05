# WebXR multiplayer setup (Netlify + Render)

This bundle contains:
- `index.html`: your uploaded game, with the multiplayer URL changed to a placeholder.
- `server/relay.js`: the room-based WebSocket relay expected by the game's existing client.
- `server/package.json`: Node.js dependency and start command.
- `render.yaml`: Render Blueprint configuration.

## 1. Deploy the relay to Render

1. Create a GitHub repository and upload the contents of this folder. Keep `render.yaml` at the repository root and keep the `server` folder as-is.
2. In Render, choose **New → Blueprint** and connect that GitHub repository. Render should detect `render.yaml`.
3. Create the service using the **Free** plan. Wait for the deploy to finish.
4. Open the service URL, such as `https://webxr-multiplayer-relay.onrender.com`. The health check should return JSON with `"ok":true`.
5. The WebSocket address is the same host with `wss://`, for example `wss://webxr-multiplayer-relay.onrender.com`.

If you create a Web Service manually instead of using the Blueprint, set:
- Root Directory: `server`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Instance type: Free

## 2. Connect the game

1. Open the bundled `index.html` in a text editor.
2. Find `YOUR-RENDER-SERVICE.onrender.com` in the `MP_URL` line.
3. Replace it with your actual Render hostname. Keep `wss://` and do not add `/` or `/ws` unless you also change the relay's WebSocket path.
4. Upload this updated `index.html` to your existing Netlify site, replacing the old file. Keep the rest of your game's assets/files intact.

## 3. Test with two devices

Open the Netlify game URL on both devices. They will join the `default` room automatically. To use a private room name, add the same query string to both URLs, for example:

`https://YOUR-GAME.netlify.app/?room=testroom`

Both players must use the exact same room name. Room names may contain letters, numbers, underscores, and hyphens.

## Notes

- Render's free web services sleep after 15 minutes without inbound HTTP requests or WebSocket messages. A sleeping service can take about a minute to wake when the next player connects.
- Free services can restart. Connected players should reconnect automatically using the game's existing retry logic.
- This is a lightweight relay, not a persistent game database. Player positions are relayed live and are not saved.
- The relay caps rooms at 32 connected players and limits incoming messages to 16 KB.
- Your game still needs to be served over HTTPS for WebXR on Android browsers.
