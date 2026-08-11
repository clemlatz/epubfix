import epubProcessor from "../src/epub-processor.js";

const { analyzeEpub } = epubProcessor;

const input = document.getElementById("epub-input");

input.addEventListener("change", async () => {
  const file = input.files[0];
  if (!file) return;

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  console.log(`Analyse de "${file.name}" (${bytes.length} octets)...`);

  const analysis = await analyzeEpub(bytes);
  console.log("Corrections trouvées par règle:", analysis.totalCounts);

  const { paragraphIndentConversion } = analysis;
  if (paragraphIndentConversion.eligible) {
    console.log(
      `Conversion d'espacement de paragraphe possible : ${paragraphIndentConversion.count} règle(s) CSS.`,
      paragraphIndentConversion.example,
    );
    const convert = window.confirm(
      `Ce livre espace ses paragraphes avec une marge, sans retrait de première ligne.\n` +
        `${paragraphIndentConversion.count} règle(s) CSS pourraient être converties vers le style retrait classique (indentation 1,5 em, sans marge).\n\n` +
        `Convertir ?`,
    );
    if (convert) {
      analysis.cssReplacements.push(...paragraphIndentConversion.replacements);
    }
  }

  await applyAndDownload(analysis, file.name);
});

async function applyAndDownload(analysis, originalName) {
  for (const { id, document, replacements } of analysis.perItem) {
    if (replacements.length === 0) continue;

    for (const { node, text } of replacements) {
      node.data = text;
    }
    await analysis.epub.writeItemContents(id, document.toString(), "utf-8");
  }

  for (const { id, text } of analysis.cssReplacements) {
    await analysis.epub.writeItemContents(id, text, "utf-8");
  }

  const bytes = await analysis.epub.writeToArray();
  console.log(`EPUB corrigé généré (${bytes.length} octets).`);

  const blob = new Blob([bytes], { type: "application/epub+zip" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = originalName.replace(/\.epub$/i, "_fixed.epub");
  link.textContent = `Télécharger ${link.download}`;
  document.body.appendChild(link);
  link.click();
}
