// Shared helpers for ?q= filtering (EER-71).
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readSearchTerm(req) {
  const raw = req.query && req.query.q;
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 100);
}

function textFilter(term, fields) {
  if (!term) return {};
  const rx = new RegExp(escapeRegex(term), 'i');
  return { $or: fields.map((field) => ({ [field]: rx })) };
}

module.exports = { escapeRegex, readSearchTerm, textFilter };

