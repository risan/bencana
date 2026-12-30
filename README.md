# Bencana

[bencana.datatins.com](https://bencana.datatins.com): deaths and damaged homes from disasters in every province, city and regency of Indonesia since 2013. The numbers come
from BNPB, the national disaster agency. It also has the strong earthquakes near each of them since 1973, from the U.S. Geological Survey. A sister site of [Wilayah ID](https://wilayah.datatins.com/).

## Data

| File | Contents |
| --- | --- |
| `data/disasters/<year>.csv` | The numbers of BNPB for each city and regency; no row means that nothing was recorded there. A year that BNPB has only by province, such as 2025, has a row for every province instead. |
| `data/corrections.csv` | Where the site has another number of victims or homes than BNPB, and why |
| `data/doubts.csv` | Numbers of BNPB that look wrong, without a better one |
| `data/events.csv` | Big disasters that the pages name, each with a source |
| `data/earthquakes.csv` | Earthquakes of magnitude 5 or more near Indonesia since 1973 |
| `data/regions.csv`, `data/borders/` | From Wilayah ID |

`npm run scrape` downloads the Excel files that BNPB links in its [open data catalogue](https://data.bnpb.go.id/)
(CC BY) into `raw/`, and turns them into the CSV files. It stops when a file has something unexpected.

The files of [2024](https://data.bnpb.go.id/dataset/36d9a6b5-9755-4515-8f8d-16e29843abc4) (ODbL, and so is
`data/disasters/2024.csv`) refuse programs. Save the files `...-menurut-kabupaten-2024.xlsx` by hand in `raw/2024/`, then
run `node scrapers/build.js 2024`.

For [2025](https://data.bnpb.go.id/dataset/kompilasi-data-kejadian-dan-dampak-bencana-2025), BNPB has numbers only by province: there is nothing by city or regency. Save the files
`jumlah-...-menurut-provinsi-2025.xlsx` and `rekapitulasi-...-menurut-provinsi-2025.xlsx` in `raw/2025/`, then run
`node scrapers/build.js 2025`. `data/disasters/2025.csv` has a row for each province, with the dead, missing, injured,
affected, displaced and damaged homes. The site sees from the rows whether a year has cities or only provinces. When the
files `...-menurut-kabupaten-2025.xlsx` are in `raw/2025/`, the scraper reads those. Their form is not known yet, so it
may stop. Tests pin the published numbers of a year, so they need the new numbers then. The licence
of the files of 2025 is [ODC-By](https://opendatacommons.org/licenses/by/1-0/).

Rules that keep the numbers right:

- **The name says which region it is, not the code.** Until 2022, the files have the codes of BPS, and later those of
  the Ministry of Home Affairs. The same number is often another region.
- **No number of events.** BNPB changed how it counts them in 2024, and regions count in their own way.
- **Homes with light damage are not in the totals**, because they often include homes that were only flooded.
- **Homes stop at 2023.** For 2024 and 2025, BNPB has one number for heavy, medium and light damage together. It is on the
  page of a region, but not on the map and not in a total.
- **A disaster that is there twice counts once.** Until 2019, [DesInventar](https://www.desinventar.net/) has every
  disaster of BNPB's database. Two entries of one region within four days, with at least 3 victims each and almost the
  same number, count once. `data/corrections.csv` has our number, BNPB's stays in `data/disasters/`.

`npm run scrape:earthquakes` gets the earthquakes of this year and the one before from the catalogue of the
[USGS](https://earthquake.usgs.gov/fdsnws/event/1/), and `-- --all` gets all since 1973. A
[workflow](.github/workflows/earthquakes.yml) runs it every day and commits the changes. The data of the USGS is in the
public domain. Rows with the source `isc-gem` are from the [ISC-GEM catalogue](https://doi.org/10.31905/d808b825), with the
licence CC BY-SA 3.0. `magnitude_source` has the code of who measured the magnitude; `hrv` and `gcmt` are
[Global CMT](https://www.globalcmt.org/).

The animated map on `/gempa/` reads `/gempa/timelapse.json`, a small copy of this file that the build makes
(`src/lib/timelapse.js`).

The run uses an answer only when it has as many earthquakes as the USGS counts, every row is complete, and hardly any
earthquake that we already have is missing. Otherwise it fails, and the site keeps the old file.

Before a new year goes in, compare its totals with the yearbook of BNPB, and its highest numbers with news reports.

## Work on it

```sh
npm ci
npm run dev
npm test
npm run build && npm run test:e2e
```

Visits and errors in the browser go to [PagePatrol](https://github.com/risan/pagepatrol), the site owner's own server. Errors
go there only from the live site, and PagePatrol accepts visits only from it. A build of `main` in Workers Builds uploads the
source maps with the build secret `OOOPS_UPLOAD_TOKEN`, and every build deletes them. Do not edit `src/vendor/pagepatrol`. To update it, run `npm run export -- https://patrol.risanb.com /path/to/bencana/src/vendor/pagepatrol` in the folder `client` of PagePatrol.

The design is shared with the sister sites: the list of equal files is in the README of [wilayah-id](https://github.com/risan/wilayah-id#deployment).
