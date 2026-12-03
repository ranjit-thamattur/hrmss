"""Company setup wizard, phase 1 (data model v1.2, steps 0, 0A, 1, 2 and 10) + completeness check of 1-Dec
(entity hierarchy, employee UAN / ESIC number, employee salary accounts).

Revision ID: 0002_wizard_phase1
Revises: 0001_core_setup
Create Date: 2026-12-01

New tables: master_items (Masters), entity_signatories, outlets, employee_bank_accounts, setup_review_runs, setup_issues,
setup_go_lives.
New columns: states.gst_code; legal_entities.constitution / incorporation_date / parent_legal_entity_rid / entity_level /
is_employer; persons.uan / esic_number; app_users.phone.
Removed: legal_entities.signatories (JSON) - replaced by the dated entity_signatories table (no data yet in any environment).

0001 builds its tables from the current models, so on a fresh database some of these columns already exist;
every step checks first, which makes the migration safe on fresh and existing databases.
"""
import sqlalchemy as sa
from alembic import op

from app import models  # noqa: F401 - registers the tables
from app.db import Base

revision = "0002_wizard_phase1"
down_revision = "0001_core_setup"
branch_labels = None
depends_on = None

NEW_TABLES = ["master_items", "entity_signatories", "outlets", "employee_bank_accounts", "setup_review_runs", "setup_issues", "setup_go_lives"]
NEW_COLUMNS = [
    ("states", sa.Column("gst_code", sa.String(2), nullable=True)),
    ("legal_entities", sa.Column("constitution", sa.String(30), nullable=True)),
    ("legal_entities", sa.Column("incorporation_date", sa.Date(), nullable=True)),
    ("legal_entities", sa.Column("parent_legal_entity_rid", sa.Integer(), nullable=True)),
    ("legal_entities", sa.Column("entity_level", sa.String(30), nullable=True)),
    ("legal_entities", sa.Column("is_employer", sa.Boolean(), nullable=True)),
    ("persons", sa.Column("uan", sa.Text(), nullable=True)),
    ("persons", sa.Column("esic_number", sa.Text(), nullable=True)),
    ("app_users", sa.Column("phone", sa.String(20), nullable=True)),
]


def _columns(table: str) -> set[str]:
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())
    Base.metadata.create_all(bind=bind, tables=[Base.metadata.tables[t] for t in NEW_TABLES if t not in existing])
    for table, col in NEW_COLUMNS:
        if col.name not in _columns(table):
            with op.batch_alter_table(table) as b:
                b.add_column(col)
    # entities that existed before the hierarchy: ordinary employer companies
    op.execute("UPDATE legal_entities SET entity_level = 'COMPANY' WHERE entity_level IS NULL")
    op.execute(sa.text("UPDATE legal_entities SET is_employer = :t WHERE is_employer IS NULL").bindparams(t=True))
    if "signatories" in _columns("legal_entities"):
        with op.batch_alter_table("legal_entities") as b:
            b.drop_column("signatories")


def downgrade() -> None:
    bind = op.get_bind()
    if "signatories" not in _columns("legal_entities"):
        with op.batch_alter_table("legal_entities") as b:
            b.add_column(sa.Column("signatories", sa.JSON(), nullable=True))
    for table, col in reversed(NEW_COLUMNS):
        if col.name in _columns(table):
            with op.batch_alter_table(table) as b:
                b.drop_column(col.name)
    existing = set(sa.inspect(bind).get_table_names())
    for t in reversed(NEW_TABLES):
        if t in existing:
            op.drop_table(t)
