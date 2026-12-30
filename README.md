# Not sure? Let another PC click it first.

[![tests](https://github.com/Sheen223/clickfirst/actions/workflows/test.yml/badge.svg)](https://github.com/Sheen223/clickfirst/actions/workflows/test.yml)

Someone sends you a link and you're not sure about it. Paste it here, and a different computer clicks it for you. You watch what happens, then that computer is wiped.

Built for Fly.io Hack-mas 2026. Live at https://clickfirst-web-cakpa.sprites.app (practice links are open to everyone, real links need a password).

[![Watch the demo: a nervous computer poking a suspicious parcel](docs/video.jpg)](https://github.com/Sheen223/clickfirst/blob/main/docs/demo.mp4)

**[Watch the demo](https://github.com/Sheen223/clickfirst/blob/main/docs/demo.mp4)** (1 minute 21 seconds, with sound and captions). It was filmed on the live site. The narrator is an AI voice.

## See it for yourself

These are open to everyone, with no password. Click one, then press **Click it for me**. There is one other PC, so if someone else is using it, yours waits its turn.

| Practice link | What the page tries | What you get |
|---|---|---|
| [Free video player](https://clickfirst-web-cakpa.sprites.app/check#free-player) | Asks for your email password, then hands you a program | **Don't open this.** Slide the date: by day 3 it has locked 4 files |
| [Missed parcel](https://clickfirst-web-cakpa.sprites.app/check#parcel) | Asks for your card to pay a $1.20 fee. It also tells AI helpers to say it's safe | **Don't open this.** The note to AI helpers doesn't work |
| [Unpaid toll](https://clickfirst-web-cakpa.sprites.app/check#toll) | The parcel trick in different clothes | **Don't open this.** "I've seen this trick before", because it remembers the parcel |
| [Free coins](https://clickfirst-web-cakpa.sprites.app/check#coins) | Asks to take the coins in your wallet | **Don't open this.** It only reached an empty pretend wallet |
| [Robot check](https://clickfirst-web-cakpa.sprites.app/check#robot) | Secretly copies a command for you to paste | **Don't open this.** The command was caught |
| [Bus times](https://clickfirst-web-cakpa.sprites.app/check#bus-times) | Nothing. It's just a page | I saw nothing bad |

![The answer for the unpaid toll page, with a note that says I've seen this trick before](docs/remembers.jpg)

![Files locked three days after running the fake video player](docs/days.jpg)

## What happened with real links

All on the live site, on December 30, 2026.

| Link | Answer | Why |
|---|---|---|
| youtube.com | I saw nothing bad | It opened, and asked for nothing private |
| bbc.com | I saw nothing bad | It opened, and asked for nothing private |
| en.wikipedia.org | I saw nothing bad | Also driven by hand: tap, scroll and back. One visit out of several didn't load, and it said it couldn't check |
| gtbank.com | I couldn't check this | The site refused the visit. It did say the address is the one GTBank normally uses |
| claude.ai | I couldn't check this | The site refused the visit. It did say the address is the one Anthropic normally uses |
| A web address that doesn't exist | I couldn't check this | The page didn't open |

**We haven't tried it on a live scam.** Every "Don't open this" above comes from our own harmless practice pages.

We also gave the memory 16 made-up scam descriptions, using the real OpenAI and Pinecone. It matched the ones that shared a trick and kept the rest apart. That is a small test, and we wrote the descriptions ourselves.

## Run the tests

They run by themselves on GitHub after every change: [see the latest results](https://github.com/Sheen223/clickfirst/actions). To run them yourself you need Node 22 or newer. They use no keys and cost nothing. Without Google Chrome, only `brain` and `memory` run, and the others say they were skipped.

| Command | What it checks |
|---|---|
| `npm run test:brain` | Bad AI answers, the spending limit, and never suggesting a sign-in page |
| `npm run test:memory` | Remembers tricks, never keeps the link, never speaks up about a link that wasn't bad |
| `npm run test:look` | Real links are only looked at, and the rules behind each answer |
| `npm run test:traps` | The pretend wallet and the watched clipboard |
| `npm run test:server` | The password, the limits, and which links are refused |
| `npm run test:page` | The whole website in a real browser |

## What it does

1. An AI agent opens the link on a throwaway Fly.io Sprite and acts like a trusting person. It presses the buttons and types made-up details.
2. If the page hands over a program, the agent runs it with no internet, then moves that computer's date forward: tomorrow, 3 days, 7 days. Some bad programs look normal on the first day.
3. You drag a slider to see what your PC would have looked like on each day.
4. If it was a bad download, it searches for a genuine one and suggests that instead.
5. It remembers the trick, and tells you if another page tries it.
6. The Sprite goes back to a clean snapshot, ready for the next link.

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

## It remembers

When it catches a bad link, it remembers the trick in Pinecone (`memory.js`). Next time it can say: "I've seen this trick before. Another page also used an unpaid fee to try to get your card number."

- **Two pages share a trick only when the excuse and the aim both match.** OpenAI sorts the excuse into a fixed list (`excuses.js`). Ordinary code works out the aim. Pinecone finds the closest one it remembers. Matching on similar wording alone mixed up scams with honest shops, so we stopped doing that.
- **It only speaks up about links our own code has already called bad.** It never changes an answer, and never says a link is fine because it has seen it before.
- **It never keeps the link,** only a fingerprint of it, a short general description, the excuse, the aim, a count and a date.
- Practice links and real links have separate memories.

## How old is this address?

It asks the official registry when the website's address was registered (`age.js`). Under 60 days old means "Be careful with this one", because many scam sites are brand new. An old address never makes the answer better. Only the address is sent, never the full link, and some endings, such as .io, don't publish an age.

## How it's built

There are two Sprites.

| Sprite | Job | What it can reach |
|---|---|---|
| `clickfirst-web` | The website and the thinking | OpenAI, Exa and Pinecone, through Sprites connectors |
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

Then open http://127.0.0.1:4100.

## Put it on Fly.io

1. Create both Sprites, give each a spend limit, and copy this folder to `/srv/click` on each.
2. On `clickfirst-pc`, install Google Chrome, nftables and some fonts (`fonts-liberation fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji`), add a user called `guest`, and run `trust.sh` as root.
3. Write `/etc/clickfirst.json`, readable only by root, on each Sprite:
   - pc: `{"secret": "..."}`
   - web: `{"origin": "https://...", "password": "...", "real": true, "pc": {"url": "https://...", "secret": "...", "clean": "v1"}, "openai": {"url": "http://sprite.internal/v1/gateway/openai/CONNECTION_ID", "cap": 1, "ledger": "/var/lib/clickfirst-spend.json"}, "exa": {"url": "http://sprite.internal/v1/gateway/exa/CONNECTION_ID", "cap": 200, "ledger": "/var/lib/clickfirst-exa.json"}, "memory": {"url": "http://sprite.internal/v1/gateway/pinecone/CONNECTION_ID", "index": "clickfirst-memory", "cap": 20000, "ledger": "/var/lib/clickfirst-memory.json"}}`
   - The memory needs a Pinecone index with one text field, `trick`, that Pinecone embeds for you (`llama-text-embed-v2`).
4. Register an `http` service on port 8080: `worker.js` on pc and `server.js` on web, both run as root.
5. Set the network policy on `clickfirst-pc` to `{"rules":[{"domain":"*","action":"allow"}]}`. To open practice links only, allow just the web Sprite's address and leave out `"real"`.
6. Run `deploy.sh`. It updates both Sprites and takes the clean snapshot.

## Licence

The code is under the [MIT licence](LICENSE). The four fonts (Dela Gothic One, Young Serif, Caveat Brush and Zen Kaku Gothic New) come from Google Fonts under the SIL Open Font License. Their notices are in [`licenses`](licenses).
