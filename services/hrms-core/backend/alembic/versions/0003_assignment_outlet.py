"""A job (employment assignment) records the outlet where the person works (decision 0009 follow-up).

Several outlets - even of different companies - can share one site, so the site alone cannot say whether a person works at
the café or at the hotel. New column employment_assignments.outlet_rid; location_rid is filled from the outlet.

Revision ID: 0003_assignment_outlet
Revises: 0002_wizard_phase1
Create Date: 2026-12-09
"""
import sqlalchemy as sa
from alembic import op

revision = "0003_assignment_outlet"
down_revision = "0002_wizard_phase1"
branch_labels = None
depends_on = None

TABLE, COLUMN, INDEX = "employment_assignments", "outlet_rid", "ix_employment_assignments_outlet_rid"


def upgrade() -> None:
    insp = sa.inspect(op.get_bind())
    if COLUMN not in {c["name"] for c in insp.get_columns(TABLE)}:  # 0001 builds from the current models on a fresh database
        with op.batch_alter_table(TABLE) as b:
            b.add_column(sa.Column(COLUMN, sa.Integer(), nullable=True))
    if INDEX not in {i["name"] for i in sa.inspect(op.get_bind()).get_indexes(TABLE)}:
        op.create_index(INDEX, TABLE, [COLUMN])


def downgrade() -> None:
    insp = sa.inspect(op.get_bind())
    if INDEX in {i["name"] for i in insp.get_indexes(TABLE)}:
        op.drop_index(INDEX, table_name=TABLE)
    if COLUMN in {c["name"] for c in insp.get_columns(TABLE)}:
        with op.batch_alter_table(TABLE) as b:
            b.drop_column(COLUMN)
