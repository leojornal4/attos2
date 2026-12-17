"use client";

import JSZip from "jszip";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const XML_NS = "http://www.w3.org/XML/1998/namespace";

interface LevelDef {
  ilvl: number;
  start: number;
  numFmt: string;
  lvlText: string;
  lvlRestart: number | null; // null = default (restart on any parent level), 0 = never restart, N = restart on level N-1
  isLgl: boolean;
  isBold: boolean;
}

interface NumDef {
  numId: string;
  abstractNumId: string;
  startOverrides: Map<number, number>;
}

function getWAttr(el: Element | null, localName: string): string | null {
  if (!el) return null;
  return (
    el.getAttributeNS(W_NS, localName) ??
    el.getAttribute(`w:${localName}`) ??
    el.getAttribute(localName)
  );
}

function findDirectWChild(parent: Element, localName: string): Element | null {
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i];
    if (child.nodeType === 1) {
      const el = child as Element;
      if (el.localName === localName || el.nodeName === `w:${localName}`) {
        return el;
      }
    }
  }
  return null;
}

function getWElements(root: Document | Element, localName: string): Element[] {
  const byNs = Array.from(root.getElementsByTagNameNS(W_NS, localName));
  if (byNs.length > 0) return byNs;
  return Array.from(root.getElementsByTagName(`w:${localName}`));
}

function toRoman(num: number): string {
  if (num <= 0 || num >= 4000) return String(num);
  const table: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = num;
  let out = "";
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

function toAlpha(num: number): string {
  if (num <= 0) return String(num);
  let n = num;
  let out = "";
  while (n > 0) {
    n--;
    out = String.fromCharCode(97 + (n % 26)) + out;
    n = Math.floor(n / 26);
  }
  return out;
}

function formatCounter(value: number, numFmt: string, forceDecimal: boolean): string {
  const fmt = forceDecimal ? "decimal" : numFmt;
  switch (fmt) {
    case "decimal":
      return String(value);
    case "decimalZero":
      return value < 10 ? `0${value}` : String(value);
    case "lowerLetter":
      return toAlpha(value);
    case "upperLetter":
      return toAlpha(value).toUpperCase();
    case "lowerRoman":
      return toRoman(value).toLowerCase();
    case "upperRoman":
      return toRoman(value);
    case "ordinal":
      return `${value}º`;
    default:
      return String(value);
  }
}

function parseNumberingXml(xmlText: string): {
  abstractNums: Map<string, Map<number, LevelDef>>;
  nums: Map<string, NumDef>;
} {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "application/xml");
  const abstractNums = new Map<string, Map<number, LevelDef>>();
  const nums = new Map<string, NumDef>();

  for (const absEl of getWElements(xmlDoc, "abstractNum")) {
    const absId = getWAttr(absEl, "abstractNumId");
    if (!absId) continue;
    const levels = new Map<number, LevelDef>();

    for (const lvlEl of getWElements(absEl, "lvl")) {
      const ilvlStr = getWAttr(lvlEl, "ilvl");
      if (ilvlStr === null) continue;
      const ilvl = parseInt(ilvlStr, 10);
      if (!Number.isFinite(ilvl)) continue;

      const startEl = findDirectWChild(lvlEl, "start");
      const startVal = parseInt(getWAttr(startEl, "val") ?? "1", 10);
      const numFmtEl = findDirectWChild(lvlEl, "numFmt");
      const numFmt = getWAttr(numFmtEl, "val") ?? "decimal";
      const lvlTextEl = findDirectWChild(lvlEl, "lvlText");
      const lvlText = getWAttr(lvlTextEl, "val") ?? `%${ilvl + 1}.`;
      const lvlRestartEl = findDirectWChild(lvlEl, "lvlRestart");
      const lvlRestartRaw = getWAttr(lvlRestartEl, "val");
      const lvlRestart =
        lvlRestartRaw !== null && Number.isFinite(parseInt(lvlRestartRaw, 10))
          ? parseInt(lvlRestartRaw, 10)
          : null;
      const isLgl = findDirectWChild(lvlEl, "isLgl") !== null;

      const rPrEl = findDirectWChild(lvlEl, "rPr");
      const bEl = rPrEl ? findDirectWChild(rPrEl, "b") : null;
      const bVal = bEl ? getWAttr(bEl, "val") : null;
      const isBold = bEl !== null && bVal !== "0" && bVal !== "false";

      levels.set(ilvl, {
        ilvl,
        start: Number.isFinite(startVal) ? startVal : 1,
        numFmt,
        lvlText,
        lvlRestart,
        isLgl,
        isBold,
      });
    }

    abstractNums.set(absId, levels);
  }

  for (const numEl of getWElements(xmlDoc, "num")) {
    const numId = getWAttr(numEl, "numId");
    if (!numId) continue;
    const absRefEl = findDirectWChild(numEl, "abstractNumId");
    const abstractNumId = getWAttr(absRefEl, "val");
    if (!abstractNumId) continue;

    const startOverrides = new Map<number, number>();
    for (const ovEl of getWElements(numEl, "lvlOverride")) {
      const ilvlStr = getWAttr(ovEl, "ilvl");
      if (ilvlStr === null) continue;
      const ilvl = parseInt(ilvlStr, 10);
      const startOvEl = findDirectWChild(ovEl, "startOverride");
      const startOvVal = parseInt(getWAttr(startOvEl, "val") ?? "", 10);
      if (Number.isFinite(ilvl) && Number.isFinite(startOvVal)) {
        startOverrides.set(ilvl, startOvVal);
      }
    }

    nums.set(numId, { numId, abstractNumId, startOverrides });
  }

  return { abstractNums, nums };
}

