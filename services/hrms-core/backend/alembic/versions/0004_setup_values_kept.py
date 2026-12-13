"""Company setup keeps every value the wizard sends (PEAKHRMS-228).

departments.default_cost_centre: the department's default cost centre code from step 5.
designations.grade_rid: the designation's pay grade from step 5.

Revision ID: 0004_setup_values_kept
Revises: 0003_assignment_outlet
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op

revision = "0004_setup_values_kept"
down_revision = "0003_assignment_outlet"
branch_labels = None
depends_on = None

COLUMNS = [("departments", "default_cost_centre", sa.String(30), None),
           ("designations", "grade_rid", sa.Integer(), "ix_designations_grade_rid")]


def upgrade() -> None:
    for table, column, kind, index in COLUMNS:
        if column not in {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}:  # 0001 builds from the current models
            with op.batch_alter_table(table) as b:
                b.add_column(sa.Column(column, kind, nullable=True))
        if index and index not in {i["name"] for i in sa.inspect(op.get_bind()).get_indexes(table)}:
            op.create_index(index, table, [column])


def downgrade() -> None:
    for table, column, _kind, index in COLUMNS:
        if index and index in {i["name"] for i in sa.inspect(op.get_bind()).get_indexes(table)}:
            op.drop_index(index, table_name=table)
        if column in {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}:
            with op.batch_alter_table(table) as b:
                b.drop_column(column)
