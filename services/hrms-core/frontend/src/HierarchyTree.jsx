import { useState } from 'react';
import { Building2, ChevronDown, ChevronRight, MapPin } from 'lucide-react';
import { hierarchyIssues, hierarchyName, normalizeHierarchy } from './tenantHierarchy.js';

export function HierarchyTree({ data, onSelect, onAddCompany, onAddOutlet }) {
  const [collapsed, setCollapsed] = useState(new Set());
  const [query, setQuery] = useState('');
  const setup = normalizeHierarchy(data);
  const issues = hierarchyIssues(setup);
  const nodes = [
    ...setup.entities.map(item => ({ ...item, key: `e:${item.id}`, parent: item.parentEntityId ? `e:${item.parentEntityId}` : '', kind: 'Company', label: item.short || item.name, displayName: hierarchyName(setup, item, 'company') })),
    ...setup.outlets.map(item => ({ ...item, key: `o:${item.id}`, parent: item.parentOutletId ? `o:${item.parentOutletId}` : `e:${item.entity}`, kind: item.category ? 'Outlet · ' + item.category : 'Outlet', label: item.name, displayName: hierarchyName(setup, item, 'outlet') })),
  ];
  const matches = new Set();
  for (const node of nodes) if (`${node.label} ${node.code}`.toLowerCase().includes(query.toLowerCase())) {
    let cursor = node;
    const visited = new Set();
    while (cursor && !visited.has(cursor.key)) { visited.add(cursor.key); matches.add(cursor.key); cursor = nodes.find(item => item.key === cursor.parent); }
  }
  const render = (parent, seen = new Set()) => nodes.filter(item => item.parent === parent && (!query || matches.has(item.key))).map(node => {
    if (seen.has(node.key)) return null;
    const children = nodes.some(item => item.parent === node.key);
    const closed = !query && collapsed.has(node.key);
    const Icon = node.key.startsWith('e:') ? Building2 : MapPin;
    return <li key={node.key}><div className="hierarchy-row">
      <button type="button" className="hierarchy-toggle" disabled={!children} aria-label={`${closed ? 'Expand' : 'Collapse'} ${node.label}`} aria-expanded={children ? !closed : undefined} onClick={() => setCollapsed(old => { const next = new Set(old); next.has(node.key) ? next.delete(node.key) : next.add(node.key); return next; })}>{children && (closed ? <ChevronRight size={14} /> : <ChevronDown size={14} />)}</button>
      <Icon size={16} /><button type="button" className="hierarchy-name" disabled={!onSelect} onClick={() => onSelect?.(node)}><strong>{node.displayName}</strong><small>{node.code} · {node.kind}</small></button>
      {onAddCompany && onAddOutlet && node.key.startsWith('e:') && <select className="ob-link" aria-label={`Add below ${node.label}`} value="" onChange={event => {
        if (event.target.value === 'company') onAddCompany(node.id);
        if (event.target.value === 'outlet') onAddOutlet(node.id, '');
      }}><option value="" disabled>Add below…</option><option value="company">Company</option><option value="outlet">Outlet</option></select>}
      {onAddOutlet && node.key.startsWith('o:') && <button type="button" className="ob-link" onClick={() => onAddOutlet(node.entity, node.id)}>Add child outlet</button>}
    </div>{children && !closed && <ul>{render(node.key, new Set([...seen, node.key]))}</ul>}</li>;
  });
  return <section className="hierarchy-panel" aria-label="Company and outlet hierarchy"><header><div><h3>Company & outlet structure</h3><p>Companies hold legal records. Outlets stay within their owning company.</p></div><input aria-label="Search structure" placeholder="Find company or outlet…" value={query} onChange={event => setQuery(event.target.value)} /></header>{issues.length > 0 && <div className="gw-error" role="alert">{issues.map(issue => <p key={issue}>{issue}</p>)}</div>}<ul className="hierarchy-tree">{render('')}</ul>{!nodes.length && <p>Add your first company to build the structure.</p>}{query && !matches.size && <p>No matching companies or outlets.</p>}</section>;
}
