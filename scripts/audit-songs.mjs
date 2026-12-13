import { readFileSync } from "node:fs";

const { songs } = JSON.parse(readFileSync("public/songs.json", "utf8"));
console.log(`Total songs: ${songs.length}`);

for (const meta of songs) {
  const data = JSON.parse(readFileSync(`public/${meta.data}`, "utf8"));
  const lyrics = data.lyrics ?? [];
  const ouen = data.ouenPoints ?? [];
  const badTime = lyrics.filter((l) => l.end <= l.start).length;

  let chorusJpTotal = 0;
  let chorusJpRomaji = 0;
  for (const point of ouen) {
    for (const action of point.actions ?? []) {
      if (action.type === "chorus" && action.text && /[\u3040-\u30FF\u4E00-\u9FFF]/.test(action.text)) {
        chorusJpTotal++;
        if (action.romaji) chorusJpRomaji++;
      }
    }
  }

  console.log(
    `${meta.id} | ${meta.title} | lyrics:${lyrics.length} | ouen:${ouen.length} | jpChorusRomaji:${chorusJpRomaji}/${chorusJpTotal} | note:${Boolean(data.note)} | badTime:${badTime}`,
  );
}