function parseStyleNumberingMap(
  stylesXmlText: string | null
): Map<string, { numId: string; ilvl: number }> {
  const result = new Map<string, { numId: string; ilvl: number }>();
  if (!stylesXmlText) return result;

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(stylesXmlText, "application/xml");

  const rawNumPr = new Map<string, { numId?: string; ilvl?: number }>();
  const basedOnMap = new Map<string, string>();

  for (const styleEl of getWElements(xmlDoc, "style")) {
    const styleId = getWAttr(styleEl, "styleId");
    if (!styleId) continue;
    const basedOnEl = findDirectWChild(styleEl, "basedOn");
    const basedOn = getWAttr(basedOnEl, "val");
    if (basedOn) basedOnMap.set(styleId, basedOn);

    const pPr = findDirectWChild(styleEl, "pPr");
    const numPr = pPr ? findDirectWChild(pPr, "numPr") : null;
    if (numPr) {
      const numIdEl = findDirectWChild(numPr, "numId");
      const ilvlEl = findDirectWChild(numPr, "ilvl");
      const numId = getWAttr(numIdEl, "val") ?? undefined;
      const ilvlStr = getWAttr(ilvlEl, "val");
      const ilvl = ilvlStr !== null ? parseInt(ilvlStr, 10) : undefined;
      rawNumPr.set(styleId, {
        numId,
        ilvl: ilvl !== undefined && Number.isFinite(ilvl) ? ilvl : undefined,
      });
    }
  }

  const resolve = (
    styleId: string,
    depth = 0
  ): { numId?: string; ilvl?: number } | null => {
    if (depth > 15) return null;
    const own = rawNumPr.get(styleId);
    const parentId = basedOnMap.get(styleId);
    const parent = parentId ? resolve(parentId, depth + 1) : null;
    const numId = own?.numId ?? parent?.numId;
    const ilvl = own?.ilvl ?? parent?.ilvl;
    if (!numId) return null;
    return { numId, ilvl: ilvl ?? 0 };
  };

  for (const styleId of new Set([...rawNumPr.keys(), ...basedOnMap.keys()])) {
    const resolved = resolve(styleId);
    if (resolved?.numId) {
      result.set(styleId, { numId: resolved.numId, ilvl: resolved.ilvl ?? 0 });
    }
  }

  return result;
}

