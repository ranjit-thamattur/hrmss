// Frontend IDs only. Backend integration must resolve these IDs to resource RIDs.
export function descendants(records, id, parentKey) {
  const found = new Set([id]);
  const queue = [id];
  while (queue.length) {
    const parent = queue.shift();
    for (const record of records) if (record[parentKey] === parent && !found.has(record.id)) {
      found.add(record.id); queue.push(record.id);
    }
  }
  return found;
}

export function normalizeHierarchy(setup) {
  const entities = setup.entities.map(item => ({ ...item, parentEntityId: item.parentEntityId || '' }));
  const outlets = setup.outlets.map(item => {
    const matches = setup.outlets.filter(other => other.id !== item.id && other.entity === item.entity && other.name === item.inside);
    const parentOutletId = item.parentOutletId ?? (item.inside && item.inside !== '—' ? (matches.length === 1 ? matches[0].id : `unresolved:${item.inside}`) : '');
    return { ...item, parentOutletId, inside: setup.outlets.find(other => other.id === parentOutletId)?.name || (parentOutletId ? item.inside || 'Unknown parent' : '—') };
  });
  return { ...setup, entities, outlets };
}

export function hierarchyIssues(setup) {
  const problems = [];
  for (const [records, key, kind] of [[setup.entities, 'parentEntityId', 'Company'], [setup.outlets, 'parentOutletId', 'Outlet']]) {
    const ids = new Set();
    for (const item of records) {
      if (ids.has(item.id)) problems.push(`${kind} ID ${item.id} is repeated.`);
      ids.add(item.id);
      const parent = records.find(record => record.id === item[key]);
      if (item[key] && !parent) problems.push(`${item.short || item.name}: parent is missing or ambiguous.`);
      if (parent && kind === 'Outlet' && parent.entity !== item.entity) problems.push(`${item.name}: parent outlet belongs to another company.`);
      const seen = new Set([item.id]);
      let cursor = item;
      while (cursor[key]) {
        if (seen.has(cursor[key])) { problems.push(`${item.short || item.name}: hierarchy contains a cycle.`); break; }
        seen.add(cursor[key]); cursor = records.find(record => record.id === cursor[key]);
        if (!cursor) break;
      }
      if (kind === 'Outlet' && !setup.entities.some(entity => entity.id === item.entity)) problems.push(`${item.name}: company is missing.`);
    }
  }
  return [...new Set(problems)];
}

export function hierarchyName(setup, item, kind) {
  const company = kind === 'company';
  const name = company ? item.short || item.name : item.name;
  if (company && !item.parentEntityId) return name;
  const nestedOutlet = !company && item.parentOutletId;
  const parentId = nestedOutlet || (company ? item.parentEntityId : item.entity);
  const parent = (nestedOutlet ? setup.outlets : setup.entities).find(row => row.id === parentId);
  if (!parent) return name;
  const relation = company ? 'sub-entity' : nestedOutlet ? 'sub-outlet' : 'outlet';
  return name + ' (' + relation + ' of ' + (nestedOutlet ? parent.name : parent.short || parent.name) + ')';
}

export function hierarchyPath(records, id, key) {
  const path = [], seen = new Set();
  let node = records.find(item => item.id === id);
  while (node && !seen.has(node.id)) {
    path.unshift(node.short || node.name || node.code); seen.add(node.id);
    node = records.find(item => item.id === node[key]);
  }
  return path.join(' / ');
}

export function parentOptions(records, id, key, rootLabel) {
  const excluded = id ? descendants(records, id, key) : new Set();
  return [{ value: '', label: rootLabel }, ...records.filter(item => !excluded.has(item.id)).map(item => ({ value: item.id, label: hierarchyPath(records, item.id, key) }))];
}
