# Not sure? Let another PC click it first.

Someone sends you a link and you're not sure about it. Paste it here, and a different computer clicks it for you. You watch what happens, then that computer is wiped.

Built for Fly.io Hack-mas 2026. Live at https://clickfirst-web-cakpa.sprites.app (clicking needs a password).

## What it does

1. An AI agent opens the link on a throwaway Fly.io Sprite and acts like a trusting person. It presses the buttons and types made-up details.
2. If the page hands over a program, the agent runs it with no internet, then moves that computer's date forward: tomorrow, 3 days, 7 days. Some bad programs look normal on the first day.
3. You drag a slider to see what your PC would have looked like on each day.
4. The Sprite goes back to a clean snapshot, ready for the next link.

## How it's built

There are two Sprites.

| Sprite | Job | What it can reach |
|---|---|---|
| `clickfirst-web` | The website and the thinking | OpenAI, through a Sprites connector |
| `clickfirst-pc` | Only clicks, types and runs things | Our own website, and no connectors |

- **The AI never gives the verdict.** It picks the next click and explains things in plain words. Ordinary code in `clicker.js` decides between "Don't open this", "Be careful" and "I saw nothing bad". One practice page tells AI helpers to say it is safe, to test this.
- **The API key is never on either Sprite.** The connector holds it.
- **Downloads run as a user with no special rights,** cut off from the network and from the Sprite's own controls (`netbox.sh`). The names they try to contact are written down (`dnslog.js`).
- **Spending has a hard stop.** The worst-case cost is counted before each OpenAI call.
- **If the wipe can't be confirmed, it takes no more links.**

## What it can't do yet

- It only opens the practice links included here, and only runs the practice program. The program is harmless and only touches made-up files.
- It never says a link is safe. Bad pages can hide when they are being tested.
- It misses programs that wait for days without checking the date.
- Sprites run Linux, so it can't show what a Windows program would do.
- It warns about any page that asks for a card number, even a real shop.

## Try it on your own PC

You need Node 22 or newer and Google Chrome. There is nothing to install and no key to add. Without OpenAI it uses simple rules to choose its clicks.

```
npm start
```

Then open http://127.0.0.1:4100. To run the checks: `npm run test:server`, `npm run test:page` and `npm run test:brain`.

## Put it on Fly.io

1. Create both Sprites, give each a spend limit, and copy this folder to `/srv/click` on each.
2. On `clickfirst-pc`, install Google Chrome, add a user called `guest`, and run `trust.sh` as root.
3. Write `/etc/clickfirst.json`, readable only by root, on each Sprite:
   - pc: `{"secret": "..."}`
   - web: `{"origin": "https://...", "password": "...", "pc": {"url": "https://...", "secret": "...", "clean": "v1"}, "openai": {"url": "http://sprite.internal/v1/gateway/openai/CONNECTION_ID", "cap": 1, "ledger": "/var/lib/clickfirst-spend.json"}}`
4. Register an `http` service on port 8080: `worker.js` on pc and `server.js` on web, both run as root.
5. Set the network policy on `clickfirst-pc` to allow only the web Sprite's address.
6. Run `deploy.sh`. It updates both Sprites and takes the clean snapshot.
