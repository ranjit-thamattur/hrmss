import JSZip from 'jszip';
import { SaxesParser } from 'saxes';

const spreadsheetNamespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const attendanceParts = /^xl\/(?:workbook|styles|sharedStrings|worksheets\/[^/]+)\.xml$/;

// ExcelJS compares literal element names. Present the SpreadsheetML elements to
// its reader without prefixes while preserving attributes, cell text and markup
// from other namespaces. The converted XML exists only in this import attempt.
function readerXml(xml) {
  const parser = new SaxesParser({ xmlns: true });
  const pieces = [];
  let cursor = 0;
  function omitPrefix(tag, closing) {
    if (!tag.prefix || tag.uri !== spreadsheetNamespace) return;
    // XML forbids a literal '<' in an attribute. At the end of this SAX event
    // the last '<' is the start of this tag, even with multiline attributes.
    const start = xml.lastIndexOf('<', parser.position - 1) + (closing ? 2 : 1);
    pieces.push(xml.slice(cursor, start));
    cursor = start + tag.prefix.length + 1;
  }
  parser.on('opentag', tag => omitPrefix(tag, false));
  parser.on('closetag', tag => { if (!tag.isSelfClosing) omitPrefix(tag, true); });
  parser.write(xml).close();
  if (!pieces.length) return xml;
  pieces.push(xml.slice(cursor));
  return pieces.join('');
}

export async function workbookForExcelJs(buffer) {
  const archive = await JSZip.loadAsync(buffer);
  let changed = false;
  for (const entry of archive.file(attendanceParts)) {
    const xml = await entry.async('string');
    const normalized = readerXml(xml);
    if (normalized !== xml) {
      archive.file(entry.name, normalized);
      changed = true;
    }
  }
  return changed ? archive.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }) : null;
}
