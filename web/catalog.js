/* The selected file is read as text. Its HTML and JavaScript are never executed. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./engine.js'));
  } else {
    root.HysilensCatalog = factory(root.HysilensEngine);
  }
}(this, function (engine) {
  'use strict';

  const MAX_FILE_BYTES = 32000000;
  const DB_NAME = 'hysilens.catalog';
  const STORE_NAME = 'catalogs';
  const ACTIVE_KEY = 'active';
  const FILE_TYPES = ['', 'text/html', 'application/xhtml+xml', 'text/plain', 'application/octet-stream'];

  class ImportError extends Error {}

  function arrayEnd(text, start) {
    let depth = 0;
    let quoted = false;
    let escaped = false;
    for (let index = start; index < text.length; index += 1) {
      const character = text[index];
      if (quoted) {
        if (escaped) escaped = false;
        else if (character === '\\') escaped = true;
        else if (character === '"') quoted = false;
      } else if (character === '"') quoted = true;
      else if (character === '[') depth += 1;
      else if (character === ']') {
        depth -= 1;
        if (depth === 0) return index + 1;
      }
    }
    return -1;
  }

  function parseHTML(html, fileName) {
    if (typeof html !== 'string' || !html.trim() || html.length > MAX_FILE_BYTES) {
      throw new ImportError('HTML 文件为空或超过 32 MB。');
    }
    const openings = /<!--|<script(?=[\s>])/gi;
    const endings = /<\/script\s*>/gi;
    let staticData;
    let match;
    while ((match = openings.exec(html))) {
      if (match[0] === '<!--') {
        const commentEnd = html.indexOf('-->', openings.lastIndex);
        if (commentEnd < 0) break;
        openings.lastIndex = commentEnd + 3;
        continue;
      }
      const openEnd = html.indexOf('>', openings.lastIndex);
      if (openEnd < 0) break;
      const attributes = html.slice(openings.lastIndex, openEnd);
      endings.lastIndex = openEnd + 1;
      const endTag = endings.exec(html);
      if (!endTag) break;
      openings.lastIndex = endings.lastIndex;
      if (/(?:^|\s)src\s*=/i.test(attributes)) continue;
      const script = html.slice(openEnd + 1, endTag.index);
      const declaration = /^\s*const[ \t\r\n]+DATA\s*=\s*(?=\[)/.exec(script);
      if (!declaration) continue;
      if (staticData) throw new ImportError('HTML 中有多份学习数据，无法确定要导入哪一份。');
      const start = declaration[0].length;
      const end = arrayEnd(script, start);
      if (end < 0 || !/^\s*;/.test(script.slice(end))) {
        throw new ImportError('HTML 内的学习数据不完整。');
      }
      staticData = script.slice(start, end);
    }
    if (!staticData) throw new ImportError('文件中没有找到安全标志学习数据。请选用离线学习 HTML。');
    try {
      return engine.decodeBank({ schemaVersion: 1, fileName: fileName, items: JSON.parse(staticData) });
    } catch (error) {
      throw new ImportError('学习资料的编号、字段、关联或内嵌图样有误。');
    }
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/\.html?$/i.test(file.name) || FILE_TYPES.indexOf(file.type) === -1) {
        reject(new ImportError('请选择 .html 或 .htm 离线学习文件。'));
        return;
      }
      if (!file.size || file.size > MAX_FILE_BYTES) {
        reject(new ImportError('HTML 文件为空或超过 32 MB。'));
        return;
      }
      const reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = reader.onabort = function () { reject(new ImportError('读取文件失败，请重新选择。')); };
      reader.readAsText(file, 'UTF-8');
    });
  }

  function verifyImage(source) {
    return new Promise(function (resolve, reject) {
      const image = new Image();
      image.onload = function () {
        if (image.naturalWidth && image.naturalHeight && image.naturalWidth * image.naturalHeight <= 16000000) {
          resolve();
        } else reject(new ImportError('内嵌图样尺寸无效或过大。'));
      };
      image.onerror = function () { reject(new ImportError('内嵌 JPEG 或 PNG 图样无法打开。')); };
      image.src = source;
    });
  }

  async function importFile(file) {
    const bank = parseHTML(await readFile(file), file.name);
    const images = new Set();
    bank.items.forEach(function (item) {
      item.images.forEach(function (source) { images.add(source); });
    });
    const sources = Array.from(images);
    for (let start = 0; start < sources.length; start += 4) {
      await Promise.all(sources.slice(start, start + 4).map(verifyImage));
    }
    return bank;
  }

  function openDatabase() {
    return new Promise(function (resolve, reject) {
      const request = indexedDB.open(DB_NAME, 1);
      let blocked = false;
      request.onupgradeneeded = function () { request.result.createObjectStore(STORE_NAME); };
      request.onerror = function () { reject(request.error); };
      request.onblocked = function () {
        blocked = true;
        reject(new Error('Catalog database is blocked'));
      };
      request.onsuccess = function () {
        const database = request.result;
        if (blocked) {
          database.close();
          return;
        }
        database.onversionchange = function () { database.close(); };
        resolve(database);
      };
    });
  }

  function inCatalogStore(mode, operation) {
    return openDatabase().then(function (database) {
      return new Promise(function (resolve, reject) {
        try {
          const transaction = database.transaction(STORE_NAME, mode);
          transaction.onabort = function () {
            database.close();
            reject(transaction.error || new Error('Catalog transaction aborted'));
          };
          const request = operation(transaction.objectStore(STORE_NAME));
          transaction.oncomplete = function () {
            database.close();
            resolve(request.result);
          };
        } catch (error) {
          database.close();
          reject(error);
        }
      });
    });
  }

  function load() {
    return inCatalogStore('readonly', function (store) { return store.get(ACTIVE_KEY); })
      .then(function (saved) { return saved === undefined ? null : engine.decodeBank(saved); });
  }

  function replace(bank) {
    const record = { schemaVersion: bank.schemaVersion, fileName: bank.fileName, items: bank.items };
    return inCatalogStore('readwrite', function (store) { return store.put(record, ACTIVE_KEY); });
  }

  return { parseHTML: parseHTML, importFile: importFile, load: load, replace: replace, ImportError: ImportError };
}));
