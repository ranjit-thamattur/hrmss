-- Peak HRMS demo: paste into Adminer -> SQL command (database hrms_hv). Laptop / synthetic data only.

-- A. Companies and outlets, as saved (current versions)
SELECT 'company' AS kind, e.code, e.registered_name AS name, p.code AS parent, e.entity_level AS type, e.created_at
FROM legal_entities e LEFT JOIN legal_entities p ON p.rid = e.parent_legal_entity_rid AND p.valid_to IS NULL
WHERE e.valid_to IS NULL
UNION ALL
SELECT 'outlet', o.code, o.name, e.code, o.category, o.created_at
FROM outlets o JOIN legal_entities e ON e.rid = o.legal_entity_rid AND e.valid_to IS NULL
WHERE o.valid_to IS NULL
ORDER BY kind, parent NULLS FIRST, code;

-- B. Latest changes (audit trail)
SELECT at, actor, action, resource, rid, after->>'code' AS code FROM audit_log ORDER BY at DESC LIMIT 15;

-- C. Outlets with their site (premises shared by several companies)
SELECT l.code AS site, l.address, o.code AS outlet, e.code AS company
FROM outlets o JOIN locations l ON l.rid = o.location_rid AND l.valid_to IS NULL
JOIN legal_entities e ON e.rid = o.legal_entity_rid AND e.valid_to IS NULL
WHERE o.valid_to IS NULL ORDER BY site, company;

-- D. Row counts
SELECT 'legal_entities' t, count(*) FROM legal_entities UNION ALL SELECT 'locations', count(*) FROM locations
UNION ALL SELECT 'outlets', count(*) FROM outlets UNION ALL SELECT 'departments', count(*) FROM departments
UNION ALL SELECT 'designations', count(*) FROM designations UNION ALL SELECT 'shifts', count(*) FROM shifts
UNION ALL SELECT 'persons', count(*) FROM persons UNION ALL SELECT 'employment_assignments', count(*) FROM employment_assignments;

-- E. The audit trail cannot be edited (this must FAIL)
-- UPDATE audit_log SET actor = 'someone' WHERE id = (SELECT min(id) FROM audit_log);
