"""Rename the client table to tenant (PEAKHRMS-244, settled 15-Dec: table and API wording only).

clients -> tenants. The client_id columns in the other tables keep their name; there are no foreign keys to rename.
Safe to run twice: a database built by 0001 from today's models already has "tenants", and then nothing happens.

Revision ID: 0005_tenant_table
Revises: 0004_setup_values_kept
Create Date: 2026-12-16
"""
import sqlalchemy as sa
from alembic import op

revision = "0005_tenant_table"
down_revision = "0004_setup_values_kept"
branch_labels = None
depends_on = None

OLD, NEW = "clients", "tenants"


def _tables() -> set[str]:
    return set(sa.inspect(op.get_bind()).get_table_names())


def _rename_names(old: str, new: str) -> None:
    """Postgres keeps the old key, unique and sequence names after a table rename; give them the new name too,
    so a renamed database looks exactly like one built new."""
    if op.get_bind().dialect.name != "postgresql":
        return
    op.execute(f"ALTER INDEX IF EXISTS {old}_pkey RENAME TO {new}_pkey")
    op.execute(f"ALTER INDEX IF EXISTS {old}_code_key RENAME TO {new}_code_key")
    op.execute(f"ALTER SEQUENCE IF EXISTS {old}_id_seq RENAME TO {new}_id_seq")


def upgrade() -> None:
    have = _tables()
    if OLD in have and NEW not in have:
        op.rename_table(OLD, NEW)
        _rename_names(OLD, NEW)


def downgrade() -> None:
    have = _tables()
    if NEW in have and OLD not in have:
        op.rename_table(NEW, OLD)
        _rename_names(NEW, OLD)
