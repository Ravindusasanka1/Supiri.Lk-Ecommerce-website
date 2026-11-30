(function () {
  function formatField(value) {
    if (value === null || value === undefined) {
      return '';
    }

    let str = String(value);

    // Guard against CSV/spreadsheet formula injection by prefixing formula triggers with a single quote.
    if (/^\s*[=+\-@]/.test(str)) {
      str = "'" + str;
    }

    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }

    return str;
  }

  function toCsv(rows, columns) {
    const cols = Array.isArray(columns) ? columns : [];
    const list = Array.isArray(rows) ? rows : [];
    const lines = [cols.map(function (col) { return formatField(col.label); }).join(',')];

    for (let i = 0; i < list.length; i += 1) {
      const row = list[i] || {};
      const line = cols.map(function (col) { return formatField(row[col.key]); }).join(',');
      lines.push(line);
    }

    return lines.join('\r\n');
  }

  function downloadCsv(filename, text) {
    const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    try {
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
    } finally {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      URL.revokeObjectURL(url);
    }
  }

  window.toCsv = toCsv;
  window.downloadCsv = downloadCsv;
})();