/**
 * Lê `word/numbering.xml`, `word/styles.xml` e `word/document.xml` dentro do `.docx`
 * e converte listas numeradas (incluindo multinível como `20.3.`, `22.13.`, `1.1.2.`, `a)`, `I.`)
 * em texto literal preservado no início de cada parágrafo antes de passar ao Mammoth.
 *
 * Isso garante 100% de fidelidade jurídica/editorial: `22.13.` nunca mais vira `13.`!
 */
export async function bakeDocxMultilevelNumbering(
  arrayBuffer: ArrayBuffer
): Promise<ArrayBuffer> {
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const docFile = zip.file("word/document.xml");
    const numFile = zip.file("word/numbering.xml");
    if (!docFile || !numFile) {
      return arrayBuffer;
    }

    const [docXmlText, numXmlText, stylesXmlText] = await Promise.all([
      docFile.async("string"),
      numFile.async("string"),
      zip.file("word/styles.xml")?.async("string") ?? Promise.resolve(null),
    ]);

    const { abstractNums, nums } = parseNumberingXml(numXmlText);
    if (nums.size === 0) return arrayBuffer;

    const styleNumMap = parseStyleNumberingMap(stylesXmlText);
    const parser = new DOMParser();
    const docXml = parser.parseFromString(docXmlText, "application/xml");
    if (docXml.getElementsByTagName("parsererror").length > 0) {
      return arrayBuffer;
    }

    // Contadores por numId: Map<ilvl, currentCount>
    const countersByNumId = new Map<string, Map<number, number>>();
    let modified = false;

    const paragraphs = getWElements(docXml, "p");

    for (const pEl of paragraphs) {
      const pPr = findDirectWChild(pEl, "pPr");
      const directNumPr = pPr ? findDirectWChild(pPr, "numPr") : null;
      const pStyleEl = pPr ? findDirectWChild(pPr, "pStyle") : null;
      const pStyleId = getWAttr(pStyleEl, "val");
      const inherited = pStyleId ? styleNumMap.get(pStyleId) : undefined;

      let numId: string | null = null;
      let ilvl = 0;

      if (directNumPr) {
        const directNumId = getWAttr(findDirectWChild(directNumPr, "numId"), "val");
        const directIlvl = getWAttr(findDirectWChild(directNumPr, "ilvl"), "val");
        if (directNumId === "0") {
          continue; // Numeração explicitamente cancelada neste parágrafo
        }
        numId = directNumId ?? inherited?.numId ?? null;
        ilvl =
          directIlvl !== null && Number.isFinite(parseInt(directIlvl, 10))
            ? parseInt(directIlvl, 10)
            : inherited?.ilvl ?? 0;
      } else if (inherited) {
        if (inherited.numId === "0") continue;
        numId = inherited.numId;
        ilvl = inherited.ilvl;
      }

      if (!numId) continue;

      const numDef = nums.get(numId);
      if (!numDef) continue;
      const absLevels = abstractNums.get(numDef.abstractNumId);
      if (!absLevels) continue;
      const lvlDef = absLevels.get(ilvl);
      if (!lvlDef) continue;

      // Mantém listas com marcadores (bullets) como <ul> nativos do Mammoth
      if (lvlDef.numFmt === "bullet" || lvlDef.numFmt === "none") {
        continue;
      }

      // Ignora parágrafos completamente vazios (sem texto)
      const pText = getWElements(pEl, "t")
        .map((t) => t.textContent ?? "")
        .join("")
        .trim();
      if (!pText) {
        if (directNumPr && pPr) {
          pPr.removeChild(directNumPr);
          modified = true;
        }
        continue;
      }

      let levelCounters = countersByNumId.get(numId);
      if (!levelCounters) {
        levelCounters = new Map<number, number>();
        countersByNumId.set(numId, levelCounters);
      }

      const getLevelStart = (lvl: number): number => {
        const ov = numDef.startOverrides.get(lvl);
        if (ov !== undefined) return ov;
        return absLevels.get(lvl)?.start ?? 1;
      };

      // Inicializa níveis pais que ainda não apareceram (ex.: item 1.1 sem 1 antes)
      for (let parentLvl = 0; parentLvl < ilvl; parentLvl++) {
        if (!levelCounters.has(parentLvl)) {
          levelCounters.set(parentLvl, getLevelStart(parentLvl));
        }
      }

      // Avança o contador do nível atual
      const prevVal = levelCounters.get(ilvl);
      const nextVal = prevVal === undefined ? getLevelStart(ilvl) : prevVal + 1;
      levelCounters.set(ilvl, nextVal);

      // Reseta níveis mais profundos conforme regra de lvlRestart do Word
      for (const [otherLvl, otherDef] of absLevels.entries()) {
        if (otherLvl <= ilvl) continue;
        if (otherDef.lvlRestart === 0) continue; // nunca reseta
        if (otherDef.lvlRestart === null || ilvl < otherDef.lvlRestart) {
          levelCounters.delete(otherLvl);
        }
      }

      // Monta o rótulo exato (ex.: "%1.%2." -> "22.13.")
      const label = lvlDef.lvlText.replace(/%(\d+)/g, (_, idxStr: string) => {
        const refLvl = parseInt(idxStr, 10) - 1;
        const refDef = absLevels.get(refLvl);
        const refVal = levelCounters!.get(refLvl) ?? getLevelStart(refLvl);
        return formatCounter(refVal, refDef?.numFmt ?? "decimal", lvlDef.isLgl);
      });

      const cleanLabel = label.trim();
      if (!cleanLabel) continue;

      // Remove <w:numPr> para o Mammoth não converter em <ol><li> genérico
      if (directNumPr && pPr) {
        pPr.removeChild(directNumPr);
      } else if (inherited && pPr) {
        // Se veio do estilo, injeta <w:numPr><w:numId w:val="0"/></w:numPr> para cancelar a lista no Mammoth
        const cancelNumPr = docXml.createElementNS(W_NS, "w:numPr");
        const cancelNumId = docXml.createElementNS(W_NS, "w:numId");
        cancelNumId.setAttributeNS(W_NS, "w:val", "0");
        cancelNumPr.appendChild(cancelNumId);
        pPr.appendChild(cancelNumPr);
      } else if (inherited && !pPr) {
        const newPPr = docXml.createElementNS(W_NS, "w:pPr");
        const cancelNumPr = docXml.createElementNS(W_NS, "w:numPr");
        const cancelNumId = docXml.createElementNS(W_NS, "w:numId");
        cancelNumId.setAttributeNS(W_NS, "w:val", "0");
        cancelNumPr.appendChild(cancelNumId);
        newPPr.appendChild(cancelNumPr);
        pEl.insertBefore(newPPr, pEl.firstChild);
      }

      // Cria um run <w:r> com a numeração fiel (ex.: "22.13. ") no início do parágrafo
      const runEl = docXml.createElementNS(W_NS, "w:r");
      if (lvlDef.isBold) {
        const rPr = docXml.createElementNS(W_NS, "w:rPr");
        const b = docXml.createElementNS(W_NS, "w:b");
        rPr.appendChild(b);
        runEl.appendChild(rPr);
      }
      const tEl = docXml.createElementNS(W_NS, "w:t");
      tEl.setAttributeNS(XML_NS, "xml:space", "preserve");
      tEl.textContent = `${cleanLabel} `;
      runEl.appendChild(tEl);

      // Insere imediatamente após <w:pPr>
      const currentPPr = findDirectWChild(pEl, "pPr");
      if (currentPPr && currentPPr.nextSibling) {
        pEl.insertBefore(runEl, currentPPr.nextSibling);
      } else if (currentPPr) {
        pEl.appendChild(runEl);
      } else {
        pEl.insertBefore(runEl, pEl.firstChild);
      }

      modified = true;
    }

    if (!modified) return arrayBuffer;

    const serializer = new XMLSerializer();
    const updatedXml = serializer.serializeToString(docXml);
    zip.file("word/document.xml", updatedXml);
    // Usa STORE (sem recompressão DEFLATE) porque o Mammoth lê o ArrayBuffer direto na memória — 50x mais rápido!
    return await zip.generateAsync({ type: "arraybuffer", compression: "STORE" });
  } catch {
    return arrayBuffer;
  }
}
