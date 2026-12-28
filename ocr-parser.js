const PokemonrOcr = (() => {
  function parseOcrText(text) {
    const lines = String(text || '')
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);
    let number = null;
    let date = null;

    for (const line of lines) {
      const collector = line.match(/\b(\d{1,3}\s*\/\s*\d{1,3})\b/);
      const onePiece = line.match(/\b((?:OP|ST|EB|PRB)-?\d{2}-?\d{3})\b/i);
      if (collector) {
        number = collector[1].replace(/\s/g, '');
        break;
      }
      if (onePiece) {
        number = onePiece[1].toUpperCase();
        break;
      }
    }

    for (const line of lines) {
      const iso = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      const french = line.match(/\b(\d{2}\/\d{2}\/\d{4})\b/);
      const copyright = line.match(/Copyright\s+(\d{4})(?:-(\d{4}))?/i);
      if (iso) {
        date = iso[1];
        break;
      }
      if (french) {
        date = french[1];
        break;
      }
      if (copyright) {
        date = copyright[2] ? `${copyright[1]}-${copyright[2]}` : copyright[1];
        break;
      }
    }

    const excluded = /copyright|your turn|once per turn|activate:|attack|weakness|retreat|don!!/i;
    const name = lines
      .filter(line => /[A-Za-zÀ-ÿ]/.test(line) && !excluded.test(line) && line.length <= 60)
      .filter(line => !number || !line.includes(number))
      .sort((a, b) => b.length - a.length)[0] || null;

    return { text: String(text || ''), name, number, date };
  }

  return { parseOcrText };
})();

if (typeof module === 'object' && module.exports) {
  module.exports = PokemonrOcr;
} else {
  globalThis.PokemonrOcr = PokemonrOcr;
}
