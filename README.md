# Not sure? Let another PC click it first.

Someone sends you a link and you're not sure about it. Paste it here, and a different computer clicks it for you. You watch what happens, then that computer is wiped.

Built for Fly.io Hack-mas 2026. Live at https://clickfirst-web-cakpa.sprites.app (practice links are open to everyone, real links need a password).

## What it does

1. An AI agent opens the link on a throwaway Fly.io Sprite and acts like a trusting person. It presses the buttons and types made-up details.
2. If the page hands over a program, the agent runs it with no internet, then moves that computer's date forward: tomorrow, 3 days, 7 days. Some bad programs look normal on the first day.
3. You drag a slider to see what your PC would have looked like on each day.
4. If it was a bad download, it searches for a genuine one and suggests that instead.
5. The Sprite goes back to a clean snapshot, ready for the next link.

## Practice links and real links

| | Practice links (included here) | Real links |
|---|---|---|
| Opens it on the other PC and shows you | Yes | Yes |
| Explains what the page wants | Yes | Yes |
| Checks the address fits who the page says it is | No | Yes |
| Types made-up details, runs the download, moves the date | Yes | No, it only looks |

**Let me drive:** after opening a real link, you can drive the other PC yourself for two minutes. Tap the picture and it taps the same spot, so you can go deeper or prove you're human. You can't type, and downloads are still refused.

## The bait

The other PC carries two things for a bad link to grab at (`traps.js`):

- **A pretend crypto wallet.** It's empty, has no keys and always says no. If a page asks it for permission to take coins, you're told in plain words.
- **A watched clipboard.** Some fake "prove you're human" pages copy a command and tell you to paste it into your computer. This catches the command.

What the bait catches can only make the answer worse, never better.

## How old is this address?

It asks the official registry when the website's address was registered (`age.js`). Under 60 days old means "Be careful with this one", because many scam sites are brand new. An old address never makes the answer better. Only the address is sent, never the full link, and some endings, such as .io, don't publish an age.

## How it's built

There are two Sprites.

| Sprite | Job | What it can reach |
|---|---|---|
| `clickfirst-web` | The website and the thinking | OpenAI and Exa, through Sprites connectors |
| `clickfirst-pc` | Only clicks, types and runs things | Public websites only, and no connectors |

- **The AI never gives the verdict.** It picks the next click and explains things in plain words. Ordinary code in `clicker.js` decides between "Don't open this", "Be careful" and "I saw nothing bad". One practice page tells AI helpers to say it is safe, to test this.
- **The suggested link always comes from Exa's search results,** never from the AI, and the page says it hasn't been opened.
- **The API keys are never on either Sprite.** The connectors hold them.
- **Look-only is enforced on the clicking PC itself** (`pc.js`), not just by the website. It refuses to type, click or run anything.
- **Chrome can't reach private or internal addresses** (`wall.nft`, `links.js`). If that wall isn't up, the clicking PC won't start.
- **Downloads run as a user with no special rights,** cut off from the network and from the Sprite's own controls (`netbox.sh`). The names they try to contact are written down (`dnslog.js`).
- **Spending has a hard stop.** The worst-case cost is counted before each OpenAI call.
- **If the wipe can't be confirmed, it takes no more links.**

## What it can't do yet

- On real links the agent only looks at the first page. After that you can drive. Some sites block computers like this one, and then it says it couldn't check.
- It only runs the practice program included here, which is harmless and only touches made-up files.
- It won't notice a page that attacks the browser silently.
- Wallet requests are only seen if someone taps "Connect wallet". On real links, that's you, while driving.
- It never says a link is safe. Bad pages can hide when they are being tested.
- It misses programs that wait for days without checking the date.
- Sprites run Linux, so it can't show what a Windows program would do.
- It says "Be careful" about any page that asks for a password or card, even a real one.

## Try it on your own PC

You need Node 22 or newer and Google Chrome. There is nothing to install and no key to add. Without OpenAI it uses simple rules to choose its clicks.

```
npm start
```

Then open http://127.0.0.1:4100. To run the checks: `npm run test:server`, `npm run test:page`, `npm run test:look`, `npm run test:traps` and `npm run test:brain`.

## Put it on Fly.io

1. Create both Sprites, give each a spend limit, and copy this folder to `/srv/click` on each.
2. On `clickfirst-pc`, install Google Chrome, nftables and some fonts (`fonts-liberation fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji`), add a user called `guest`, and run `trust.sh` as root.
3. Write `/etc/clickfirst.json`, readable only by root, on each Sprite:
   - pc: `{"secret": "..."}`
   - web: `{"origin": "https://...", "password": "...", "real": true, "pc": {"url": "https://...", "secret": "...", "clean": "v1"}, "openai": {"url": "http://sprite.internal/v1/gateway/openai/CONNECTION_ID", "cap": 1, "ledger": "/var/lib/clickfirst-spend.json"}, "exa": {"url": "http://sprite.internal/v1/gateway/exa/CONNECTION_ID", "cap": 200, "ledger": "/var/lib/clickfirst-exa.json"}}`
4. Register an `http` service on port 8080: `worker.js` on pc and `server.js` on web, both run as root.
5. Set the network policy on `clickfirst-pc` to `{"rules":[{"domain":"*","action":"allow"}]}`. To open practice links only, allow just the web Sprite's address and leave out `"real"`.
6. Run `deploy.sh`. It updates both Sprites and takes the clean snapshot.
