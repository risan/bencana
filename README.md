# Bencana

[bencana.risanb.com](https://bencana.risanb.com): deaths and damaged homes from disasters in every province, city and regency of Indonesia, 2013–2023. The numbers come
from BNPB, the national disaster agency. A sister site of [Wilayah ID](https://wilayah.risanb.com/).

## Data

| File | Contents |
| --- | --- |
| `data/disasters/<year>.csv` | The numbers of BNPB for each city and regency. No row means that nothing was recorded. |
| `data/corrections.csv` | Where the site has another number of victims or homes than BNPB, and why |
| `data/events.csv` | Big disasters that the pages name, each with a source |
| `data/regions.csv`, `data/borders/` | From Wilayah ID |

`npm run scrape` downloads the Excel files that BNPB links in its [open data catalogue](https://data.bnpb.go.id/)
(CC BY) into `raw/`, and turns them into the CSV files. It stops when a file has something unexpected.

Rules that keep the numbers right:

- **The name says which region it is, not the code.** Until 2022, the files have the codes of BPS, and later those of
  the Ministry of Home Affairs. The same number is often another region.
- **No number of events.** BNPB changed how it counts them in 2024, and regions count in their own way.
- **Homes with light damage are not in the totals**, because they often include homes that were only flooded.
- **A disaster that is there twice counts once.** Until 2019, [DesInventar](https://www.desinventar.net/) has every
  disaster of BNPB's database. Two entries of one region within four days, with at least 3 victims each and almost the
  same number, count once. `data/corrections.csv` has our number, BNPB's stays in `data/disasters/`.

Before a new year goes in, compare its totals with the yearbook of BNPB, and its highest numbers with news reports.

## Work on it

```sh
npm ci
npm run dev
npm test
npm run build && npm run test:e2e
```
