# Earthtone

**The mood of today's news, country by country.** A 3D globe that colours every country by how tense today's news about it is. Pick a country and the globe flies there, puts it under a spotlight and opens a briefing. It refreshes itself every 15 minutes and costs nothing to run.

More views sit beside the live one, each with its own address:

- **Time machine** (`#time`): drag or play through the last 30 days.
- **Stories** (`#stories`): watch one story get picked up country by country, with each country's headline and tone.
- **Ask** (`#ask`): type a topic and see where in the world it is in the news, and how tense that news is.
- **Warnings** (`#warnings`): countries whose news is suddenly far tenser than their normal, with a public record of how often the flags held up.

## Run it on your computer

    npm install
    npm start        # then open http://localhost:4173

While it runs, it fetches fresh news every 15 minutes. The first run downloads about a week of news, so it takes a while; later runs only read what is new.

## Put it online for free

1. Create a **public** GitHub repository and push this folder to it, with `main` as the branch.
2. In the repository, open Settings, then Pages, and set Source to "GitHub Actions".
3. Open the Actions tab and run "Update globe" once. The site address appears when it finishes.

`.github/workflows/update.yml` then runs every 15 minutes and saves each finished day to `history.json`, `leads.json` and `missed.json`. It needs no keys or secrets. GitHub's own timer proved unreliable, so each update starts the next one and the timer is only a backup. To stop the updates, turn off the workflow in the Actions tab.

## How it works

1. `scripts/collect.mjs` reads headlines from the [GDELT Project](https://www.gdeltproject.org/) and keeps a rolling week. It matches them to 197 countries, plus Kashmir as a region of its own. `scripts/languages.mjs` finds country names in 47 languages besides English; outside Spanish, French, Arabic and Urdu, a name only counts if GDELT also located the article there.
2. `scripts/model.mjs` rates each headline from 1 (calm) to 5 (severe), or drops it as not news. A small open multilingual model turns the headline into numbers, and weights learned from `training/labels.json` turn those into a mood. Claude labelled those 353 headlines.
3. `scripts/events.mjs` groups headlines about the same event, even across languages, then takes a weighted average per country. Severe events weigh eight times as much as ordinary ones and tense ones three times, with a small boost for wide coverage.
4. `scripts/history.mjs` adds one score per country per day to `history.json`. Every day uses the same eight samples of news, so days can be compared fairly.
5. `scripts/overlooked.mjs` finds events with five or more reported deaths that five or fewer outlets covered.
   `scripts/stories.mjs` also writes `blind.json`: for each story told in 12 or more countries, the countries whose own outlets had no headline close to it. Headlines that name no country are kept for a day so that a country is not called quiet on a story it did cover.
6. `scripts/wide.mjs` adds the wide view: how many articles mention each country, their tone, and which countries' outlets write about which. It counts every article GDELT reads, including the languages the rating model can't. GDELT does the hard part by machine-translating world news every 15 minutes.
7. `scripts/stories.mjs` takes the day's most-covered events, finds headlines with the same meaning in every language, and keeps each country's earliest one. It shows the order we saw them in, which is not proof of who copied whom.
8. `scripts/warnings.mjs` flags a country when its score is at least 0.5, and at least 1.5 standard deviations, above its average for the 14 days before. Three days later it checks each flag: right means the average stayed at least 0.3 above normal. The rule was fixed before it was tested, wrong flags stay in the record, and the page shows how often ordinary days pass the same check. A flag shown as live must also pass using every headline, not just the daily samples.
9. `scripts/map.mjs` turns the world map into one 3D mesh ahead of time, and `web/globe.js` draws it with three.js. Colours, heights and the spotlight are worked out in shaders, so the whole scene takes a handful of draw calls and nothing is rebuilt when you hover or fly. News flow is one set of ribbons whose motion is also worked out on the graphics card. When nothing moves, it stops drawing.
10. `public/` is the page itself; `modes.js` and `extras.js` hold the other views. The typeface carries the score too: the tenser the news, the narrower and heavier a country's name.

Briefings are put together from these numbers. I tested four free models that write their own summaries. They invented facts or changed what the headlines said, so the site never publishes AI-written sentences.

**Ask** runs the language model inside the visitor's browser, so there is no server and no bill. `scripts/pocket.mjs` shrinks it from 118 MB to a 26 MB download by keeping only the word pieces plain Latin letters need. On 410 test headlines and questions, 93% came out the same as with the full model (similarity of 0.99 or more); the rest contain rarer words. It finds headlines by meaning across languages and never writes an answer.

**Compare**, in Stories, shows how two countries worded the same story. It puts wording first because tone barely differs between countries within one story.

**Today's video** is a 30-second, 1080 by 1350 MP4 with sound: the day's five biggest stories, each with a factual English headline, where it happened and how many countries reported it, plus a ticker of the rest. Stories are ranked by how many countries told them, with some extra weight for hard news. Opinion pieces are filtered out by word rules in `scripts/stories.mjs`, which can miss some. The music is composed by `web/music.js` from plain waves, with the date as its seed, so each day gets its own track and there is nothing to license. `scripts/clip.mjs` records it each morning with Google Chrome, frame by frame, and keeps it in `data/videos`. Visitors can also record one in their own browser.

**Hand control** turns the globe with a pinch and zooms with two. Google's MediaPipe hand tracker runs in the visitor's browser (about 8 MB of model plus its engine, loaded only when switched on), and no picture leaves the computer. The button only appears where a browser can offer a camera.

## Check the model yourself

1. With `npm start` running, open http://localhost:4173/label and rate 200 headlines. The model's answers are hidden. Progress saves as you go.
2. Run `npm run agreement` to see how often the model matches you. The page shows the result after its next update.

To improve the ratings, correct or add headlines in `training/labels.json` and run `npm run train`. Don't copy your 200 test headlines in there, or the test stops being fair.

`npm run backfill` fills in past days of `history.json` from GDELT's archive.

`scripts/radio.mjs` runs once a week. It takes stations from the volunteer-run [Radio Browser](https://www.radio-browser.info/) directory, opens each stream, and keeps up to four per country that really send sound, news and talk first.

## What visitors choose stays with them

My places, the home country for Blind spots, the last visit's scores and the spin speed are saved in each visitor's own browser (`public/you.js`). There is no account and no server, so any number of people can use the site at once without seeing each other's lists.

## Limits

- Ratings are automatic and some are wrong. About half match the label exactly; nearly all are within one step.
- The "five or more deaths" rule only reads English, so severe events reported only in other languages can be underrated, and Overlooked lists English headlines only.
- News in other languages can still be missed, so Overlooked means overlooked by these sources.
- An outlet's home country comes from its web address or GDELT's list, so some news flow is credited to the wrong country.
- Scores describe news coverage, not how safe a country is.
- Most warnings fade within three days. They follow the news; they don't predict events.
- Story matching is automatic, so a few headlines in a story will be about something else.
- Ask only searches each country's 30 most-covered events, and short or unusual questions match less well.
- Outlet counts include reprints of the same story.

Map outlines come from Natural Earth (public domain). Kashmir is disputed, so it is drawn as a region of its own. The typeface is Archivo (SIL Open Font License).

Keep the GDELT credit and link in "How it works": their terms require it.
